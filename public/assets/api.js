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
    if (path.includes('/sign-in/social')) return 'Redirecting to OAuth...';
    if (path.includes('/sign-out')) return 'Signing out...';
    if (path.includes('/submit')) return 'Submitting solution...';
    if (path.includes('/ai/explain')) return 'Analyzing step with AI...';
    if (path.includes('/draft')) return 'Saving draft...';
    if (path.includes('/select-language')) return 'Switching language...';
    if (path.includes('/complete')) return 'Completing module...';
    if (path.includes('/parties') && path.includes('/messages')) return 'Sending message...';
    if (path.includes('/parties') && path.includes('/ready')) return 'Updating ready status...';
    if (path.includes('/parties') && path.includes('/start')) return 'Starting battle...';
    if (path.includes('/parties') && path.includes('/join')) return 'Joining party...';
    if (path.includes('/parties') && m === 'POST') return 'Creating party...';
    if (path.includes('/settings')) return m === 'PATCH' ? 'Saving settings...' : 'Loading settings...';
    if (path.includes('/account') && m === 'DELETE') return 'Deleting account...';
    if (path.includes('/heatmap')) return 'Calculating heatmap...';
    if (path.includes('/traces')) return m === 'POST' ? 'Sharing trace...' : 'Loading trace...';
    if (path.includes('/invite')) return m === 'DELETE' ? 'Revoking invite...' : 'Sending invite...';
    if (path.includes('/cases') && m === 'POST') return 'Creating case...';
    if (path.includes('/cases') && m === 'PATCH') return 'Updating case...';
    if (path.includes('/cases') && m === 'DELETE') return 'Deleting case...';
    if (path.includes('/lessons') && m === 'POST') return 'Creating lesson...';
    if (path.includes('/lessons') && m === 'PATCH') return 'Updating lesson...';
    if (path.includes('/lessons') && m === 'DELETE') return 'Deleting lesson...';
    if (path.includes('/notifications')) return 'Syncing notifications...';
    if (m === 'GET') return 'Loading data...';
    return 'Processing...';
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

  async function request(path, options = {}) {
    const method = String(options.method || 'GET').toUpperCase();
    const isMutation = method !== 'GET' && method !== 'HEAD';
    const isSilent = Boolean(options.silent) || (method === 'PUT' && path.includes('/draft'));
    const dedupeKey = isMutation ? `${method}:${path}` : null;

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

    try {
      const res = await fetch(path, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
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
      return data;
    } finally {
      if (dedupeKey) inFlightKeys.delete(dedupeKey);
      if (!isSilent) {
        activeCount = Math.max(0, activeCount - 1);
        const idx = activeLabels.lastIndexOf(label);
        if (idx >= 0) activeLabels.splice(idx, 1);
        syncLoaderUi();
      }
      unlockBtn();
    }
  }

  global.CodeArenaAPI = {
    request,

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
    listCases: () => request('/api/v1/cases', { method: 'GET' }),
    getCase: (idOrSlug) =>
      request(`/api/v1/cases/${encodeURIComponent(idOrSlug)}`, { method: 'GET' }),
    selectCaseLanguage: (id, language) =>
      request(`/api/v1/cases/${encodeURIComponent(id)}/select-language`, {
        method: 'POST',
        body: JSON.stringify({ language }),
      }),
    getCaseSolutions: (id) =>
      request(`/api/v1/cases/${encodeURIComponent(id)}/solutions`, { method: 'GET' }),
    createCase: (payload) =>
      request('/api/v1/cases', { method: 'POST', body: JSON.stringify(payload) }),
    updateCase: (id, payload) =>
      request(`/api/v1/cases/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    deleteCase: (id) =>
      request(`/api/v1/cases/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    saveDraft: (id, draftCode, status, language = 'javascript') =>
      request(`/api/v1/cases/${encodeURIComponent(id)}/draft`, {
        method: 'PUT',
        body: JSON.stringify({ draftCode, status, language }),
      }),
    submitCase: (id, payload) =>
      request(`/api/v1/cases/${encodeURIComponent(id)}/submit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    listMyInvites: () => request('/api/v1/cases/invites/mine', { method: 'GET' }),
    inviteToCase: (id, handle, role = 'Solver') =>
      request(`/api/v1/cases/${encodeURIComponent(id)}/invite`, {
        method: 'POST',
        body: JSON.stringify({ handle, role }),
      }),
    revokeInvite: (caseId, inviteId) =>
      request(`/api/v1/cases/${encodeURIComponent(caseId)}/invite/${encodeURIComponent(inviteId)}`, {
        method: 'DELETE',
      }),
    joinCaseByCode: (code) =>
      request(`/api/v1/cases/join/${encodeURIComponent(code)}`, {
        method: 'POST',
        body: '{}',
      }),

    // Lessons & Modules
    listLessons: () => request('/api/v1/lessons', { method: 'GET' }),
    getLesson: (id) =>
      request(`/api/v1/lessons/${encodeURIComponent(id)}`, { method: 'GET' }),
    createLesson: (payload) =>
      request('/api/v1/lessons', { method: 'POST', body: JSON.stringify(payload) }),
    updateLesson: (id, payload) =>
      request(`/api/v1/lessons/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    deleteLesson: (id) =>
      request(`/api/v1/lessons/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    completeModule: (lessonId, moduleId, language = 'javascript') =>
      request(
        `/api/v1/lessons/${encodeURIComponent(lessonId)}/modules/${encodeURIComponent(moduleId)}/complete`,
        { method: 'POST', body: JSON.stringify({ language }) }
      ),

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
    openPartyStream: (code) =>
      new EventSource(`/api/v1/parties/${encodeURIComponent(code)}/stream`),

    // Shared Traces
    getTrace: (id) =>
      request(`/api/v1/traces/${encodeURIComponent(id)}`, { method: 'GET' }),
    createTrace: (payload) =>
      request('/api/v1/traces', { method: 'POST', body: JSON.stringify(payload) }),

    // Notifications
    listNotifications: () => request('/api/v1/notifications', { method: 'GET' }),
    markNotificationRead: (id) =>
      request(`/api/v1/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
        body: '{}',
      }),

    // Gemini AI Explanations (Supabase Cached)
    listAiExplanations: () => request('/api/v1/ai/explanations', { method: 'GET' }),
    explainStep: (payload) =>
      request('/api/v1/ai/explain-step', { method: 'POST', body: JSON.stringify(payload) }),
  };
})(window);
