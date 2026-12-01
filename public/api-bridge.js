// ============================================================================
// CodeArena Multi-Page Application (MPA) Production API Controller
// Connects every public/*.html page directly to Hono v4 + Supabase PostgreSQL
// ============================================================================
(function () {
  const API = window.CodeArenaAPI;
  const CURRENT_PAGE = document.body.dataset.page || 'landing';
  const URL_PARAMS = new URLSearchParams(window.location.search);

  let partyEventSource = null;
  let draftSaveTimer = null;

  const PAGE_TO_PATH = {
    landing: '/',
    auth: '/login',
    cases: '/cases',
    'case-overview': '/case-overview',
    arena: '/arena',
    'case-results': '/case-results',
    'lessons-list': '/lessons',
    'lesson-overview': '/lesson-overview',
    'lesson-display': '/lesson-player',
    'party-hub': '/party',
    'party-lobby': '/party-lobby',
    'party-results': '/party-results',
    studio: '/studio',
    'lessons-studio': '/studio?sub=lessons-list',
    'create-case': '/studio?sub=case-form',
    'edit-case': '/studio?sub=case-form',
    'manage-invites': '/studio?sub=invites',
    'shared-trace': '/trace',
    'invite-gate': '/invite',
    stats: '/stats',
    settings: '/settings',
    'system-404': '/404',
  };

  function goTo(path) {
    window.location.href = path;
  }

  function applyTheme(theme) {
    if (theme === 'light') document.documentElement.classList.remove('dark');
    else document.documentElement.classList.add('dark');
  }

  // Run untrusted user code strictly inside isolated Web Worker (Acorn / TypeScript / Python / C++)
  // Enforces MAX_STEPS = 2000 and 3,000ms external kill switch.
  window.runCodeInIsolatedWorker = function (caseObj, codeStr, timeoutMs = 3000, options = {}) {
    return new Promise((resolve) => {
      const lang = options.language || (caseObj ? getCaseActiveLanguage(caseObj) : 'javascript') || 'javascript';
      const mode = options.mode || 'run';
      const vizInput = options.vizInput || null;

      if (typeof Worker === 'undefined') {
        const fallbackResults = mode === 'trace' ? null : runCaseTestSuite(caseObj, codeStr);
        resolve({
          ok: true,
          results: fallbackResults,
          trace: generateExecutionTrace(caseObj, codeStr),
          stdout: [],
          compiler: 'Fallback Engine',
        });
        return;
      }

      const worker = new Worker('/worker.js');
      const runId = 'run_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const timer = setTimeout(() => {
        worker.terminate();
        const timeoutErr = { name: 'StepLimitError', message: `Execution exceeded ${timeoutMs}ms kill switch (possible infinite loop)` };
        resolve({
          ok: false,
          error: timeoutErr.message,
          results: (caseObj.tests || []).map((t) => ({
            id: t.id,
            passed: false,
            actualDisplay: `${timeoutErr.name}: ${timeoutErr.message}`,
            elapsedMs: timeoutMs,
            leaks: 0,
            error: true,
          })),
          trace: [
            {
              stepIndex: 0,
              line: 1,
              column: 1,
              callStack: [{ frameId: 'f_timeout', fnName: 'sandbox()', line: 1, locals: { status: 'TERMINATED' } }],
              heap: [],
              edges: [],
              stdout: [],
              isLeaked: true,
              error: timeoutErr,
              aiInsight: timeoutErr.message,
            },
          ],
        });
      }, timeoutMs);

      worker.onmessage = (e) => {
        if (e.data && e.data.runId === runId) {
          clearTimeout(timer);
          worker.terminate();
          if (e.data.ok) {
            resolve(e.data);
          } else {
            const errObj = {
              name: 'CompilerError',
              message: e.data.error || 'Compilation failed',
            };
            resolve({
              ok: false,
              error: errObj.message,
              line: e.data.line || 1,
              column: e.data.column || 1,
              results: (caseObj.tests || []).map((t) => ({
                id: t.id,
                passed: false,
                actualDisplay: `${errObj.name}: ${errObj.message}`,
                elapsedMs: 0.01,
                leaks: 0,
                error: true,
              })),
              trace: [
                {
                  stepIndex: 0,
                  line: e.data.line || 1,
                  column: e.data.column || 1,
                  callStack: [{ frameId: 'f_err', fnName: 'compiler()', line: e.data.line || 1, locals: { error: errObj.message } }],
                  heap: [],
                  edges: [],
                  stdout: [],
                  isLeaked: true,
                  error: errObj,
                  aiInsight: errObj.message,
                },
              ],
            });
          }
        }
      };

      worker.onerror = (err) => {
        clearTimeout(timer);
        worker.terminate();
        resolve({
          ok: false,
          error: (err && err.message) || 'Worker execution error',
          results: mode === 'trace' ? null : runCaseTestSuite(caseObj, codeStr),
          trace: generateExecutionTrace(caseObj, codeStr),
        });
      };

      worker.postMessage({ runId, mode, caseObj, codeStr, language: lang, vizInput });
    });
  };

  async function refreshArenaWorkerTrace(mode = 'run') {
    const c = getActiveCase();
    if (!c) return null;
    const lang = state.arenaMode === 'party' ? db.party.language || 'javascript' : getCaseActiveLanguage(c);
    const vizCfg = getActiveVizInputConfig(c);
    const workerOut = await window.runCodeInIsolatedWorker(c, c.draftCode, 3000, {
      mode,
      language: lang,
      vizInput: vizCfg,
    });
    if (workerOut.compiler) state.arenaCompilerLabel = workerOut.compiler;
    if (workerOut.runtimeShapes) state.arenaRuntimeShapes = workerOut.runtimeShapes;
    if (Array.isArray(workerOut.results)) {
      state.arenaTestResults = workerOut.results;
      state.arenaLastRunPassed = workerOut.results.every((r) => r.passed);
    }
    if (Array.isArray(workerOut.trace) && workerOut.trace.length > 0) {
      state.arenaTrace = workerOut.trace;
      const errIdx = workerOut.trace.findIndex((s) => s.error || s.isLeaked);
      state.arenaStep = errIdx >= 0 ? errIdx : workerOut.trace.length - 1;
    }
    renderApp();
    return workerOut;
  }

  // Connect real-time SSE stream on Party Lobby page (roster + settings + live chat + match start)
  function connectPartyStream(code) {
    if (!code) return;
    if (partyEventSource) {
      partyEventSource.close();
      partyEventSource = null;
    }
    try {
      const es = API.openPartyStream(code);
      const applySync = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data && data.code) {
            db.party = {
              ...db.party,
              ...data,
              messages: Array.isArray(data.messages) ? data.messages : db.party.messages || [],
              history: Array.isArray(data.history) ? data.history : db.party.history || [],
            };
            renderApp();
          }
        } catch {}
      };
      es.addEventListener('ROOM_STATE_SYNC', applySync);
      es.addEventListener('PLAYER_JOINED', applySync);
      es.addEventListener('PLAYER_LEFT', applySync);
      es.addEventListener('TEAM_UPDATED', applySync);
      es.addEventListener('READY_UPDATED', applySync);
      es.addEventListener('SETTINGS_UPDATED', applySync);

      es.addEventListener('CHAT_MESSAGE', (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (!msg || !msg.id) return;
          if (!Array.isArray(db.party.messages)) db.party.messages = [];
          if (!db.party.messages.some((m) => m.id === msg.id)) {
            db.party.messages.push(msg);
            renderApp();
            setTimeout(() => {
              const box = document.getElementById('party-chat-messages');
              if (box) box.scrollTop = box.scrollHeight;
            }, 0);
          }
        } catch {}
      });

      es.addEventListener('MATCH_STARTED', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data && data.caseId) {
            const qs = new URLSearchParams({
              case: data.caseId,
              mode: 'party',
              code: data.code,
              lang: data.language || 'javascript',
            });
            goTo(`/arena?${qs.toString()}`);
          }
        } catch {}
      });

      partyEventSource = es;
    } catch {}
  }

  // Hydrate authenticated user session directly via GET /api/v1/me + notifications
  async function loadSessionFromApi() {
    try {
      const { user, stats, settings } = await API.getMe();
      db.session = {
        signedIn: true,
        user: {
          id: user.id,
          name: user.name,
          handle: user.handle,
          email: user.email,
          bio: user.bio || '',
          xp: stats?.xp ?? 0,
          rating: stats?.rating ?? 1400,
          streak: stats?.currentStreak ?? 1,
          partyWins: stats?.partyWins ?? 0,
          partyLosses: stats?.partyLosses ?? 0,
          theme: settings?.theme ?? 'dark',
          editorFontSize: settings?.editorFontSize ?? 14,
          traceSpeed: settings?.traceSpeed ?? '1x',
          highlightLeaks: settings?.highlightLeaks ?? true,
          inlineVars: settings?.inlineVars ?? true,
          allowInvites: settings?.allowInvites ?? 'EVERYONE',
          publicProfile: settings?.publicProfile ?? true,
        },
      };
      applyTheme(db.session.user.theme);

      API.listNotifications()
        .then((res) => {
          if (Array.isArray(res.notifications)) {
            db.notifications = res.notifications.map((n) => ({
              ...n,
              time: n.createdAt
                ? new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Just now',
            }));
            renderApp();
            renderDrawer();
          }
        })
        .catch(() => {});
      return true;
    } catch {
      db.session = {
        signedIn: false,
        user: {
          id: 'guest',
          name: 'Guest Solver',
          handle: '@guest',
          email: '',
          bio: 'Sign in with Google to save progress and join Party Battles.',
          xp: 0,
          rating: 1400,
          streak: 0,
          partyWins: 0,
          partyLosses: 0,
          theme: 'dark',
          editorFontSize: 14,
          traceSpeed: '1x',
          highlightLeaks: true,
          inlineVars: true,
          allowInvites: 'EVERYONE',
          publicProfile: true,
        },
      };
      return false;
    }
  }

  // Per-page direct API data loader
  async function loadPageDataDirectly() {
    state.page = CURRENT_PAGE;

    const isSignedIn = await loadSessionFromApi();

    if (!isSignedIn && PROTECTED_ROUTES.includes(CURRENT_PAGE)) {
      goTo('/login');
      return;
    }

    try {
      if (CURRENT_PAGE === 'landing' || CURRENT_PAGE === 'cases' || CURRENT_PAGE === 'case-results') {
        const res = await API.listCases();
        if (Array.isArray(res.cases)) db.cases = res.cases;
        const caseParam = URL_PARAMS.get('case');
        if (caseParam) state.activeCaseId = caseParam;
        if (CURRENT_PAGE === 'case-results') {
          try {
            const cachedSub = sessionStorage.getItem('ca_last_submission');
            if (cachedSub) state.lastSubmissionResult = JSON.parse(cachedSub);
          } catch {}
          if (state.activeCaseId && isSignedIn) {
            API.getCaseSolutions(state.activeCaseId)
              .then((solRes) => {
                if (Array.isArray(solRes.solutions)) {
                  state.caseCommunitySolutions = solRes.solutions;
                  renderApp();
                }
              })
              .catch(() => {});
          }
        }
      } else if (CURRENT_PAGE === 'case-overview') {
        const id = URL_PARAMS.get('id');
        if (id) {
          const { case: item } = await API.getCase(id);
          if (item) {
            const idx = db.cases.findIndex((c) => c.id === item.id);
            if (idx >= 0) db.cases[idx] = item;
            else db.cases.unshift(item);
            state.activeCaseId = item.id;
          }
        } else {
          const res = await API.listCases();
          if (Array.isArray(res.cases) && res.cases.length > 0) {
            db.cases = res.cases;
            state.activeCaseId = res.cases[0].id;
          }
        }
      } else if (CURRENT_PAGE === 'arena') {
        const caseId = URL_PARAMS.get('case') || (db.cases[0] && db.cases[0].id);
        const mode = URL_PARAMS.get('mode') === 'party' ? 'party' : 'solo';
        const partyCode = URL_PARAMS.get('code');
        const langParam = URL_PARAMS.get('lang');
        state.arenaMode = mode;

        if (caseId) {
          const { case: item } = await API.getCase(caseId);
          if (item) {
            if (langParam && Array.isArray(item.availableLanguages) && item.availableLanguages.includes(langParam)) {
              item.activeLanguage = langParam;
              const langDraft = item.draftsByLang && item.draftsByLang[langParam];
              item.draftCode = (langDraft && langDraft.draftCode) || (item.starterCodeByLang && item.starterCodeByLang[langParam]) || item.starterCode;
              item.starterCode = (item.starterCodeByLang && item.starterCodeByLang[langParam]) || item.starterCode;
              item.solutionCode = (item.solutionCodeByLang && item.solutionCodeByLang[langParam]) || item.solutionCode;
              item.fnSignature = (item.fnSignatureByLang && item.fnSignatureByLang[langParam]) || item.fnSignature;
            }
            const idx = db.cases.findIndex((c) => c.id === item.id);
            if (idx >= 0) db.cases[idx] = item;
            else db.cases.unshift(item);
            state.activeCaseId = item.id;
          }
        }
        if (isSignedIn) {
          API.listAiExplanations()
            .then((res) => {
              if (Array.isArray(res.explanations)) {
                db.aiStepExplanations = res.explanations.map((a) => ({
                  ...a,
                  timestamp: new Date(a.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  }),
                }));
              }
            })
            .catch(() => {});
        }
        if (mode === 'party' && partyCode) {
          const { party } = await API.getParty(partyCode).catch(() => ({ party: null }));
          if (party) {
            db.party = { ...db.party, ...party };
            let remainingSec = (party.timerMinutes || 20) * 60;
            if (party.endsAt) {
              remainingSec = Math.max(0, Math.floor((new Date(party.endsAt).getTime() - Date.now()) / 1000));
            }
            startPartyMatchCountdown(Math.max(1, Math.ceil(remainingSec / 60)));
            state.partyMatchRemainingSec = remainingSec;
          }
        }
        const active = getActiveCase();
        if (active) {
          ensureIdeHistory(active);
          state.vizSelectedTestId = active.tests && active.tests[0] ? active.tests[0].id : 'custom';
          await refreshArenaWorkerTrace('run');
        }
      } else if (
        CURRENT_PAGE === 'lessons-list' ||
        CURRENT_PAGE === 'lesson-overview' ||
        CURRENT_PAGE === 'lesson-display'
      ) {
        const res = await API.listLessons();
        if (Array.isArray(res.lessons)) db.lessons = res.lessons;

        const lessonId = URL_PARAMS.get('id') || URL_PARAMS.get('lesson');
        const modId = URL_PARAMS.get('module');
        if (lessonId) state.activeLessonId = lessonId;
        const lesson = getActiveLesson();
        if (lesson) {
          const prog = getLessonProgress(lesson);
          if (modId) state.activeModuleId = modId;
          else if (prog.resumeModule) state.activeModuleId = prog.resumeModule.id;
          const mod = getActiveModule();
          if (mod) {
            ensureLessonModuleFields(mod);
            state.lessonPatched = evaluateLessonModuleCode(mod, mod.code);
            if (CURRENT_PAGE === 'lesson-display' && typeof window.runLessonSimulation === 'function') {
              await window.runLessonSimulation({ silent: true, startAtFirstStep: true });
            }
          }
        }
      } else if (
        CURRENT_PAGE === 'party-hub' ||
        CURRENT_PAGE === 'party-lobby' ||
        CURRENT_PAGE === 'party-results'
      ) {
        const [casesRes, partyRes] = await Promise.all([
          API.listCases().catch(() => ({ cases: [] })),
          (URL_PARAMS.get('code')
            ? API.getParty(URL_PARAMS.get('code'))
            : API.getLatestParty()
          ).catch(() => ({ party: null })),
        ]);
        if (Array.isArray(casesRes.cases)) db.cases = casesRes.cases;
        if (partyRes.party) {
          db.party = { ...db.party, ...partyRes.party };
        }
        if (CURRENT_PAGE === 'party-lobby' && db.party?.code) {
          connectPartyStream(db.party.code);
        }
        if (CURRENT_PAGE === 'party-results') {
          try {
            const cachedPartyRes = sessionStorage.getItem('ca_last_party_result');
            if (cachedPartyRes) state.lastPartyMatchResult = JSON.parse(cachedPartyRes);
          } catch {}
        }
      } else if (CURRENT_PAGE === 'studio') {
        const [casesRes, lessonsRes, invitesRes] = await Promise.all([
          API.listCases().catch(() => ({ cases: [] })),
          API.listLessons().catch(() => ({ lessons: [] })),
          API.listMyInvites().catch(() => ({ invites: [] })),
        ]);
        if (Array.isArray(casesRes.cases)) db.cases = casesRes.cases;
        if (Array.isArray(lessonsRes.lessons)) db.lessons = lessonsRes.lessons;
        if (Array.isArray(invitesRes.invites)) db.invites = invitesRes.invites;
        const sub = URL_PARAMS.get('sub');
        if (sub) state.studioSubPage = sub;
      } else if (CURRENT_PAGE === 'shared-trace') {
        const pathMatch = window.location.pathname.match(/^\/trace\/([^/]+)$/);
        const traceId = URL_PARAMS.get('id') || (pathMatch && pathMatch[1]) || 'tr_9f2a';
        const [casesRes, traceRes] = await Promise.all([
          API.listCases().catch(() => ({ cases: [] })),
          API.getTrace(traceId).catch(() => ({ trace: null })),
        ]);
        if (Array.isArray(casesRes.cases)) db.cases = casesRes.cases;
        if (traceRes.trace) {
          const t = traceRes.trace;
          db.sharedTraces[t.id] = {
            id: t.id,
            author: t.authorHandle,
            language: t.language,
            when: 'Saved in Supabase',
            fileName: t.fileName,
            caseId: t.caseId,
            step: t.step,
            maxSteps: t.maxSteps,
            code: t.code,
            isLeaked: t.isLeaked,
          };
          state.activeTraceId = t.id;
          state.traceStep = t.step || 0;
          const baseCase = db.cases.find((c) => c.id === t.caseId) || db.cases[0] || { id: t.caseId, tests: [] };
          const wTrace = await window.runCodeInIsolatedWorker(baseCase, t.code, 3000, {
            mode: 'trace',
            language: (t.language || 'javascript').toLowerCase(),
          });
          if (wTrace && Array.isArray(wTrace.trace) && wTrace.trace.length > 0) {
            state.sharedTraceSteps = wTrace.trace;
            state.traceStep = Math.min(state.traceStep, wTrace.trace.length - 1);
          }
        }
      } else if (CURRENT_PAGE === 'stats') {
        const [casesRes, partyRes, heatmapRes] = await Promise.all([
          API.listCases().catch(() => ({ cases: [] })),
          API.getLatestParty().catch(() => ({ party: null })),
          API.getHeatmap().catch(() => ({ heatmap: null })),
        ]);
        if (Array.isArray(casesRes.cases)) db.cases = casesRes.cases;
        if (partyRes.party) db.party = { ...db.party, ...partyRes.party };
        if (heatmapRes.heatmap) db.heatmap = heatmapRes.heatmap;
      } else if (CURRENT_PAGE === 'settings') {
        const { settings } = await API.getSettings().catch(() => ({ settings: null }));
        if (settings) {
          Object.assign(db.session.user, settings);
          applyTheme(db.session.user.theme);
        }
      }
    } catch (err) {
      console.warn('[CodeArena MPA] Data load error:', err.message);
      showToast('Backend sync notice: ' + err.message);
    }

    renderApp();
    renderDrawer();
  }

  // MPA navigation
  window.navigate = function (page) {
    if ((!db.session || !db.session.signedIn) && PROTECTED_ROUTES.includes(page)) {
      goTo('/login');
      return;
    }
    const target = PAGE_TO_PATH[page] || '/';
    if (page === 'party-lobby' && db.party?.code) {
      goTo(`/party-lobby?code=${encodeURIComponent(db.party.code)}`);
      return;
    }
    if (page === 'shared-trace' && state.activeTraceId) {
      goTo(`/trace/${encodeURIComponent(state.activeTraceId)}`);
      return;
    }
    goTo(target);
  };

  window.openCaseOverview = function (caseId) {
    goTo(`/case-overview?id=${encodeURIComponent(caseId || '')}`);
  };

  window.openCaseInArena = function (caseId, options = {}) {
    if (!requireAuth('solve cases in the Code Arena')) return;
    const opts = typeof options === 'string' ? { mode: options } : options || {};
    const mode = opts.mode === 'party' ? 'party' : 'solo';
    const targetCase = db.cases.find((c) => c.id === caseId) || getActiveCase();
    const lang = opts.language || (mode === 'party' ? db.party.language : getCaseActiveLanguage(targetCase));
    const qs = new URLSearchParams({
      case: caseId || (targetCase && targetCase.id) || 'case_tail_leak',
      mode,
      lang: lang || 'javascript',
    });
    if (mode === 'party' && db.party?.code) qs.set('code', db.party.code);
    goTo(`/arena?${qs.toString()}`);
  };

  window.openLessonOverview = function (lessonId) {
    if (!requireAuth('view lesson syllabi and start tracks')) return;
    goTo(`/lesson-overview?id=${encodeURIComponent(lessonId)}`);
  };

  window.startOrResumeLesson = function (lessonId, specificModuleId) {
    if (!requireAuth('start or resume interactive lessons')) return;
    const qs = new URLSearchParams({ lesson: lessonId });
    if (specificModuleId) qs.set('module', specificModuleId);
    goTo(`/lesson-player?${qs.toString()}`);
  };

  // Case Overview Language Selector -> POST /api/v1/cases/:id/select-language
  window.selectCaseOverviewLanguage = async function (caseId, language) {
    const c = db.cases.find((item) => item.id === caseId);
    if (!c) return;
    if (c.status === 'DRAFT') {
      showToast('Cannot change language while a draft is in progress.');
      return;
    }

    if (db.session && db.session.signedIn) {
      try {
        const res = await API.selectCaseLanguage(caseId, language);
        if (res.case) {
          const idx = db.cases.findIndex((item) => item.id === caseId);
          if (idx >= 0) db.cases[idx] = res.case;
        }
        showToast(
          res.resetToUnsolved
            ? `Switched to ${getLangMeta(language).label} — status reset to Unsolved for this language.`
            : `Selected ${getLangMeta(language).label} ✓`
        );
        renderApp();
        return;
      } catch (err) {
        showToast(err.message);
        return;
      }
    }

    // Guest preview switch on Case Overview
    c.activeLanguage = language;
    c.starterCode = (c.starterCodeByLang && c.starterCodeByLang[language]) || c.starterCode;
    c.draftCode = c.starterCode;
    c.solutionCode = (c.solutionCodeByLang && c.solutionCodeByLang[language]) || c.solutionCode;
    c.fnSignature = (c.fnSignatureByLang && c.fnSignatureByLang[language]) || c.fnSignature;
    renderApp();
  };

  // Auth -> Better Auth Google & GitHub OAuth 2.0
  window.handleGoogleLogin = async function (btnEl) {
    const loader = window.CodeArenaLoader;
    const otherBtn = document.getElementById('btn-oauth-github');
    const run = async () => {
      if (otherBtn) otherBtn.disabled = true;
      try {
        showToast('Redirecting to Google OAuth 2.0...');
        const res = await API.signInWithGoogle('/cases');
        if (res && res.url) window.location.href = res.url;
        else goTo('/cases');
      } catch (err) {
        if (otherBtn) otherBtn.disabled = false;
        if (err && err.code !== 'DUPLICATE_REQUEST') {
          showToast('Google OAuth error: ' + err.message);
        }
      }
    };
    return loader
      ? loader.withAction('oauth-login', 'Signing in with Google...', run, btnEl)
      : run();
  };

  window.handleGithubLogin = async function (btnEl) {
    const loader = window.CodeArenaLoader;
    const otherBtn = document.getElementById('btn-oauth-google');
    const run = async () => {
      if (otherBtn) otherBtn.disabled = true;
      try {
        showToast('Redirecting to GitHub OAuth 2.0...');
        const res = await API.signInWithGithub('/cases');
        if (res && res.url) window.location.href = res.url;
        else goTo('/cases');
      } catch (err) {
        if (otherBtn) otherBtn.disabled = false;
        if (err && err.code !== 'DUPLICATE_REQUEST') {
          showToast('GitHub OAuth error: ' + err.message);
        }
      }
    };
    return loader
      ? loader.withAction('oauth-login', 'Signing in with GitHub...', run, btnEl)
      : run();
  };

  window.handleLogout = async function (btnEl) {
    const loader = window.CodeArenaLoader;
    const run = async () => {
      try {
        await API.signOut();
      } catch {}
      if (partyEventSource) {
        partyEventSource.close();
        partyEventSource = null;
      }
      goTo('/login');
    };
    return loader ? loader.withAction('auth-logout', 'Signing out...', run, btnEl) : run();
  };

  // Production saveDB -> Debounced DB sync (zero localStorage truth)
  window.saveDB = function () {
    if (!db.session || !db.session.signedIn) return;

    if (CURRENT_PAGE === 'arena') {
      const c = getActiveCase();
      if (c) {
        const lang = getCaseActiveLanguage(c);
        clearTimeout(draftSaveTimer);
        draftSaveTimer = setTimeout(() => {
          API.saveDraft(c.id, c.draftCode, c.status, lang).catch(() => {});
        }, 450);
      }
    } else if (CURRENT_PAGE === 'settings') {
      const u = db.session.user;
      API.updateSettings({
        name: u.name,
        bio: u.bio,
        theme: u.theme,
        editorFontSize: Number(u.editorFontSize) || 14,
        traceSpeed: u.traceSpeed,
        highlightLeaks: !!u.highlightLeaks,
        inlineVars: !!u.inlineVars,
        allowInvites: u.allowInvites,
        publicProfile: !!u.publicProfile,
      }).catch(() => {});
    }
  };

  // Arena Run -> Real Multi-Language Isolated Web Worker Compiler & AST Stepper
  window.handleArenaRun = async function () {
    const c = getActiveCase();
    if (!c) return;
    const workerOut = await refreshArenaWorkerTrace('run');
    if (!workerOut) return;
    const results = workerOut.results || [];
    const totalMs = results.reduce((sum, r) => sum + r.elapsedMs, 0).toFixed(2);
    const leaks = results.reduce((sum, r) => sum + (r.leaks || 0), 0);
    state.arenaRuns.unshift({
      id: `Run #${state.arenaRuns.length + 1}`,
      steps: state.arenaTrace.length,
      runtime: `${totalMs}ms`,
      status: !workerOut.ok
        ? 'COMPILE ERR'
        : state.arenaLastRunPassed
        ? 'PASS · 0 LEAKS'
        : leaks > 0
        ? `LEAK (${leaks})`
        : 'FAILED',
      passed: workerOut.ok && state.arenaLastRunPassed,
    });
    if (state.arenaRuns.length > 15) state.arenaRuns.pop();
    if (c.status === 'UNSOLVED') c.status = 'DRAFT';
    saveDB();
    showToast(
      !workerOut.ok
        ? `Compiler Error: ${workerOut.error}`
        : state.arenaLastRunPassed
        ? `${workerOut.compiler || 'Sandbox'}: All ${results.length} tests passed (${totalMs}ms) ✓`
        : `${workerOut.compiler || 'Sandbox'}: ${results.filter((r) => r.passed).length}/${results.length} passed · Inspect trace`
    );
    renderApp();
  };

  // Wire Visualizer Input Selector & Custom Builder directly to real Web Worker trace
  const origSelectViz = window.selectVisualizerTestCase;
  window.selectVisualizerTestCase = function (val) {
    if (typeof origSelectViz === 'function') origSelectViz(val);
    refreshArenaWorkerTrace('trace');
  };

  const origVizSpecific = window.visualizeSpecificTestCase;
  window.visualizeSpecificTestCase = function (testId) {
    if (typeof origVizSpecific === 'function') origVizSpecific(testId);
    refreshArenaWorkerTrace('trace');
  };

  const origAddNode = window.addCustomVizNode;
  window.addCustomVizNode = function () {
    if (typeof origAddNode === 'function') origAddNode();
    refreshArenaWorkerTrace('trace');
  };

  const origUpdNode = window.updateCustomVizNode;
  window.updateCustomVizNode = function (idx, rawVal) {
    if (typeof origUpdNode === 'function') origUpdNode(idx, rawVal);
    refreshArenaWorkerTrace('trace');
  };

  const origRemNode = window.removeCustomVizNode;
  window.removeCustomVizNode = function (idx) {
    if (typeof origRemNode === 'function') origRemNode(idx);
    refreshArenaWorkerTrace('trace');
  };

  // Solo Crime Scene Surgical Patch (Never overwrites with full solution; strictly disabled in Party Mode)
  window.handleArenaCanvasPatch = async function () {
    if (state.arenaMode === 'party') {
      showToast('Crime Scene helpers are disabled in competitive Party matches.');
      return;
    }
    const c = getActiveCase();
    if (!c || !window.CodeArenaVisualizer) return;
    const lang = getCaseActiveLanguage(c);
    const patchRes = window.CodeArenaVisualizer.applySurgicalNullPatch(c, c.draftCode, lang);
    if (!patchRes.patched) {
      showToast(patchRes.note);
      return;
    }
    commitIdeCode(patchRes.code, patchRes.code.length, patchRes.code.length, true);
    await window.handleArenaRun();
    showToast(`Crime Scene Surgical Patch: ${patchRes.note}`);
  };

  // Lesson Player Real Worker Compiler & Stepper
  window.runLessonSimulation = async function (options = {}) {
    const { silent = false, startAtFirstStep = false } = options || {};
    const exec = async () => {
      const mod = getActiveModule();
      if (!mod) return;
      ensureLessonModuleFields(mod);
      const lang = mod.activeLanguage || 'javascript';
      const pseudoCase = {
        id: mod.id === 'm5' ? 'case_tree_dfs' : mod.id === 'm6' ? 'case_cyclic_trap' : mod.id === 'm7' ? 'case_closure_cache' : 'case_tail_leak',
        tests: [{ id: 'lt1', inputValues: mod.inputNodes || [10, 20, 30] }],
      };
      const workerOut = await window.runCodeInIsolatedWorker(pseudoCase, mod.code, 3000, {
        mode: 'trace',
        language: lang,
        vizInput: { values: mod.inputNodes || [10, 20, 30] },
      });
      if (workerOut.runtimeShapes) state.lessonRuntimeShapes = workerOut.runtimeShapes;
      if (Array.isArray(workerOut.trace) && workerOut.trace.length > 0) {
        state.lessonTrace = workerOut.trace;
        if (startAtFirstStep) {
          state.lessonStep = 0;
        } else {
          const errIdx = workerOut.trace.findIndex((s) => s.error || s.isLeaked);
          state.lessonStep = errIdx >= 0 ? errIdx : workerOut.trace.length - 1;
        }
      }
      const lastSnap = state.lessonTrace[state.lessonTrace.length - 1];
      const isClean = Boolean(workerOut.ok && lastSnap && !lastSnap.isLeaked && !lastSnap.error);
      state.lessonPatched = isClean;
      state.lessonHasRun = true;
      if (!silent) {
        saveDB();
        showToast(
          !workerOut.ok
            ? `Compiler Error: ${workerOut.error}`
            : isClean
            ? `${workerOut.compiler || 'Sandbox'}: Clean execution · 0 Memory Leaks ✓`
            : `${workerOut.compiler || 'Sandbox'}: Memory Leak / Bug Detected at Step ${state.lessonStep + 1}`
        );
      }
      renderApp();
    };
    const loader = window.CodeArenaLoader;
    if (!silent && loader) {
      return loader.withAction('lesson-run', 'Running simulation...', exec);
    }
    return exec();
  };

  window.simulateLessonFix = async function () {
    const mod = getActiveModule();
    if (!mod) return;
    ensureLessonModuleFields(mod);
    commitLessonIdeCode(mod.solutionCode, mod.solutionCode.length, mod.solutionCode.length, true);
    await window.runLessonSimulation();
  };

  // Arena Submit -> Production Real Worker Grading + Supabase Persistence
  window.handleArenaSubmit = async function () {
    const c = getActiveCase();
    if (!c) return;
    const lang = state.arenaMode === 'party' ? db.party.language || 'javascript' : getCaseActiveLanguage(c);
    const workerOut = await refreshArenaWorkerTrace('run');
    if (!workerOut || !workerOut.ok) {
      showToast(`Compilation Error: ${workerOut ? workerOut.error : 'Fix syntax errors first'}`);
      return;
    }
    const results = workerOut.results || [];
    const allPassed = results.length > 0 && results.every((r) => r.passed);
    const totalMs = Number(results.reduce((s, r) => s + r.elapsedMs, 0).toFixed(2));

    if (!allPassed) {
      const failed = results.find((r) => !r.passed);
      showToast(`Submission failed on ${failed ? failed.id : 'test'}: fix bugs & leaks first`);
      renderApp();
      return;
    }

    try {
      const subRes = await API.submitCase(c.id, {
        language: lang,
        code: c.draftCode,
        passedTests: results.length,
        totalTests: results.length,
        executionSteps: state.arenaTrace.length,
        runtimeMs: totalMs,
        allPassed: true,
        partyCode: state.arenaMode === 'party' ? db.party.code : undefined,
      });

      if (state.arenaMode === 'party') {
        const matchRes = buildPartyMatchResult('WIN', c, results, totalMs);
        const finishRes = await API.finishParty(db.party.code, {
          outcome: 'WIN',
          mode: matchRes.mode,
          language: lang,
          caseTitle: matchRes.caseTitle,
          team: matchRes.myTeam === 'BRAVO' ? 'Team Bravo' : 'Team Alpha',
          duration: formatCountdownSeconds(matchRes.elapsedSec),
          eloDelta: matchRes.eloDelta,
          xpEarned: matchRes.xpEarned,
        });
        if (finishRes.party) db.party = { ...db.party, ...finishRes.party };
        const finalRes = buildPartyMatchResult('WIN', c, results, totalMs);
        sessionStorage.setItem('ca_last_party_result', JSON.stringify(finalRes));
        goTo(`/party-results?code=${encodeURIComponent(db.party.code)}`);
        return;
      }

      const submissionSummary = {
        caseId: c.id,
        caseTitle: c.title,
        difficulty: c.difficulty,
        language: lang,
        xpAwarded: subRes.xpAwarded ?? 0,
        alreadySolved: !!subRes.alreadySolved,
        totalMs: String(totalMs),
        steps: state.arenaTrace.length,
        testsPassed: results.length,
        totalTests: results.length,
        submittedCode: c.draftCode,
        submittedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      };
      sessionStorage.setItem('ca_last_submission', JSON.stringify(submissionSummary));
      goTo(`/case-results?case=${encodeURIComponent(c.id)}`);
    } catch (err) {
      showToast('Submission error: ' + err.message);
    }
  };

  // AI Step Explanation Modal -> POST /api/v1/ai/explain-step
  window.openAiStepExplanationModal = async function () {
    if (state.arenaMode === 'party') {
      showToast('AI & Crime Scene helpers are disabled in competitive Party matches');
      return;
    }
    if (!requireAuth('use Gemini AI Step Explanations')) return;

    const c = getActiveCase();
    if (!state.arenaTrace || state.arenaTrace.length === 0) {
      state.arenaTrace = generateExecutionTrace(c, c.draftCode);
    }
    const stepIdx = Math.max(0, Math.min(state.arenaTrace.length - 1, state.arenaStep));
    const snap = state.arenaTrace[stepIdx];
    const codeLines = c.draftCode.split('\n');
    const activeCodeLine = (codeLines[snap.line - 1] || '').trim();

    const loadingId = 'ai_loading_' + Date.now();
    if (!Array.isArray(db.aiStepExplanations)) db.aiStepExplanations = [];
    db.aiStepExplanations.unshift({
      id: loadingId,
      caseId: c.id,
      caseTitle: c.title,
      stepNumber: stepIdx + 1,
      totalSteps: state.arenaTrace.length,
      line: snap.line,
      isLeaked: snap.isLeaked,
      timestamp: 'Analyzing...',
      markdown: `## Analyzing Step ${stepIdx + 1}...\n\n> Inspecting active line, local variables, Call Stack, and Heap state...`,
    });
    state.activeAiExplanationId = loadingId;
    state.aiModalOpen = true;
    renderModal();

    try {
      const data = await API.explainStep({
        caseId: c.id,
        caseTitle: c.title,
        stepNumber: stepIdx + 1,
        totalSteps: state.arenaTrace.length,
        line: snap.line,
        activeCodeLine,
        code: c.draftCode,
        callStack: snap.callStack.map((f) => ({
          fnName: f.fnName,
          locals: Object.fromEntries(
            Object.entries(f.locals || {}).map(([k, v]) => [k, String(v)])
          ),
        })),
        heap: snap.heap.map((n) => ({
          id: String(n.id),
          label: String(n.label),
          val: String(n.val),
          next: String(n.next),
          status: String(n.status),
        })),
        isLeaked: !!snap.isLeaked,
      });

      const idx = db.aiStepExplanations.findIndex((e) => e.id === loadingId);
      const record = { ...data, markdown: data.markdown };
      if (idx >= 0) db.aiStepExplanations[idx] = record;
      else db.aiStepExplanations.unshift(record);
      state.activeAiExplanationId = record.id;
      renderModal();
    } catch (err) {
      const idx = db.aiStepExplanations.findIndex((e) => e.id === loadingId);
      if (idx >= 0) {
        const rawMsg = (err && err.message) ? String(err.message) : '';
        const isSafePublic =
          rawMsg.length > 0 &&
          rawMsg.length < 180 &&
          !rawMsg.includes('{') &&
          !rawMsg.toLowerCase().includes('gemini') &&
          !rawMsg.toLowerCase().includes('api_key') &&
          !rawMsg.toLowerCase().includes('.env');
        const publicMsg = isSafePublic
          ? rawMsg
          : 'AI step analysis is temporarily unavailable. Please try again shortly.';
        db.aiStepExplanations[idx].markdown = `## AI Step Analysis Unavailable\n\n> ${publicMsg}`;
      }
      renderModal();
    }
  };

  // Share Trace -> POST /api/v1/traces
  window.shareCurrentArenaTrace = async function () {
    const c = getActiveCase();
    if (!c) return;
    const lang = getCaseActiveLanguage(c);
    const meta = getLangMeta(lang);
    const snap = state.arenaTrace[state.arenaStep] || { isLeaked: false };
    try {
      const { trace } = await API.createTrace({
        fileName: `${c.slug || 'solution'}.${meta.ext}`,
        caseId: c.id,
        language: lang,
        step: state.arenaStep,
        maxSteps: Math.max(1, state.arenaTrace.length),
        code: c.draftCode,
        isLeaked: !!snap.isLeaked,
      });
      goTo(`/trace/${encodeURIComponent(trace.id)}`);
    } catch (err) {
      showToast('Share trace error: ' + err.message);
    }
  };

  // Studio Case & Lesson CRUD -> Direct Supabase persistence
  const origSaveCase = window.studioSaveCaseForm;
  window.studioSaveCaseForm = async function () {
    const mode = state.studioCaseFormMode;
    const draftCopy = state.studioCaseDraft ? structuredClone(state.studioCaseDraft) : null;
    if (typeof origSaveCase === 'function') origSaveCase();
    if (!state.studioCaseFormError && draftCopy && db.session?.signedIn) {
      try {
        if (mode === 'edit') await API.updateCase(draftCopy.id, draftCopy);
        else await API.createCase(draftCopy);
        const refreshed = await API.listCases();
        if (Array.isArray(refreshed.cases)) db.cases = refreshed.cases;
        renderApp();
      } catch (err) {
        showToast('Database sync error: ' + err.message);
      }
    }
  };

  const origDelCase = window.studioConfirmDeleteCase;
  window.studioConfirmDeleteCase = async function (caseId) {
    if (typeof origDelCase === 'function') origDelCase(caseId);
    if (db.session?.signedIn) {
      await API.deleteCase(caseId).catch((e) => showToast('Delete error: ' + e.message));
    }
  };

  const origSaveLesson = window.studioSaveLessonForm;
  window.studioSaveLessonForm = async function () {
    const mode = state.studioLessonFormMode;
    const draftCopy = state.studioLessonDraft ? structuredClone(state.studioLessonDraft) : null;
    if (typeof origSaveLesson === 'function') origSaveLesson();
    if (!state.studioLessonFormError && draftCopy && db.session?.signedIn) {
      try {
        if (mode === 'edit') await API.updateLesson(draftCopy.id, draftCopy);
        else await API.createLesson(draftCopy);
        const refreshed = await API.listLessons();
        if (Array.isArray(refreshed.lessons)) db.lessons = refreshed.lessons;
        renderApp();
      } catch (err) {
        showToast('Database sync error: ' + err.message);
      }
    }
  };

  const origDelLesson = window.studioConfirmDeleteLesson;
  window.studioConfirmDeleteLesson = async function (lessonId) {
    if (typeof origDelLesson === 'function') origDelLesson(lessonId);
    if (db.session?.signedIn) {
      await API.deleteLesson(lessonId).catch((e) => showToast('Delete error: ' + e.message));
    }
  };

  const origMarkComplete = window.markActiveModuleComplete;
  window.markActiveModuleComplete = async function () {
    const lesson = getActiveLesson();
    const mod = getActiveModule();
    if (typeof origMarkComplete === 'function') origMarkComplete();
    if (lesson && mod && db.session?.signedIn) {
      await API.completeModule(lesson.id, mod.id, mod.activeLanguage || 'javascript').catch(() => {});
    }
  };

  // Production Party Flow Actions
  window.createPartyLobbyAction = async function () {
    if (!db.party.caseId) {
      showToast('Please select a case before creating the party lobby');
      openPartyCaseModal();
      return;
    }
    try {
      const { party } = await API.createParty({
        mode: db.party.mode || '3v3',
        timerMinutes: Number(db.party.timerMinutes) || 20,
        caseId: db.party.caseId,
        language: db.party.language || 'javascript',
      });
      if (party && party.code) {
        goTo(`/party-lobby?code=${encodeURIComponent(party.code)}`);
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  window.joinPartyByCodeAction = async function () {
    const code = (state.joinPartyCodeInput || '').trim().toUpperCase();
    if (!code) {
      showToast('Enter a party room code (e.g. CA-7K2M)');
      return;
    }
    try {
      const { party } = await API.joinParty(code);
      if (party && party.code) {
        goTo(`/party-lobby?code=${encodeURIComponent(party.code)}`);
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  window.leavePartyAction = async function () {
    if (db.party?.code) {
      await API.leaveParty(db.party.code).catch(() => {});
    }
    goTo('/party');
  };

  window.startPartyMatchAction = async function () {
    if (!db.party?.code) return;
    const alpha = db.party.alpha || [];
    const bravo = db.party.bravo || [];
    if (alpha.length === 0 || bravo.length === 0) {
      showToast('Both Team Alpha and Team Bravo need at least 1 player before starting.');
      return;
    }
    if (!alpha.every((m) => m.ready) || !bravo.every((m) => m.ready)) {
      showToast('Both Team Alpha and Team Bravo must be ready before starting the match.');
      return;
    }
    try {
      const { party } = await API.startParty(db.party.code);
      if (party && party.caseId) {
        const qs = new URLSearchParams({
          case: party.caseId,
          mode: 'party',
          code: party.code,
          lang: party.language || 'javascript',
        });
        goTo(`/arena?${qs.toString()}`);
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  window.switchPartyTeam = async function (targetTeam) {
    if (!db.session?.signedIn || !db.party?.code) return;
    try {
      const { party } = await API.switchPartyTeam(db.party.code, targetTeam);
      if (party) {
        db.party = { ...db.party, ...party };
        showToast(`Switched to Team ${targetTeam === 'ALPHA' ? 'Alpha' : 'Bravo'}`);
        renderApp();
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  window.togglePartyReadyState = async function () {
    if (!db.session?.signedIn || !db.party?.code) return;
    try {
      const { party } = await API.togglePartyReady(db.party.code);
      if (party) {
        db.party = { ...db.party, ...party };
        renderApp();
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  window.setPartyLanguage = async function (lang) {
    db.party.language = lang;
    renderApp();
    if (CURRENT_PAGE === 'party-lobby' && db.session?.signedIn && db.party?.code) {
      await API.updateParty(db.party.code, { language: lang }).catch(() => {});
    }
  };

  let sendingPartyChat = false;
  window.sendPartyChatMessage = async function (explicitText) {
    if (sendingPartyChat) return;
    const inputEl = document.getElementById('party-chat-input');
    const raw = String(
      explicitText !== undefined ? explicitText : (inputEl ? inputEl.value : state.partyChatDraft || '')
    ).trim();
    // Clear input & draft SYNCHRONOUSLY immediately so Enter always clears the field even if SSE re-renders mid-flight
    state.partyChatDraft = '';
    if (inputEl) inputEl.value = '';
    if (!raw || !db.party?.code) return;

    sendingPartyChat = true;
    try {
      const { message } = await API.sendPartyChat(db.party.code, raw);
      if (message && !db.party.messages.some((m) => m.id === message.id)) {
        db.party.messages.push(message);
      }
      renderApp();
      setTimeout(() => {
        const box = document.getElementById('party-chat-messages');
        if (box) box.scrollTop = box.scrollHeight;
        const freshInput = document.getElementById('party-chat-input');
        if (freshInput) {
          freshInput.value = '';
          freshInput.focus();
        }
      }, 0);
    } catch (err) {
      // Restore draft if the network request failed
      state.partyChatDraft = raw;
      const freshInput = document.getElementById('party-chat-input');
      if (freshInput) freshInput.value = raw;
      showToast(err.message);
    } finally {
      sendingPartyChat = false;
    }
  };

  // Invites -> Direct API
  const origSendInvite = window.sendUserInvite;
  window.sendUserInvite = async function () {
    const raw = (state.inviteInput || '').trim();
    if (typeof origSendInvite === 'function') origSendInvite();
    const targetCase = db.cases.find((c) => c.visibility === 'PRIVATE') || db.cases[0];
    if (raw && targetCase && db.session?.signedIn) {
      await API.inviteToCase(targetCase.id, raw, 'Solver').catch(() => {});
    }
  };

  // Render instant page-aware skeleton synchronously before API hydration
  if (window.CodeArenaSkeleton && typeof window.CodeArenaSkeleton.mount === 'function') {
    window.CodeArenaSkeleton.mount(CURRENT_PAGE);
  }

  // Boot the current HTML page directly from Hono + Supabase APIs
  window.onload = function () {
    loadPageDataDirectly();
  };
})();
