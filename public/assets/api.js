// ============================================================================
// CodeArena Direct REST & SSE Backend API Client (/api/v1/* & /api/auth/**)
// ============================================================================
(function (global) {
  // ==========================================================================
  // Global Loading Animations & Duplicate-Click Prevention (CodeArenaLoader)
  // ==========================================================================
  let activeCount = 0;
  const activeLabels = [];
  const inFlightKeys = new Set();
  let lastClickedBtn = null;
  let lastClickTs = 0;

  function ensureLoaderDom() {
    if (typeof document === 'undefined' || !document.body) return null;
    let bar = document.getElementById('ca-global-loader');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ca-global-loader';
      bar.className = 'ca-top-loader';
      bar.setAttribute('aria-hidden', 'true');
      bar.innerHTML = '<div class="ca-top-loader-bar"></div>';
      document.body.appendChild(bar);
    }
    let pill = document.getElementById('ca-global-loader-pill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'ca-global-loader-pill';
      pill.className = 'ca-loader-pill';
      pill.setAttribute('role', 'status');
      pill.setAttribute('aria-live', 'polite');
      pill.innerHTML = '<span class="ca-btn-spinner" aria-hidden="true"></span><span id="ca-global-loader-text">Loading...</span>';
      document.body.appendChild(pill);
    }
    return { bar, pill, text: document.getElementById('ca-global-loader-text') };
  }

  function syncLoaderUi() {
    const dom = ensureLoaderDom();
    if (!dom) return;
    if (activeCount > 0) {
      dom.bar.classList.add('is-active');
      const label = activeLabels[activeLabels.length - 1] || 'Loading...';
      if (dom.text) dom.text.textContent = label;
      dom.pill.classList.add('is-active');
    } else {
      dom.bar.classList.remove('is-active');
      dom.pill.classList.remove('is-active');
    }
  }

  function lockButton(btn, label) {
    if (!btn || !(btn instanceof HTMLElement)) return () => {};
    if (btn.dataset.caLoading === '1') return () => {};
    const prevHtml = btn.innerHTML;
    const prevDisabled = btn.disabled;
    btn.dataset.caLoading = '1';
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.classList.add('ca-btn-loading');
    if (label) {
      btn.innerHTML = `<span class="ca-btn-spinner" aria-hidden="true"></span><span>${label}</span>`;
    } else {
      btn.insertAdjacentHTML('afterbegin', '<span class="ca-btn-spinner" aria-hidden="true"></span>');
    }
    return () => {
      if (!btn.isConnected) return;
      delete btn.dataset.caLoading;
      btn.disabled = prevDisabled;
      btn.removeAttribute('aria-busy');
      btn.classList.remove('ca-btn-loading');
      btn.innerHTML = prevHtml;
    };
  }

  function inferLabelForRequest(path, method) {
    const m = String(method || 'GET').toUpperCase();
    if (path.includes('/sign-in/social')) return 'Opening sign-in...';
    if (path.includes('/sign-out')) return 'Signing out...';
    if (path.includes('/submit')) return 'Checking your solution...';
    if (path.includes('/draft')) return 'Saving progress...';
    if (path.includes('/select-language')) return 'Switching language...';
    if (path.includes('/complete')) return 'Saving lesson progress...';
    if (path.includes('/parties') && path.includes('/chat')) return m === 'POST' ? 'Sending message...' : 'Loading chat...';
    if (path.includes('/parties') && path.includes('/team')) return 'Switching team...';
    if (path.includes('/parties') && path.includes('/ready')) return 'Updating ready status...';
    if (path.includes('/parties') && path.includes('/start')) return 'Starting match...';
    if (path.includes('/parties') && path.includes('/leave')) return 'Leaving party...';
    if (path.includes('/parties') && path.includes('/finish')) return 'Saving match results...';
    if (path.includes('/parties') && path.includes('/join')) return 'Joining party...';
    if (path.includes('/parties') && m === 'POST') return 'Creating party...';
    if (path.includes('/parties') && m === 'PATCH') return 'Updating party settings...';
    if (path.includes('/parties') && m === 'GET') return 'Loading party room...';
    if (path.includes('/settings')) return m === 'PATCH' ? 'Saving settings...' : 'Loading settings...';
    if (path.includes('/account') && m === 'DELETE') return 'Deleting account...';
    if (path.includes('/heatmap')) return 'Loading activity...';
    if (path.includes('/stats/')) return 'Loading player stats...';
    if (path.includes('/me')) return 'Loading profile...';
    if (path.includes('/traces')) return m === 'POST' ? 'Creating share link...' : 'Loading shared run...';
    if (path.includes('/cases/validate-tests')) return 'Typechecking & dry-running tests...';
    if (path.includes('/cases/join/')) return 'Joining challenge...';
    if (path.includes('/invite')) return m === 'DELETE' ? 'Revoking invite...' : m === 'POST' ? 'Sending invite...' : 'Loading invites...';
    if (path.includes('/solutions')) return 'Loading solutions...';
    if (path.includes('/cases') && m === 'POST') return 'Creating challenge...';
    if (path.includes('/cases') && m === 'PATCH') return 'Updating challenge...';
    if (path.includes('/cases') && m === 'DELETE') return 'Deleting challenge...';
    if (path.includes('/cases/') && m === 'GET') return 'Loading challenge...';
    if (path.includes('/cases') && m === 'GET') return 'Loading challenges...';
    if (path.includes('/lessons') && m === 'POST') return 'Creating lesson...';
    if (path.includes('/lessons') && m === 'PATCH') return 'Updating lesson...';
    if (path.includes('/lessons') && m === 'DELETE') return 'Deleting lesson...';
    if (path.includes('/lessons/') && m === 'GET') return 'Loading lesson...';
    if (path.includes('/lessons') && m === 'GET') return 'Loading lessons...';
    if (path.includes('/notifications')) return m === 'PATCH' ? 'Marking as read...' : 'Loading notifications...';
    if (m === 'GET') return 'Loading...';
    return 'Saving...';
  }

  if (typeof document !== 'undefined') {
    document.addEventListener(
      'click',
      (ev) => {
        const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
        if (btn) {
          if (btn.dataset.caLoading === '1' || btn.disabled) {
            ev.preventDefault();
            ev.stopPropagation();
            return;
          }
          lastClickedBtn = btn;
          lastClickTs = Date.now();
        }
      },
      true
    );
  }

  const CodeArenaLoader = {
    isBusy: (key) => (key ? inFlightKeys.has(key) : activeCount > 0),
    async withAction(key, label, fn, btnEl) {
      if (key && inFlightKeys.has(key)) return undefined;
      if (key) inFlightKeys.add(key);
      const targetBtn = btnEl || (Date.now() - lastClickTs < 400 ? lastClickedBtn : null);
      const unlockBtn = lockButton(targetBtn, label);
      activeCount += 1;
      activeLabels.push(label || 'Loading...');
      syncLoaderUi();
      try {
        return await fn();
      } finally {
        if (key) inFlightKeys.delete(key);
        activeCount = Math.max(0, activeCount - 1);
        const idx = activeLabels.lastIndexOf(label || 'Loading...');
        if (idx >= 0) activeLabels.splice(idx, 1);
        unlockBtn();
        syncLoaderUi();
      }
    },
  };
  global.CodeArenaLoader = CodeArenaLoader;

  // Network Optimization: In-flight GET coalescing + Short-TTL SWR response cache
  const inFlightGetPromises = new Map();
  const swrGetCache = new Map(); // path -> { ts, data }
  const SWR_FRESH_MS = 15_000;
  const SWR_STALE_MS = 45_000;

  function isCacheableGetPath(path) {
    return (
      typeof path === 'string' &&
      (path.startsWith('/api/v1/pages/') ||
        path.startsWith('/api/v1/cases') ||
        path.startsWith('/api/v1/lessons') ||
        path.startsWith('/api/v1/stats/') ||
        path.startsWith('/api/v1/bootstrap')) &&
      !path.includes('/stream')
    );
  }

  function invalidateSwrCache() {
    swrGetCache.clear();
  }

  async function request(path, options = {}) {
    const method = String(options.method || 'GET').toUpperCase();
    const isMutation = method !== 'GET' && method !== 'HEAD';
    const isSilent = Boolean(options.silent) || (method === 'PUT' && path.includes('/draft'));
    const dedupeKey = isMutation ? `${method}:${path}` : null;

    if (isMutation) {
      invalidateSwrCache();
    }

    const hasSignal = Boolean(options.signal);
    // 1. Short-TTL SWR cache for read-heavy GET endpoints (unless caller passes noCache or AbortSignal)
    if (method === 'GET' && !options.noCache && !hasSignal && isCacheableGetPath(path)) {
      const cached = swrGetCache.get(path);
      if (cached) {
        const age = Date.now() - cached.ts;
        if (age < SWR_FRESH_MS) {
          return cached.data;
        }
        if (age < SWR_STALE_MS) {
          // Stale-while-revalidate: return cached data immediately & refresh silently in background
          if (!inFlightGetPromises.has(path)) {
            request(path, { ...options, noCache: true, silent: true }).catch(() => {});
          }
          return cached.data;
        }
      }
      // 2. Coalesce concurrent identical GET requests into a single network call
      if (inFlightGetPromises.has(path)) {
        return inFlightGetPromises.get(path);
      }
    }

    if (dedupeKey && inFlightKeys.has(dedupeKey)) {
      const dupErr = new Error('Request already in progress');
      dupErr.code = 'DUPLICATE_REQUEST';
      throw dupErr;
    }

    const label = options.loadingLabel || inferLabelForRequest(path, method);
    const recentBtn = isMutation && !isSilent && Date.now() - lastClickTs < 400 ? lastClickedBtn : null;
    const unlockBtn = lockButton(recentBtn, label);

    if (dedupeKey) inFlightKeys.add(dedupeKey);
    if (!isSilent) {
      activeCount += 1;
      activeLabels.push(label);
      syncLoaderUi();
    }

    const runFetch = (async () => {
      try {
        const csrfMatch = typeof document !== 'undefined' ? document.cookie.match(/(?:^|;\s*)ca_csrf=([^;]+)/) : null;
        const csrfToken = csrfMatch ? decodeURIComponent(csrfMatch[1]) : '';
        const res = await fetch(path, {
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
            ...(options.headers || {}),
          },
          ...options,
        });

        const text = await res.text();
        let data = {};
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          data = { error: text };
        }

        if (!res.ok) {
          const err = new Error(data.error || `HTTP ${res.status}`);
          err.status = res.status;
          err.payload = data;
          throw err;
        }

        if (method === 'GET' && isCacheableGetPath(path)) {
          swrGetCache.set(path, { ts: Date.now(), data });
        }
        return data;
      } finally {
        if (method === 'GET' && !hasSignal) inFlightGetPromises.delete(path);
        if (dedupeKey) inFlightKeys.delete(dedupeKey);
        if (!isSilent) {
          activeCount = Math.max(0, activeCount - 1);
          const idx = activeLabels.lastIndexOf(label);
          if (idx >= 0) activeLabels.splice(idx, 1);
          syncLoaderUi();
        }
        unlockBtn();
      }
    })();

    if (method === 'GET' && !hasSignal && isCacheableGetPath(path)) {
      inFlightGetPromises.set(path, runFetch);
    }
    return runFetch;
  }

  // Short-TTL sessionStorage cache for read-heavy catalog endpoints (cases, lessons)
  const CATALOG_CACHE_TTL_MS = 30_000;
  function readCatalogCache(key) {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || Date.now() - parsed.ts > CATALOG_CACHE_TTL_MS) return null;
      return parsed.data;
    } catch {
      return null;
    }
  }
  function writeCatalogCache(key, data) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
    } catch {}
  }
  function clearCatalogCache(key) {
    try {
      if (key) sessionStorage.removeItem(key);
      else {
        sessionStorage.removeItem('ca_cache_cases');
        sessionStorage.removeItem('ca_cache_lessons');
      }
    } catch {}
  }

  function toQuery(params) {
    if (!params || typeof params !== 'object') return '';
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === '' || v === 'All') continue;
      qs.set(k, String(v));
    }
    const str = qs.toString();
    return str ? `?${str}` : '';
  }

  global.CodeArenaAPI = {
    request,
    clearCatalogCache,

    // Page-Scoped BFF Endpoints (1 single HTTP request per page)
    getPageLanding: () => request('/api/v1/pages/landing', { method: 'GET' }),
    getPageCases: (params) => request(`/api/v1/pages/cases${toQuery(params)}`, { method: 'GET' }),
    getPageLessons: (params) => request(`/api/v1/pages/lessons${toQuery(params)}`, { method: 'GET' }),
    getPageStats: () => request('/api/v1/pages/stats', { method: 'GET' }),
    getPageStudio: () => request('/api/v1/pages/studio', { method: 'GET' }),
    getPagePartyHub: () => request('/api/v1/pages/party-hub', { method: 'GET' }),
    getPagePartyLobby: (code) =>
      request(`/api/v1/pages/party-lobby/${encodeURIComponent(code)}`, { method: 'GET' }),
    getPagePartyResults: (code) =>
      request(`/api/v1/pages/party-results/${encodeURIComponent(code)}`, { method: 'GET' }),
    getPageTrace: (id) =>
      request(`/api/v1/pages/trace/${encodeURIComponent(id)}`, { method: 'GET' }),
    getPageSettings: () => request('/api/v1/pages/settings', { method: 'GET' }),
    getPageCaseResults: (idOrSlug) =>
      request(`/api/v1/pages/case-results${toQuery({ case: idOrSlug })}`, { method: 'GET' }),
    getPageCaseOverview: (idOrSlug) =>
      request(`/api/v1/pages/case-overview${toQuery({ id: idOrSlug })}`, { method: 'GET' }),
    getPageArena: (params) =>
      request(`/api/v1/pages/arena${toQuery(params)}`, { method: 'GET' }),
    getPageLesson: (id) =>
      request(`/api/v1/pages/lesson${toQuery({ id })}`, { method: 'GET' }),
    getPageStudioCase: (id) =>
      request(`/api/v1/pages/studio-case${toQuery({ id })}`, { method: 'GET' }),
    getPageStudioLesson: (id) =>
      request(`/api/v1/pages/studio-lesson${toQuery({ id })}`, { method: 'GET' }),
    getPageInvite: (code) =>
      request(`/api/v1/pages/invite${toQuery({ code })}`, { method: 'GET', noCache: true }),

    // Paginated Lazy-Load Endpoints
    listCasesPage: (params, fetchOpts = {}) =>
      request(`/api/v1/cases${toQuery(params)}`, {
        method: 'GET',
        silent: Boolean(params && params.offset > 0),
        ...fetchOpts,
      }),
    listLessonsPage: (params) =>
      request(`/api/v1/lessons${toQuery(params)}`, { method: 'GET', silent: Boolean(params && params.offset > 0) }),
    listSolvedCases: (params) =>
      request(`/api/v1/me/solved-cases${toQuery(params)}`, { method: 'GET', silent: Boolean(params && params.offset > 0) }),
    listPartyHistory: (params) =>
      request(`/api/v1/parties/history${toQuery(params)}`, { method: 'GET', silent: Boolean(params && params.offset > 0) }),
    listNotificationsPage: (params) =>
      request(`/api/v1/notifications${toQuery(params)}`, { method: 'GET', silent: Boolean(params && params.offset > 0) }),

    // Auth (Better Auth Google & GitHub OAuth 2.0)
    signInWithGoogle: (callbackURL = '/cases') =>
      request('/api/auth/sign-in/social', {
        method: 'POST',
        body: JSON.stringify({ provider: 'google', callbackURL }),
      }),
    signInWithGithub: (callbackURL = '/cases') =>
      request('/api/auth/sign-in/social', {
        method: 'POST',
        body: JSON.stringify({ provider: 'github', callbackURL }),
      }),
    signOut: () => request('/api/auth/sign-out', { method: 'POST', body: '{}' }),

    // Profile, Stats & Settings
    getMe: () => request('/api/v1/me', { method: 'GET' }),
    getHeatmap: () => request('/api/v1/me/heatmap', { method: 'GET' }),
    getSettings: () => request('/api/v1/settings', { method: 'GET' }),
    updateSettings: (payload) =>
      request('/api/v1/settings', { method: 'PATCH', body: JSON.stringify(payload) }),
    getStatsByHandle: (handle) =>
      request(`/api/v1/stats/${encodeURIComponent(handle)}`, { method: 'GET' }),
    deleteAccount: () => request('/api/v1/account', { method: 'DELETE' }),

    // Cases, Per-Language Selection, Drafts, Submissions, Solutions & Invites
    listCases: async (forceRefresh = false) => {
      if (!forceRefresh) {
        const cached = readCatalogCache('ca_cache_cases');
        if (cached) return cached;
      }
      const res = await request('/api/v1/cases', { method: 'GET' });
      writeCatalogCache('ca_cache_cases', res);
      return res;
    },
    getCase: (idOrSlug) =>
      request(`/api/v1/cases/${encodeURIComponent(idOrSlug)}`, { method: 'GET' }),
    selectCaseLanguage: (id, language) =>
      request(`/api/v1/cases/${encodeURIComponent(id)}/select-language`, {
        method: 'POST',
        body: JSON.stringify({ language }),
      }),
    getCaseSolutions: (id) =>
      request(`/api/v1/cases/${encodeURIComponent(id)}/solutions`, { method: 'GET' }),
    validateCaseTests: (payload) =>
      request('/api/v1/cases/validate-tests', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    createCase: async (payload) => {
      const res = await request('/api/v1/cases', { method: 'POST', body: JSON.stringify(payload) });
      clearCatalogCache('ca_cache_cases');
      return res;
    },
    updateCase: async (id, payload) => {
      const res = await request(`/api/v1/cases/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      clearCatalogCache('ca_cache_cases');
      return res;
    },
    deleteCase: async (id) => {
      const res = await request(`/api/v1/cases/${encodeURIComponent(id)}`, { method: 'DELETE' });
      clearCatalogCache('ca_cache_cases');
      return res;
    },
    saveDraft: (id, draftCode, status, language = 'javascript') =>
      request(`/api/v1/cases/${encodeURIComponent(id)}/draft`, {
        method: 'PUT',
        body: JSON.stringify({ draftCode, status, language }),
      }),
    submitCase: async (id, payload) => {
      const res = await request(`/api/v1/cases/${encodeURIComponent(id)}/submit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      clearCatalogCache('ca_cache_cases');
      return res;
    },
    listMyInvites: () => request('/api/v1/cases/invites/mine', { method: 'GET', noCache: true }),
    getCaseInvites: (caseId) =>
      request(`/api/v1/cases/${encodeURIComponent(caseId)}/invites`, { method: 'GET', noCache: true }),
    previewInviteCode: (code) =>
      request(`/api/v1/cases/invites/preview/${encodeURIComponent(code)}`, { method: 'GET', noCache: true }),
    inviteToCase: (id, target, role = 'Solver') =>
      request(`/api/v1/cases/${encodeURIComponent(id)}/invite`, {
        method: 'POST',
        body: JSON.stringify({ target, role }),
      }),
    updateCaseInviteSettings: (id, payload) =>
      request(`/api/v1/cases/${encodeURIComponent(id)}/invite-settings`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    revokeInvite: (caseId, inviteId) =>
      request(`/api/v1/cases/${encodeURIComponent(caseId)}/invite/${encodeURIComponent(inviteId)}`, {
        method: 'DELETE',
      }),
    respondCaseInvite: (inviteId, action) =>
      request(`/api/v1/cases/invites/${encodeURIComponent(inviteId)}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      }),
    joinCaseByCode: (code) =>
      request(`/api/v1/cases/join/${encodeURIComponent(code)}`, {
        method: 'POST',
        body: '{}',
      }),

    // Lessons & Modules
    listLessons: async (forceRefresh = false) => {
      if (!forceRefresh) {
        const cached = readCatalogCache('ca_cache_lessons');
        if (cached) return cached;
      }
      const res = await request('/api/v1/lessons', { method: 'GET' });
      writeCatalogCache('ca_cache_lessons', res);
      return res;
    },
    getLesson: (id) =>
      request(`/api/v1/lessons/${encodeURIComponent(id)}`, { method: 'GET' }),
    createLesson: async (payload) => {
      const res = await request('/api/v1/lessons', { method: 'POST', body: JSON.stringify(payload) });
      clearCatalogCache('ca_cache_lessons');
      return res;
    },
    updateLesson: async (id, payload) => {
      const res = await request(`/api/v1/lessons/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      clearCatalogCache('ca_cache_lessons');
      return res;
    },
    deleteLesson: async (id) => {
      const res = await request(`/api/v1/lessons/${encodeURIComponent(id)}`, { method: 'DELETE' });
      clearCatalogCache('ca_cache_lessons');
      return res;
    },
    completeModule: async (lessonId, moduleId, language = 'javascript') => {
      const res = await request(
        `/api/v1/lessons/${encodeURIComponent(lessonId)}/modules/${encodeURIComponent(moduleId)}/complete`,
        { method: 'POST', body: JSON.stringify({ language }) }
      );
      clearCatalogCache('ca_cache_lessons');
      return res;
    },

    // Party Hub, Lobby, Chat & Real-Time SSE
    getLatestParty: () => request('/api/v1/parties', { method: 'GET' }),
    getParty: (code) =>
      request(`/api/v1/parties/${encodeURIComponent(code)}`, { method: 'GET' }),
    createParty: (payload) =>
      request('/api/v1/parties', { method: 'POST', body: JSON.stringify(payload || {}) }),
    joinParty: (code) =>
      request('/api/v1/parties/join', { method: 'POST', body: JSON.stringify({ code }) }),
    leaveParty: (code) =>
      request(`/api/v1/parties/${encodeURIComponent(code)}/leave`, { method: 'POST', body: '{}' }),
    updateParty: (code, payload) =>
      request(`/api/v1/parties/${encodeURIComponent(code)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    switchPartyTeam: (code, team) =>
      request(`/api/v1/parties/${encodeURIComponent(code)}/team`, {
        method: 'POST',
        body: JSON.stringify({ team }),
      }),
    togglePartyReady: (code) =>
      request(`/api/v1/parties/${encodeURIComponent(code)}/ready`, {
        method: 'POST',
        body: '{}',
      }),
    startParty: (code) =>
      request(`/api/v1/parties/${encodeURIComponent(code)}/start`, {
        method: 'POST',
        body: '{}',
      }),
    getPartyChat: (code) =>
      request(`/api/v1/parties/${encodeURIComponent(code)}/chat`, { method: 'GET' }),
    sendPartyChat: (code, content) =>
      request(`/api/v1/parties/${encodeURIComponent(code)}/chat`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      }),
    finishParty: (code, payload) =>
      request(`/api/v1/parties/${encodeURIComponent(code)}/finish`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    openPartyStream: (code, opts) => {
      const qs = opts && opts.skipInit ? '?skipInit=1' : '';
      return new EventSource(`/api/v1/parties/${encodeURIComponent(code)}/stream${qs}`);
    },

    // Shared Traces
    getTrace: (id) =>
      request(`/api/v1/traces/${encodeURIComponent(id)}`, { method: 'GET' }),
    createTrace: (payload) =>
      request('/api/v1/traces', { method: 'POST', body: JSON.stringify(payload) }),
    updateTrace: (id, payload) =>
      request(`/api/v1/traces/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),

    // Notifications
    listNotifications: () => request('/api/v1/notifications', { method: 'GET' }),
    refreshNotifications: () =>
      request('/api/v1/notifications?limit=20&offset=0', {
        method: 'GET',
        noCache: true,
        silent: true,
      }),
    markNotificationRead: (id) =>
      request(`/api/v1/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
        body: '{}',
      }),
  };
})(window);
