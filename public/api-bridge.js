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
    'studio-case-editor': '/studio/cases/new',
    'studio-lesson-editor': '/studio/lessons/new',
    'lessons-studio': '/studio?sub=lessons-list',
    'create-case': '/studio/cases/new',
    'edit-case': '/studio/cases/new',
    'manage-invites': '/studio?sub=invites',
    'shared-trace': '/trace',
    'invite-gate': '/invite',
    stats: '/stats',
    settings: '/settings',
    docs: '/docs',
    'system-404': '/404',
  };

  function goTo(path) {
    window.location.href = path;
  }

  function applyTheme(theme) {
    if (theme === 'light') document.documentElement.classList.remove('dark');
    else document.documentElement.classList.add('dark');
  }

  // ==========================================================================
  // Centralized Per-Language Compiler Boot, Execution & Per-Test Timeout Config
  // ==========================================================================
  const CODEARENA_TIMEOUTS = {
    javascript: { bootMs: 20000, execMs: 10000, testMultiplier: 2, testMinMs: 100 },
    typescript: { bootMs: 25000, execMs: 10000, testMultiplier: 2, testMinMs: 100 },
    python: { bootMs: 90000, execMs: 15000, testMultiplier: 5, testMinMs: 250 },
    cpp: { bootMs: 120000, execMs: 60000, testMultiplier: 3, testMinMs: 200 },
    lua: { bootMs: 20000, execMs: 15000, testMultiplier: 3, testMinMs: 150 },
    studioValidateMs: 25000,
    maxTraceFrames: 5000,
  };
  window.CODEARENA_TIMEOUTS = CODEARENA_TIMEOUTS;

  function getTimeoutCfg(lang) {
    return CODEARENA_TIMEOUTS[lang] || CODEARENA_TIMEOUTS.javascript;
  }

  function getEffectiveTestLimitMs(baseLimitMs, lang) {
    const cfg = getTimeoutCfg(lang);
    const base = typeof baseLimitMs === 'number' && Number.isFinite(baseLimitMs) && baseLimitMs > 0 ? baseLimitMs : 50;
    return Math.max(base * cfg.testMultiplier, cfg.testMinMs);
  }
  window.getEffectiveTestLimitMs = getEffectiveTestLimitMs;

  // Phase listener registry keyed by runId so workers can transition Phase 1 (Boot) -> Phase 2 (Executing)
  const runPhaseCallbacks = new Map();

  function createTwoPhaseWatchdog({ lang, runId, execOverrideMs, onBootTimeout, onExecTimeout }) {
    const cfg = getTimeoutCfg(lang);
    const bootMs = cfg.bootMs;
    const execMs = Math.max(cfg.execMs, Number(execOverrideMs) || 0);
    let phase = 'boot';
    let timer = null;
    let settled = false;

    const arm = (ms, handler) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        runPhaseCallbacks.delete(runId);
        handler(ms);
      }, ms);
    };

    arm(bootMs, onBootTimeout);

    runPhaseCallbacks.set(runId, (nextPhase) => {
      if (settled || nextPhase !== 'executing' || phase === 'executing') return;
      phase = 'executing';
      arm(execMs, onExecTimeout);
    });

    return {
      clear() {
        settled = true;
        if (timer) clearTimeout(timer);
        timer = null;
        runPhaseCallbacks.delete(runId);
      },
      getPhase() {
        return phase;
      },
    };
  }

  function buildTimeoutPayload({ caseObj, errorName, message, fnName, compiler, isCompilerTimeout }) {
    const errObj = { name: errorName, message };
    return {
      ok: false,
      compiler,
      compilerTimeout: Boolean(isCompilerTimeout),
      executionTimeout: !isCompilerTimeout,
      error: message,
      results: (caseObj && Array.isArray(caseObj.tests) ? caseObj.tests : []).map((t) => ({
        id: t.id,
        suite: t.suite || 'Basic',
        name: t.name || t.id,
        passed: false,
        actualDisplay: `${errorName}: ${message}`,
        expectedDisplay: t.expectedDisplay || '',
        elapsedMs: 0,
        timeLimitMs: t.timeLimitMs,
        timeLimitExceeded: false,
        leaks: 0,
        error: `${errorName}: ${message}`,
      })),
      trace: [
        {
          stepIndex: 0,
          line: 1,
          column: 1,
          callStack: [{ frameId: 'f_timeout', fnName, line: 1, locals: { status: isCompilerTimeout ? 'BOOT_TIMEOUT' : 'TERMINATED' } }],
          variables: [],
          heap: [],
          edges: [],
          stdout: [],
          isLeaked: false,
          error: errObj,
          aiInsight: message,
        },
      ],
      totalStepsExecuted: 1,
      traceTruncated: false,
    };
  }

  // Persistent Reusable JS/TS Web Worker (loads Acorn, TestKit, and 9MB TypeScript ONCE per session)
  let persistentJsWorker = null;
  let jsWorkerWarmStatus = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'
  const jsPendingMap = new Map();

  function resetPersistentJsWorker() {
    if (persistentJsWorker) {
      try { persistentJsWorker.terminate(); } catch {}
      persistentJsWorker = null;
    }
    jsWorkerWarmStatus = 'idle';
  }

  function getPersistentJsWorker() {
    if (persistentJsWorker) return persistentJsWorker;
    persistentJsWorker = new Worker('/worker.js');
    persistentJsWorker.onmessage = (e) => {
      const data = e.data || {};
      if (data.type === 'run-phase' && data.runId && runPhaseCallbacks.has(data.runId)) {
        runPhaseCallbacks.get(data.runId)(data.phase);
        return;
      }
      if (data.runId && jsPendingMap.has(data.runId)) {
        const cb = jsPendingMap.get(data.runId);
        jsPendingMap.delete(data.runId);
        cb(data);
      }
    };
    persistentJsWorker.onerror = (err) => {
      const msg = (err && err.message) || 'JS/TS Worker crashed.';
      jsWorkerWarmStatus = 'error';
      for (const [id, cb] of jsPendingMap.entries()) {
        jsPendingMap.delete(id);
        cb({ ok: false, error: msg });
      }
      resetPersistentJsWorker();
    };
    return persistentJsWorker;
  }

  window.CodeArenaJsWarmup = function () {
    if (typeof Worker === 'undefined') return Promise.resolve(false);
    if (jsWorkerWarmStatus === 'ready') return Promise.resolve(true);
    if (jsWorkerWarmStatus === 'loading') return Promise.resolve(false);
    jsWorkerWarmStatus = 'loading';
    return new Promise((resolve) => {
      const w = getPersistentJsWorker();
      const runId = 'jswarm_' + Date.now();
      const timer = setTimeout(() => {
        jsPendingMap.delete(runId);
        if (jsWorkerWarmStatus === 'loading') jsWorkerWarmStatus = 'idle';
        resolve(false);
      }, CODEARENA_TIMEOUTS.typescript.bootMs);
      jsPendingMap.set(runId, (data) => {
        clearTimeout(timer);
        jsWorkerWarmStatus = data && data.ok ? 'ready' : 'idle';
        resolve(Boolean(data && data.ok));
      });
      w.postMessage({ runId, mode: 'js-warmup', language: 'typescript' });
    });
  };

  // Run untrusted user code strictly inside persistent isolated Web Workers (Acorn / TypeScript / Python / C++)
  // Uses two-phase watchdog timers (Phase 1: compiler/runtime boot, Phase 2: user code execution).
  window.runCodeInIsolatedWorker = function (caseObj, codeStr, timeoutMs = 0, options = {}) {
    return new Promise((resolve) => {
      const lang = options.language || (caseObj ? getCaseActiveLanguage(caseObj) : 'javascript') || 'javascript';
      const mode = options.mode || 'run';
      const vizInput = options.vizInput || null;
      const isSilentTrace = Boolean(options.silent);
      const execLabel =
        lang === 'cpp'
          ? 'Compiling & running C++ (Clang/LLD WASM)...'
          : lang === 'lua'
          ? 'Compiling & running Lua 5.4 (wasmoon WASM)...'
          : lang === 'python'
          ? 'Running Python (CPython 3.12 WASM)...'
          : lang === 'typescript'
          ? 'Typechecking & running TypeScript...'
          : 'Running JavaScript...';

      if (!isSilentTrace && window.CodeArenaIDE && typeof window.CodeArenaIDE.setExecutionBusy === 'function') {
        window.CodeArenaIDE.setExecutionBusy(true, execLabel);
      }
      const origResolve = resolve;
      resolve = (val) => {
        if (!isSilentTrace && window.CodeArenaIDE && typeof window.CodeArenaIDE.setExecutionBusy === 'function') {
          window.CodeArenaIDE.setExecutionBusy(false);
        }
        origResolve(val);
      };

      if (typeof Worker === 'undefined') {
        if (lang === 'python' || lang === 'cpp' || lang === 'lua') {
          const label =
            lang === 'python'
              ? 'Pyodide (CPython 3.12 WASM)'
              : lang === 'lua'
              ? 'Lua 5.4 (wasmoon WASM)'
              : 'Clang/LLD (C++17 WASM)';
          resolve({
            ok: false,
            error: `${label} requires Web Workers, which are unavailable in this environment.`,
            results: (caseObj.tests || []).map((t) => ({
              id: t.id,
              passed: false,
              actualDisplay: `WasmLoadError: Web Workers unavailable`,
              elapsedMs: 0,
              leaks: 0,
              error: true,
            })),
            trace: [],
          });
          return;
        }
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

      // 1. Reusable persistent Web Worker for C++ (LLVM Clang + LLD WASM)
      if (lang === 'cpp') {
        const cppWorker = getPersistentCppWorker();
        const runId = 'cpprun_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        const watchdog = createTwoPhaseWatchdog({
          lang: 'cpp',
          runId,
          execOverrideMs: timeoutMs,
          onBootTimeout: (ms) => {
            cppPendingMap.delete(runId);
            resetPersistentCppWorker();
            resolve(
              buildTimeoutPayload({
                caseObj,
                errorName: 'CompilerTimeoutError',
                message: `C++ Clang/LLD WASM toolchain initialization exceeded ${ms}ms. Check network/CDN and retry.`,
                fnName: 'clang()',
                compiler: 'LLVM Clang + LLD (C++17 WASM)',
                isCompilerTimeout: true,
              })
            );
          },
          onExecTimeout: (ms) => {
            cppPendingMap.delete(runId);
            resetPersistentCppWorker();
            resolve(
              buildTimeoutPayload({
                caseObj,
                errorName: 'StepLimitError',
                message: `C++ (Clang/LLD WASM) execution exceeded ${ms}ms kill switch (possible infinite loop).`,
                fnName: 'clang()',
                compiler: 'LLVM Clang + LLD (C++17 WASM)',
                isCompilerTimeout: false,
              })
            );
          },
        });

        cppPendingMap.set(runId, (data) => {
          watchdog.clear();
          if (data.ok) {
            resolve(data);
          } else {
            const errObj = {
              name: 'CompilerError',
              message: data.error || 'C++ (Clang/LLD) compilation failed',
            };
            resolve({
              ok: false,
              compiler: data.compiler || 'LLVM Clang + LLD (C++17 WASM)',
              error: errObj.message,
              line: data.line || 1,
              column: data.column || 1,
              results: (caseObj.tests || []).map((t) => ({
                id: t.id,
                passed: false,
                actualDisplay: `${errObj.name}: ${errObj.message}`,
                elapsedMs: 0.01,
                timeLimitExceeded: false,
                leaks: 0,
                error: true,
              })),
              trace: [
                {
                  stepIndex: 0,
                  line: data.line || 1,
                  column: data.column || 1,
                  callStack: [{ frameId: 'f_err', fnName: 'clang++()', line: data.line || 1, locals: { error: errObj.message } }],
                  variables: [],
                  heap: [],
                  edges: [],
                  stdout: [],
                  isLeaked: false,
                  error: errObj,
                  aiInsight: errObj.message,
                },
              ],
            });
          }
        });

        cppWorker.postMessage({ runId, mode, caseObj, codeStr, language: 'cpp', vizInput, seed: options.seed });
        return;
      }


      // 1b. Reusable persistent Web Worker for Lua 5.4 (wasmoon WASM — strict local /vendor/)
      if (lang === 'lua') {
        const luaWorker = getPersistentLuaWorker();
        const runId = 'luarun_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        const watchdog = createTwoPhaseWatchdog({
          lang: 'lua',
          runId,
          execOverrideMs: timeoutMs,
          onBootTimeout: (ms) => {
            luaPendingMap.delete(runId);
            resetPersistentLuaWorker();
            resolve(
              buildTimeoutPayload({
                caseObj,
                errorName: 'CompilerTimeoutError',
                message: `Lua 5.4 WASM runtime boot exceeded ${ms}ms. Verify /vendor/wasmoon.js and /vendor/wasmoon.wasm are available.`,
                elapsedMs: ms,
                fnName: 'lua54()',
                compiler: 'Lua 5.4 (wasmoon WASM)',
              })
            );
          },
          onExecTimeout: (ms) => {
            luaPendingMap.delete(runId);
            resetPersistentLuaWorker();
            resolve(
              buildTimeoutPayload({
                caseObj,
                errorName: 'StepLimitError',
                message: `Lua 5.4 execution exceeded ${ms}ms kill switch (possible infinite loop).`,
                elapsedMs: ms,
                fnName: 'lua54()',
                compiler: 'Lua 5.4 (wasmoon WASM)',
              })
            );
          },
        });

        luaPendingMap.set(runId, (data) => {
          watchdog.clear();
          if (data && data.ok === false && (!data.trace || data.trace.length === 0)) {
            const errObj = {
              name: data.errorName || 'CompilerError',
              message: data.error || 'Lua 5.4 compilation failed',
            };
            resolve({
              ok: false,
              error: errObj.message,
              compiler: data.compiler || 'Lua 5.4 (wasmoon WASM)',
              results:
                data.results ||
                (mode === 'trace'
                  ? null
                  : (caseObj.tests || []).map((t) => ({
                      id: t.id,
                      passed: false,
                      actualDisplay: `${errObj.name}: ${errObj.message}`,
                      elapsedMs: 0,
                      leaks: 0,
                      error: true,
                    }))),
              trace: [
                {
                  stepIndex: 0,
                  line: data.line || 1,
                  column: 1,
                  callStack: [{ frameId: 'f_lua_err', fnName: 'lua54()', line: data.line || 1, locals: { error: errObj.message } }],
                  variables: [],
                  heap: [],
                  edges: [],
                  stdout: data.stdout || [],
                  isLeaked: false,
                  leakedAddresses: [],
                  error: errObj,
                },
              ],
            });
            return;
          }
          resolve(data);
        });

        luaWorker.postMessage({ runId, mode, caseObj, codeStr, language: 'lua', vizInput, seed: options.seed });
        return;
      }

      // 2. Reusable persistent Web Worker for Python (Pyodide CPython 3.12 WASM)
      if (lang === 'python') {
        const pyWorker = getPersistentPyodideWorker();
        const runId = 'pyrun_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        const watchdog = createTwoPhaseWatchdog({
          lang: 'python',
          runId,
          execOverrideMs: timeoutMs,
          onBootTimeout: (ms) => {
            pyPendingMap.delete(runId);
            resetPersistentPyodideWorker();
            resolve(
              buildTimeoutPayload({
                caseObj,
                errorName: 'CompilerTimeoutError',
                message: `Python (Pyodide CPython 3.12 WASM) runtime initialization exceeded ${ms}ms. Check network/CDN and retry.`,
                fnName: 'pyodide()',
                compiler: 'CPython 3.12 (Pyodide WASM)',
                isCompilerTimeout: true,
              })
            );
          },
          onExecTimeout: (ms) => {
            pyPendingMap.delete(runId);
            resetPersistentPyodideWorker();
            resolve(
              buildTimeoutPayload({
                caseObj,
                errorName: 'StepLimitError',
                message: `Python (Pyodide) execution exceeded ${ms}ms kill switch (possible infinite loop).`,
                fnName: 'pyodide()',
                compiler: 'CPython 3.12 (Pyodide WASM)',
                isCompilerTimeout: false,
              })
            );
          },
        });

        pyPendingMap.set(runId, (data) => {
          watchdog.clear();
          if (data.ok) {
            resolve(data);
          } else {
            const errObj = {
              name: 'CompilerError',
              message: data.error || 'Python (Pyodide) compilation failed',
            };
            resolve({
              ok: false,
              compiler: 'CPython 3.12 (Pyodide WASM)',
              error: errObj.message,
              line: data.line || 1,
              column: data.column || 1,
              results: (caseObj.tests || []).map((t) => ({
                id: t.id,
                passed: false,
                actualDisplay: `${errObj.name}: ${errObj.message}`,
                elapsedMs: 0.01,
                timeLimitExceeded: false,
                leaks: 0,
                error: true,
              })),
              trace: [
                {
                  stepIndex: 0,
                  line: data.line || 1,
                  column: data.column || 1,
                  callStack: [{ frameId: 'f_err', fnName: 'cpython()', line: data.line || 1, locals: { error: errObj.message } }],
                  variables: [],
                  heap: [],
                  edges: [],
                  stdout: [],
                  isLeaked: false,
                  error: errObj,
                  aiInsight: errObj.message,
                },
              ],
            });
          }
        });

        pyWorker.postMessage({ runId, mode, caseObj, codeStr, language: 'python', vizInput, seed: options.seed });
        return;
      }

      // 3. Reusable persistent Web Worker for JavaScript & TypeScript (eliminates repeated 9MB TS cold-starts)
      const jsWorker = getPersistentJsWorker();
      const runId = 'run_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const compilerLabel = lang === 'typescript' ? 'TypeScript 5.9 + Acorn AST' : 'Acorn ES2022 AST';
      const watchdog = createTwoPhaseWatchdog({
        lang,
        runId,
        execOverrideMs: timeoutMs,
        onBootTimeout: (ms) => {
          jsPendingMap.delete(runId);
          resetPersistentJsWorker();
          resolve(
            buildTimeoutPayload({
              caseObj,
              errorName: 'CompilerTimeoutError',
              message: `${compilerLabel} compiler initialization exceeded ${ms}ms. Please retry.`,
              fnName: 'compiler()',
              compiler: compilerLabel,
              isCompilerTimeout: true,
            })
          );
        },
        onExecTimeout: (ms) => {
          jsPendingMap.delete(runId);
          resetPersistentJsWorker();
          resolve(
            buildTimeoutPayload({
              caseObj,
              errorName: 'StepLimitError',
              message: `Execution exceeded ${ms}ms kill switch (possible infinite loop).`,
              fnName: 'sandbox()',
              compiler: compilerLabel,
              isCompilerTimeout: false,
            })
          );
        },
      });

      jsPendingMap.set(runId, (data) => {
        watchdog.clear();
        if (data.ok) {
          jsWorkerWarmStatus = 'ready';
          resolve(data);
        } else {
          const errObj = {
            name: 'CompilerError',
            message: data.error || 'Compilation failed',
          };
          resolve({
            ok: false,
            compiler: compilerLabel,
            error: errObj.message,
            line: data.line || 1,
            column: data.column || 1,
            results: (caseObj.tests || []).map((t) => ({
              id: t.id,
              passed: false,
              actualDisplay: `${errObj.name}: ${errObj.message}`,
              elapsedMs: 0.01,
              timeLimitExceeded: false,
              leaks: 0,
              error: true,
            })),
            trace: [
              {
                stepIndex: 0,
                line: data.line || 1,
                column: data.column || 1,
                callStack: [{ frameId: 'f_err', fnName: 'compiler()', line: data.line || 1, locals: { error: errObj.message } }],
                variables: [],
                heap: [],
                edges: [],
                stdout: [],
                isLeaked: false,
                error: errObj,
                aiInsight: errObj.message,
              },
            ],
          });
        }
      });

      jsWorker.postMessage({ runId, mode, caseObj, codeStr, language: lang, vizInput, seed: options.seed });
    });
  };

  // Persistent Pyodide (CPython 3.12 WASM) Worker Manager (shared across all pages)
  let persistentPyWorker = null;
  let pyodideRuntimeStatus = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'
  const pyPendingMap = new Map();

  function broadcastPyodideStatus(status, message) {
    pyodideRuntimeStatus = status;
    window.__caPyodideStatus = status;
    document.querySelectorAll('.ca-ide-lang-badge').forEach((badge) => {
      if (badge.textContent && badge.textContent.startsWith('Python')) {
        if (status === 'loading') badge.textContent = 'Python · Loading CPython...';
        else if (status === 'ready') badge.textContent = 'Python · CPython 3.12';
        else if (status === 'error') badge.textContent = 'Python · WASM Error';
        else badge.textContent = 'Python';
      }
    });
    if (status === 'loading' && typeof window.showToast === 'function') {
      window.showToast(message || 'Loading CPython 3.12 WASM (Pyodide)...');
    }
  }

  function resetPersistentPyodideWorker() {
    if (persistentPyWorker) {
      try { persistentPyWorker.terminate(); } catch {}
      persistentPyWorker = null;
    }
    pyodideRuntimeStatus = 'idle';
    window.__caPyodideStatus = 'idle';
  }

  function getPersistentPyodideWorker() {
    if (persistentPyWorker) return persistentPyWorker;
    persistentPyWorker = new Worker('/worker.js');
    persistentPyWorker.onmessage = (e) => {
      const data = e.data || {};
      if (data.type === 'pyodide-status') {
        broadcastPyodideStatus(data.status, data.message);
        return;
      }
      if (data.type === 'run-phase' && data.runId && runPhaseCallbacks.has(data.runId)) {
        runPhaseCallbacks.get(data.runId)(data.phase);
        return;
      }
      if (data.runId && pyPendingMap.has(data.runId)) {
        const cb = pyPendingMap.get(data.runId);
        pyPendingMap.delete(data.runId);
        cb(data);
      }
    };
    persistentPyWorker.onerror = (err) => {
      const msg = (err && err.message) || 'Pyodide Worker crashed.';
      broadcastPyodideStatus('error', msg);
      for (const [id, cb] of pyPendingMap.entries()) {
        pyPendingMap.delete(id);
        cb({ ok: false, error: msg });
      }
      resetPersistentPyodideWorker();
    };
    return persistentPyWorker;
  }

  window.CodeArenaPyodideWarmup = function () {
    if (typeof Worker === 'undefined') return Promise.resolve(false);
    if (pyodideRuntimeStatus === 'ready') return Promise.resolve(true);
    if (pyodideRuntimeStatus === 'loading') return Promise.resolve(false);
    return new Promise((resolve) => {
      const w = getPersistentPyodideWorker();
      const runId = 'pywarm_' + Date.now();
      pyPendingMap.set(runId, (data) => resolve(Boolean(data && data.ok)));
      w.postMessage({ runId, mode: 'pyodide-warmup', language: 'python' });
    });
  };

  window.CodeArenaPyodideLint = function (codeStr) {
    if (typeof Worker === 'undefined' || pyodideRuntimeStatus !== 'ready') {
      return Promise.resolve([]);
    }
    return new Promise((resolve) => {
      const w = getPersistentPyodideWorker();
      const runId = 'pylint_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
      const timer = setTimeout(() => {
        pyPendingMap.delete(runId);
        resolve([]);
      }, 2500);
      pyPendingMap.set(runId, (data) => {
        clearTimeout(timer);
        resolve(Array.isArray(data?.diagnostics) ? data.diagnostics : []);
      });
      w.postMessage({ runId, mode: 'pyodide-lint', language: 'python', codeStr: String(codeStr || '') });
    });
  };

  // Persistent Clang + LLD (C++17 WASM) Worker Manager (shared across all pages)
  let persistentCppWorker = null;
  let cppRuntimeStatus = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'
  const cppPendingMap = new Map();

  function broadcastCppStatus(status, message, progress) {
    cppRuntimeStatus = status;
    window.__caCppStatus = status;
    document.querySelectorAll('.ca-ide-lang-badge').forEach((badge) => {
      if (badge.textContent && badge.textContent.startsWith('C++')) {
        if (status === 'loading') {
          badge.textContent = typeof progress === 'number' ? `C++ · Loading Clang ${progress}%` : 'C++ · Loading Clang...';
        } else if (status === 'ready') {
          badge.textContent = 'C++ · Clang/LLD';
        } else if (status === 'error') {
          badge.textContent = 'C++ · WASM Error';
        } else {
          badge.textContent = 'C++';
        }
      }
    });
    if (status === 'loading' && window.CodeArenaIDE && typeof window.CodeArenaIDE.updateExecutionLabel === 'function') {
      window.CodeArenaIDE.updateExecutionLabel(message || 'Loading Clang + LLD WASM...');
    }
    if (status === 'loading' && progress === 0 && typeof window.showToast === 'function') {
      window.showToast(message || 'Loading Clang + LLD WASM (cached after first download)...');
    }
  }

  function resetPersistentCppWorker() {
    if (persistentCppWorker) {
      try { persistentCppWorker.terminate(); } catch {}
      persistentCppWorker = null;
    }
    cppRuntimeStatus = 'idle';
    window.__caCppStatus = 'idle';
  }

  function getPersistentCppWorker() {
    if (persistentCppWorker) return persistentCppWorker;
    persistentCppWorker = new Worker('/cpp-worker.js');
    persistentCppWorker.onmessage = (e) => {
      const data = e.data || {};
      if (data.type === 'cpp-status') {
        broadcastCppStatus(data.status, data.message, data.progress);
        return;
      }
      if (data.type === 'run-phase' && data.runId && runPhaseCallbacks.has(data.runId)) {
        runPhaseCallbacks.get(data.runId)(data.phase);
        return;
      }
      if (data.runId && cppPendingMap.has(data.runId)) {
        const cb = cppPendingMap.get(data.runId);
        cppPendingMap.delete(data.runId);
        cb(data);
      }
    };
    persistentCppWorker.onerror = (err) => {
      const msg = (err && err.message) || 'Clang/LLD Worker crashed.';
      broadcastCppStatus('error', msg);
      for (const [id, cb] of cppPendingMap.entries()) {
        cppPendingMap.delete(id);
        cb({ ok: false, error: msg });
      }
      resetPersistentCppWorker();
    };
    return persistentCppWorker;
  }

  window.CodeArenaCppWarmup = function () {
    if (typeof Worker === 'undefined') return Promise.resolve(false);
    if (cppRuntimeStatus === 'ready') return Promise.resolve(true);
    if (cppRuntimeStatus === 'loading') return Promise.resolve(false);
    return new Promise((resolve) => {
      const w = getPersistentCppWorker();
      const runId = 'cppwarm_' + Date.now();
      cppPendingMap.set(runId, (data) => resolve(Boolean(data && data.ok)));
      w.postMessage({ runId, mode: 'cpp-warmup', language: 'cpp' });
    });
  };

  window.CodeArenaCppLint = function (codeStr) {
    if (typeof Worker === 'undefined' || cppRuntimeStatus !== 'ready') {
      return Promise.resolve([]);
    }
    return new Promise((resolve) => {
      const w = getPersistentCppWorker();
      const runId = 'cpplint_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
      const timer = setTimeout(() => {
        cppPendingMap.delete(runId);
        resolve([]);
      }, 6000);
      cppPendingMap.set(runId, (data) => {
        clearTimeout(timer);
        resolve(Array.isArray(data?.diagnostics) ? data.diagnostics : []);
      });
      w.postMessage({ runId, mode: 'cpp-lint', language: 'cpp', codeStr: String(codeStr || '') });
    });
  };

  window.CodeArenaCppComplete = function (codeStr, lineNumber, column) {
    if (typeof Worker === 'undefined' || cppRuntimeStatus !== 'ready') {
      return Promise.resolve([]);
    }
    return new Promise((resolve) => {
      const w = getPersistentCppWorker();
      const runId = 'cppcomp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
      const timer = setTimeout(() => {
        cppPendingMap.delete(runId);
        resolve([]);
      }, 4000);
      cppPendingMap.set(runId, (data) => {
        clearTimeout(timer);
        resolve(Array.isArray(data?.items) ? data.items : []);
      });
      w.postMessage({ runId, mode: 'cpp-complete', language: 'cpp', codeStr: String(codeStr || ''), lineNumber, column });
    });
  };


  // Persistent Lua 5.4 (wasmoon WASM) Worker Manager (shared across all pages, strict local /vendor/)
  let persistentLuaWorker = null;
  let luaRuntimeStatus = 'idle';
  const luaPendingMap = new Map();

  function broadcastLuaStatus(status, message, progress) {
    luaRuntimeStatus = status;
    window.__caLuaStatus = status;
    document.querySelectorAll('.ca-ide-lang-badge').forEach((badge) => {
      if (badge.textContent && badge.textContent.startsWith('Lua')) {
        if (status === 'loading') {
          badge.textContent = typeof progress === 'number' ? `Lua · Loading WASM ${progress}%` : 'Lua · Loading WASM...';
        } else if (status === 'ready') {
          badge.textContent = 'Lua 5.4 · WASM';
        } else if (status === 'error') {
          badge.textContent = 'Lua · WASM Error';
        } else {
          badge.textContent = 'Lua';
        }
      }
    });
    if (status === 'loading' && window.CodeArenaIDE && typeof window.CodeArenaIDE.updateExecutionLabel === 'function') {
      window.CodeArenaIDE.updateExecutionLabel(message || 'Loading Lua 5.4 WASM (/vendor/wasmoon)...');
    }
    if (status === 'error' && typeof window.showToast === 'function') {
      window.showToast(message || 'Lua 5.4 WASM failed to load from /vendor/wasmoon.');
    }
  }

  function resetPersistentLuaWorker() {
    if (persistentLuaWorker) {
      try { persistentLuaWorker.terminate(); } catch {}
      persistentLuaWorker = null;
    }
    luaRuntimeStatus = 'idle';
    window.__caLuaStatus = 'idle';
  }

  function getPersistentLuaWorker() {
    if (persistentLuaWorker) return persistentLuaWorker;
    persistentLuaWorker = new Worker('/lua-worker.js');
    persistentLuaWorker.onmessage = (e) => {
      const data = e.data || {};
      if (data.type === 'lua-status') {
        broadcastLuaStatus(data.status, data.message, data.progress);
        return;
      }
      if (data.type === 'run-phase' && data.runId && runPhaseCallbacks.has(data.runId)) {
        runPhaseCallbacks.get(data.runId)(data.phase);
        return;
      }
      if (data.runId && luaPendingMap.has(data.runId)) {
        const cb = luaPendingMap.get(data.runId);
        luaPendingMap.delete(data.runId);
        cb(data);
      }
    };
    persistentLuaWorker.onerror = (err) => {
      const msg = (err && err.message) || 'Lua 5.4 WASM Worker crashed.';
      broadcastLuaStatus('error', msg);
      for (const [id, cb] of luaPendingMap.entries()) {
        luaPendingMap.delete(id);
        cb({ ok: false, errorName: 'CompilerError', error: msg });
      }
      resetPersistentLuaWorker();
    };
    return persistentLuaWorker;
  }

  window.CodeArenaLuaWarmup = function () {
    if (typeof Worker === 'undefined') return Promise.resolve(false);
    if (luaRuntimeStatus === 'ready') return Promise.resolve(true);
    if (luaRuntimeStatus === 'loading') return Promise.resolve(false);
    return new Promise((resolve) => {
      const w = getPersistentLuaWorker();
      const runId = 'luawarm_' + Date.now();
      luaPendingMap.set(runId, (data) => resolve(Boolean(data && data.ok)));
      w.postMessage({ runId, mode: 'lua-warmup', language: 'lua' });
    });
  };

  window.CodeArenaLuaLint = function (codeStr) {
    if (typeof Worker === 'undefined' || luaRuntimeStatus !== 'ready') {
      return Promise.resolve([]);
    }
    return new Promise((resolve) => {
      const w = getPersistentLuaWorker();
      const runId = 'lualint_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
      const timer = setTimeout(() => {
        luaPendingMap.delete(runId);
        resolve([]);
      }, 4000);
      luaPendingMap.set(runId, (data) => {
        clearTimeout(timer);
        resolve(Array.isArray(data?.diagnostics) ? data.diagnostics : []);
      });
      w.postMessage({ runId, mode: 'lua-lint', language: 'lua', codeStr: String(codeStr || '') });
    });
  };

  window.validateTestSuiteInWorker = function (payload, timeoutMs = CODEARENA_TIMEOUTS.studioValidateMs) {
    return new Promise((resolve) => {
      if (typeof Worker === 'undefined') {
        resolve({ ok: false, error: 'Web Worker unavailable in this environment.' });
        return;
      }
      const effectiveMs = Math.max(CODEARENA_TIMEOUTS.studioValidateMs, Number(timeoutMs) || 0);
      const worker = getPersistentJsWorker();
      const runId = 'val_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const timer = setTimeout(() => {
        jsPendingMap.delete(runId);
        resetPersistentJsWorker();
        resolve({ ok: false, error: `Validation timed out after ${effectiveMs}ms (possible infinite loop in test generator or solution).` });
      }, effectiveMs);

      jsPendingMap.set(runId, async (data) => {
        clearTimeout(timer);
        if (payload && payload.language === 'lua' && data && data.ok && Array.isArray(data.tests) && payload.luaSolutionCode) {
          try {
            const luaEval = await window.runCodeInIsolatedWorker(
              {
                id: 'studio_lua_validate',
                fnSignature: payload.luaFnSignature || payload.fnSignature || '',
                fnSignatureByLang: { lua: payload.luaFnSignature || payload.fnSignature || '' },
                tests: data.tests,
              },
              payload.luaSolutionCode,
              CODEARENA_TIMEOUTS.lua.execMs,
              { mode: 'run', language: 'lua', silent: true }
            );
            const luaResults = Array.isArray(luaEval?.results) ? luaEval.results : [];
            const luaFailed = luaResults.find((r) => !r.passed);
            if (!luaEval || luaEval.ok === false || luaFailed) {
              resolve({
                ...data,
                ok: false,
                error: luaEval?.error || (luaFailed ? `Lua reference solution failed on "${luaFailed.name}": got ${luaFailed.actualDisplay}, expected ${luaFailed.expectedDisplay}` : 'Lua reference solution validation failed.'),
                luaResults,
              });
              return;
            }
            resolve({ ...data, luaResults });
            return;
          } catch (err) {
            resolve({ ...data, ok: false, error: (err && err.message) || 'Lua validation error.' });
            return;
          }
        }
        resolve(data);
      });

      worker.postMessage({
        runId,
        mode: 'validateTestSuite',
        testGeneratorCode: payload.testGeneratorCode || '',
        fnSignature: payload.fnSignature || '',
        suiteTimeLimits: payload.suiteTimeLimits || { basic: 50, complex: 150, random: 100 },
        solutionCode: payload.solutionCode || '',
        language: payload.language === 'lua' ? 'javascript' : (payload.language || 'javascript'),
        seed: payload.seed || 'codearena-studio-seed',
      });
    });
  };

  async function refreshArenaWorkerTrace(mode = 'run') {
    const c = getActiveCase();
    if (!c) return null;
    const lang = state.arenaMode === 'party' ? db.party.language || 'javascript' : getCaseActiveLanguage(c);
    const vizCfg = getActiveVizInputConfig(c);

    // Build evaluation case:
    // Priority 1: Codewars-style testGeneratorCode (executed inside Worker with a fresh seed per run)
    // Priority 2: Legacy schema-driven randomTestConfig fallback
    let evalCase = c;
    const hasGeneratorCode = typeof c.testGeneratorCode === 'string' && c.testGeneratorCode.trim().length > 0;
    const runSeed = hasGeneratorCode && mode === 'run'
      ? `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      : undefined;

    // For C++ (Clang/LLD WASM), pre-compile dynamic testGeneratorCode using CodeArenaTestKit
    // so C++ executes the exact same Basic / Complex / Random test suite as JS/TS/Python.
    if ((lang === 'cpp' || lang === 'lua') && hasGeneratorCode && mode === 'run' && window.CodeArenaTestKit) {
      try {
        const refSig =
          (c.fnSignatureByLang && (c.fnSignatureByLang.typescript || c.fnSignatureByLang.javascript)) ||
          c.fnSignature ||
          '';
        const genOut = window.CodeArenaTestKit.executeTestGenerator(c.testGeneratorCode, {
          fnSignature: refSig,
          suiteTimeLimits: c.suiteTimeLimits,
          seed: runSeed,
        });
        const compiled = Array.isArray(genOut?.tests) ? genOut.tests : [];
        if (compiled.length > 0) {
          const needsExp = compiled.some((t) => t.computeExpected || t.expected === undefined);
          const refJs =
            (c.solutionCodeByLang && (c.solutionCodeByLang.javascript || c.solutionCodeByLang.typescript)) ||
            '';
          if (needsExp && refJs) {
            const refOut = await window.runCodeInIsolatedWorker(
              { ...c, tests: compiled, testGeneratorCode: '' },
              refJs,
              CODEARENA_TIMEOUTS.typescript.execMs,
              { mode: 'run', language: c.solutionCodeByLang?.javascript ? 'javascript' : 'typescript', silent: true }
            );
            if (refOut && Array.isArray(refOut.results)) {
              const byId = new Map(refOut.results.map((r) => [r.id, r]));
              for (const t of compiled) {
                if (t.computeExpected || t.expected === undefined) {
                  const rr = byId.get(t.id);
                  if (rr && rr.actual !== undefined) {
                    t.expected = rr.actual;
                    t.expectedDisplay = JSON.stringify(rr.actual);
                    t.computeExpected = false;
                  }
                }
              }
            }
          }
          evalCase = { ...c, tests: compiled };
        }
      } catch (genErr) {
        console.warn('[CodeArena C++ TestKit]', genErr?.message || genErr);
      }
    }

    if (
      !hasGeneratorCode &&
      mode === 'run' &&
      c.randomTestConfig &&
      c.randomTestConfig.enabled &&
      window.CodeArenaRandomTests &&
      Array.isArray(c.randomTestConfig.args) &&
      c.randomTestConfig.args.length > 0
    ) {
      const generated = window.CodeArenaRandomTests.generateRandomTestCases(c.randomTestConfig);
      if (generated.length > 0 && c.solutionCode) {
        const refOut = await window.runCodeInIsolatedWorker(
          { ...c, tests: generated },
          c.solutionCode,
          3000,
          { mode: 'run', language: lang }
        );
        if (refOut && Array.isArray(refOut.results)) {
          const byId = new Map(refOut.results.map((r) => [r.id, r]));
          for (const gt of generated) {
            const rr = byId.get(gt.id);
            if (rr && rr.actual !== undefined) {
              try {
                gt.expected = typeof rr.actual === 'string' ? JSON.parse(rr.actual) : rr.actual;
              } catch {
                gt.expected = rr.actual;
              }
              gt.expectedDisplay = JSON.stringify(gt.expected);
            }
          }
        }
        const fixedTests = (c.tests || []).filter((t) => t.suite !== 'Random');
        evalCase = { ...c, tests: [...fixedTests, ...generated] };
      }
    }

    const workerOut = await window.runCodeInIsolatedWorker(evalCase, c.draftCode, getTimeoutCfg(lang).execMs, {
      mode,
      language: lang,
      vizInput: vizCfg,
      seed: runSeed,
    });
    state.arenaCompilerError = workerOut && !workerOut.ok ? (workerOut.error || 'Compilation failed.') : null;
    if (workerOut.compiler) state.arenaCompilerLabel = workerOut.compiler;
    if (workerOut.runtimeShapes) state.arenaRuntimeShapes = workerOut.runtimeShapes;
    if (Array.isArray(workerOut.generatedTests) && workerOut.generatedTests.length > 0) {
      c.tests = workerOut.generatedTests;
    }
    if (Array.isArray(workerOut.results)) {
      const activeTestList = Array.isArray(workerOut.generatedTests) && workerOut.generatedTests.length > 0
        ? workerOut.generatedTests
        : (evalCase.tests || []);
      const limitMap = new Map(activeTestList.map((t) => [t.id, t.timeLimitMs]));
      const skipPerTestTle = Boolean(workerOut.compilerTimeout || workerOut.executionTimeout || !workerOut.ok);
      state.arenaTestResults = workerOut.results.map((r) => {
        const baseLimit = limitMap.get(r.id) || r.timeLimitMs || 50;
        const effectiveLimit = getEffectiveTestLimitMs(baseLimit, lang);
        if (!skipPerTestTle && (r.timeLimitExceeded || (r.elapsedMs > effectiveLimit))) {
          return {
            ...r,
            passed: false,
            timeLimitExceeded: true,
            timeLimitMs: effectiveLimit,
            error: `TIME_LIMIT_EXCEEDED (${r.elapsedMs}ms > ${effectiveLimit}ms)`,
          };
        }
        return {
          ...r,
          timeLimitMs: effectiveLimit,
          timeLimitExceeded: skipPerTestTle ? false : Boolean(r.timeLimitExceeded),
        };
      });
      state.arenaLastRunPassed = state.arenaTestResults.every((r) => r.passed);
    }
    if (Array.isArray(workerOut.trace) && workerOut.trace.length > 0) {
      state.arenaTrace = workerOut.trace;
      state.arenaTotalSteps = Number(workerOut.totalStepsExecuted || workerOut.trace.length);
      state.arenaTraceTruncated = Boolean(workerOut.traceTruncated);
      const errIdx = workerOut.trace.findIndex((s) => s.error || s.isLeaked);
      state.arenaStep = errIdx >= 0 ? errIdx : workerOut.trace.length - 1;
    }
    renderApp();
    return workerOut;
  }

  // Apply compact SSE / REST delta to db.party without re-downloading 100 messages or history
  function applyPartyMemberReadyDelta(memberId, ready) {
    if (!db.party) return;
    for (const list of [db.party.alpha || [], db.party.bravo || []]) {
      const m = list.find((x) => x.id === memberId);
      if (m) {
        m.ready = Boolean(ready);
        return;
      }
    }
  }

  function applyPartyMemberTeamDelta(memberId, targetTeam, fallbackMember) {
    if (!db.party) return;
    db.party.alpha = db.party.alpha || [];
    db.party.bravo = db.party.bravo || [];
    let moved = null;
    for (const key of ['alpha', 'bravo']) {
      const idx = db.party[key].findIndex((x) => x.id === memberId);
      if (idx >= 0) {
        moved = db.party[key].splice(idx, 1)[0];
        break;
      }
    }
    if (!moved && fallbackMember) {
      moved = { ...fallbackMember, isYou: fallbackMember.handle === db.session?.user?.handle };
    }
    if (moved) {
      moved.team = targetTeam;
      if (targetTeam === 'ALPHA') db.party.alpha.push(moved);
      else db.party.bravo.push(moved);
    }
  }

  function expandCompactChatMsg(raw) {
    if (!raw || !raw.id) return null;
    if (raw.senderHandle) return raw;
    const dt = new Date(raw.ts || Date.now());
    return {
      id: raw.id,
      senderHandle: raw.h,
      senderTeam: raw.t || 'ALPHA',
      content: raw.c || '',
      createdAt: dt.toISOString(),
      timeLabel: dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  }

  // Connect real-time SSE stream on Party Lobby page (Delta-Only Events + skipInit=1)
  function connectPartyStream(code, opts = {}) {
    if (!code) return;
    if (partyEventSource) {
      partyEventSource.close();
      partyEventSource = null;
    }
    try {
      const es = API.openPartyStream(code, { skipInit: Boolean(opts.skipInit) });

      es.addEventListener('ROOM_STATE_SYNC', (ev) => {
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
      });

      es.addEventListener('PLAYER_JOINED', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (!data || !data.member) return;
          const m = { ...data.member, isYou: data.member.handle === db.session?.user?.handle };
          if (data.hostId) db.party.hostId = data.hostId;
          db.party.alpha = (db.party.alpha || []).filter((x) => x.id !== m.id);
          db.party.bravo = (db.party.bravo || []).filter((x) => x.id !== m.id);
          if (m.team === 'ALPHA') db.party.alpha.push(m);
          else db.party.bravo.push(m);
          renderApp();
        } catch {}
      });

      es.addEventListener('PLAYER_LEFT', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (!data) return;
          db.party.alpha = (db.party.alpha || []).filter((x) => x.id !== data.id && x.handle !== data.handle);
          db.party.bravo = (db.party.bravo || []).filter((x) => x.id !== data.id && x.handle !== data.handle);
          if (data.newHostId) db.party.hostId = data.newHostId;
          if (data.newHostMemberId) {
            for (const list of [db.party.alpha, db.party.bravo]) {
              const nh = list.find((x) => x.id === data.newHostMemberId);
              if (nh) nh.role = 'Host';
            }
          }
          renderApp();
        } catch {}
      });

      es.addEventListener('TEAM_UPDATED', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data && data.id && data.team) {
            applyPartyMemberTeamDelta(data.id, data.team, data.member);
            renderApp();
          }
        } catch {}
      });

      es.addEventListener('READY_UPDATED', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data && data.id !== undefined) {
            applyPartyMemberReadyDelta(data.id, data.ready);
            renderApp();
          }
        } catch {}
      });

      es.addEventListener('SETTINGS_UPDATED', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data) {
            Object.assign(db.party, data);
            renderApp();
          }
        } catch {}
      });

      es.addEventListener('CHAT_MESSAGE', (ev) => {
        try {
          const msg = expandCompactChatMsg(JSON.parse(ev.data));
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
              code: data.code || db.party.code,
              lang: data.language || 'javascript',
            });
            goTo(`/arena?${qs.toString()}`);
          }
        } catch {}
      });

      es.addEventListener('MATCH_FINISHED', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data && data.code) {
            goTo(`/party-results?code=${encodeURIComponent(data.code)}`);
          }
        } catch {}
      });

      partyEventSource = es;
    } catch {}
  }

  // Hydrate session + activeParty + unread notification badge from BFF session bundle (ZERO extra calls)
  function applySessionBundle(bundle) {
    if (bundle && bundle.signedIn && bundle.user) {
      const { user, stats, settings, activeParty, unreadNotifications } = bundle;
      db.activeParty = activeParty || null;
      state.unreadNotificationsCount = Number(unreadNotifications || 0);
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
          casesSolved: stats?.casesSolved ?? 0,
          casesCreated: stats?.casesCreated ?? 0,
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
      return true;
    }
    db.activeParty = null;
    state.unreadNotificationsCount = 0;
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
        casesSolved: 0,
        casesCreated: 0,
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

  // Fallback session loader for single-resource pages
  async function loadSessionFromApi() {
    try {
      const data = await API.getMe();
      return applySessionBundle({ signedIn: true, ...data });
    } catch {
      return applySessionBundle(null);
    }
  }

  // Lazy-load notifications ONLY when user opens the notification drawer + single-endpoint refresh
  let notificationsLoadedOnce = false;
  let notificationsRefreshing = false;

  function formatNotificationRow(n) {
    return {
      ...n,
      time: n.createdAt
        ? new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : 'Just now',
    };
  }

  const origRenderDrawer = window.renderDrawer;
  window.renderDrawer = function () {
    if (state.drawerOpen && db.session?.signedIn && !notificationsLoadedOnce && !notificationsRefreshing) {
      notificationsLoadedOnce = true;
      window.refreshNotificationsDrawer({ silentToast: true });
    }
    if (typeof origRenderDrawer === 'function') origRenderDrawer();
  };

  window.refreshNotificationsDrawer = async function (opts = {}) {
    if (!db.session?.signedIn || notificationsRefreshing) return;
    notificationsRefreshing = true;
    state.drawerRefreshing = true;
    if (typeof origRenderDrawer === 'function') origRenderDrawer();
    state.drawerError = null;
    try {
      const res = await API.refreshNotifications();
      if (Array.isArray(res.notifications)) {
        db.notifications = res.notifications.map(formatNotificationRow);
      }
      state.unreadNotificationsCount =
        typeof res.unreadCount === 'number'
          ? res.unreadCount
          : db.notifications.filter((n) => n.unread).length;
      notificationsLoadedOnce = true;
    } catch (err) {
      notificationsLoadedOnce = false;
      state.drawerError = 'Sorry, we could not load notifications right now.';
      if (!opts.silentToast) {
        showToast('Could not reload notifications. Please try again.');
      }
    } finally {
      notificationsRefreshing = false;
      state.drawerRefreshing = false;
      if (typeof origRenderDrawer === 'function') origRenderDrawer();
      renderApp();
    }
  };

  window.markNotificationReadAndOpen = async function (notifId, targetCaseId, targetPage) {
    const item = (db.notifications || []).find((n) => n.id === notifId);
    if (item && item.unread) {
      item.unread = false;
      state.unreadNotificationsCount = Math.max(0, (state.unreadNotificationsCount || 1) - 1);
      await API.markNotificationRead(notifId).catch(() => {});
    }
    state.drawerOpen = false;
    if (typeof origRenderDrawer === 'function') origRenderDrawer();
    if (targetCaseId) openCaseOverview(targetCaseId);
    else navigate(targetPage || 'cases');
  };

  window.respondToCaseInvite = async function (inviteId, action, opts = {}) {
    if (!inviteId || !db.session?.signedIn) return;
    try {
      const res = await API.respondCaseInvite(inviteId, action);
      db.notifications = (db.notifications || []).map((n) =>
        n.inviteId === inviteId ? { ...n, unread: false, inviteStatus: res.status } : n
      );
      if (typeof res.unreadCount === 'number') {
        state.unreadNotificationsCount = res.unreadCount;
      }
      if (CURRENT_PAGE === 'cases' && state.casesTabKey === 'invited') {
        if (action === 'DECLINE') {
          db.cases = db.cases.filter((c) => c.invite?.id !== inviteId);
          caLazy.stores.cases.items = db.cases;
          caLazy.stores.cases.total = Math.max(0, (caLazy.stores.cases.total || 1) - 1);
          if (state.casesTabCounts) {
            state.casesTabCounts.invited = Math.max(0, (state.casesTabCounts.invited || 1) - 1);
          }
        } else {
          db.cases = db.cases.map((c) =>
            c.invite?.id === inviteId ? { ...c, invite: { ...c.invite, status: 'ACCEPTED' } } : c
          );
          caLazy.stores.cases.items = db.cases;
        }
      }
      if (state.privateCaseGate && state.privateCaseGate.pendingInvite?.id === inviteId) {
        if (action === 'ACCEPT' && res.caseId) {
          state.privateCaseGate = null;
          showToast('Private invite accepted! Unlocking case...');
          if (CURRENT_PAGE === 'arena') {
            goTo(`/arena?case=${encodeURIComponent(res.caseId)}`);
          } else {
            goTo(`/case-overview?id=${encodeURIComponent(res.caseId)}`);
          }
          return;
        } else {
          showToast('Invite declined.');
          goTo('/cases?tab=invited');
          return;
        }
      }
      showToast(action === 'ACCEPT' ? 'Private invite accepted ✓' : 'Invite declined');
      if (typeof origRenderDrawer === 'function') origRenderDrawer();
      renderApp();
      if (opts.openOnAccept && action === 'ACCEPT' && res.caseId) {
        state.drawerOpen = false;
        if (typeof origRenderDrawer === 'function') origRenderDrawer();
        openCaseOverview(res.caseId);
      }
    } catch (err) {
      showToast(err?.message || 'Could not update invite status.');
    }
  };

  // ==========================================================================
  // Reusable Scroll-Triggered Lazy Loading Manager (IntersectionObserver)
  // ==========================================================================
  const lazyObservers = new Map();
  const debounceTimers = new Map();

  function createLazyStore(limit = 20) {
    return { items: [], total: 0, hasMore: false, nextOffset: 0, loading: false, loaded: false, limit };
  }

  const caLazy = {
    stores: {
      cases: createLazyStore(20),
      lessons: createLazyStore(20),
      partyHistory: createLazyStore(10),
      partyCaseSelector: createLazyStore(20),
      statsSolvedModal: createLazyStore(20),
      statsPartyModal: createLazyStore(20),
      studioCases: createLazyStore(20),
      studioLessons: createLazyStore(20),
    },

    seed(key, pageObj) {
      const st = this.stores[key];
      if (!st || !pageObj) return;
      st.items = Array.isArray(pageObj.items) ? pageObj.items.slice() : [];
      st.total = Number(pageObj.total ?? st.items.length);
      st.hasMore = Boolean(pageObj.hasMore);
      st.nextOffset = Number(pageObj.nextOffset ?? st.items.length);
      st.loading = false;
      st.loaded = true;
    },

    _casesAbortCtrl: null,
    _casesReqSeq: 0,

    async fetchPage(key, { reset = false } = {}) {
      const st = this.stores[key];
      if (!st) return;
      if (key !== 'cases' && st.loading) return;
      if (!reset && st.loaded && !st.hasMore) return;

      let reqSeq = 0;
      let signal;
      if (key === 'cases') {
        if (this._casesAbortCtrl) {
          try { this._casesAbortCtrl.abort(); } catch {}
        }
        this._casesAbortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        signal = this._casesAbortCtrl ? this._casesAbortCtrl.signal : undefined;
        reqSeq = ++this._casesReqSeq;
      }

      st.loading = true;
      const offset = reset ? 0 : st.nextOffset;
      if (reset) {
        st.nextOffset = 0;
        st.hasMore = false;
      }
      if (key.includes('Modal') || key === 'partyCaseSelector') renderModal();
      else renderApp();

      try {
        let res;
        if (key === 'cases') {
          res = await API.listCasesPage(
            {
              tab: state.casesTabKey || 'all',
              limit: st.limit,
              offset,
              q: state.casesSearch || '',
              difficulty: state.casesDifficulty || 'All',
              status: state.casesStatus || 'All',
              language: state.casesLanguage || 'All',
              sort: state.casesSort && state.casesSort !== 'Recommended' ? state.casesSort : '',
            },
            { signal, noCache: true }
          );
          if (reqSeq !== this._casesReqSeq) return;
          state.casesLoadError = null;
          state.pageLoadError = null;
          if (res?.tabCounts) state.casesTabCounts = res.tabCounts;
          state.casesAuthRequired = Boolean(res?.authRequired);
        } else if (key === 'lessons') {
          res = await API.listLessonsPage({
            limit: st.limit,
            offset,
            search: state.lessonsSearch || '',
            difficulty: state.lessonsDifficulty || 'All',
          });
        } else if (key === 'partyHistory') {
          res = await API.listPartyHistory({ limit: st.limit, offset });
        } else if (key === 'partyCaseSelector') {
          res = await API.listCasesPage({
            tab: 'all',
            visibility: 'PUBLIC',
            limit: st.limit,
            offset,
            q: state.partyCaseModalSearch || '',
            difficulty: state.partyCaseModalDiff || 'All',
            sort: state.partyCaseModalSort || 'Newest',
          });
        } else if (key === 'statsSolvedModal') {
          res = await API.listSolvedCases({ limit: st.limit, offset });
        } else if (key === 'statsPartyModal') {
          res = await API.listPartyHistory({ limit: st.limit, offset });
        } else if (key === 'studioCases') {
          res = await API.listCasesPage({
            limit: st.limit,
            offset,
            mine: 1,
            search: state.studioSearch || '',
            visibility: state.studioCaseVisFilter || 'All',
            difficulty: state.studioCaseDiffFilter || 'All',
            sort: state.studioCaseSort || 'Newest',
          });
        } else if (key === 'studioLessons') {
          res = await API.listLessonsPage({
            limit: st.limit,
            offset,
            mine: 1,
            search: state.studioLessonSearch || '',
            difficulty: state.studioLessonDiffFilter || 'All',
          });
        }

        const newItems = Array.isArray(res?.items) ? res.items : [];
        if (reset) {
          st.items = newItems;
        } else {
          const seen = new Set(st.items.map((x) => x.id));
          for (const item of newItems) {
            if (!seen.has(item.id)) {
              st.items.push(item);
              seen.add(item.id);
            }
          }
        }
        st.total = Number(res?.total ?? st.items.length);
        st.hasMore = Boolean(res?.hasMore);
        st.nextOffset = Number(res?.nextOffset ?? st.items.length);
        st.loaded = true;

        if (key === 'cases' || key === 'studioCases') db.cases = st.items;
        if (key === 'lessons' || key === 'studioLessons') db.lessons = st.items;
        if (key === 'partyHistory') db.party.history = st.items;
        if (key === 'partyCaseSelector') {
          for (const item of newItems) {
            if (!db.cases.some((c) => c.id === item.id)) db.cases.push(item);
          }
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        console.warn(`[caLazy:${key}]`, err?.message || err);
        if (key === 'cases') {
          if (reset) {
            st.items = [];
            st.total = 0;
            st.hasMore = false;
            db.cases = [];
          }
          state.casesLoadError = 'Sorry, we could not load cases right now. Please try again.';
        } else if (key === 'lessons' && reset) {
          st.items = [];
          st.total = 0;
          st.hasMore = false;
          db.lessons = [];
          state.pageLoadError = { message: 'Sorry, we could not load lessons right now. Please try again.' };
        }
      } finally {
        if (key === 'cases' && reqSeq !== this._casesReqSeq) return;
        st.loading = false;
        if (key.includes('Modal') || key === 'partyCaseSelector') renderModal();
        else renderApp();
      }
    },

    debouncedReload(key, delayMs = 300) {
      if (debounceTimers.has(key)) clearTimeout(debounceTimers.get(key));
      debounceTimers.set(
        key,
        setTimeout(() => {
          debounceTimers.delete(key);
          this.fetchPage(key, { reset: true });
        }, delayMs)
      );
    },

    observeSentinels() {
      if (typeof IntersectionObserver === 'undefined') return;
      for (const obs of lazyObservers.values()) obs.disconnect();
      lazyObservers.clear();

      document.querySelectorAll('[data-ca-sentinel]').forEach((el) => {
        const key = el.getAttribute('data-ca-sentinel');
        const st = this.stores[key];
        if (!st || !st.hasMore || st.loading) return;
        const rootEl = document.querySelector(`[data-ca-scroll-root="${key}"]`) || null;
        const obs = new IntersectionObserver(
          (entries) => {
            if (entries.some((e) => e.isIntersecting)) {
              obs.disconnect();
              this.fetchPage(key, { reset: false });
            }
          },
          { root: rootEl, rootMargin: '250px' }
        );
        obs.observe(el);
        lazyObservers.set(key, obs);
      });
    },
  };
  window.caLazy = caLazy;

  const _origRenderAppForLazy = window.renderApp;
  window.renderApp = function () {
    if (typeof _origRenderAppForLazy === 'function') _origRenderAppForLazy();
    setTimeout(() => caLazy.observeSentinels(), 0);
  };
  const _origRenderModalForLazy = window.renderModal;
  window.renderModal = function () {
    if (typeof _origRenderModalForLazy === 'function') _origRenderModalForLazy();
    setTimeout(() => caLazy.observeSentinels(), 0);
  };

  // Deferred Case Selector Popup trigger (ZERO cases loaded until user opens popup!)
  const _origOpenPartyCaseModal = window.openPartyCaseModal;
  window.openPartyCaseModal = function () {
    if (typeof _origOpenPartyCaseModal === 'function') _origOpenPartyCaseModal();
    if (!caLazy.stores.partyCaseSelector.loaded && !caLazy.stores.partyCaseSelector.loading) {
      caLazy.fetchPage('partyCaseSelector', { reset: true });
    }
  };

  // Profile Stats Centered Modals ("See More" Recent Solved Cases & Recent Party Battles)
  window.openStatsSolvedModal = function () {
    state.statsModal = 'solved';
    renderModal();
    if (!caLazy.stores.statsSolvedModal.loaded && !caLazy.stores.statsSolvedModal.loading) {
      caLazy.fetchPage('statsSolvedModal', { reset: true });
    }
  };
  window.openStatsPartyModal = function () {
    state.statsModal = 'party';
    renderModal();
    if (!caLazy.stores.statsPartyModal.loaded && !caLazy.stores.statsPartyModal.loading) {
      caLazy.fetchPage('statsPartyModal', { reset: true });
    }
  };
  window.closeStatsModal = function () {
    state.statsModal = null;
    renderModal();
  };

  // ==========================================================================
  // Per-Page 1-Call BFF Data Bootloader
  // ==========================================================================
  window.retryCurrentPageLoad = function () {
    state.pageLoadError = null;
    state.casesLoadError = null;
    loadPageDataDirectly();
  };

  async function loadPageDataDirectly() {
    state.page = CURRENT_PAGE;
    state.pageLoadError = null;
    state.casesLoadError = null;
    // Never show local mockup records when live API data has not loaded or errors out
    db.cases = [];
    db.lessons = [];
    db.notifications = [];
    db.invites = [];
    state.recommendedCase = null;

    try {
      if (CURRENT_PAGE === 'landing') {
        const res = await API.getPageLanding();
        applySessionBundle(res.session);
        if (Array.isArray(res.cases)) db.cases = res.cases;
        if (Array.isArray(res.lessons)) db.lessons = res.lessons;
        if (res.counts) state.catalogCounts = res.counts;

      } else if (CURRENT_PAGE === 'cases') {
        const validTabs = {
          all: 'All Public Cases',
          'crime-scene': 'Crime Scene Specials',
          'in-progress': 'In Progress',
          invited: 'Invited to Me',
          created: 'My Created',
        };
        const rawTab = (URL_PARAMS.get('tab') || 'all').toLowerCase();
        const activeTabKey = validTabs[rawTab] ? rawTab : 'all';
        state.casesTabKey = activeTabKey;
        state.casesTab = validTabs[activeTabKey];
        const urlLang = (URL_PARAMS.get('language') || '').toLowerCase();
        if (['javascript', 'typescript', 'python', 'cpp', 'lua'].includes(urlLang)) {
          state.casesLanguage = urlLang;
        }
        const urlQ = URL_PARAMS.get('q') || '';
        if (urlQ) state.casesSearch = urlQ;

        const res = await API.listCasesPage(
          {
            tab: activeTabKey,
            include: 'bootstrap',
            limit: 20,
            offset: 0,
            q: state.casesSearch || '',
            difficulty: state.casesDifficulty || 'All',
            status: state.casesStatus || 'All',
            language: state.casesLanguage || 'All',
          },
          { noCache: true }
        );
        if (res.session) applySessionBundle(res.session);
        state.casesTabCounts = res.tabCounts || {
          all: 0,
          'crime-scene': 0,
          'in-progress': 0,
          invited: 0,
          created: 0,
        };
        state.casesAuthRequired = Boolean(res.authRequired);
        if (res.recommendedCase) state.recommendedCase = res.recommendedCase;
        caLazy.seed('cases', res);
        db.cases = caLazy.stores.cases.items;

      } else if (CURRENT_PAGE === 'lessons-list') {
        const res = await API.getPageLessons({ limit: 20, offset: 0 });
        applySessionBundle(res.session);
        caLazy.seed('lessons', res);
        db.lessons = caLazy.stores.lessons.items;

      } else if (CURRENT_PAGE === 'stats') {
        try {
          const res = await API.getPageStats();
          applySessionBundle(res.session);
          if (res.heatmap) db.heatmap = res.heatmap;
          if (res.caseStats) state.statsCaseBreakdown = res.caseStats;
          state.statsSolvedPreview = res.solvedCases || { items: [], total: 0, hasMore: false };
          state.statsPartyPreview = res.partyHistory || { items: [], total: 0, hasMore: false };
          db.party.history = state.statsPartyPreview.items || [];
        } catch (err) {
          if (err && err.status === 401) {
            goTo('/login');
            return;
          }
          throw err;
        }

      } else if (CURRENT_PAGE === 'studio') {
        try {
          const res = await API.getPageStudio();
          applySessionBundle(res.session);
          state.studioOverviewCases = res.cases?.items || [];
          state.studioOverviewCasesTotal = res.cases?.total ?? state.studioOverviewCases.length;
          state.studioOverviewLessons = res.lessons?.items || [];
          state.studioOverviewLessonsTotal = res.lessons?.total ?? state.studioOverviewLessons.length;
          caLazy.seed('studioCases', res.cases);
          caLazy.seed('studioLessons', res.lessons);
          db.cases = caLazy.stores.studioCases.items;
          db.lessons = caLazy.stores.studioLessons.items;
          db.invites = Array.isArray(res.invites) ? res.invites : [];
          const sub = URL_PARAMS.get('sub');
          if (sub) state.studioSubPage = sub;
          const invCaseId = URL_PARAMS.get('caseId');
          if (sub === 'invites') {
            const firstPrivate =
              (invCaseId && db.cases.find((c) => c.id === invCaseId)) ||
              db.cases.find((c) => c.visibility === 'PRIVATE') ||
              db.cases[0];
            if (firstPrivate) {
              await window.openManageInvitesForCase(firstPrivate.id, { skipNav: true });
            }
          }
        } catch (err) {
          if (err && err.status === 401) {
            goTo('/login');
            return;
          }
          throw err;
        }

      } else if (CURRENT_PAGE === 'party-hub') {
        const joinParam = URL_PARAMS.get('join');
        if (joinParam) {
          const isSignedIn = await loadSessionFromApi();
          if (!isSignedIn) {
            goTo('/login');
            return;
          }
          const cleanCode = joinParam.trim().toUpperCase();
          try {
            const { party } = await API.joinParty(cleanCode);
            if (party && party.code) {
              goTo(`/party-lobby?code=${encodeURIComponent(party.code)}`);
              return;
            }
          } catch (err) {
            if (err && err.payload && err.payload.redirectTo === 'arena' && err.payload.party?.caseId) {
              const p = err.payload.party;
              const qs = new URLSearchParams({ case: p.caseId, mode: 'party', code: p.code, lang: p.language || 'javascript' });
              goTo(`/arena?${qs.toString()}`);
              return;
            }
            showToast(err?.message || `Could not join party ${cleanCode}`);
            state.joinPartyCodeInput = cleanCode;
          }
        }
        try {
          const res = await API.getPagePartyHub();
          applySessionBundle(res.session);
          if (res.party) db.party = { ...db.party, ...res.party };
          if (res.activeCase && !db.cases.some((c) => c.id === res.activeCase.id)) {
            db.cases.unshift(res.activeCase);
          }
          caLazy.seed('partyHistory', res.partyHistory);
          db.party.history = caLazy.stores.partyHistory.items;
        } catch (err) {
          if (err && err.status === 401) {
            goTo('/login');
            return;
          }
          throw err;
        }

      } else if (CURRENT_PAGE === 'party-lobby') {
        const requestedCode = URL_PARAMS.get('code');
        if (!requestedCode) {
          goTo('/party');
          return;
        }
        try {
          const res = await API.getPagePartyLobby(requestedCode);
          applySessionBundle(res.session);
          if (res.party) db.party = { ...db.party, ...res.party };
          if (res.activeCase && !db.cases.some((c) => c.id === res.activeCase.id)) {
            db.cases.unshift(res.activeCase);
          }
          if (db.party.status === 'IN_PROGRESS') {
            const isMember =
              (db.party.alpha || []).some((m) => m.isYou) ||
              (db.party.bravo || []).some((m) => m.isYou);
            if (isMember && db.party.caseId) {
              const qs = new URLSearchParams({
                case: db.party.caseId,
                mode: 'party',
                code: db.party.code,
                lang: db.party.language || 'javascript',
              });
              goTo(`/arena?${qs.toString()}`);
              return;
            }
            showToast('This party match has already started. Waiting room is closed.');
            setTimeout(() => goTo('/party'), 900);
            return;
          }
          if (db.party.status === 'FINISHED') {
            goTo(`/party-results?code=${encodeURIComponent(db.party.code)}`);
            return;
          }
          connectPartyStream(db.party.code, { skipInit: true });
        } catch (err) {
          if (err && err.status === 401) {
            goTo('/login');
            return;
          }
          if (err && err.status === 409) {
            showToast(err.message || 'This party match has already started.');
            setTimeout(() => goTo('/party'), 900);
            return;
          }
          throw err;
        }

      } else if (CURRENT_PAGE === 'shared-trace') {
        const pathMatch = window.location.pathname.match(/^\/trace\/([^/]+)$/);
        const traceId = URL_PARAMS.get('id') || (pathMatch && pathMatch[1]) || 'tr_9f2a';
        const res = await API.getPageTrace(traceId);
        applySessionBundle(res.session);
        if (res.linkedCase && !db.cases.some((c) => c.id === res.linkedCase.id)) {
          db.cases.unshift(res.linkedCase);
        }
        if (res.trace) {
          const t = res.trace;
          db.sharedTraces[t.id] = t;
          state.activeTraceId = t.id;
          state.traceStep = t.step || 0;
          const baseCase = res.linkedCase || { id: t.caseId, tests: [] };
          const wTrace = await window.runCodeInIsolatedWorker(baseCase, t.code, 0, {
            mode: 'trace',
            language: (function(raw){ const s = String(raw || 'javascript').trim().toLowerCase(); if (s === 'c++' || s === 'cpp' || s === 'cc') return 'cpp'; if (s === 'ts' || s === 'typescript') return 'typescript'; if (s === 'py' || s === 'python') return 'python'; if (s === 'lua' || s === 'lua5.4' || s === 'lua 5.4') return 'lua'; return 'javascript'; })(t.language),
          });
          if (wTrace && Array.isArray(wTrace.trace) && wTrace.trace.length > 0) {
            state.sharedTraceSteps = wTrace.trace;
            state.traceStep = Math.min(state.traceStep, wTrace.trace.length - 1);
          }
        }

      } else if (CURRENT_PAGE === 'settings') {
        try {
          const res = await API.getPageSettings();
          applySessionBundle(res.session);
        } catch (err) {
          if (err && err.status === 401) {
            goTo('/login');
            return;
          }
          throw err;
        }

      } else {
        const isSignedIn = await loadSessionFromApi();
        if (isSignedIn && CURRENT_PAGE === 'auth') {
          const rawNext = URL_PARAMS.get('next');
          const safeNext = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/stats';
          goTo(safeNext);
          return;
        }
        if (!isSignedIn && PROTECTED_ROUTES.includes(CURRENT_PAGE)) {
          goTo('/login');
          return;
        }

        if (CURRENT_PAGE === 'invite-gate') {
          const codeParam = (URL_PARAMS.get('code') || '').trim().toUpperCase();
          state.inviteGateCode = codeParam;
          if (codeParam) {
            await window.previewInviteCodeAction(codeParam);
          } else {
            state.inviteGateState = { status: 'IDLE', preview: null, error: '' };
          }
        } else if (CURRENT_PAGE === 'case-overview' || CURRENT_PAGE === 'case-results') {
          state.privateCaseGate = null;
          const id = URL_PARAMS.get('id') || URL_PARAMS.get('case');
          if (id) {
            try {
              const { case: item } = await API.getCase(id);
              if (item) {
                const idx = db.cases.findIndex((c) => c.id === item.id);
                if (idx >= 0) db.cases[idx] = item;
                else db.cases.unshift(item);
                state.activeCaseId = item.id;
              }
            } catch (err) {
              if (err && err.status === 401) {
                const nextUrl = `${window.location.pathname}${window.location.search}`;
                goTo(`/login?next=${encodeURIComponent(nextUrl)}`);
                return;
              }
              if (err && err.status === 403) {
                state.privateCaseGate = err.payload || { code: 'PRIVATE_FORBIDDEN', error: err.message };
              } else {
                throw err;
              }
            }
          } else {
            const res = await API.listCasesPage({ limit: 1, offset: 0 });
            if (Array.isArray(res.cases) && res.cases[0]) {
              db.cases = res.cases;
              state.activeCaseId = res.cases[0].id;
            }
          }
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
        } else if (CURRENT_PAGE === 'arena') {
          const caseId = URL_PARAMS.get('case') || (db.cases[0] && db.cases[0].id);
          const mode = URL_PARAMS.get('mode') === 'party' ? 'party' : 'solo';
          const partyCode = URL_PARAMS.get('code');
          const langParam = URL_PARAMS.get('lang');
          state.arenaMode = mode;

          state.privateCaseGate = null;
          if (caseId) {
            let item = null;
            try {
              const res = await API.getCase(caseId);
              item = res && res.case ? res.case : null;
            } catch (err) {
              if (err && err.status === 401) {
                const nextUrl = `${window.location.pathname}${window.location.search}`;
                goTo(`/login?next=${encodeURIComponent(nextUrl)}`);
                return;
              }
              if (err && err.status === 403) {
                state.privateCaseGate = err.payload || { code: 'PRIVATE_FORBIDDEN', error: err.message };
              } else {
                throw err;
              }
            }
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
          const active = !state.privateCaseGate ? getActiveCase() : null;
          if (active) {
            ensureIdeHistory(active);
            state.vizSelectedTestId = active.tests && active.tests[0] ? active.tests[0].id : 'custom';
            await refreshArenaWorkerTrace('run');
          }
        } else if (CURRENT_PAGE === 'lesson-overview' || CURRENT_PAGE === 'lesson-display') {
          const lessonId = URL_PARAMS.get('id') || URL_PARAMS.get('lesson');
          const modId = URL_PARAMS.get('module');
          if (lessonId) {
            const { lesson } = await API.getLesson(lessonId);
            if (lesson) {
              const idx = db.lessons.findIndex((l) => l.id === lesson.id);
              if (idx >= 0) db.lessons[idx] = lesson;
              else db.lessons.unshift(lesson);
              state.activeLessonId = lesson.id;
            }
          } else {
            const res = await API.listLessonsPage({ limit: 1, offset: 0 });
            if (res.lessons && res.lessons[0]) {
              const { lesson } = await API.getLesson(res.lessons[0].id);
              if (lesson) {
                db.lessons = [lesson];
                state.activeLessonId = lesson.id;
              }
            }
          }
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
        } else if (CURRENT_PAGE === 'studio-case-editor') {
          const editMatch = window.location.pathname.match(/^\/studio\/cases\/([^/]+)\/edit$/);
          const editId = (editMatch && decodeURIComponent(editMatch[1])) || URL_PARAMS.get('id');
          if (editId) {
            const { case: item } = await API.getCase(editId);
            if (item) {
              const idx = db.cases.findIndex((c) => c.id === item.id);
              if (idx >= 0) db.cases[idx] = item;
              else db.cases.unshift(item);
            }
            if (typeof window.openStudioEditCaseForm === 'function') window.openStudioEditCaseForm(editId);
          } else if (typeof window.openStudioNewCaseForm === 'function') {
            window.openStudioNewCaseForm();
          }
          state.studioSubPage = 'case-form';
        } else if (CURRENT_PAGE === 'studio-lesson-editor') {
          const editMatch = window.location.pathname.match(/^\/studio\/lessons\/([^/]+)\/edit$/);
          const editId = (editMatch && decodeURIComponent(editMatch[1])) || URL_PARAMS.get('id');
          if (editId) {
            const { lesson } = await API.getLesson(editId);
            if (lesson) {
              const idx = db.lessons.findIndex((l) => l.id === lesson.id);
              if (idx >= 0) db.lessons[idx] = lesson;
              else db.lessons.unshift(lesson);
            }
            if (typeof window.openStudioEditLessonForm === 'function') window.openStudioEditLessonForm(editId);
          } else if (typeof window.openStudioNewLessonForm === 'function') {
            window.openStudioNewLessonForm();
          }
          state.studioSubPage = 'lesson-form';
        } else if (CURRENT_PAGE === 'party-results') {
          const requestedCode = URL_PARAMS.get('code');
          if (requestedCode) {
            const res = await API.getPagePartyResults(requestedCode).catch(() => null);
            if (res && res.party) {
              db.party = { ...db.party, ...res.party };
              if (res.activeCase) {
                const idx = db.cases.findIndex((c) => c.id === res.activeCase.id);
                if (idx >= 0) db.cases[idx] = { ...db.cases[idx], ...res.activeCase };
                else db.cases.unshift(res.activeCase);
                state.activeCaseId = res.activeCase.id;
              }
            }
          } else {
            const { party } = await API.getLatestParty().catch(() => ({ party: null }));
            if (party) db.party = { ...db.party, ...party };
          }
          try {
            const cachedPartyRes = sessionStorage.getItem('ca_last_party_result');
            if (cachedPartyRes) state.lastPartyMatchResult = JSON.parse(cachedPartyRes);
          } catch {}
        }
      }
    } catch (err) {
      console.warn('[CodeArena MPA] Data load error:', err?.message || err);
      const friendlyMsg =
        err && err.status === 404
          ? 'The requested resource could not be found.'
          : err && err.status === 403
          ? (err.message || 'You do not have permission to view this resource.')
          : 'Sorry, we could not load data from the server right now. Please try again.';
      state.pageLoadError = {
        message: friendlyMsg,
        status: err?.status || 500,
      };
      if (CURRENT_PAGE === 'cases') {
        state.casesLoadError = friendlyMsg;
        state.recommendedCase = null;
        caLazy.stores.cases.items = [];
        caLazy.stores.cases.total = 0;
        caLazy.stores.cases.hasMore = false;
        db.cases = [];
      } else if (CURRENT_PAGE === 'lessons-list') {
        caLazy.stores.lessons.items = [];
        caLazy.stores.lessons.total = 0;
        caLazy.stores.lessons.hasMore = false;
        db.lessons = [];
      }
      showToast(friendlyMsg);
    }

    renderApp();
    renderDrawer();
  }

  // MPA navigation (guards unsaved Lesson Play IDE changes with centered confirmation modal)
  window.navigate = function (page) {
    const proceed = () => {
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
    if (
      CURRENT_PAGE === 'lesson-display' &&
      state.lessonCodeDirty &&
      typeof window.confirmLessonUnsavedLeave === 'function'
    ) {
      window.confirmLessonUnsavedLeave('Leave Lesson Editor?', proceed);
      return;
    }
    proceed();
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
        const rawNext = URL_PARAMS.get('next') || '/cases';
        const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/cases';
        const res = await API.signInWithGoogle(safeNext);
        if (res && res.url) window.location.href = res.url;
        else goTo(safeNext);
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
        const rawNext = URL_PARAMS.get('next') || '/cases';
        const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/cases';
        const res = await API.signInWithGithub(safeNext);
        if (res && res.url) window.location.href = res.url;
        else goTo(safeNext);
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
    if (window.CodeArenaIDE && window.CodeArenaIDE.isExecutionBusy && window.CodeArenaIDE.isExecutionBusy()) return;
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
    state.vizSelectedTestId = val;
    if (val === 'custom') state.vizCustomEditorOpen = true;
    renderApp();
    refreshArenaWorkerTrace('trace');
  };

  const origVizSpecific = window.visualizeSpecificTestCase;
  window.visualizeSpecificTestCase = function (testId) {
    state.vizSelectedTestId = testId;
    state.vizCustomEditorOpen = false;
    showToast(`Visualizer synced to ${String(testId || '').toUpperCase()}`);
    renderApp();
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

  // Crime Scene Drag-to-Rewire / Drag-to-NULL Pointer Patcher (Strictly disabled in Party Mode)
  window.handleCrimeScenePointerDrop = async function (payload) {
    if (state.arenaMode === 'party') {
      showToast('Crime Scene helpers are disabled in competitive Party matches.');
      return;
    }
    const c = getActiveCase();
    if (!c || !window.CodeArenaPointerPatcher) return;
    const lang = getCaseActiveLanguage(c);
    const snap = (state.arenaTrace && state.arenaTrace[state.arenaStep]) || {};
    const patchRes = window.CodeArenaPointerPatcher.patchPointerAssignment({
      code: c.draftCode,
      language: lang,
      snapshot: snap,
      fromNodeId: payload && payload.fromNodeId,
      field: payload && payload.field,
      toNodeId: payload && payload.toNodeId,
      caseObj: c,
    });
    if (!patchRes.patched) {
      showToast(patchRes.note);
      return;
    }
    commitIdeCode(patchRes.code, patchRes.code.length, patchRes.code.length, true);
    await window.handleArenaRun();
    const undoHint = typeof window !== 'undefined' && window.innerWidth >= 768 ? ' (Ctrl+Z to undo)' : '';
    showToast(`Crime Scene Patch: ${patchRes.note}${undoHint}`);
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
    if (!options.silent && window.CodeArenaIDE && window.CodeArenaIDE.isExecutionBusy && window.CodeArenaIDE.isExecutionBusy()) return;
    const { silent = false, startAtFirstStep = false } = options || {};
    const exec = async () => {
      const mod = getActiveModule();
      if (!mod) return;
      ensureLessonModuleFields(mod);
      const lang = mod.activeLanguage || 'javascript';
      const isPointerLesson = typeof window.isPointerMemoryLesson === 'function' ? window.isPointerMemoryLesson(mod) : false;
      const pseudoCase = isPointerLesson
        ? {
            id: mod.id === 'm5' ? 'case_tree_dfs' : mod.id === 'm6' ? 'case_cyclic_trap' : mod.id === 'm7' ? 'case_closure_cache' : 'case_tail_leak',
            crimeScene: true,
            tests: [{ id: 'lt1', inputValues: mod.inputNodes || [10, 20, 30] }],
          }
        : {
            id: `lesson_mod_${mod.id}`,
            crimeScene: false,
            tests: [{ id: 'lt1', args: [mod.inputNodes || [1, 2, 3]], paramNames: ['input'] }],
          };
      const workerOut = await window.runCodeInIsolatedWorker(pseudoCase, mod.code, getTimeoutCfg(lang).execMs, {
        mode: 'trace',
        language: lang,
        vizInput: isPointerLesson ? { values: mod.inputNodes || [10, 20, 30] } : { args: [mod.inputNodes || [1, 2, 3]] },
      });
      state.lessonCompilerError = workerOut && !workerOut.ok ? (workerOut.error || 'Compilation failed.') : null;
      if (workerOut.compiler) state.lessonCompilerLabel = workerOut.compiler;
      if (workerOut.runtimeShapes) state.lessonRuntimeShapes = workerOut.runtimeShapes;
      if (Array.isArray(workerOut.trace) && workerOut.trace.length > 0) {
        state.lessonTrace = isPointerLesson
          ? workerOut.trace
          : workerOut.trace.map((s) => ({ ...s, isLeaked: false }));
        state.lessonTotalSteps = Number(workerOut.totalStepsExecuted || workerOut.trace.length);
        state.lessonTraceTruncated = Boolean(workerOut.traceTruncated);
        if (startAtFirstStep) {
          state.lessonStep = 0;
        } else {
          const errIdx = state.lessonTrace.findIndex((s) => s.error || s.isLeaked);
          state.lessonStep = errIdx >= 0 ? errIdx : state.lessonTrace.length - 1;
        }
      }
      const lastSnap = state.lessonTrace[state.lessonTrace.length - 1];
      const isClean = Boolean(
        workerOut.ok &&
          lastSnap &&
          !lastSnap.error &&
          (!isPointerLesson || !lastSnap.isLeaked)
      );
      state.lessonPatched = isClean;
      state.lessonHasRun = true;
      if (!silent) {
        saveDB();
        showToast(
          !workerOut.ok
            ? `Compiler Error: ${workerOut.error}`
            : isClean
            ? `${workerOut.compiler || 'Runner'}: Code ran cleanly ✓`
            : `${workerOut.compiler || 'Runner'}: Issue detected at Step ${state.lessonStep + 1}`
        );
      }
      renderApp();
    };
    const loader = window.CodeArenaLoader;
    if (!silent && loader) {
      return loader.withAction('lesson-run', 'Running code...', exec);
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
    if (window.CodeArenaIDE && window.CodeArenaIDE.isExecutionBusy && window.CodeArenaIDE.isExecutionBusy()) return;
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

      // Auto-sync active shared trace session if one exists for this case (otherwise no-op)
      if (typeof getSavedCaseTraceId === 'function' && getSavedCaseTraceId(c.id) && typeof window.saveCurrentSharedTrace === 'function') {
        await window.saveCurrentSharedTrace();
      }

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

  // In-place refresh for Shared Trace page without reloading the whole page
  window.refreshSharedTrace = async function () {
    if (state.sharedTraceRefreshing) return;
    const pathMatch = window.location.pathname.match(/^\/trace\/([^/]+)$/);
    const traceId = URL_PARAMS.get('id') || (pathMatch && pathMatch[1]) || state.activeTraceId || 'tr_9f2a';
    state.sharedTraceRefreshing = true;
    renderApp();
    try {
      const res = await API.getPageTrace(traceId);
      if (res.linkedCase && !db.cases.some((c) => c.id === res.linkedCase.id)) {
        db.cases.unshift(res.linkedCase);
      }
      if (res.trace) {
        const t = res.trace;
        db.sharedTraces[t.id] = t;
        state.activeTraceId = t.id;
        state.traceStep = t.step || 0;
        const baseCase = res.linkedCase || db.cases.find((c) => c.id === t.caseId) || { id: t.caseId, tests: [] };
        const wTrace = await window.runCodeInIsolatedWorker(baseCase, t.code, 0, {
          mode: 'trace',
          language: (function(raw){ const s = String(raw || 'javascript').trim().toLowerCase(); if (s === 'c++' || s === 'cpp' || s === 'cc') return 'cpp'; if (s === 'ts' || s === 'typescript') return 'typescript'; if (s === 'py' || s === 'python') return 'python'; if (s === 'lua' || s === 'lua5.4' || s === 'lua 5.4') return 'lua'; return 'javascript'; })(t.language),
        });
        if (wTrace && Array.isArray(wTrace.trace) && wTrace.trace.length > 0) {
          state.sharedTraceSteps = wTrace.trace;
          state.traceStep = Math.min(state.traceStep, wTrace.trace.length - 1);
        }
      }
      showToast('Trace session refreshed ✓');
    } catch (err) {
      showToast('Failed to refresh trace: ' + err.message);
    } finally {
      state.sharedTraceRefreshing = false;
      renderApp();
    }
  };

  // Share Trace -> Reuse per-case trace ID in localStorage (creates once via POST /api/v1/traces, updates on Ctrl+S via PUT /api/v1/traces/:id)
  window.shareCurrentArenaTrace = async function () {
    const c = getActiveCase();
    if (!c || state.shareTraceLoading) return;
    const lang = getCaseActiveLanguage(c);
    const meta = getLangMeta(lang);
    const snap = state.arenaTrace[state.arenaStep] || { isLeaked: false };
    const fileName = `${c.slug || 'solution'}.${meta.ext}`;

    const existingId = typeof getSavedCaseTraceId === 'function' ? getSavedCaseTraceId(c.id) : null;
    if (existingId) {
      const url = `${window.location.origin}/trace/${encodeURIComponent(existingId)}`;
      if (typeof copyTextToClipboard === 'function') {
        copyTextToClipboard(url, `Trace link copied: /trace/${existingId} ✓`);
      }
      state.shareTraceModal = {
        id: existingId,
        url,
        fileName,
        caseTitle: c.title,
        language: meta.label,
        step: state.arenaStep + 1,
        maxSteps: Math.max(1, state.arenaTrace.length),
        isLeaked: !!snap.isLeaked,
      };
      renderModal();
      return;
    }

    state.shareTraceLoading = true;
    renderApp();
    try {
      const { trace } = await API.createTrace({
        fileName,
        caseId: c.id,
        language: lang,
        step: state.arenaStep,
        maxSteps: Math.max(1, state.arenaTrace.length),
        code: c.draftCode,
        isLeaked: !!snap.isLeaked,
      });
      if (typeof setSavedCaseTraceId === 'function') setSavedCaseTraceId(c.id, trace.id);
      const url = `${window.location.origin}/trace/${encodeURIComponent(trace.id)}`;
      if (typeof copyTextToClipboard === 'function') {
        copyTextToClipboard(url, `Trace link copied: /trace/${trace.id} ✓`);
      }
      state.shareTraceModal = {
        id: trace.id,
        url,
        fileName: trace.fileName || fileName,
        caseTitle: c.title,
        language: meta.label,
        step: (trace.step ?? state.arenaStep) + 1,
        maxSteps: Math.max(1, trace.maxSteps || state.arenaTrace.length),
        isLeaked: !!trace.isLeaked,
      };
      renderModal();
    } catch (err) {
      showToast('Share trace error: ' + err.message);
    } finally {
      state.shareTraceLoading = false;
      renderApp();
    }
  };

  window.saveCurrentSharedTrace = async function () {
    const c = getActiveCase();
    if (!c) return false;
    const existingId = typeof getSavedCaseTraceId === 'function' ? getSavedCaseTraceId(c.id) : null;
    if (!existingId) return false;
    if (state.shareTraceLoading) return true;

    const lang = getCaseActiveLanguage(c);
    const meta = getLangMeta(lang);
    const snap = state.arenaTrace[state.arenaStep] || { isLeaked: false };
    const fileName = `${c.slug || 'solution'}.${meta.ext}`;
    const payload = {
      fileName,
      caseId: c.id,
      language: lang,
      step: state.arenaStep,
      maxSteps: Math.max(1, state.arenaTrace.length),
      code: c.draftCode,
      isLeaked: !!snap.isLeaked,
    };

    state.shareTraceLoading = true;
    try {
      let trace;
      try {
        const res = await API.updateTrace(existingId, payload);
        trace = res.trace;
      } catch (err) {
        if (err && err.status === 404) {
          const res = await API.createTrace(payload);
          trace = res.trace;
          if (typeof setSavedCaseTraceId === 'function') setSavedCaseTraceId(c.id, trace.id);
        } else {
          throw err;
        }
      }
      const url = `${window.location.origin}/trace/${encodeURIComponent(trace.id)}`;
      if (state.shareTraceModal) {
        state.shareTraceModal = {
          ...state.shareTraceModal,
          id: trace.id,
          url,
          fileName: trace.fileName || fileName,
          language: meta.label,
          step: (trace.step ?? state.arenaStep) + 1,
          maxSteps: Math.max(1, trace.maxSteps || state.arenaTrace.length),
          isLeaked: !!trace.isLeaked,
        };
        renderModal();
      }
      showToast(`Saved latest changes to shared trace /trace/${trace.id} ✓`);
      return true;
    } catch (err) {
      showToast('Failed to save shared trace: ' + err.message);
      return false;
    } finally {
      state.shareTraceLoading = false;
    }
  };

  // Global Ctrl+S / Cmd+S shortcut in Arena: saves latest code & step into active shared trace if one exists (otherwise does nothing)
  if (CURRENT_PAGE === 'arena' && !window.__caShareTraceKeyBound) {
    window.__caShareTraceKeyBound = true;
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') {
        const c = getActiveCase();
        const existingId = c && typeof getSavedCaseTraceId === 'function' ? getSavedCaseTraceId(c.id) : null;
        if (!existingId) return;
        e.preventDefault();
        window.saveCurrentSharedTrace();
      }
    });
  }

  // Navigate to dedicated bookmarkable Case & Lesson Editor pages when clicked from Studio hub
  if (CURRENT_PAGE === 'studio') {
    window.openStudioNewCaseForm = function () {
      goTo('/studio/cases/new');
    };
    window.openStudioEditCaseForm = function (caseId) {
      goTo(`/studio/cases/${encodeURIComponent(caseId)}/edit`);
    };
    window.openStudioNewLessonForm = function () {
      goTo('/studio/lessons/new');
    };
    window.openStudioEditLessonForm = function (lessonId) {
      goTo(`/studio/lessons/${encodeURIComponent(lessonId)}/edit`);
    };
  }

  // Studio Case & Lesson CRUD -> Direct Supabase persistence with strict TestKit Validation Gate
  window.studioVerifyCaseSolution = async function () {
    const d = state.studioCaseDraft;
    if (!d) return false;
    state.studioTestValidating = true;
    state.studioCaseFormError = '';
    renderApp();

    const availLangs = getCaseAvailableLanguages(d);
    const activeLang = availLangs.includes(state.studioCaseLangTab) ? state.studioCaseLangTab : availLangs[0];
    const solByLang = d.solutionCodeByLang || {};
    const sigByLang = d.fnSignatureByLang || {};
    const jsOrTsSol = solByLang.javascript || solByLang.typescript || (activeLang === 'javascript' || activeLang === 'typescript' ? d.solutionCode : '');
    const activeSol = solByLang[activeLang] || d.solutionCode || '';
    const refSig = sigByLang.typescript || sigByLang.javascript || d.fnSignature || '';
    const suiteTimeLimits = d.suiteTimeLimits || { basic: 50, complex: 150, random: 100 };

    try {
      let res;
      if (jsOrTsSol && API && typeof API.validateCaseTests === 'function') {
        res = await API.validateCaseTests({
          testGeneratorCode: d.testGeneratorCode || '',
          fnSignature: refSig,
          suiteTimeLimits,
          solutionCode: jsOrTsSol,
          seed: `studio-${d.slug || 'draft'}`,
        });
      } else {
        res = await window.validateTestSuiteInWorker({
          testGeneratorCode: d.testGeneratorCode || '',
          fnSignature: refSig,
          suiteTimeLimits,
          solutionCode: activeSol,
          language: activeLang,
          seed: `studio-${d.slug || 'draft'}`,
        });
      }

      state.studioTestValidation = res.validation || null;
      state.studioTestDryRun = res.dryRun || null;
      state.studioTestValidating = false;

      if (res.ok && Array.isArray(res.compiledTests) && res.compiledTests.length > 0) {
        d.tests = res.compiledTests;
        const firstBasic = res.compiledTests.find((t) => t.suite === 'Basic') || res.compiledTests[0];
        if (!d.inputExample || !d.inputExample.trim()) d.inputExample = firstBasic.inputDisplay;
        if (!d.expectedExample || !d.expectedExample.trim()) d.expectedExample = firstBasic.expectedDisplay;
        state.studioCaseVerified = true;
        const passed = res.dryRun ? res.dryRun.passedCount : res.compiledTests.length;
        const total = res.dryRun ? res.dryRun.totalCount : res.compiledTests.length;
        const maxMs = res.dryRun ? res.dryRun.maxElapsedMs.toFixed(2) : '0.00';
        state.studioCaseVerifyReport = {
          ok: true,
          message: `VERIFIED · Typecheck & AST OK · ${passed}/${total} generated tests passed (peak ${maxMs}ms) ✓`,
        };
        showToast(`Verified ${passed}/${total} tests across Basic, Complex & Random ✓`);
        renderApp();
        return true;
      } else {
        state.studioCaseVerified = false;
        const msg = res.error || 'Test suite validation or Reference Solution dry-run failed.';
        state.studioCaseVerifyReport = { ok: false, message: msg };
        showToast(msg);
        renderApp();
        return false;
      }
    } catch (err) {
      state.studioTestValidating = false;
      state.studioCaseVerified = false;
      const msg = (err && err.message) || 'Validation request failed.';
      state.studioCaseVerifyReport = { ok: false, message: msg };
      showToast(msg);
      renderApp();
      return false;
    }
  };

  window.studioSaveCaseForm = async function () {
    const d = state.studioCaseDraft;
    if (!d) return;
    if (!d.title || !d.title.trim()) {
      state.studioCaseFormError = 'Case Title is required.';
      showToast('Please enter a Case Title');
      renderApp();
      return;
    }
    if (!d.slug || !d.slug.trim()) d.slug = studioSlugify(d.title);
    if (!d.description || !d.description.trim()) {
      state.studioCaseFormError = 'Problem Brief / Description is required.';
      showToast('Please enter a Problem Brief');
      renderApp();
      return;
    }
    if (!d.testGeneratorCode || !d.testGeneratorCode.trim()) {
      state.studioCaseFormError = 'Test Suite Generator Code is required (must define Basic, Complex, and Random suites).';
      showToast('Write test generator code before saving');
      renderApp();
      return;
    }

    // Strict production gate: validate TypeScript types, AST structure (Basic + Complex + Random),
    // and ensure Reference Solution passes 100% of generated tests within suite time limits!
    const verified = await window.studioVerifyCaseSolution();
    if (!verified) {
      state.studioCaseFormError =
        (state.studioCaseVerifyReport && state.studioCaseVerifyReport.message) ||
        'Cannot save case: test generator validation or reference solution dry-run failed.';
      renderApp();
      return;
    }

    const mode = state.studioCaseFormMode;
    const draftCopy = structuredClone(state.studioCaseDraft);
    draftCopy.suiteTimeLimits = draftCopy.suiteTimeLimits || { basic: 50, complex: 150, random: 100 };
    if (mode === 'create' || !draftCopy.draftCode) draftCopy.draftCode = draftCopy.starterCode;

    if (db.session?.signedIn) {
      try {
        if (mode === 'edit') await API.updateCase(draftCopy.id, draftCopy);
        else await API.createCase(draftCopy);
        state.studioCaseFormError = '';
        showToast(mode === 'edit' ? `Updated "${draftCopy.title}" ✓` : `Published "${draftCopy.title}" ✓`);
        if (CURRENT_PAGE === 'studio-case-editor') {
          goTo('/studio?sub=cases-list');
          return;
        }
        const refreshed = await API.listCases(true);
        if (Array.isArray(refreshed.cases)) db.cases = refreshed.cases;
        state.studioSubPage = 'cases-list';
        renderApp();
      } catch (err) {
        if (err && err.payload && err.payload.validation) {
          state.studioTestValidation = err.payload.validation;
        }
        if (err && err.payload && err.payload.dryRun) {
          state.studioTestDryRun = err.payload.dryRun;
        }
        state.studioCaseFormError = err.message || 'Database sync error';
        showToast('Save blocked: ' + state.studioCaseFormError);
        renderApp();
      }
    } else {
      state.studioCaseFormError = 'Sign in to save cases to CodeArena.';
      renderApp();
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
        if (CURRENT_PAGE === 'studio-lesson-editor') {
          goTo('/studio?sub=lessons-list');
          return;
        }
        const refreshed = await API.listLessons(true);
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
      if (err && err.payload && err.payload.redirectTo === 'arena' && err.payload.party && err.payload.party.caseId) {
        const p = err.payload.party;
        showToast(err.message);
        const qs = new URLSearchParams({
          case: p.caseId,
          mode: 'party',
          code: p.code,
          lang: p.language || 'javascript',
        });
        goTo(`/arena?${qs.toString()}`);
        return;
      }
      showToast(err.message);
    }
  };

  window.leavePartyAction = async function () {
    const code = (db.party && db.party.code) || (db.activeParty && db.activeParty.code);
    if (code) {
      await API.leaveParty(code).catch(() => {});
    }
    db.activeParty = null;
    goTo('/party');
  };

  window.rejoinActivePartyAction = function () {
    const ap = db.activeParty;
    if (!ap || !ap.code) return;
    if (ap.status === 'IN_PROGRESS' && ap.caseId) {
      const qs = new URLSearchParams({
        case: ap.caseId,
        mode: 'party',
        code: ap.code,
        lang: ap.language || 'javascript',
      });
      goTo(`/arena?${qs.toString()}`);
      return;
    }
    goTo(`/party-lobby?code=${encodeURIComponent(ap.code)}`);
  };

  window.leaveActivePartyBannerAction = async function () {
    const ap = db.activeParty;
    if (!ap || !ap.code) return;
    await API.leaveParty(ap.code).catch(() => {});
    db.activeParty = null;
    showToast(`Left party room ${ap.code}`);
    renderApp();
  };

  window.copyPartyInviteLink = async function (code) {
    const roomCode = String(code || (db.party && db.party.code) || '').trim().toUpperCase();
    if (!roomCode) return;
    const shareUrl = `${window.location.origin}/party?join=${encodeURIComponent(roomCode)}`;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {}
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {}
    }
    state.partyCopied = copied;
    showToast(copied ? `Copied invite link: ${shareUrl}` : `Share link: ${shareUrl}`);
    renderApp();
    if (copied) {
      setTimeout(() => {
        state.partyCopied = false;
        renderApp();
      }, 2500);
    }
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

  window.refreshPartyResults = async function () {
    const code = URL_PARAMS.get('code') || db.party?.code;
    if (!code || state.partyResultsRefreshing) return;
    state.partyResultsRefreshing = true;
    renderApp();
    try {
      const res = await API.getPagePartyResults(code);
      if (res && res.party) {
        db.party = { ...db.party, ...res.party };
        if (res.activeCase) {
          const idx = db.cases.findIndex((c) => c.id === res.activeCase.id);
          if (idx >= 0) db.cases[idx] = { ...db.cases[idx], ...res.activeCase };
          else db.cases.unshift(res.activeCase);
          state.activeCaseId = res.activeCase.id;
        }
        showToast('Party results refreshed ✓');
      }
    } catch (err) {
      showToast('Refresh failed: ' + (err?.message || 'Unknown error'));
    } finally {
      state.partyResultsRefreshing = false;
      renderApp();
    }
  };

  window.switchPartyTeam = async function (targetTeam) {
    if (!db.session?.signedIn || !db.party?.code) return;
    try {
      const res = await API.switchPartyTeam(db.party.code, targetTeam);
      if (res && res.id && res.team) {
        applyPartyMemberTeamDelta(res.id, res.team, res.member);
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
      const res = await API.togglePartyReady(db.party.code);
      if (res && res.id !== undefined) {
        applyPartyMemberReadyDelta(res.id, res.ready);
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

  // ==========================================================================
  // Cases Tab Navigation (URL ?tab= sync + 1 SQL-filtered request)
  // ==========================================================================
  const CASES_TAB_LABELS = {
    all: 'All Public Cases',
    'crime-scene': 'Crime Scene Specials',
    'in-progress': 'In Progress',
    invited: 'Invited to Me',
    created: 'My Created',
  };

  window.selectCasesTab = function (tabKey) {
    const key = CASES_TAB_LABELS[tabKey] ? tabKey : 'all';
    state.casesTabKey = key;
    state.casesTab = CASES_TAB_LABELS[key];
    if (window.location.pathname === '/cases') {
      const qs = new URLSearchParams(window.location.search);
      if (key === 'all') qs.delete('tab');
      else qs.set('tab', key);
      const nextUrl = qs.toString() ? `/cases?${qs.toString()}` : '/cases';
      window.history.replaceState({}, '', nextUrl);
    }
    caLazy.fetchPage('cases', { reset: true });
  };

  // ==========================================================================
  // Production Private Invite Gate (/invite?code=...) Controllers
  // ==========================================================================
  window.previewInviteCodeAction = async function (rawCode) {
    const code = String(rawCode !== undefined ? rawCode : state.inviteGateCode || '')
      .trim()
      .toUpperCase();
    state.inviteGateCode = code;
    if (!code) {
      state.inviteGateState = { status: 'IDLE', preview: null, error: 'Enter an invite code to preview.' };
      renderApp();
      return;
    }
    if (window.location.pathname === '/invite') {
      window.history.replaceState({}, '', `/invite?code=${encodeURIComponent(code)}`);
    }
    state.inviteGateState = { status: 'LOADING', preview: null, error: '' };
    renderApp();
    try {
      const res = await API.previewInviteCode(code);
      state.inviteGateState = {
        status: res.status || 'VALID',
        valid: Boolean(res.valid),
        requiresAuth: Boolean(res.requiresAuth),
        preview: res.preview || null,
        error: '',
      };
    } catch (err) {
      state.inviteGateState = {
        status: err?.payload?.status || 'INVALID',
        valid: false,
        requiresAuth: !db.session?.signedIn,
        preview: null,
        error: err?.message || 'Invite code not found or inactive.',
      };
    }
    renderApp();
  };

  window.acceptInviteCodeAction = async function (rawCode) {
    const code = String(rawCode !== undefined ? rawCode : state.inviteGateCode || '')
      .trim()
      .toUpperCase();
    if (!code) {
      showToast('Enter a valid invite code first.');
      return;
    }
    if (!db.session?.signedIn) {
      goTo(`/login?next=${encodeURIComponent(`/invite?code=${encodeURIComponent(code)}`)}`);
      return;
    }
    try {
      const res = await API.joinCaseByCode(code);
      showToast(res.alreadyJoined ? 'You already have access — opening case ✓' : `Joined "${res.title}" ✓`);
      goTo(`/case-overview?id=${encodeURIComponent(res.caseId)}`);
    } catch (err) {
      state.inviteGateState = {
        ...(state.inviteGateState || {}),
        status: err?.payload?.status || 'INVALID',
        valid: false,
        error: err?.message || 'Could not redeem invite code.',
      };
      showToast(err?.message || 'Could not redeem invite code.');
      renderApp();
    }
  };

  // ==========================================================================
  // Production Studio Manage Invites Controllers
  // ==========================================================================
  function toLocalDatetimeInputValue(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  window.openManageInvitesForCase = async function (caseId, opts = {}) {
    if (!db.session?.signedIn) {
      goTo('/login');
      return;
    }
    state.manageInvitesCaseId = caseId;
    state.manageInvitesLoading = true;
    state.studioSubPage = 'invites';
    if (!opts.skipNav && CURRENT_PAGE === 'studio') {
      window.history.replaceState({}, '', `/studio?sub=invites&caseId=${encodeURIComponent(caseId)}`);
    }
    renderApp();
    try {
      const res = await API.getCaseInvites(caseId);
      state.manageInvitesCase = res.case || null;
      state.manageInvitesList = Array.isArray(res.invites) ? res.invites : [];
      state.manageInvitesExpiresAt = toLocalDatetimeInputValue(res.case?.inviteExpiresAt);
      state.manageInvitesMaxUses =
        res.case?.inviteMaxUses !== null && res.case?.inviteMaxUses !== undefined
          ? String(res.case.inviteMaxUses)
          : '';
    } catch (err) {
      showToast(err?.message || 'Failed to load case invites.');
    } finally {
      state.manageInvitesLoading = false;
      renderApp();
    }
  };

  window.sendUserInvite = async function (explicitTarget, explicitRole) {
    const raw = String(explicitTarget !== undefined ? explicitTarget : state.inviteInput || '').trim();
    const role = explicitRole || state.inviteRole || 'Solver';
    const caseId =
      state.manageInvitesCaseId ||
      state.manageInvitesCase?.id ||
      (db.cases.find((c) => c.visibility === 'PRIVATE') || db.cases[0])?.id;

    if (!raw) {
      showToast('Enter a @handle or email address.');
      return;
    }
    if (!caseId || !db.session?.signedIn) {
      showToast('Select a private case first.');
      return;
    }

    try {
      const res = await API.inviteToCase(caseId, raw, role);
      if (explicitTarget === undefined) state.inviteInput = '';
      showToast(
        res.pendingRegistration
          ? `Pre-invite saved for ${raw} (auto-unlocks when they sign up) ✓`
          : `Invite sent to ${res.invite?.handle || raw} ✓`
      );
      await window.openManageInvitesForCase(caseId, { skipNav: true });
    } catch (err) {
      showToast(err?.message || 'Failed to send invite.');
    }
  };

  window.revokeUserInvite = async function (inviteId) {
    const caseId = state.manageInvitesCaseId || state.manageInvitesCase?.id;
    if (!caseId || !inviteId || !db.session?.signedIn) return;
    try {
      await API.revokeInvite(caseId, inviteId);
      showToast('Invite access revoked.');
      await window.openManageInvitesForCase(caseId, { skipNav: true });
    } catch (err) {
      showToast(err?.message || 'Failed to revoke invite.');
    }
  };

  window.rotateCaseInviteCode = async function () {
    const caseId = state.manageInvitesCaseId || state.manageInvitesCase?.id;
    if (!caseId || !db.session?.signedIn) return;
    try {
      const res = await API.updateCaseInviteSettings(caseId, { rotateCode: true });
      if (res.settings && state.manageInvitesCase) {
        state.manageInvitesCase = { ...state.manageInvitesCase, ...res.settings };
      }
      db.cases = db.cases.map((c) => (c.id === caseId ? { ...c, ...res.settings } : c));
      showToast(`Rotated invite code to ${res.settings?.inviteCode} (uses reset to 0) ✓`);
      renderApp();
    } catch (err) {
      showToast(err?.message || 'Failed to rotate invite code.');
    }
  };

  window.saveCaseInviteSettings = async function () {
    const caseId = state.manageInvitesCaseId || state.manageInvitesCase?.id;
    if (!caseId || !db.session?.signedIn) return;
    const rawExp = (state.manageInvitesExpiresAt || '').trim();
    const rawMax = String(state.manageInvitesMaxUses || '').trim();
    let inviteExpiresAt = null;
    if (rawExp) {
      const d = new Date(rawExp);
      if (Number.isNaN(d.getTime())) {
        showToast('Invalid expiration date/time.');
        return;
      }
      inviteExpiresAt = d.toISOString();
    }
    let inviteMaxUses = null;
    if (rawMax) {
      const parsed = Number(rawMax);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1000) {
        showToast('Max uses must be a whole number between 1 and 1000.');
        return;
      }
      inviteMaxUses = parsed;
    }
    try {
      const res = await API.updateCaseInviteSettings(caseId, { inviteExpiresAt, inviteMaxUses });
      if (res.settings && state.manageInvitesCase) {
        state.manageInvitesCase = { ...state.manageInvitesCase, ...res.settings };
      }
      db.cases = db.cases.map((c) => (c.id === caseId ? { ...c, ...res.settings } : c));
      showToast('Invite link policy updated ✓');
      renderApp();
    } catch (err) {
      showToast(err?.message || 'Failed to update invite settings.');
    }
  };

  // Render instant page-aware skeleton synchronously before API hydration
  if (window.CodeArenaSkeleton && typeof window.CodeArenaSkeleton.mount === 'function') {
    window.CodeArenaSkeleton.mount(CURRENT_PAGE);
  }

  // Boot the current HTML page directly from Hono + Supabase APIs
  window.onload = function () {
    if (['arena', 'lesson-display', 'studio', 'studio-case-editor', 'shared-trace'].includes(CURRENT_PAGE)) {
      window.CodeArenaJsWarmup().catch(() => {});
    }
    loadPageDataDirectly();
  };
})();
