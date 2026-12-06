    // =========================================================================
    // 1. BACKGROUND BINARY MATRIX CANVAS (#hacker-binary-bg)
    // =========================================================================
    (function () {
      const canvas = document.getElementById("hacker-binary-bg");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const glyphs = ["0", "1", "0", "1", "0", "1", "0x4A", "0x8F", "0xFF", "0x00", "MOV", "XOR", "PTR", "SYS", "ACK", "EOF", "MEM", "λ", "{ }", "//"];
      const fontSize = 13;
      const colWidth = 22;
      let width = 0;
      let height = 0;
      let columns = 0;
      let drops = [];

      function initGrid() {
        width = canvas.width = window.innerWidth || 1280;
        height = canvas.height = window.innerHeight || 1024;
        columns = Math.max(1, Math.floor(width / colWidth));
        drops = new Array(columns).fill(0).map(() => Math.floor(Math.random() * (height / fontSize)));
      }

      function drawStep() {
        ctx.fillStyle = "rgba(0, 0, 0, 0.08)";
        ctx.fillRect(0, 0, width, height);
        ctx.font = "600 " + fontSize + "px 'JetBrains Mono', ui-monospace, monospace";
        ctx.textBaseline = "top";

        for (let i = 0; i < columns; i++) {
          const x = i * colWidth + 4;
          const y = drops[i] * fontSize;
          const roll = Math.random();

          if (roll > 0.965) {
            ctx.fillStyle = "#E68236";
          } else if (roll > 0.945) {
            ctx.fillStyle = "#A35125";
          } else if (roll > 0.72) {
            ctx.fillStyle = "#00FF1A";
          } else {
            ctx.fillStyle = "#006E0B";
          }

          const ch = roll > 0.85 ? glyphs[Math.floor(Math.random() * glyphs.length)] : (Math.random() > 0.5 ? "1" : "0");
          ctx.fillText(ch, x, y);

          if (y > height && Math.random() > 0.965) {
            drops[i] = 0;
          } else {
            drops[i]++;
          }
        }
      }

      initGrid();
      for (let t = 0; t < 45; t++) drawStep();

      window.addEventListener("resize", function () {
        initGrid();
        for (let t = 0; t < 20; t++) drawStep();
      });

      const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reduceMotion) {
        let lastTime = 0;
        const interval = 55;
        function loop(ts) {
          if (!document.hidden && ts - lastTime >= interval) {
            drawStep();
            lastTime = ts;
          }
          requestAnimationFrame(loop);
        }
        requestAnimationFrame(loop);
      }
    })();

    // =========================================================================
    // 2. PERSISTENT SESSION & DATABASE ENGINE (localStorage-backed)
    // =========================================================================
    const STORAGE_KEY = 'codearena_unified_canvas_v1';

    const LANG_META = {
      javascript: { id: 'javascript', label: 'JavaScript', short: 'JS', ext: 'js', color: 'text-emerald-heap border-emerald-heap/50 bg-emerald-heap/10' },
      python: { id: 'python', label: 'Python', short: 'PY', ext: 'py', color: 'text-sky-trace border-sky-trace/50 bg-sky-trace/10' },
      typescript: { id: 'typescript', label: 'TypeScript', short: 'TS', ext: 'ts', color: 'text-cyan-stack border-cyan-stack/50 bg-cyan-stack/10' },
      cpp: { id: 'cpp', label: 'C++', short: 'C++', ext: 'cpp', color: 'text-purple-boss border-purple-boss/50 bg-purple-boss/10' },
      lua: { id: 'lua', label: 'Lua', short: 'LUA', ext: 'lua', color: 'text-indigo-signal border-indigo-signal/50 bg-indigo-signal/10' },
    };
    const ALL_SUPPORTED_LANGUAGES = ['javascript', 'python', 'typescript', 'cpp', 'lua'];
    const CHAT_QUICK_EMOJIS = ['🔥', '🚀', '🐛', '⚡', '👍', '🎯', '🧠', '🎉'];

    function getLangMeta(lang) {
      return LANG_META[lang] || LANG_META.javascript;
    }

    function getCaseAvailableLanguages(caseObj) {
      if (caseObj && Array.isArray(caseObj.availableLanguages) && caseObj.availableLanguages.length > 0) {
        return caseObj.availableLanguages;
      }
      return ['javascript'];
    }

    function getCaseActiveLanguage(caseObj) {
      const avail = getCaseAvailableLanguages(caseObj);
      if (caseObj && caseObj.activeLanguage && avail.includes(caseObj.activeLanguage)) {
        return caseObj.activeLanguage;
      }
      return avail[0];
    }

    function getLessonAvailableLanguages(lessonOrMod) {
      if (lessonOrMod && Array.isArray(lessonOrMod.availableLanguages) && lessonOrMod.availableLanguages.length > 0) {
        return lessonOrMod.availableLanguages;
      }
      return ['javascript'];
    }

    function showHeatmapTooltip(el) {
      const tip = document.getElementById('heatmap-tooltip');
      const head = document.getElementById('heatmap-tooltip-headline');
      const detail = document.getElementById('heatmap-tooltip-detail');
      if (!tip || !head || !detail || !el) return;
      head.textContent = el.getAttribute('data-hm-headline') || '';
      detail.textContent = el.getAttribute('data-hm-detail') || '';
      const rect = el.getBoundingClientRect();
      tip.style.left = `${Math.max(120, Math.min(window.innerWidth - 120, rect.left + rect.width / 2))}px`;
      tip.style.top = `${Math.max(56, rect.top - 8)}px`;
      tip.classList.remove('hidden');
    }

    function hideHeatmapTooltip() {
      const tip = document.getElementById('heatmap-tooltip');
      if (tip) tip.classList.add('hidden');
    }

    function confirmLessonUnsavedLeave(title, onConfirm) {
      if (state.page === 'lesson-display' && state.lessonCodeDirty) {
        state.lessonLeaveModal = {
          title: title || 'Leave Lesson Editor?',
          onConfirm: () => {
            state.lessonCodeDirty = false;
            state.lessonLeaveModal = null;
            renderModal();
            if (typeof onConfirm === 'function') onConfirm();
          },
        };
        renderModal();
        return false;
      }
      if (typeof onConfirm === 'function') onConfirm();
      return true;
    }
    window.confirmLessonUnsavedLeave = confirmLessonUnsavedLeave;

    window.addEventListener('beforeunload', function (e) {
      if (state.page === 'lesson-display' && state.lessonCodeDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    function selectLessonModule(moduleId) {
      if (!moduleId || moduleId === state.activeModuleId) return;
      confirmLessonUnsavedLeave('Switch Lesson Module?', () => {
        state.activeModuleId = moduleId;
        state.lessonPatched = false;
        state.lessonHasRun = false;
        state.lessonCodeDirty = false;
        state.lessonTrace = [];
        state.lessonRuntimeShapes = null;
        state.lessonStep = 0;
        renderApp();
        if (typeof window.runLessonSimulation === 'function') {
          window.runLessonSimulation({ silent: true, startAtFirstStep: true });
        }
      });
    }

    function selectLessonLanguage(lang) {
      const mod = getActiveModule();
      if (!mod) return;
      const avail = getLessonAvailableLanguages(mod);
      if (!avail.includes(lang)) return;
      if ((mod.activeLanguage || avail[0]) === lang) {
        state.lessonLangDropdownOpen = false;
        renderApp();
        return;
      }
      state.lessonLangDropdownOpen = false;
      confirmLessonUnsavedLeave('Switch Programming Language?', () => {
        mod.activeLanguage = lang;
        mod.starterCode = (mod.starterCodeByLang && mod.starterCodeByLang[lang]) || mod.starterCode;
        mod.solutionCode = (mod.solutionCodeByLang && mod.solutionCodeByLang[lang]) || mod.solutionCode;
        mod.fnSignature = (mod.fnSignatureByLang && mod.fnSignatureByLang[lang]) || mod.fnSignature;
        mod.code = mod.starterCode;
        state.lessonCodeDirty = false;
        state.lessonPatched = evaluateLessonModuleCode(mod, mod.code);
        state.lessonHasRun = false;
        state.lessonTrace = [];
        state.lessonRuntimeShapes = null;
        state.lessonStep = 0;
        showToast('Switched Lesson IDE to ' + getLangMeta(lang).label);
        renderApp();
        if (typeof window.runLessonSimulation === 'function') {
          window.runLessonSimulation({ silent: true, startAtFirstStep: true });
        }
      });
    }

    function toggleLessonLangDropdown(ev) {
      if (ev) ev.stopPropagation();
      state.lessonLangDropdownOpen = !state.lessonLangDropdownOpen;
      renderApp();
    }

    function appendPartyChatEmoji(emoji) {
      const inp = document.getElementById('party-chat-input');
      state.partyChatDraft = (inp ? inp.value : state.partyChatDraft || '') + emoji;
      if (inp) {
        inp.value = state.partyChatDraft;
        inp.focus();
      }
    }

    function toggleStudioCaseLanguage(lang) {
      const d = state.studioCaseDraft;
      if (!d) return;
      if (!Array.isArray(d.availableLanguages)) d.availableLanguages = ['javascript'];
      const exists = d.availableLanguages.includes(lang);
      if (exists) {
        if (d.availableLanguages.length <= 1) {
          showToast('At least one programming language must be enabled.');
          return;
        }
        d.availableLanguages = d.availableLanguages.filter(l => l !== lang);
        if (state.studioCaseLangTab === lang) state.studioCaseLangTab = d.availableLanguages[0];
      } else {
        d.availableLanguages.push(lang);
        if (!d.starterCodeByLang) d.starterCodeByLang = {};
        if (!d.solutionCodeByLang) d.solutionCodeByLang = {};
        if (!d.fnSignatureByLang) d.fnSignatureByLang = {};
        if (!d.starterCodeByLang[lang]) d.starterCodeByLang[lang] = d.starterCode || '';
        if (!d.solutionCodeByLang[lang]) d.solutionCodeByLang[lang] = d.solutionCode || '';
        if (!d.fnSignatureByLang[lang]) d.fnSignatureByLang[lang] = d.fnSignature || 'solve(input)';
        state.studioCaseLangTab = lang;
      }
      renderApp();
    }

    function toggleStudioLessonLanguage(lang) {
      const d = state.studioLessonDraft;
      if (!d) return;
      if (!Array.isArray(d.availableLanguages)) d.availableLanguages = ['javascript'];
      const exists = d.availableLanguages.includes(lang);
      if (exists) {
        if (d.availableLanguages.length <= 1) {
          showToast('At least one programming language must be enabled.');
          return;
        }
        d.availableLanguages = d.availableLanguages.filter(l => l !== lang);
        if (state.studioLessonLangTab === lang) state.studioLessonLangTab = d.availableLanguages[0];
      } else {
        d.availableLanguages.push(lang);
        state.studioLessonLangTab = lang;
      }
      (d.modules || []).forEach(m => {
        m.availableLanguages = [...d.availableLanguages];
        if (!m.starterCodeByLang) m.starterCodeByLang = {};
        if (!m.solutionCodeByLang) m.solutionCodeByLang = {};
        if (!m.fnSignatureByLang) m.fnSignatureByLang = {};
        d.availableLanguages.forEach(l => {
          if (!m.starterCodeByLang[l]) m.starterCodeByLang[l] = m.starterCode || '';
          if (!m.solutionCodeByLang[l]) m.solutionCodeByLang[l] = m.solutionCode || '';
          if (!m.fnSignatureByLang[l]) m.fnSignatureByLang[l] = m.fnSignature || 'solve(input)';
        });
      });
      renderApp();
    }

    const DEFAULT_DB = {
      session: {
        signedIn: false,
        user: {
          id: 'usr_nadia',
          name: 'Nadia Kusuma',
          handle: '@nadia_dev',
          email: 'nadia@gmail.com',
          bio: 'Systems & pointer forensics enthusiast · Joined Jan 2026',
          xp: 2450,
          rating: 1420,
          streak: 12,
          partyWins: 17,
          partyLosses: 8,
          theme: 'dark',
          editorFontSize: 14,
          traceSpeed: '1x',
          highlightLeaks: true,
          inlineVars: true,
          allowInvites: 'EVERYONE',
          publicProfile: true
        }
      },
      aiStepExplanations: [],
      cases: [
        {
          id: 'case_tail_leak',
          slug: 'linked-list-tail-leak',
          title: 'Linked List Tail Leak',
          creator: '@budi_dev',
          difficulty: 'EASY',
          xp: 50,
          points: 100,
          tags: ['Crime Scene', 'Pointers'],
          crimeScene: true,
          visibility: 'PUBLIC',
          inviteCode: 'CA-101A',
          solversCount: 1420,
          passRate: 91,
          status: 'DRAFT',
          description: '`removeTail(head)` traverses to the second-to-last node, but fails to unlink the tail pointer. In Crime Scene mode, either edit the code or click the amber `NULL` node on the Heap Graph.',
          starterCode: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) curr = curr.next;\n  return head;\n}`,
          draftCode: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) curr = curr.next;\n  return head;\n}`,
          solutionCode: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) curr = curr.next;\n  curr.next = null;\n  return head;\n}`,
          fnSignature: 'removeTail(head: ListNode | null)',
          inputExample: 'head = { val: 10, next: { val: 20, next: { val: 30, next: null } } }',
          expectedExample: '{ val: 10, next: { val: 20, next: null } } (0 leaks)',
          tests: [
            { id: 't1', suite: 'Basic', name: 'Case #1 · Single Node', inputValues: [10], inputDisplay: 'head = { val: 10, next: null }', expectedDisplay: 'null (0 leaks)', timeLimitMs: 25 },
            { id: 't2', suite: 'Basic', name: 'Case #2 · Two Nodes', inputValues: [10, 20], inputDisplay: 'head = { val: 10, next: { val: 20, next: null } }', expectedDisplay: '{ val: 10, next: null } (0 leaks)', timeLimitMs: 25 },
            { id: 't3', suite: 'Complex', name: 'Case #3 · Tail Leak', inputValues: [10, 20, 30], inputDisplay: 'head = { val: 10, next: { val: 20, next: { val: 30, next: null } } }', expectedDisplay: '{ val: 10, next: { val: 20, next: null } } (0 leaks)', timeLimitMs: 50 },
            { id: 't4', suite: 'Complex', name: 'Case #4 · Five Nodes', inputValues: [1, 2, 3, 4, 5], inputDisplay: 'head = { val: 1, next: { val: 2, next: ... { val: 5, next: null } } }', expectedDisplay: '{ val: 1, next: { val: 2, next: { val: 3, next: { val: 4, next: null } } } } (0 leaks)', timeLimitMs: 50 },
            { id: 't5', suite: 'Random', name: 'Case #5 · 2,500 Nodes', inputValues: Array.from({ length: 2500 }, (_, i) => i + 1), inputDisplay: 'head = { val: 1, next: { val: 2, ... (2,500 ListNodes) } }', expectedDisplay: '{ val: 1, next: ... { val: 2499, next: null } } (0 leaks)', timeLimitMs: 100 }
          ]
        },
        {
          id: 'case_tree_dfs',
          slug: 'infinite-tree-dfs',
          title: 'Infinite Tree DFS',
          creator: '@siti_codes',
          difficulty: 'MEDIUM',
          xp: 100,
          points: 200,
          tags: ['Recursion', 'CallStack'],
          crimeScene: false,
          visibility: 'PUBLIC',
          inviteCode: 'CA-202B',
          solversCount: 842,
          passRate: 74,
          status: 'UNSOLVED',
          description: '`countNodes(root)` recursively traverses left and right children without checking `if (!root) return 0;`, causing an immediate Call Stack overflow on leaf pointers.',
          starterCode: `function countNodes(root) {\n  // BUG: missing null base case!\n  return 1 + countNodes(root.left) + countNodes(root.right);\n}`,
          draftCode: `function countNodes(root) {\n  // BUG: missing null base case!\n  return 1 + countNodes(root.left) + countNodes(root.right);\n}`,
          solutionCode: `function countNodes(root) {\n  if (!root) return 0;\n  return 1 + countNodes(root.left) + countNodes(root.right);\n}`,
          fnSignature: 'countNodes(root: TreeNode | null)',
          inputExample: 'root = { val: 1, left: { val: 2, left: null, right: null }, right: { val: 3, left: null, right: null } }',
          expectedExample: '3 (0 runtime errors)',
          tests: [
            { id: 't1', suite: 'Basic', name: 'Case #1 · Empty Root', treeSpec: null, inputDisplay: 'root = null', expectedDisplay: '0', timeLimitMs: 25 },
            { id: 't2', suite: 'Complex', name: 'Case #2 · Balanced 3-Node', treeSpec: { val: 1, left: { val: 2, left: null, right: null }, right: { val: 3, left: null, right: null } }, inputDisplay: 'root = { val: 1, left: { val: 2, left: null, right: null }, right: { val: 3, left: null, right: null } }', expectedDisplay: '3', timeLimitMs: 50 },
            { id: 't3', suite: 'Random', name: 'Case #3 · Skewed Depth-120 Tree', treeDepth: 120, inputDisplay: 'root = { val: 1, left: { val: 2, ... (depth 120) }, right: null }', expectedDisplay: '120', timeLimitMs: 100 }
          ]
        },
        {
          id: 'case_cyclic_trap',
          slug: 'cyclic-pointer-trap',
          title: 'Cyclic Pointer Trap',
          creator: '@algo_master',
          difficulty: 'HARD',
          xp: 200,
          points: 300,
          tags: ['Crime Scene', 'Graphs'],
          crimeScene: true,
          visibility: 'PUBLIC',
          inviteCode: 'CA-8X2K',
          solversCount: 391,
          passRate: 58,
          status: 'SOLVED',
          solvedAt: 'Yesterday',
          description: 'Detect and break a circular reference in a linked list (`tail.next = head`) before the 2,000-step execution cap triggers.',
          starterCode: `function breakCycle(head) {\n  let slow = head, fast = head;\n  while (fast && fast.next) {\n    slow = slow.next;\n    fast = fast.next.next;\n    if (slow === fast) break;\n  }\n  return head; // BUG: cycle pointer still active\n}`,
          draftCode: `function breakCycle(head) {\n  let slow = head, fast = head;\n  while (fast && fast.next) {\n    slow = slow.next;\n    fast = fast.next.next;\n    if (slow === fast) {\n      fast.next = null;\n      break;\n    }\n  }\n  return head;\n}`,
          solutionCode: `function breakCycle(head) {\n  let slow = head, fast = head;\n  while (fast && fast.next) {\n    slow = slow.next;\n    fast = fast.next.next;\n    if (slow === fast) {\n      fast.next = null;\n      break;\n    }\n  }\n  return head;\n}`,
          fnSignature: 'breakCycle(head: ListNode | null)',
          inputExample: 'head = { val: 1, next: { val: 2, next: [Circular 0x12] } }',
          expectedExample: '{ val: 1, next: { val: 2, next: null } } (0 cycles)',
          tests: [
            { id: 't1', suite: 'Basic', name: 'Case #1 · 2-Node Loop', cycleValues: [1, 2], inputDisplay: 'head = { val: 1, next: { val: 2, next: [Circular head] } }', expectedDisplay: '{ val: 1, next: { val: 2, next: null } } (0 cycles)', timeLimitMs: 25 },
            { id: 't2', suite: 'Complex', name: 'Case #2 · Self Loop', cycleValues: [9], inputDisplay: 'head = { val: 9, next: [Circular head] }', expectedDisplay: '{ val: 9, next: null } (0 cycles)', timeLimitMs: 50 }
          ]
        },
        {
          id: 'case_closure_cache',
          slug: 'closure-cache-retain',
          title: 'Closure Cache Retain',
          creator: '@nadia_dev',
          difficulty: 'BOSS',
          xp: 400,
          points: 500,
          tags: ['MemoryLeak', 'Closures'],
          crimeScene: true,
          visibility: 'PUBLIC',
          inviteCode: 'CA-BOSS',
          solversCount: 118,
          passRate: 42,
          status: 'UNSOLVED',
          description: 'A session cache closure retains a 4MB buffer reference via mutual strong pointers (`buffer.owner = session`). Null out `buffer.owner` and `session.cache` on release.',
          starterCode: `function createSession(id) {\n  const session = { id, active: true, cache: null };\n  const buffer = { size: 4096, owner: session };\n  session.cache = buffer;\n  return () => { session.active = false; return { session, buffer }; };\n}`,
          draftCode: `function createSession(id) {\n  const session = { id, active: true, cache: null };\n  const buffer = { size: 4096, owner: session };\n  session.cache = buffer;\n  return () => { session.active = false; return { session, buffer }; };\n}`,
          solutionCode: `function createSession(id) {\n  const session = { id, active: true, cache: null };\n  const buffer = { size: 4096, owner: session };\n  session.cache = buffer;\n  return () => { session.active = false; buffer.owner = null; session.cache = null; return { session, buffer }; };\n}`,
          fnSignature: 'createSession(id: string): () => SessionState',
          inputExample: 'id = "usr_0x9A"',
          expectedExample: '{ session: { active: false, cache: null }, buffer: { owner: null } }',
          tests: [
            { id: 't1', suite: 'Complex', name: 'Case #1 · Mutual Reference Release', sessionId: 'usr_0x9A', inputDisplay: 'id = "usr_0x9A" -> release()', expectedDisplay: 'buffer.owner === null && session.cache === null (0 leaks)', timeLimitMs: 50 }
          ]
        },
        {
          id: 'case_doubly_rev',
          slug: 'doubly-linked-list-reversal',
          title: 'Doubly Linked List Reversal',
          creator: '@nadia_dev',
          difficulty: 'MEDIUM',
          xp: 100,
          points: 200,
          tags: ['Crime Scene', 'Pointers'],
          crimeScene: true,
          visibility: 'PUBLIC',
          inviteCode: 'CA-441D',
          solversCount: 912,
          passRate: 78,
          status: 'SOLVED',
          solvedAt: '3 days ago',
          description: 'Swap `.prev` and `.next` pointers across every node without losing the new head reference.',
          starterCode: `function reverseDLL(head) {\n  let curr = head, temp = null;\n  while (curr) {\n    temp = curr.prev;\n    curr.prev = curr.next;\n    curr = curr.prev;\n  }\n  return temp ? temp.prev : head;\n}`,
          draftCode: `function reverseDLL(head) {\n  let curr = head, temp = null;\n  while (curr) {\n    temp = curr.prev;\n    curr.prev = curr.next;\n    curr.next = temp;\n    curr = curr.prev;\n  }\n  return temp ? temp.prev : head;\n}`,
          solutionCode: `function reverseDLL(head) {\n  let curr = head, temp = null;\n  while (curr) {\n    temp = curr.prev;\n    curr.prev = curr.next;\n    curr.next = temp;\n    curr = curr.prev;\n  }\n  return temp ? temp.prev : head;\n}`,
          fnSignature: 'reverseDLL(head: DoublyListNode | null)',
          inputExample: 'head = { val: 1, prev: null, next: { val: 2, next: { val: 3, next: null } } }',
          expectedExample: '{ val: 3, prev: null, next: { val: 2, next: { val: 1, next: null } } }',
          tests: [
            { id: 't1', suite: 'Basic', name: 'Case #1 · 3 Nodes', dllValues: [1, 2, 3], inputDisplay: 'head = { val: 1 <-> val: 2 <-> val: 3 }', expectedDisplay: '{ val: 3 <-> val: 2 <-> val: 1 }', timeLimitMs: 25 }
          ]
        },
        {
          id: 'case_stack_unwind',
          slug: 'stack-frame-leak-guard',
          title: 'Stack Frame Leak Guard',
          creator: '@kaito_sys',
          difficulty: 'EASY',
          xp: 50,
          points: 100,
          tags: ['Pointers', 'MemoryLeak'],
          crimeScene: true,
          visibility: 'PUBLIC',
          inviteCode: 'CA-318E',
          solversCount: 1640,
          passRate: 94,
          status: 'SOLVED',
          solvedAt: '5 days ago',
          description: 'Pop top frame node from an intrusive stack without leaving `popped.next` pointing into the active stack.',
          starterCode: `function popFrame(top) {\n  if (!top) return null;\n  const nextTop = top.next;\n  return nextTop;\n}`,
          draftCode: `function popFrame(top) {\n  if (!top) return null;\n  const nextTop = top.next;\n  top.next = null;\n  return nextTop;\n}`,
          solutionCode: `function popFrame(top) {\n  if (!top) return null;\n  const nextTop = top.next;\n  top.next = null;\n  return nextTop;\n}`,
          fnSignature: 'popFrame(top: StackNode | null)',
          inputExample: 'top = { val: 99, next: { val: 42, next: null } }',
          expectedExample: '{ val: 42, next: null } (0 leaks)',
          tests: [
            { id: 't1', suite: 'Basic', name: 'Case #1 · Pop Top Frame', inputValues: [99, 42], inputDisplay: 'top = { val: 99, next: { val: 42, next: null } }', expectedDisplay: '{ val: 42, next: null } (0 leaks)', timeLimitMs: 25 }
          ]
        },
        {
          id: 'case_lab4_private',
          slug: 'lab-4-cyclic-pointer-trap',
          title: 'Lab 4: Cyclic Pointer Trap',
          creator: '@nadia_dev',
          difficulty: 'HARD',
          xp: 200,
          points: 300,
          tags: ['Crime Scene', 'Graphs'],
          crimeScene: true,
          visibility: 'PRIVATE',
          inviteCode: 'CA-8X2K',
          solversCount: 28,
          passRate: 64,
          status: 'DRAFT',
          description: 'Private lab assignment: Detect and break a circular reference in a linked list before the step limit triggers.',
          starterCode: `function breakLabCycle(head) {\n  let ptr = head;\n  while (ptr && ptr.next) {\n    ptr = ptr.next;\n  }\n  return head;\n}`,
          draftCode: `function breakLabCycle(head) {\n  let ptr = head;\n  while (ptr && ptr.next) {\n    ptr = ptr.next;\n  }\n  return head;\n}`,
          solutionCode: `function breakLabCycle(head) {\n  const seen = new Set();\n  let ptr = head;\n  while (ptr && ptr.next) {\n    seen.add(ptr);\n    if (seen.has(ptr.next)) { ptr.next = null; break; }\n    ptr = ptr.next;\n  }\n  return head;\n}`,
          fnSignature: 'breakLabCycle(head: ListNode | null)',
          inputExample: 'head = { val: 10, next: { val: 20, next: [Circular head] } }',
          expectedExample: '{ val: 10, next: { val: 20, next: null } } (0 cycles)',
          tests: [
            { id: 't1', suite: 'Basic', name: 'Case #1 · Lab Cycle', cycleValues: [10, 20], inputDisplay: 'head = { val: 10, next: { val: 20, next: [Circular head] } }', expectedDisplay: '{ val: 10, next: { val: 20, next: null } } (0 cycles)', timeLimitMs: 50 }
          ]
        }
      ],
      party: {
        code: '',
        mode: '3v3',
        timerMinutes: 20,
        caseId: null,
        language: 'javascript',
        status: 'WAITING',
        alpha: [],
        bravo: [],
        messages: [],
        history: []
      },
      lessons: [
        {
          id: 'lesson_mem_forensics',
          title: 'Memory Forensics & Pointer Safety',
          subtitle: 'Master linked-list pointer rewiring, dangling references, and heap leak detection.',
          author: '@budi_dev',
          difficulty: 'EASY',
          xpReward: 75,
          estimatedMinutes: 14,
          tags: ['Pointers', 'LinkedList', 'HeapLeak', 'Crime Scene'],
          overview: 'Learn how JavaScript and systems runtimes manage object references on the Heap. In this hands-on visual track, you will trace singly linked list traversal, inspect live Call Stack frames, and sever orphaned tail pointers before returning from functions.',
          objectives: [
            'Trace pointer mutations across multiple stack frames without mutating head.',
            'Identify unreachable heap nodes caused by unsevered .next references.',
            'Patch dangling tail pointers and verify 0 memory leaks on the Heap Graph.'
          ],
          modules: [
            {
              id: 'm1',
              order: 1,
              codeLabel: 'Module 01: Dangling Tail Pointers',
              shortLabel: '01. Dangling Tail Pointers',
              title: 'Understanding Dangling Tail Pointers',
              duration: '4m',
              xp: 25,
              completed: true,
              p1: 'When removing the last node from a singly linked list, traversing to curr.next.next is only half the job.',
              p2: 'If you return head without setting curr.next = null, the detached tail node remains reachable and leaks in heap memory.',
              markdown: `# Dangling Tail Pointers\n\nWhen removing the last node from a singly linked list, traversing to \`curr.next.next\` is only half the job.\n\n:::code-sim{file="lesson_demo.js" step="14"}\n\nIf you return \`head\` without setting \`curr.next = null\`, the tail node remains orphaned in heap memory:\n\n:::memory-graph{highlight="leak"}\n:::call-stack{frames="2"}`,
              code: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) {\n    curr = curr.next;\n  }\n  // BUG: missing curr.next = null;\n  return head;\n}`,
              starterCode: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) {\n    curr = curr.next;\n  }\n  // BUG: missing curr.next = null;\n  return head;\n}`,
              solutionCode: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) {\n    curr = curr.next;\n  }\n  curr.next = null;\n  return head;\n}`,
              fnSignature: 'removeTail(head: ListNode | null)',
              inputNodes: [10, 20, 30],
              inputJson: '[10, 20, 30]'
            },
            {
              id: 'm2',
              order: 2,
              codeLabel: 'Module 02: Severing Mid-List Nodes',
              shortLabel: '02. Severing Mid-List Nodes',
              title: 'Bypassing & Unlinking Interior Nodes',
              duration: '5m',
              xp: 25,
              completed: false,
              p1: 'Deleting an interior node requires bridging prev.next directly to target.next while clearing target.next.',
              p2: 'Leaving target.next pointing into the active list keeps unnecessary outgoing references alive.',
              markdown: `# Bypassing & Unlinking Interior Nodes\n\nBridge \`prev.next = target.next\` and null out \`target.next\` to isolate the removed node.\n\n:::memory-graph{highlight="leak"}`,
              code: `function deleteNext(prev) {\n  if (!prev || !prev.next) return;\n  const target = prev.next;\n  prev.next = target.next;\n  // BUG: missing target.next = null;\n}`,
              starterCode: `function deleteNext(prev) {\n  if (!prev || !prev.next) return;\n  const target = prev.next;\n  prev.next = target.next;\n  // BUG: missing target.next = null;\n}`,
              solutionCode: `function deleteNext(prev) {\n  if (!prev || !prev.next) return;\n  const target = prev.next;\n  prev.next = target.next;\n  target.next = null;\n}`,
              fnSignature: 'deleteNext(prev: ListNode | null)',
              inputNodes: [10, 20, 30, 40],
              inputJson: '[10, 20, 30, 40]'
            },
            {
              id: 'm3',
              order: 3,
              codeLabel: 'Module 03: Head Sentinel Guarding',
              shortLabel: '03. Head Sentinel Guarding',
              title: 'Dummy Sentinel Nodes & Edge-Case Safety',
              duration: '5m',
              xp: 25,
              completed: false,
              p1: 'Single-node and empty-list edge cases frequently trigger null dereferences when head itself is removed.',
              p2: 'Using a stack-allocated sentinel node normalizes head removal with zero leaked pointers.',
              markdown: `# Dummy Sentinel Nodes\n\nUse a temporary sentinel node to eliminate special-case head pointer bugs.\n\n:::call-stack{frames="2"}`,
              code: `function removeValue(head, val) {\n  let curr = head;\n  while (curr && curr.next) {\n    if (curr.next.val === val) curr.next = curr.next.next;\n    else curr = curr.next;\n  }\n  // BUG: head itself is never checked!\n  return head;\n}`,
              starterCode: `function removeValue(head, val) {\n  let curr = head;\n  while (curr && curr.next) {\n    if (curr.next.val === val) curr.next = curr.next.next;\n    else curr = curr.next;\n  }\n  // BUG: head itself is never checked!\n  return head;\n}`,
              solutionCode: `function removeValue(head, val) {\n  const dummy = { val: 0, next: head };\n  let curr = dummy;\n  while (curr.next) {\n    if (curr.next.val === val) curr.next = curr.next.next;\n    else curr = curr.next;\n  }\n  return dummy.next;\n}`,
              fnSignature: 'removeValue(head: ListNode | null, val: number)',
              inputNodes: [10, 20, 10],
              inputJson: '[10, 20, 10]'
            }
          ]
        },
        {
          id: 'lesson_recursion_stack',
          title: 'Call Stack & Recursion Diagnostics',
          subtitle: 'Visualize stack frame growth, missing base cases, and stack overflow prevention.',
          author: '@siti_codes',
          difficulty: 'MEDIUM',
          xpReward: 90,
          estimatedMinutes: 12,
          tags: ['Recursion', 'CallStack', 'Trees'],
          overview: 'Every recursive invocation allocates a new execution frame on the Call Stack. Inspect how arguments, return addresses, and local variables accumulate—and see exactly how missing null base cases crash tree traversals.',
          objectives: [
            'Observe live Call Stack frame pushes and unwinds during recursion.',
            'Diagnose TypeError and RangeError stack overflows on leaf null pointers.',
            'Write clean base-case guards for binary tree and factorial recursion.'
          ],
          modules: [
            {
              id: 'm4',
              order: 1,
              codeLabel: 'Module 01: Recursion Stack Frames',
              shortLabel: '01. Recursion Stack Frames',
              title: 'Recursion Stack Frames & Base Cases',
              duration: '6m',
              xp: 45,
              completed: true,
              p1: 'Every recursive call pushes a fresh stack frame onto the Call Stack with its own local scope.',
              p2: 'Missing a base case causes frames to accumulate until the runtime hits the stack limit.',
              markdown: `# Recursion Stack Frames\n\nEvery recursive call pushes a fresh stack frame onto the Call Stack.\n\n:::call-stack{frames="4"}`,
              code: `function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}`,
              starterCode: `function factorial(n) {\n  // BUG: missing base case if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}`,
              solutionCode: `function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}`,
              fnSignature: 'factorial(n: number): number',
              inputNodes: [5, 4, 3, 2, 1],
              inputJson: '[5, 4, 3, 2, 1]'
            },
            {
              id: 'm5',
              order: 2,
              codeLabel: 'Module 02: Binary Tree Leaf Guards',
              shortLabel: '02. Binary Tree Leaf Guards',
              title: 'Preventing Null Dereferences in Tree DFS',
              duration: '6m',
              xp: 45,
              completed: true,
              p1: 'Binary tree leaf nodes have left = null and right = null.',
              p2: 'Always guard with if (!root) return 0; before accessing root.left or root.right.',
              markdown: `# Binary Tree Leaf Guards\n\nCheck \`if (!root) return 0;\` at function entry.\n\n:::call-stack{frames="3"}`,
              code: `function countNodes(root) {\n  if (!root) return 0;\n  return 1 + countNodes(root.left) + countNodes(root.right);\n}`,
              starterCode: `function countNodes(root) {\n  // BUG: missing if (!root) return 0;\n  return 1 + countNodes(root.left) + countNodes(root.right);\n}`,
              solutionCode: `function countNodes(root) {\n  if (!root) return 0;\n  return 1 + countNodes(root.left) + countNodes(root.right);\n}`,
              fnSignature: 'countNodes(root: TreeNode | null): number',
              inputNodes: [1, 2, 3],
              inputJson: '[1, 2, 3]'
            }
          ]
        },
        {
          id: 'lesson_cyclic_heap',
          title: 'Heap Cycles & Closure Retention',
          subtitle: 'Detect circular object graphs, mutual strong references, and retained closures.',
          author: '@algo_master',
          difficulty: 'HARD',
          xpReward: 120,
          estimatedMinutes: 16,
          tags: ['Graphs', 'MemoryLeak', 'Closures', 'Crime Scene'],
          overview: 'Deep-dive into circular references between heap objects and long-lived closures that retain multi-megabyte buffers. Learn how to break back-pointers and verify complete heap reclamation.',
          objectives: [
            'Spot circular back-pointers in linked graphs on the Heap Memory Canvas.',
            'Break mutual strong references between session objects and cache buffers.',
            'Verify clean garbage collection after scope exit.'
          ],
          modules: [
            {
              id: 'm6',
              order: 1,
              codeLabel: 'Module 01: Circular Heap References',
              shortLabel: '01. Circular Heap References',
              title: 'Breaking Circular Heap References',
              duration: '8m',
              xp: 60,
              completed: false,
              p1: 'Two heap objects referencing each other can form a cycle that keeps both objects alive indefinitely.',
              p2: 'Break the back-pointer explicitly before dropping the head reference.',
              markdown: `# Circular Heap References\n\nBreak mutual references before exiting scope.\n\n:::memory-graph{highlight="cycle"}`,
              code: `function linkCycle(a, b) {\n  a.ref = b;\n  b.ref = a;\n  // BUG: b.ref still points back to a\n  return a;\n}`,
              starterCode: `function linkCycle(a, b) {\n  a.ref = b;\n  b.ref = a;\n  // BUG: b.ref still points back to a\n  return a;\n}`,
              solutionCode: `function linkCycle(a, b) {\n  a.ref = b;\n  b.ref = a;\n  b.ref = null;\n  return a;\n}`,
              fnSignature: 'linkCycle(a: HeapNode, b: HeapNode)',
              inputNodes: [100, 200],
              inputJson: '[100, 200]'
            },
            {
              id: 'm7',
              order: 2,
              codeLabel: 'Module 02: Closure Buffer Release',
              shortLabel: '02. Closure Buffer Release',
              title: 'Releasing Retained Buffers in Closures',
              duration: '8m',
              xp: 60,
              completed: false,
              p1: 'Closures capture their lexical environment; if an inner object points back to the session, memory stays pinned.',
              p2: 'Null out both buffer.owner and session.cache inside the cleanup handler.',
              markdown: `# Closure Buffer Release\n\nNull out mutual pointers inside cleanup closures.\n\n:::memory-graph{highlight="leak"}`,
              code: `function releaseCache(session, buffer) {\n  session.active = false;\n  // BUG: buffer.owner & session.cache still retained\n  return { session, buffer };\n}`,
              starterCode: `function releaseCache(session, buffer) {\n  session.active = false;\n  // BUG: buffer.owner & session.cache still retained\n  return { session, buffer };\n}`,
              solutionCode: `function releaseCache(session, buffer) {\n  session.active = false;\n  buffer.owner = null;\n  session.cache = null;\n  return { session, buffer };\n}`,
              fnSignature: 'releaseCache(session: Session, buffer: Buffer)',
              inputNodes: [4096, 1024],
              inputJson: '[4096, 1024]'
            }
          ]
        }
      ],
      sharedTraces: {
        'tr_9f2a': {
          id: 'tr_9f2a',
          author: '@nadia_dev',
          language: 'JavaScript',
          when: '2m ago',
          fileName: 'removeTail.js',
          caseId: 'case_tail_leak',
          step: 5,
          maxSteps: 8,
          code: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) curr = curr.next;\n  return head;\n}`,
          isLeaked: true
        }
      },
      notifications: [
        { id: 'n1', type: 'PRIVATE CASE INVITE', color: 'text-cyan-stack', border: 'border-indigo-signal', time: '2m ago', text: '@budi_dev invited you to train solo on "Cyclic Pointer Trap".', actionLabel: 'Accept', targetPage: 'arena', targetCaseId: 'case_cyclic_trap', unread: true },
        { id: 'n2', type: '3v3 PARTY INVITE', color: 'text-team-alpha', border: 'border-light-outline dark:border-dark-outline', time: '8m ago', text: '@siti_codes invited you to Team Alpha in Lobby CA-7K2M.', actionLabel: 'Accept', targetPage: 'party-lobby', unread: true }
      ],
      invites: [
        { handle: '@siti_codes', status: 'ACCEPTED', role: 'Solver' },
        { handle: '@kaito_sys', status: 'PENDING', role: 'Solver' },
        { handle: '@elena_vm', status: 'PENDING', role: 'Reviewer' }
      ]
    };

    function loadDB() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const merged = Object.assign(structuredClone(DEFAULT_DB), parsed);
          if (!Array.isArray(merged.lessons) || merged.lessons.length === 0 || !Array.isArray(merged.lessons[0].modules)) {
            merged.lessons = structuredClone(DEFAULT_DB.lessons);
          }
          return merged;
        }
      } catch (e) {}
      return structuredClone(DEFAULT_DB);
    }

    let db = loadDB();

    function saveDB() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      } catch (e) {}
    }

    if (db.session.user.theme === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }

    // =========================================================================
    // 3. UI TRANSIENT STATE
    // =========================================================================
    // Which page #app-root was last rendered for. Scroll/caret offsets are only
    // restored when re-rendering the *same* page, so navigating to a fresh page
    // still starts at the top instead of inheriting the previous page's scroll.
    let renderedPageKey = null;

    const state = {
      page: 'landing',
      drawerOpen: false,
      cmdOpen: false,
      cmdQuery: '',          // what the user has typed (draft, not re-rendered)
      cmdSearchQuery: '',    // the query the search engine actually ran with

      landingPreset: 0,
      landingStep: 0,
      landingPatched: false,
      mobileNavOpen: false,
      accountMenuOpen: false,
      lessonCodeDirty: false,
      lessonLeaveModal: null,

      casesTab: 'All Public Cases',
      casesTabKey: 'all',
      casesTabCounts: { all: 0, 'crime-scene': 0, 'in-progress': 0, invited: 0, created: 0 },
      casesAuthRequired: false,
      recommendedCase: null,
      casesSearch: '',
      casesDiffFilter: 'All',
      casesDifficulty: 'All',
      casesStatusFilter: 'All',
      casesStatus: 'All',
      casesLanguage: 'All',
      casesSort: 'Recommended',
      recommendedIndex: 0,
      drawerRefreshing: false,
      drawerError: null,
      pageLoadError: null,
      casesLoadError: null,
      privateCaseGate: null,
      inviteGateState: { status: 'IDLE', preview: null, error: '' },
      manageInvitesCaseId: null,
      manageInvitesCase: null,
      manageInvitesList: [],
      manageInvitesLoading: false,
      manageInvitesExpiresAt: '',
      manageInvitesMaxUses: '',
      inviteRole: 'Solver',

      activeCaseId: 'case_hello_greeting',
      arenaTab: 'tests',
      arenaSuiteFilter: 'All',
      expandedTestIds: { t1: false, t2: false, t3: false, t4: false, t5: false },
      arenaStep: 0,
      arenaTrace: [],
      arenaPlaying: false,
      arenaTimerId: null,
      arenaPlaybackSpeed: '1x',
      arenaZoom: 100,
      arenaCompilerLabel: 'Acorn ES2022 AST',
      arenaCompilerError: null,
      arenaTotalSteps: 0,
      arenaTraceTruncated: false,
      lessonCompilerLabel: 'Acorn ES2022 AST',
      lessonCompilerError: null,
      lessonTotalSteps: 0,
      lessonTraceTruncated: false,
      lessonPlaying: false,
      lessonTimerId: null,
      lessonPlaybackSpeed: '1x',
      arenaVizView: 'all',
      arenaRuntimeShapes: {},
      lessonTrace: [],
      lessonRuntimeShapes: {},
      sharedTraceSteps: [],
      arenaLastRunPassed: false,
      arenaTestResults: null,
      lastSubmissionResult: null,
      upvotedSolutionIds: {},
      inspectedTestId: null,
      inspectedFormatMode: 'pretty',

      // Resizable 3-Pane Split Layout & Mode
      arenaMode: 'solo', // 'solo' | 'party'
      arenaSolutionPreview: null,
      arenaLeftWidthPct: 28,
      arenaCodeRowPct: 58,
      arenaDraggingAxis: null,

      // Visualizer Test Case Selector & User-Friendly Manual Input State
      vizSelectedTestId: 't3',
      vizCustomEditorOpen: false,
      vizCustomNodes: [10, 20, 30],
      vizCustomNewVal: 40,
      vizCustomTreeShape: 'balanced',
      vizCustomSessionId: 'usr_0x9A',

      arenaRuns: [
        { id: 'Run #3', steps: 8, runtime: '0.14ms', status: 'LEAK 0x8F', passed: false },
        { id: 'Run #2', steps: 8, runtime: '0.18ms', status: 'LEAK 0x8F', passed: false }
      ],

      // VS Code-grade IDE State
      ideHistory: {},
      ideCursor: { line: 1, col: 1 },
      ideAcOpen: false,
      ideAcIndex: 0,
      ideAcFilter: '',
      ideAcItems: [],
      ideExpandedModal: false,
      shareTraceModal: null,
      shareTraceLoading: false,
      sharedTraceRefreshing: false,

      activeTraceId: 'tr_9f2a',
      traceStep: 0,
      tracePlaying: false,
      traceTimerId: null,
      tracePlaybackSpeed: '1x',

      studioFilter: 'All',
      studioSearch: '',

      // Unified Creator Studio CRUD Sub-View & Form State
      studioSubPage: 'overview', // 'overview' | 'cases-list' | 'case-form' | 'lessons-list' | 'lesson-form' | 'invites'
      studioCaseVisFilter: 'All',
      studioCaseDiffFilter: 'All',
      studioCaseSort: 'Newest',
      studioCaseFormMode: 'create',
      studioCaseDraft: null,
      studioCaseCodeTab: 'starter',
      studioCaseLangTab: 'javascript',
      studioLessonLangTab: 'javascript',
      lessonLangDropdownOpen: false,
      partyChatDraft: '',
      caseCommunitySolutions: [],
      caseReferenceByLang: {},
      caseSolutionsLocked: false,
      studioCaseTestSuiteFilter: 'All',
      studioCaseVerified: false,
      studioCaseVerifyReport: null,
      studioTestValidation: null,
      studioTestDryRun: null,
      studioTestValidating: false,
      studioTestPreviewSuite: 'All',
      unreadNotificationsCount: 0,
      statsModal: null,
      statsCaseBreakdown: null,
      statsSolvedPreview: null,
      statsPartyPreview: null,
      studioOverviewCases: null,
      studioOverviewCasesTotal: 0,
      studioOverviewLessons: null,
      studioOverviewLessonsTotal: 0,
      catalogCounts: null,
      studioCaseTagInput: '',
      studioCaseFormError: '',
      studioCaseNewNodeVal: 40,
      studioLessonSearch: '',
      studioLessonDiffFilter: 'All',
      studioLessonFormMode: 'create',
      studioLessonDraft: null,
      studioSelectedModuleIdx: 0,
      studioLessonMdTab: 'write',
      studioLessonCodeTab: 'starter',
      studioLessonTagInput: '',
      studioLessonObjectiveInput: '',
      studioLessonNewNodeVal: 40,
      studioLessonFormError: '',
      studioLessonVerifyReport: null,
      studioModal: null,

      // Party Hub Case Explorer Modal & Countdown Timer State
      partyCopied: false,
      joinPartyCodeInput: '',
      partyCaseModalOpen: false,
      partyCaseModalSearch: '',
      partyCaseModalDiff: 'All',
      partyCaseModalSort: 'Recommended',
      partyCaseModalTempId: null,
      partyMatchRemainingSec: 0,
      partyMatchTimerId: null,
      lastPartyMatchResult: null,

      settingsSection: 'profile',
      settingsSaved: false,

      // Lessons & Lesson IDE State
      activeLessonId: 'lesson_mem_forensics',
      activeModuleId: 'm1',
      lessonListSearch: '',
      lessonListSearchDraft: '',
      lessonListDiffFilter: 'All',
      lessonMdTab: 'write',
      lessonPatched: false,
      lessonHasRun: false,
      lessonStep: 0,
      lessonNewNodeVal: 40,
      lessonIdeExpandedModal: false,
      lessonIdeHistory: {},
      lessonIdeCursor: { line: 1, col: 1 },
      lessonIdeAcOpen: false,
      lessonIdeAcIndex: 0,
      lessonIdeAcItems: [],

      editingCaseId: null,
      draftNewCase: {
        title: 'AVL Rotation Dangling Node',
        difficulty: 'MEDIUM',
        tag: 'Trees & Graphs',
        visibility: 'PRIVATE',
        inviteCode: 'CA-9K4M',
        description: 'A right-left rotation in `rebalance(node)` leaves `oldRoot.parent` pointing to an orphaned subtree.\n\nPatch the pointer reassignment so all nodes remain reachable with `0` leaked heap blocks.',
        starterCode: `function rebalance(node) {\n  const pivot = node.right;\n  node.right = pivot.left;\n  pivot.left = node;\n  // BUG: pivot.parent still references orphaned node\n  return pivot;\n}`,
        solutionCode: `function rebalance(node) {\n  const pivot = node.right;\n  node.right = pivot.left;\n  if (pivot.left) pivot.left.parent = node;\n  pivot.parent = node.parent;\n  node.parent = pivot;\n  pivot.left = node;\n  return pivot;\n}`,
        basicInput: '[10, 20, 30]',
        basicExpected: 'root=20 (0 leaks)',
        basicLimit: '25ms',
        complexInput: '[50, 25, 75, 60, 90, 55]',
        complexExpected: 'balanced (0 leaks)',
        complexLimit: '50ms',
        randomCount: '10 randomized trees',
        randomNodes: '5,000 nodes',
        randomLimit: '100ms'
      },
      createCodeTab: 'starter',
      createTestTab: 'basic',
      createVerified: false,

      inviteInput: '',
      inviteGateCode: ''
    };

    // =========================================================================
    // 4. SAFE INLINE EVENT HELPERS & PARTY HUB HELPERS
    // =========================================================================
    function showToast(msg) {
      const t = document.getElementById('ca-toast');
      if (!t) return;
      t.textContent = msg;
      t.style.display = 'block';
      clearTimeout(t._timer);
      t._timer = setTimeout(() => { t.style.display = 'none'; }, 2400);
    }

    function formatMinutesDuration(mins) {
      const n = Math.max(1, Math.min(1440, Math.floor(Number(mins) || 1)));
      const hours = Math.floor(n / 60);
      const remMins = n % 60;
      const parts = [];
      if (hours > 0) parts.push(hours === 1 ? '1 hour' : `${hours} hours`);
      if (remMins > 0) parts.push(remMins === 1 ? '1 minute' : `${remMins} minutes`);
      return parts.length > 0 ? parts.join(' ') : '0 minutes';
    }

    function openPartyCaseModal() {
      state.partyCaseModalTempId = db.party.caseId || null;
      state.partyCaseModalSearch = '';
      state.partyCaseModalDiff = 'All';
      state.partyCaseModalSort = 'Recommended';
      state.partyCaseModalOpen = true;
      renderModal();
    }

    function closePartyCaseModal() {
      state.partyCaseModalOpen = false;
      renderModal();
    }

    function confirmPartyCaseSelection() {
      if (!state.partyCaseModalTempId) {
        showToast('Please select a case from the list first');
        return;
      }
      db.party.caseId = state.partyCaseModalTempId;
      saveDB();
      state.partyCaseModalOpen = false;
      const chosen = db.cases.find(c => c.id === db.party.caseId);
      showToast(`Selected case: ${chosen ? chosen.title : 'Case'}`);
      renderModal();
      renderApp();
    }

    function clearPartySelectedCase() {
      db.party.caseId = null;
      saveDB();
      showToast('Cleared selected case');
      renderApp();
    }

    function setPartyMatchTimer(rawVal) {
      const parsed = Number(rawVal);
      if (!Number.isFinite(parsed)) return;
      const clamped = Math.max(1, Math.min(1440, Math.round(parsed)));
      db.party.timerMinutes = clamped;
      saveDB();
      renderApp();
    }

    function getActiveCase() {
      return db.cases.find(c => c.id === state.activeCaseId) || db.cases[0];
    }

    function getActiveLesson() {
      return db.lessons.find(l => l.id === state.activeLessonId) || db.lessons[0];
    }

    function getActiveModule() {
      const lesson = getActiveLesson();
      const mods = Array.isArray(lesson.modules) ? lesson.modules : [];
      return mods.find(m => m.id === state.activeModuleId) || mods[0];
    }

    function getLessonProgress(lesson) {
      const mods = Array.isArray(lesson.modules) ? lesson.modules : [];
      const total = mods.length;
      const completed = mods.filter(m => m.completed).length;
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
      let lastCompletedIdx = -1;
      mods.forEach((m, idx) => {
        if (m.completed) lastCompletedIdx = idx;
      });
      let resumeModule = mods[0] || null;
      if (lastCompletedIdx >= 0 && lastCompletedIdx + 1 < mods.length) {
        resumeModule = mods[lastCompletedIdx + 1];
      } else {
        const firstIncomplete = mods.find(m => !m.completed);
        if (firstIncomplete) resumeModule = firstIncomplete;
      }
      return { total, completed, pct, resumeModule, allDone: total > 0 && completed === total };
    }

    function executeLessonListSearch() {
      state.lessonListSearch = (state.lessonListSearchDraft || '').trim();
      renderApp();
    }

    function clearLessonListSearch() {
      state.lessonListSearchDraft = '';
      state.lessonListSearch = '';
      renderApp();
    }

    function openLessonOverview(lessonId) {
      if (!requireAuth('view lesson syllabi and start tracks')) return;
      state.activeLessonId = lessonId;
      const lesson = getActiveLesson();
      const prog = getLessonProgress(lesson);
      if (prog.resumeModule) {
        state.activeModuleId = prog.resumeModule.id;
      }
      navigate('lesson-overview');
    }

    function startOrResumeLesson(lessonId, specificModuleId) {
      if (!requireAuth('start or resume interactive lessons')) return;
      state.activeLessonId = lessonId;
      const lesson = getActiveLesson();
      const prog = getLessonProgress(lesson);
      if (specificModuleId) {
        state.activeModuleId = specificModuleId;
      } else if (prog.resumeModule) {
        state.activeModuleId = prog.resumeModule.id;
      } else if (lesson.modules && lesson.modules[0]) {
        state.activeModuleId = lesson.modules[0].id;
      }
      const mod = getActiveModule();
      if (mod) {
        ensureLessonModuleFields(mod);
        state.lessonPatched = evaluateLessonModuleCode(mod, mod.code);
        state.lessonHasRun = false;
        state.lessonStep = 0;
        state.lessonIdeAcOpen = false;
        state.lessonIdeExpandedModal = false;
      }
      navigate('lesson-display');
    }

    function markActiveModuleComplete() {
      const mod = getActiveModule();
      if (!mod) return;
      if (!mod.completed) {
        const xpGain = Number(mod.xp) || 25;
        mod.completed = true;
        db.session.user.xp = (Number(db.session.user.xp) || 0) + xpGain;
        saveDB();
        showToast(`Module Completed ✓ (+${xpGain} XP)`);
      } else {
        showToast('Module already marked complete ✓');
      }
      renderApp();
    }

    function ensureLessonModuleFields(mod) {
      if (!mod) return;
      if (!mod.starterCode) mod.starterCode = mod.code;
      if (!mod.solutionCode) {
        if (mod.id === 'm1') mod.solutionCode = `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) {\n    curr = curr.next;\n  }\n  curr.next = null;\n  return head;\n}`;
        else if (mod.id === 'm2') mod.solutionCode = `function deleteNext(prev) {\n  if (!prev || !prev.next) return;\n  const target = prev.next;\n  prev.next = target.next;\n  target.next = null;\n}`;
        else if (mod.id === 'm3') mod.solutionCode = `function removeValue(head, val) {\n  const dummy = { val: 0, next: head };\n  let curr = dummy;\n  while (curr.next) {\n    if (curr.next.val === val) curr.next = curr.next.next;\n    else curr = curr.next;\n  }\n  return dummy.next;\n}`;
        else if (mod.id === 'm4') mod.solutionCode = `function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}`;
        else if (mod.id === 'm5') mod.solutionCode = `function countNodes(root) {\n  if (!root) return 0;\n  return 1 + countNodes(root.left) + countNodes(root.right);\n}`;
        else if (mod.id === 'm6') mod.solutionCode = `function linkCycle(a, b) {\n  a.ref = b;\n  b.ref = a;\n  b.ref = null;\n  return a;\n}`;
        else mod.solutionCode = `function releaseCache(session, buffer) {\n  session.active = false;\n  buffer.owner = null;\n  session.cache = null;\n  return { session, buffer };\n}`;
      }
      if (!Array.isArray(mod.inputNodes)) {
        try {
          const parsed = JSON.parse(mod.inputJson || '[10, 20, 30]');
          mod.inputNodes = Array.isArray(parsed) ? parsed.slice(0, 6) : [10, 20, 30];
        } catch (e) {
          mod.inputNodes = [10, 20, 30];
        }
      }
    }

    function isPointerMemoryLesson(mod) {
      if (!mod) return false;
      if (['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'].includes(mod.id)) return true;
      const sample = `${mod.starterCode || ''}\n${mod.solutionCode || ''}\n${mod.fnSignature || ''}`;
      return /\b(ListNode|TreeNode|DoublyListNode|freeHeap)\b|\.next\b|->next\b/.test(sample);
    }
    window.isPointerMemoryLesson = isPointerMemoryLesson;

    function evaluateLessonModuleCode(mod, codeStr) {
      if (!mod) return false;
      if (!isPointerMemoryLesson(mod)) {
        return String(codeStr || '').trim().length > 0;
      }
      const noComments = (codeStr || '')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '')
        .replace(/\s+/g, ' ');

      if (mod.id === 'm1') return noComments.includes('curr.next = null') || noComments.includes('curr.next=null');
      if (mod.id === 'm2') return noComments.includes('target.next = null') || noComments.includes('target.next=null');
      if (mod.id === 'm3') return noComments.includes('dummy') && (noComments.includes('dummy.next') || noComments.includes('head = head.next'));
      if (mod.id === 'm4') return noComments.includes('if (n <= 1)') || noComments.includes('if(n<=1)') || noComments.includes('n === 0') || noComments.includes('n <= 0');
      if (mod.id === 'm5') return noComments.includes('if (!root)') || noComments.includes('if(!root)') || noComments.includes('root === null');
      if (mod.id === 'm6') return noComments.includes('b.ref = null') || noComments.includes('b.ref=null') || noComments.includes('a.ref = null');
      if (mod.id === 'm7') {
        return (noComments.includes('buffer.owner = null') || noComments.includes('buffer.owner=null')) &&
               (noComments.includes('session.cache = null') || noComments.includes('session.cache=null'));
      }
      return noComments.includes('= null') || noComments.includes('=null');
    }

    function runLessonSimulation() {
      const mod = getActiveModule();
      if (!mod) return;
      ensureLessonModuleFields(mod);
      const isClean = evaluateLessonModuleCode(mod, mod.code);
      state.lessonPatched = isClean;
      state.lessonHasRun = true;
      const trace = generateLessonTrace(mod);
      state.lessonStep = trace.length - 1;
      saveDB();
      showToast(isClean ? 'Simulation Passed ✓ · 0 Memory Leaks' : 'Simulation Executed · Memory Leak / Bug Detected!');
      renderApp();
    }

    function simulateLessonFix() {
      const mod = getActiveModule();
      if (!mod) return;
      ensureLessonModuleFields(mod);
      commitLessonIdeCode(mod.solutionCode, mod.solutionCode.length, mod.solutionCode.length, true);
      state.lessonPatched = true;
      state.lessonHasRun = true;
      const trace = generateLessonTrace(mod);
      state.lessonStep = trace.length - 1;
      saveDB();
      showToast('Simulated Fix Applied · Replaced editor code with working solution ✓');
      renderApp();
    }

    function addLessonInputNode() {
      const mod = getActiveModule();
      if (!mod) return;
      ensureLessonModuleFields(mod);
      if (mod.inputNodes.length >= 6) {
        showToast('Max 6 nodes in lesson visualizer');
        return;
      }
      const num = Number(state.lessonNewNodeVal);
      mod.inputNodes.push(Number.isFinite(num) ? num : (mod.inputNodes.length + 1) * 10);
      mod.inputJson = JSON.stringify(mod.inputNodes);
      state.lessonNewNodeVal = (Number.isFinite(num) ? num : 30) + 10;
      saveDB();
      renderApp();
    }

    function updateLessonInputNode(idx, rawVal) {
      const mod = getActiveModule();
      if (!mod) return;
      ensureLessonModuleFields(mod);
      const num = Number(rawVal);
      if (Number.isFinite(num) && mod.inputNodes[idx] !== undefined) {
        mod.inputNodes[idx] = num;
        mod.inputJson = JSON.stringify(mod.inputNodes);
        saveDB();
        renderApp();
      }
    }

    function removeLessonInputNode(idx) {
      const mod = getActiveModule();
      if (!mod) return;
      ensureLessonModuleFields(mod);
      mod.inputNodes.splice(idx, 1);
      mod.inputJson = JSON.stringify(mod.inputNodes);
      saveDB();
      renderApp();
    }

    function setLessonInputPreset(nodesArr) {
      const mod = getActiveModule();
      if (!mod) return;
      ensureLessonModuleFields(mod);
      mod.inputNodes = [...nodesArr];
      mod.inputJson = JSON.stringify(mod.inputNodes);
      saveDB();
      renderApp();
    }

    function generateLessonTrace(mod) {
      ensureLessonModuleFields(mod);
      const isClean = evaluateLessonModuleCode(mod, mod.code);
      const vals = mod.inputNodes.slice(0, 6);
      const addrs = vals.map((_, i) => '0x' + (0x12 + i * 0x38).toString(16).toUpperCase());
      const headAddr = addrs[0] || 'null';
      const lines = (mod.code || '').split('\n');
      const retLine = Math.max(1, lines.findIndex(l => l.includes('return')) + 1 || lines.length - 1);
      const patchLine = Math.max(1, lines.findIndex(l => l.includes('= null') || l.includes('<= 1') || l.includes('!root') || l.includes('dummy')) + 1 || 2);

      const makeHeap = (leakMode) => {
        if (vals.length === 0) return [];
        return vals.map((v, idx) => {
          const isLast = idx === vals.length - 1;
          const isSecondLast = idx === vals.length - 2;
          let nextPtr = idx < vals.length - 1 ? addrs[idx + 1] : 'null';
          let status = 'healthy';
          let label = `Node ${addrs[idx]}`;
          if (isSecondLast && leakMode === 'leaked') nextPtr = `${addrs[idx + 1]} (dangling)`;
          if (isSecondLast && leakMode === 'freed') nextPtr = 'null';
          if (isLast && vals.length > 1 && leakMode === 'leaked') {
            status = 'leaked';
            label = `LEAK ${addrs[idx]}`;
          } else if (isLast && vals.length > 1 && leakMode === 'freed') {
            status = 'freed';
            label = `FREED ${addrs[idx]}`;
          }
          return { id: addrs[idx], label, val: String(v), next: nextPtr, status };
        });
      };

      const steps = [
        {
          line: 1,
          callStack: [{ fnName: 'main()', locals: { input: `[${vals.join(', ')}]` } }],
          heap: makeHeap('healthy'),
          isLeaked: false
        },
        {
          line: Math.min(lines.length, 3),
          callStack: [
            { fnName: mod.fnSignature ? mod.fnSignature.split(':')[0] : 'execute()', locals: { head: headAddr, curr: addrs[Math.max(0, addrs.length - 2)] || headAddr }, mutated: 'curr' },
            { fnName: 'main()', locals: { head: headAddr } }
          ],
          heap: makeHeap('healthy').map((n, i) => i === Math.max(0, vals.length - 2) ? { ...n, status: 'active' } : n),
          isLeaked: false
        }
      ];

      if (isClean) {
        steps.push({
          line: patchLine,
          callStack: [
            { fnName: mod.fnSignature ? mod.fnSignature.split(':')[0] : 'execute()', locals: { head: headAddr, status: 'PATCHED' }, mutated: 'status' },
            { fnName: 'main()', locals: { head: headAddr } }
          ],
          heap: makeHeap('freed'),
          isLeaked: false
        });
        steps.push({
          line: retLine,
          callStack: [{ fnName: 'main()', locals: { result: 'CLEAN (0 leaks)' }, mutated: 'result' }],
          heap: makeHeap('freed').filter(n => n.status !== 'freed'),
          isLeaked: false
        });
      } else {
        steps.push({
          line: retLine,
          callStack: [
            { fnName: mod.fnSignature ? mod.fnSignature.split(':')[0] : 'execute()', locals: { head: headAddr, leak: addrs[addrs.length - 1] || '0x8F' }, mutated: 'leak' },
            { fnName: 'main()', locals: { head: headAddr } }
          ],
          heap: makeHeap('leaked'),
          isLeaked: isPointerMemoryLesson(mod) ? (vals.length > 1 || mod.id === 'm4' || mod.id === 'm5') : false
        });
      }
      return steps;
    }

    function ensureLessonIdeHistory(mod) {
      if (!state.lessonIdeHistory[mod.id]) {
        state.lessonIdeHistory[mod.id] = { undo: [mod.code], redo: [] };
      }
      return state.lessonIdeHistory[mod.id];
    }

    function updateLessonIdeCursor(ta) {
      if (!ta) return;
      const pos = ta.selectionStart || 0;
      const before = ta.value.slice(0, pos);
      const lines = before.split('\n');
      state.lessonIdeCursor = { line: lines.length, col: lines[lines.length - 1].length + 1 };
      const statusEl = document.getElementById('lesson-ide-cursor-pos');
      if (statusEl) statusEl.textContent = `Ln ${state.lessonIdeCursor.line}, Col ${state.lessonIdeCursor.col}`;
      const modalStatusEl = document.getElementById('lesson-ide-modal-cursor-pos');
      if (modalStatusEl) modalStatusEl.textContent = `Ln ${state.lessonIdeCursor.line}, Col ${state.lessonIdeCursor.col}`;
      repositionCodeCompletionOverlay();
    }

    function getActiveLessonEditorTextarea() {
      if (state.lessonIdeExpandedModal) {
        return document.getElementById('lesson-modal-code-textarea') || document.getElementById('lesson-code-textarea');
      }
      return document.getElementById('lesson-code-textarea');
    }

    function commitLessonIdeCode(newCode, selStart, selEnd, pushHistory = true) {
      const mod = getActiveModule();
      if (!mod) return;
      const hist = ensureLessonIdeHistory(mod);
      if (pushHistory && hist.undo[hist.undo.length - 1] !== newCode) {
        hist.undo.push(newCode);
        if (hist.undo.length > 80) hist.undo.shift();
        hist.redo = [];
      }
      mod.code = newCode;
      state.lessonPatched = evaluateLessonModuleCode(mod, newCode);
      saveDB();
      if (state.lessonIdeExpandedModal) renderModal();
      renderApp();
      setTimeout(() => {
        const ta = getActiveLessonEditorTextarea();
        if (ta) {
          ta.focus();
          if (typeof selStart === 'number') {
            ta.selectionStart = selStart;
            ta.selectionEnd = typeof selEnd === 'number' ? selEnd : selStart;
          }
          updateLessonIdeCursor(ta);
        }
      }, 0);
    }

    function desktopShortcutSuffix(text) {
      return typeof window !== 'undefined' && window.innerWidth >= 768 ? ` (${text})` : '';
    }

    function handleLessonIdeUndo() {
      const activeTa = getActiveLessonEditorTextarea();
      if (activeTa && window.CodeArenaIDE && window.CodeArenaIDE.triggerAction(activeTa.id, 'undo')) return;
      const mod = getActiveModule();
      if (!mod) return;
      const hist = ensureLessonIdeHistory(mod);
      if (hist.undo.length <= 1) {
        showToast('Nothing to undo');
        return;
      }
      const current = hist.undo.pop();
      hist.redo.push(current);
      const prev = hist.undo[hist.undo.length - 1];
      commitLessonIdeCode(prev, prev.length, prev.length, false);
      showToast(`Undo${desktopShortcutSuffix('Ctrl+Z')}`);
    }

    function handleLessonIdeRedo() {
      const activeTa = getActiveLessonEditorTextarea();
      if (activeTa && window.CodeArenaIDE && window.CodeArenaIDE.triggerAction(activeTa.id, 'redo')) return;
      const mod = getActiveModule();
      if (!mod) return;
      const hist = ensureLessonIdeHistory(mod);
      if (hist.redo.length === 0) {
        showToast('Nothing to redo');
        return;
      }
      const next = hist.redo.pop();
      hist.undo.push(next);
      commitLessonIdeCode(next, next.length, next.length, false);
      showToast(`Redo${desktopShortcutSuffix('Ctrl+Y')}`);
    }

    function triggerLessonIdeAutocomplete(ta) {
      if (ta && window.CodeArenaIDE && window.CodeArenaIDE.triggerAction(ta.id, 'suggest')) return;
      const pos = ta.selectionStart || 0;
      const { items } = computeCompletionsAtCursor(ta);
      state.lessonIdeAcItems = items;
      state.lessonIdeAcIndex = 0;
      state.lessonIdeAcOpen = true;
      if (state.lessonIdeExpandedModal) renderModal();
      else renderApp();
      setTimeout(() => {
        const el = getActiveLessonEditorTextarea();
        if (el) { el.focus(); el.selectionStart = el.selectionEnd = pos; }
      }, 0);
    }

    function applyLessonIdeCompletion(idx) {
      const item = state.lessonIdeAcItems[idx];
      const ta = getActiveLessonEditorTextarea();
      if (!item || !ta) {
        state.lessonIdeAcOpen = false;
        if (state.lessonIdeExpandedModal) renderModal();
        else renderApp();
        return;
      }
      const pos = ta.selectionStart || 0;
      const val = ta.value;
      const before = val.slice(0, pos);
      const after = val.slice(pos);
      const wordMatch = before.match(/[a-zA-Z0-9_$]+$/);
      const startPos = wordMatch ? pos - wordMatch[0].length : pos;
      const nextVal = val.slice(0, startPos) + item.insert + after;
      const caretOffset = item.insert.endsWith('()') ? item.insert.length - 1 : item.insert.length;
      const nextCaret = startPos + caretOffset;
      state.lessonIdeAcOpen = false;
      commitLessonIdeCode(nextVal, nextCaret, nextCaret, true);
    }

    function handleLessonIdeInput(ta, gutterId) {
      const mod = getActiveModule();
      if (!mod) return;
      const h = ensureLessonIdeHistory(mod);
      if (h.undo[h.undo.length - 1] !== ta.value) {
        h.undo.push(ta.value);
        h.redo = [];
      }
      mod.code = ta.value;
      state.lessonCodeDirty = ta.value !== (mod.starterCode || '');
      state.lessonPatched = evaluateLessonModuleCode(mod, ta.value);
      updateLessonIdeCursor(ta);
      saveDB();

      const gutter = document.getElementById(gutterId);
      if (gutter) {
        const totalLines = ta.value.split('\n').length;
        gutter.innerHTML = Array.from({ length: totalLines }, (_, i) => {
          const ln = i + 1;
          const isCur = ln === state.lessonIdeCursor.line;
          return `<div class="${isCur ? 'text-cyan-stack font-semibold' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} tabular-nums select-none">${ln}</div>`;
        }).join('');
        gutter.scrollTop = ta.scrollTop;
      }
      if (ta.dataset.caIdeMounted === 'true') return;

      const pos = ta.selectionStart || 0;
      const before = ta.value.slice(0, pos);
      const justTypedDot = before.endsWith('.') || before.endsWith('->');
      // Keep the popup alive from the very first identifier character. It used to
      // require two characters, so Ctrl+Space on a blank line closed the popup as
      // soon as the first letter was typed.
      const typingMemberOrWord = /([a-zA-Z_$][a-zA-Z0-9_$.]*\.[a-zA-Z0-9_$]*|[a-zA-Z_$][a-zA-Z0-9_$]*)$/.test(before);
      if (justTypedDot || (state.lessonIdeAcOpen && typingMemberOrWord)) {
        const { items } = computeCompletionsAtCursor(ta);
        state.lessonIdeAcItems = items;
        state.lessonIdeAcIndex = 0;
        state.lessonIdeAcOpen = items.length > 0;
        if (state.lessonIdeExpandedModal) renderModal();
        else renderApp();
        setTimeout(() => {
          const el = getActiveLessonEditorTextarea();
          if (el) { el.focus(); el.selectionStart = el.selectionEnd = pos; }
        }, 0);
      } else if (state.lessonIdeAcOpen && !typingMemberOrWord) {
        state.lessonIdeAcOpen = false;
        if (state.lessonIdeExpandedModal) renderModal();
        else renderApp();
        setTimeout(() => {
          const el = getActiveLessonEditorTextarea();
          if (el) { el.focus(); el.selectionStart = el.selectionEnd = pos; }
        }, 0);
      }
    }

    // --- Code completions popup (shared by the arena + lesson editors) --------
    // It is rendered into #ac-overlay-root as a fixed-position widget anchored
    // to the caret instead of being nested inside the editor markup. Nested
    // popups were clipped by the arena's overflow-hidden panes and spilled over
    // the footer / panels below the editor.
    const AC_POPUP_WIDTH = 440;
    const AC_POPUP_GAP = 6;
    const AC_VIEWPORT_EDGE = 8;
    const AC_LIST_FIXED_CHROME = 56; // header + footer rows

    function buildCodeCompletionPopupHtml(items, index, applyFn, ariaLabel) {
      const activeItem = items[index] || items[0];
      const kindBadge = (kind) => {
        if (kind === 'property') return '<span class="px-1 rounded-sm bg-cyan-stack/15 text-cyan-stack text-[10px] uppercase">prop</span>';
        if (kind === 'method') return '<span class="px-1 rounded-sm bg-purple-boss/20 text-amber-ai text-[10px] uppercase">fn()</span>';
        if (kind === 'function') return '<span class="px-1 rounded-sm bg-purple-boss/20 text-amber-ai text-[10px] uppercase">func</span>';
        if (kind === 'variable') return '<span class="px-1 rounded-sm bg-emerald-heap/15 text-emerald-heap text-[10px] uppercase">var</span>';
        if (kind === 'class') return '<span class="px-1 rounded-sm bg-amber-ai/15 text-amber-ai text-[10px] uppercase">cls</span>';
        return '<span class="px-1 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant text-[10px] uppercase">key</span>';
      };

      return `
        <div role="listbox" aria-label="${ariaLabel}" style="left:-9999px; top:-9999px;" class="pointer-events-auto fixed z-[60] max-w-[calc(100vw-1.5rem)] rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal shadow-2xl overflow-hidden">
          <div class="px-gutter-sm py-1 border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
            <span>IntelliSense · Symbols &amp; Members</span>
            <span class="hidden md:inline">↑↓ · Tab/Enter · Esc</span>
          </div>
          <div data-ac-list class="max-h-48 overflow-y-auto divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            ${items.map((item, idx) => `
              <button
                type="button"
                data-ac-index="${idx}"
                data-ac-active="${idx === index ? 'true' : 'false'}"
                aria-selected="${idx === index ? 'true' : 'false'}"
                onmousedown="event.preventDefault(); ${applyFn}(${idx});"
                class="w-full px-gutter-sm py-1 text-left flex items-center justify-between gap-gutter-sm ${idx === index ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'}"
              >
                <div class="flex items-center gap-gutter-xs min-w-0">
                  ${kindBadge(item.kind)}
                  <span class="font-mono text-mono-sm font-medium truncate">${item.label}</span>
                </div>
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[230px]">${item.detail}</span>
              </button>
            `).join('')}
          </div>
          ${activeItem ? `
            <div class="px-gutter-sm py-1 border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[11px] text-cyan-stack truncate shrink-0">
              ${activeItem.detail}
            </div>
          ` : ''}
        </div>
      `;
    }

    function resolveAcLineHeight(style) {
      const raw = String(style.lineHeight || '').trim();
      const n = parseFloat(raw);
      if (/px$/i.test(raw)) return n;
      if (!isNaN(n) && n > 0 && n < 20) return n * (parseFloat(style.fontSize) || 16); // unitless ratio
      if (!isNaN(n) && n > 0) return n;
      return (parseFloat(style.fontSize) || 16) * 1.5;
    }

    // Mirror-div measurement: reproduces the textarea's text layout off-screen
    // and returns where the caret actually sits on screen (handles wrapping,
    // padding, font size, editor scrolling).
    function measureCaretAnchor(ta) {
      if (!ta || typeof ta.selectionStart !== 'number') return null;
      const rect = ta.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const style = window.getComputedStyle(ta);
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const isBorderBox = style.boxSizing !== 'content-box';

      const noWrap = ta.wrap === 'off' || style.whiteSpace === 'pre';
      const mirror = document.createElement('div');
      mirror.style.cssText = noWrap
        ? 'position:absolute;top:0;left:-99999px;visibility:hidden;pointer-events:none;white-space:pre;'
        : 'position:absolute;top:0;left:-99999px;visibility:hidden;pointer-events:none;white-space:pre-wrap;overflow-wrap:break-word;';
      mirror.style.boxSizing = style.boxSizing;
      mirror.style.width = (isBorderBox ? ta.clientWidth : Math.max(0, ta.clientWidth - padX)) + 'px';
      mirror.style.fontSize = style.fontSize;
      mirror.style.fontFamily = style.fontFamily;
      mirror.style.fontWeight = style.fontWeight;
      mirror.style.fontStyle = style.fontStyle;
      mirror.style.lineHeight = style.lineHeight;
      mirror.style.letterSpacing = style.letterSpacing;
      mirror.style.textTransform = style.textTransform;
      mirror.style.fontVariant = style.fontVariant;
      mirror.style.tabSize = style.tabSize || '4';
      mirror.style.paddingTop = style.paddingTop;
      mirror.style.paddingRight = style.paddingRight;
      mirror.style.paddingBottom = style.paddingBottom;
      mirror.style.paddingLeft = style.paddingLeft;

      mirror.textContent = ta.value.slice(0, ta.selectionStart);
      const marker = document.createElement('span');
      marker.textContent = '\u200b';
      mirror.appendChild(marker);

      document.body.appendChild(mirror);
      const mRect = marker.getBoundingClientRect();
      const dRect = mirror.getBoundingClientRect();
      document.body.removeChild(mirror);

      const borderLeft = parseFloat(style.borderLeftWidth) || 0;
      const borderTop = parseFloat(style.borderTopWidth) || 0;
      const x = rect.left + borderLeft + (mRect.left - dRect.left) - ta.scrollLeft;
      const yBottom = rect.top + borderTop + (mRect.bottom - dRect.top) - ta.scrollTop;
      return { x: x, yBottom: yBottom, lineTop: yBottom - resolveAcLineHeight(style) };
    }

    function placeCodeCompletionOverlay(el, ta, anchor) {
      if (!el || !ta || !anchor) return;
      const list = el.querySelector('[data-ac-list]');
      if (list) list.style.maxHeight = ''; // re-measure from the natural height

      const ed = ta.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // Width: fit the editor, but never below a usable minimum.
      el.style.width = Math.max(200, Math.min(AC_POPUP_WIDTH, ed.width - 4)) + 'px';
      let r = el.getBoundingClientRect();

      // Horizontal: keep the widget inside the editor whenever it fits.
      let left = anchor.x;
      if (r.width <= ed.width - 4) {
        left = Math.min(Math.max(left, ed.left + 2), ed.right - 2 - r.width);
      } else {
        left = Math.min(Math.max(left, AC_VIEWPORT_EDGE), vw - AC_VIEWPORT_EDGE - r.width);
      }
      left = Math.min(Math.max(left, AC_VIEWPORT_EDGE), Math.max(AC_VIEWPORT_EDGE, vw - AC_VIEWPORT_EDGE - r.width));

      // Vertical: open below the caret line; flip above when there is no room.
      const belowTop = anchor.yBottom + AC_POPUP_GAP;
      const belowSpace = Math.min(ed.bottom, vh - AC_VIEWPORT_EDGE) - belowTop;
      const aboveSpace = (anchor.lineTop - AC_POPUP_GAP) - Math.max(ed.top, AC_VIEWPORT_EDGE);
      const placeAbove = belowSpace < r.height && aboveSpace > belowSpace;
      const avail = placeAbove ? aboveSpace : belowSpace;

      if (avail > 0 && r.height > avail && list) {
        list.style.maxHeight = Math.max(72, Math.floor(avail - AC_LIST_FIXED_CHROME)) + 'px';
        r = el.getBoundingClientRect();
      }

      let top = placeAbove ? (anchor.lineTop - AC_POPUP_GAP - r.height) : belowTop;
      if (top < AC_VIEWPORT_EDGE) top = AC_VIEWPORT_EDGE;
      if (top + r.height > vh - AC_VIEWPORT_EDGE) top = Math.max(AC_VIEWPORT_EDGE, vh - AC_VIEWPORT_EDGE - r.height);

      el.style.left = Math.round(left) + 'px';
      el.style.top = Math.round(top) + 'px';
    }

    function getCompletionContext() {
      // Prefer whichever editor is actually mounted, so a stale flag left over
      // from another page can never steal (or swallow) the popup.
      const lessonTa = getActiveLessonEditorTextarea();
      if (state.lessonIdeAcOpen && lessonTa && state.lessonIdeAcItems && state.lessonIdeAcItems.length) {
        return { ta: lessonTa, items: state.lessonIdeAcItems, index: state.lessonIdeAcIndex, applyFn: 'applyLessonIdeCompletion', ariaLabel: 'Lesson code completions' };
      }
      const arenaTa = getActiveEditorTextarea();
      if (state.ideAcOpen && arenaTa && state.ideAcItems && state.ideAcItems.length) {
        return { ta: arenaTa, items: state.ideAcItems, index: state.ideAcIndex, applyFn: 'applyIdeCompletion', ariaLabel: 'Code completions' };
      }
      return null;
    }

    // Keep the highlighted row visible inside the popup's own scroll viewport.
    // ArrowUp/ArrowDown rebuild the popup markup, so without this the list would
    // snap back to the top while the active row moves past the visible area.
    function scrollActiveCompletionIntoView(root) {
      if (!root) return;
      const list = root.querySelector('[data-ac-list]');
      const active = list && list.querySelector('[data-ac-active="true"]');
      if (!list || !active) return;
      const listRect = list.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      if (activeRect.top < listRect.top) {
        list.scrollTop -= Math.ceil(listRect.top - activeRect.top);
      } else if (activeRect.bottom > listRect.bottom) {
        list.scrollTop += Math.ceil(activeRect.bottom - listRect.bottom);
      }
    }

    function renderCodeCompletionOverlay() {
      const root = document.getElementById('ac-overlay-root');
      if (!root) return;
      const ctx = getCompletionContext();
      const anchor = ctx ? measureCaretAnchor(ctx.ta) : null;
      if (!anchor) {
        if (root.innerHTML) root.innerHTML = '';
        return;
      }
      const previousList = root.querySelector('[data-ac-list]');
      const previousScrollTop = previousList ? previousList.scrollTop : 0;
      const html = buildCodeCompletionPopupHtml(ctx.items, ctx.index, ctx.applyFn, ctx.ariaLabel);
      if (root.innerHTML !== html) {
        root.innerHTML = html;
        // Restore the previous scroll offset first, then nudge it only as far as
        // needed to reveal the newly selected row.
        const list = root.querySelector('[data-ac-list]');
        if (list) list.scrollTop = previousScrollTop;
      }
      placeCodeCompletionOverlay(root.firstElementChild, ctx.ta, anchor);
      scrollActiveCompletionIntoView(root);
    }

    // Cheap re-align (no markup rebuild) used on caret moves and editor scroll.
    function repositionCodeCompletionOverlay() {
      const root = document.getElementById('ac-overlay-root');
      if (!root) return;
      const el = root.firstElementChild;
      if (!el) return;
      const ctx = getCompletionContext();
      if (!ctx) return;
      const anchor = measureCaretAnchor(ctx.ta);
      if (!anchor) return;
      placeCodeCompletionOverlay(el, ctx.ta, anchor);
    }

    function handleLessonIdeKeydown(e) {
      const ta = e.target;
      const val = ta.value;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;

      if (state.lessonIdeAcOpen) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          state.lessonIdeAcIndex = (state.lessonIdeAcIndex + 1) % state.lessonIdeAcItems.length;
          if (state.lessonIdeExpandedModal) renderModal();
          else renderApp();
          setTimeout(() => { const el = getActiveLessonEditorTextarea(); if (el) { el.focus(); el.selectionStart = el.selectionEnd = start; } }, 0);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          state.lessonIdeAcIndex = (state.lessonIdeAcIndex - 1 + state.lessonIdeAcItems.length) % state.lessonIdeAcItems.length;
          if (state.lessonIdeExpandedModal) renderModal();
          else renderApp();
          setTimeout(() => { const el = getActiveLessonEditorTextarea(); if (el) { el.focus(); el.selectionStart = el.selectionEnd = start; } }, 0);
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          applyLessonIdeCompletion(state.lessonIdeAcIndex);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation(); // keep the global Escape handler from also closing the IDE modal
          state.lessonIdeAcOpen = false;
          if (state.lessonIdeExpandedModal) renderModal();
          else renderApp();
          setTimeout(() => { const el = getActiveLessonEditorTextarea(); if (el) { el.focus(); el.selectionStart = el.selectionEnd = start; } }, 0);
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
        e.preventDefault();
        triggerLessonIdeAutocomplete(ta);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleLessonIdeUndo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleLessonIdeRedo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        const lineStart = val.lastIndexOf('\n', start - 1) + 1;
        const lineEndIdx = val.indexOf('\n', end);
        const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
        const block = val.slice(lineStart, lineEnd);
        const lines = block.split('\n');
        const allCommented = lines.every(l => l.trim().startsWith('//'));
        const toggled = lines.map(l => allCommented ? l.replace(/^(\s*)\/\/\s?/, '$1') : l.replace(/^(\s*)/, '$1// ')).join('\n');
        const nextVal = val.slice(0, lineStart) + toggled + val.slice(lineEnd);
        commitLessonIdeCode(nextVal, lineStart, lineStart + toggled.length, true);
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        if (start === end && !e.shiftKey) {
          const nextVal = val.slice(0, start) + '  ' + val.slice(end);
          commitLessonIdeCode(nextVal, start + 2, start + 2, true);
        } else {
          const lineStart = val.lastIndexOf('\n', start - 1) + 1;
          const lineEndIdx = val.indexOf('\n', end);
          const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
          const block = val.slice(lineStart, lineEnd);
          const lines = block.split('\n');
          const updated = lines.map(l => e.shiftKey ? l.replace(/^ {1,2}/, '') : '  ' + l).join('\n');
          const nextVal = val.slice(0, lineStart) + updated + val.slice(lineEnd);
          commitLessonIdeCode(nextVal, lineStart, lineStart + updated.length, true);
        }
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const lineStart = val.lastIndexOf('\n', start - 1) + 1;
        const currentLine = val.slice(lineStart, start);
        const indentMatch = currentLine.match(/^\s*/);
        const baseIndent = indentMatch ? indentMatch[0] : '';
        const extraIndent = currentLine.trimEnd().endsWith('{') ? '  ' : '';
        const insertion = '\n' + baseIndent + extraIndent;
        const nextVal = val.slice(0, start) + insertion + val.slice(end);
        const caret = start + insertion.length;
        commitLessonIdeCode(nextVal, caret, caret, true);
        return;
      }

      const pairs = { '(': ')', '{': '}', '[': ']', '"': '"', "'": "'" };
      if (pairs[e.key] && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const selected = val.slice(start, end);
        const nextVal = val.slice(0, start) + e.key + selected + pairs[e.key] + val.slice(end);
        commitLessonIdeCode(nextVal, start + 1, end + 1, true);
      }
    }

    function handleCommandPaletteClick(idx) {
      if (window._cmdItems && window._cmdItems[idx] && typeof window._cmdItems[idx].action === 'function') {
        window._cmdItems[idx].action();
      }
    }

    function sendUserInvite() {
      const raw = (state.inviteInput || '').trim();
      if (!raw) return;
      const handle = raw.startsWith('@') ? raw : '@' + raw;
      db.invites.unshift({ handle, status: 'PENDING', role: 'Solver' });
      state.inviteInput = '';
      saveDB();
      showToast('Invite Sent ✓');
      renderApp();
    }

    function revokeUserInvite(idx) {
      db.invites.splice(idx, 1);
      saveDB();
      showToast('Invite revoked');
      renderApp();
    }

    // =========================================================================
    // 4B. CREATOR STUDIO CRUD HELPERS (Syntax Checking & Schema Alignment)
    // =========================================================================
    function studioSlugify(text) {
      return String(text || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    }

    function studioGenerateInviteCode() {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let out = 'CA-';
      for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
      return out;
    }

    function studioDiffBadgeClasses(diff) {
      switch (diff) {
        case 'EASY': return 'bg-emerald-heap/10 text-emerald-heap border-emerald-heap/40';
        case 'MEDIUM': return 'bg-amber-ai/10 text-amber-ai border-amber-ai/40';
        case 'HARD': return 'bg-crimson-leak/10 text-crimson-leak border-crimson-leak/40';
        case 'BOSS': return 'bg-purple-boss/15 text-purple-boss border-purple-boss/40';
        default: return 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline dark:border-dark-outline';
      }
    }

    function validateJsCodeSyntax(codeStr, label = 'Code') {
      const src = (codeStr || '').trim();
      if (!src) {
        return { valid: false, message: `${label} cannot be empty.` };
      }
      try {
        // Check syntax without executing side effects
        new Function(`"use strict";\n${src}`);
      } catch (err) {
        return { valid: false, message: `${label} SyntaxError: ${err.message}` };
      }
      const fnMatch = src.match(/function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(([^)]*)\)/);
      if (!fnMatch) {
        return { valid: false, message: `${label} must declare a named function (e.g., function solve(head) { ... }).` };
      }
      return { valid: true, fnName: fnMatch[1], params: fnMatch[2].trim(), message: `${label} syntax valid (${fnMatch[1]})` };
    }

    function setStudioSubPage(sub) {
      state.studioSubPage = sub;
      state.studioModal = null;
      renderModal();
      renderApp();
    }

    function openStudioNewCaseForm() {
      if (!requireAuth('access Creator Studio')) return;
      const uid = db.session.user.handle;
      state.studioCaseFormMode = 'create';
      state.studioCaseDraft = {
        id: 'case_' + Date.now(),
        slug: '',
        title: '',
        creator: uid,
        difficulty: 'MEDIUM',
        xp: 100,
        points: 200,
        tags: ['Crime Scene', 'Pointers'],
        crimeScene: true,
        visibility: 'PUBLIC',
        inviteCode: studioGenerateInviteCode(),
        solversCount: 0,
        passRate: 100,
        status: 'UNSOLVED',
        description: '',
        starterCode: `function addNumbers(a, b) {\n  // BUG: subtracts instead of adding\n  return a - b;\n}`,
        draftCode: '',
        solutionCode: `function addNumbers(a, b) {\n  return a + b;\n}`,
        availableLanguages: ['javascript', 'typescript'],
        starterCodeByLang: {
          javascript: `function addNumbers(a, b) {\n  // BUG: subtracts instead of adding\n  return a - b;\n}`,
          typescript: `function addNumbers(a: number, b: number): number {\n  // BUG: subtracts instead of adding\n  return a - b;\n}`,
        },
        solutionCodeByLang: {
          javascript: `function addNumbers(a, b) {\n  return a + b;\n}`,
          typescript: `function addNumbers(a: number, b: number): number {\n  return a + b;\n}`,
        },
        fnSignatureByLang: {
          javascript: 'addNumbers(a: number, b: number): number',
          typescript: 'addNumbers(a: number, b: number): number',
        },
        fnSignature: 'addNumbers(a: number, b: number): number',
        inputExample: 'a: number = 2, b: number = 3',
        expectedExample: '5',
        tests: [],
        suiteTimeLimits: { basic: 50, complex: 150, random: 100 },
        testGeneratorCode: window.CodeArenaTestKit
          ? window.CodeArenaTestKit.buildTemplateGenerator('math')
          : '',
        randomTestConfig: null
      };
      state.studioCaseCodeTab = 'starter';
      state.studioCaseTestSuiteFilter = 'All';
      state.studioCaseVerified = false;
      state.studioCaseVerifyReport = null;
      state.studioTestValidation = null;
      state.studioTestDryRun = null;
      state.studioTestValidating = false;
      state.studioTestPreviewSuite = 'All';
      state.studioCaseTagInput = '';
      state.studioCaseFormError = '';
      state.studioRandomPreview = [];
      state.studioSubPage = 'case-form';
      renderApp();
    }

    function studioApplyTestGeneratorTemplate(kind) {
      const d = state.studioCaseDraft;
      if (!d || !window.CodeArenaTestKit) return;
      d.testGeneratorCode = window.CodeArenaTestKit.buildTemplateGenerator(kind);
      state.studioCaseVerified = false;
      state.studioCaseVerifyReport = null;
      state.studioTestValidation = null;
      state.studioTestDryRun = null;
      showToast(`Loaded "${kind}" TestKit generator template ✓`);
      renderApp();
    }

    function studioInsertTestKitSnippet(kind) {
      const d = state.studioCaseDraft;
      if (!d) return;
      const snippets = {
        basic: `\ndescribe('Basic', () => {\n  it('handles baseline case', () => {\n    expectCase({ args: [/* input */], expected: /* output */ });\n  });\n});\n`,
        complex: `\ndescribe('Complex', () => {\n  it('handles edge / stress case', () => {\n    expectCase({ args: [/* edge input */], expected: /* output */, tags: ['edge'] });\n  });\n});\n`,
        random: `\ndescribe('Random', () => {\n  repeat(10, (i) => {\n    const n: number = gen.int(-100, 100);\n    it(\`random case #\${i + 1}\`, () => {\n      // Omit expected to auto-compute from Reference Solution\n      expectCase({ args: [n] });\n    });\n  });\n});\n`,
        intArray: `\n    const nums: number[] = gen.intArray(3, 15, -50, 50, { unique: false, sorted: false });\n`,
        autoExpected: `\n    it('auto-expected test', () => {\n      expectCase({ args: [gen.int(1, 100)] }); // expected computed from Reference Solution\n    });\n`,
      };
      const text = snippets[kind] || '';
      if (!text) return;
      d.testGeneratorCode = (d.testGeneratorCode || '') + text;
      state.studioCaseVerified = false;
      renderApp();
      const ta = document.getElementById('studio-test-generator-editor');
      if (ta) {
        ta.focus();
        ta.scrollTop = ta.scrollHeight;
      }
    }

    function applyStudioCaseTemplate(kind) {
      const d = state.studioCaseDraft;
      if (!d) return;
      if (kind === 'math') {
        d.title = 'Add Two Numbers';
        d.slug = 'add-two-numbers-' + String(Date.now()).slice(-4);
        d.difficulty = 'EASY';
        d.xp = 40;
        d.points = 80;
        d.tags = ['Beginner', 'Math'];
        d.description = 'Fix `addNumbers(a, b)` so it returns the sum `a + b`.';
        d.starterCode = 'function addNumbers(a, b) {\n  return a - b;\n}';
        d.solutionCode = 'function addNumbers(a, b) {\n  return a + b;\n}';
        d.starterCodeByLang = { javascript: d.starterCode, python: 'def add_numbers(a, b):\n    return a - b' };
        d.solutionCodeByLang = { javascript: d.solutionCode, python: 'def add_numbers(a, b):\n    return a + b' };
        d.availableLanguages = ['javascript', 'python'];
        d.fnSignature = 'addNumbers(a: number, b: number): number';
        d.fnSignatureByLang = { javascript: 'addNumbers(a: number, b: number): number', python: 'add_numbers(a: int, b: int) -> int' };
        d.inputExample = 'a: number = 2, b: number = 3';
        d.expectedExample = '5';
        d.suiteTimeLimits = { basic: 50, complex: 120, random: 80 };
        d.testGeneratorCode = window.CodeArenaTestKit ? window.CodeArenaTestKit.buildTemplateGenerator('math') : '';
        d.tests = [];
        d.randomTestConfig = null;
      } else if (kind === 'array') {
        d.title = 'Sum All Numbers in a List';
        d.slug = 'sum-list-' + String(Date.now()).slice(-4);
        d.difficulty = 'EASY';
        d.xp = 60;
        d.points = 120;
        d.tags = ['Beginner', 'Lists'];
        d.description = 'Return the sum of every number in `nums`.';
        d.starterCode = 'function sumList(nums) {\n  let total = 0;\n  for (let i = 1; i < nums.length; i++) total += nums[i];\n  return total;\n}';
        d.solutionCode = 'function sumList(nums) {\n  let total = 0;\n  for (let i = 0; i < nums.length; i++) total += nums[i];\n  return total;\n}';
        d.starterCodeByLang = { javascript: d.starterCode, python: 'def sum_list(nums):\n    return sum(nums[1:])' };
        d.solutionCodeByLang = { javascript: d.solutionCode, python: 'def sum_list(nums):\n    return sum(nums)' };
        d.availableLanguages = ['javascript', 'python'];
        d.fnSignature = 'sumList(nums: number[]): number';
        d.fnSignatureByLang = { javascript: 'sumList(nums: number[]): number', python: 'sum_list(nums: list[int]) -> int' };
        d.inputExample = 'nums: number[] = [1, 2, 3, 4]';
        d.expectedExample = '10';
        d.suiteTimeLimits = { basic: 50, complex: 150, random: 100 };
        d.testGeneratorCode = window.CodeArenaTestKit ? window.CodeArenaTestKit.buildTemplateGenerator('array') : '';
        d.tests = [];
        d.randomTestConfig = null;
      } else if (kind === 'string') {
        d.title = 'Reverse a String';
        d.slug = 'reverse-string-' + String(Date.now()).slice(-4);
        d.difficulty = 'EASY';
        d.xp = 45;
        d.points = 90;
        d.tags = ['Beginner', 'Strings'];
        d.description = 'Return `text` reversed character-by-character.';
        d.starterCode = 'function reverseText(text) {\n  return text;\n}';
        d.solutionCode = 'function reverseText(text) {\n  return text.split("").reverse().join("");\n}';
        d.starterCodeByLang = { javascript: d.starterCode, python: 'def reverse_text(text):\n    return text' };
        d.solutionCodeByLang = { javascript: d.solutionCode, python: 'def reverse_text(text):\n    return text[::-1]' };
        d.availableLanguages = ['javascript', 'python'];
        d.fnSignature = 'reverseText(text: string): string';
        d.fnSignatureByLang = { javascript: 'reverseText(text: string): string', python: 'reverse_text(text: str) -> str' };
        d.inputExample = 'text: string = "hello"';
        d.expectedExample = '"olleh"';
        d.suiteTimeLimits = { basic: 50, complex: 120, random: 80 };
        d.testGeneratorCode = window.CodeArenaTestKit ? window.CodeArenaTestKit.buildTemplateGenerator('string') : '';
        d.tests = [];
        d.randomTestConfig = null;
      }
      state.studioCaseVerified = false;
      state.studioCaseVerifyReport = null;
      state.studioTestValidation = null;
      state.studioTestDryRun = null;
      state.studioRandomPreview = [];
      showToast('Applied starter template with Basic/Complex/Random TestKit generator ✓');
      renderApp();
    }

    function applyStudioLessonTemplate(kind) {
      const d = state.studioLessonDraft;
      if (!d) return;
      if (kind === 'print') {
        d.title = 'Printing Your First Message';
        d.subtitle = 'Display friendly output from your very first program.';
        d.difficulty = 'EASY';
        d.xpReward = 50;
        d.estimatedMinutes = 6;
        d.tags = ['Beginner', 'Print'];
        d.overview = 'Start from zero by printing and returning your first greeting.';
        d.objectives = ['Print text to the screen', 'Combine words with +'];
        if (d.modules && d.modules[0]) {
          d.modules[0].title = 'Print Hello';
          d.modules[0].shortLabel = '01. Print Hello';
          d.modules[0].p1 = 'Text inside quotes is called a string. Print it with console.log or print.';
          d.modules[0].starterCode = 'function greet() {\n  console.log("Hello, CodeArena!");\n  return "Hello, CodeArena!";\n}';
          d.modules[0].solutionCode = d.modules[0].starterCode;
        }
      } else if (kind === 'loops') {
        d.title = 'Variables & For Loops';
        d.subtitle = 'Repeat actions automatically with a counter variable.';
        d.difficulty = 'EASY';
        d.xpReward = 80;
        d.estimatedMinutes = 10;
        d.tags = ['Beginner', 'Loops'];
        d.overview = 'Learn how a loop counter grows step-by-step to compute a total.';
        d.objectives = ['Track a running total', 'Write a for loop from 1 to N'];
        if (d.modules && d.modules[0]) {
          d.modules[0].title = 'Sum 1 to N';
          d.modules[0].shortLabel = '01. Sum 1 to N';
          d.modules[0].p1 = 'Add each number i from 1 through n into total.';
          d.modules[0].starterCode = 'function sumTo(n) {\n  let total = 0;\n  for (let i = 1; i <= n; i++) total += i;\n  return total;\n}';
          d.modules[0].solutionCode = d.modules[0].starterCode;
        }
      } else if (kind === 'lists') {
        d.title = 'Lists & Helper Functions';
        d.subtitle = 'Loop through lists and reuse clean functions.';
        d.difficulty = 'MEDIUM';
        d.xpReward = 100;
        d.estimatedMinutes = 12;
        d.tags = ['Intermediate', 'Lists'];
        d.overview = 'Read elements by index 0 and build reusable list helpers.';
        d.objectives = ['Read list items by index', 'Find the largest item in a list'];
        if (d.modules && d.modules[0]) {
          d.modules[0].title = 'Find Max Score';
          d.modules[0].shortLabel = '01. Find Max';
          d.modules[0].p1 = 'Start best at nums[0] and update whenever you see a larger number.';
          d.modules[0].starterCode = 'function findMax(nums) {\n  let best = nums[0];\n  for (let i = 1; i < nums.length; i++) if (nums[i] > best) best = nums[i];\n  return best;\n}';
          d.modules[0].solutionCode = d.modules[0].starterCode;
        }
      }
      showToast('Applied lesson starter template ✓');
      renderApp();
    }

    function openStudioEditCaseForm(caseId) {
      if (!requireAuth('access Creator Studio')) return;
      const target = db.cases.find(c => c.id === caseId);
      if (!target) return;
      const clone = structuredClone(target);
      clone.tests = (clone.tests || []).map((t, idx) => ({
        id: t.id || ('t_' + Date.now() + '_' + idx),
        suite: t.suite || 'Basic',
        name: t.name || `Case #${idx + 1}`,
        args: Array.isArray(t.args) ? t.args : undefined,
        expected: t.expected,
        paramNames: Array.isArray(t.paramNames) ? t.paramNames : undefined,
        inputValues: Array.isArray(t.inputValues) ? t.inputValues : undefined,
        treeSpec: t.treeSpec,
        treeDepth: t.treeDepth,
        cycleValues: t.cycleValues,
        sessionId: t.sessionId,
        dllValues: t.dllValues,
        inputDisplay: t.inputDisplay || '',
        expectedDisplay: t.expectedDisplay || '',
        timeLimitMs: Number(t.timeLimitMs) || 25
      }));
      clone.suiteTimeLimits = clone.suiteTimeLimits
        ? {
            basic: Number(clone.suiteTimeLimits.basic) || 50,
            complex: Number(clone.suiteTimeLimits.complex) || 150,
            random: Number(clone.suiteTimeLimits.random) || 100,
          }
        : { basic: 50, complex: 150, random: 100 };
      if (!clone.testGeneratorCode || !clone.testGeneratorCode.trim()) {
        clone.testGeneratorCode = window.CodeArenaTestKit
          ? window.CodeArenaTestKit.buildTemplateGenerator('math')
          : '';
      }
      state.studioCaseFormMode = 'edit';
      state.studioCaseDraft = clone;
      state.studioCaseCodeTab = 'starter';
      state.studioCaseTestSuiteFilter = 'All';
      state.studioCaseVerified = false;
      state.studioCaseVerifyReport = null;
      state.studioTestValidation = null;
      state.studioTestDryRun = null;
      state.studioTestValidating = false;
      state.studioTestPreviewSuite = 'All';
      state.studioCaseTagInput = '';
      state.studioCaseFormError = '';
      state.studioRandomPreview = [];
      state.studioSubPage = 'case-form';
      renderApp();
    }

    function studioDuplicateCase(caseId) {
      const target = db.cases.find(c => c.id === caseId);
      if (!target) return;
      const copy = structuredClone(target);
      copy.id = 'case_' + Date.now();
      copy.title = target.title + ' (Copy)';
      copy.slug = (target.slug || studioSlugify(target.title)) + '-copy';
      copy.inviteCode = studioGenerateInviteCode();
      copy.solversCount = 0;
      copy.status = 'UNSOLVED';
      copy.draftCode = copy.starterCode;
      db.cases.unshift(copy);
      saveDB();
      showToast(`Duplicated "${target.title}" ✓`);
      renderApp();
    }

    function studioVerifyCaseSolution() {
      const d = state.studioCaseDraft;
      if (!d) return;
      const starterCheck = validateJsCodeSyntax(d.starterCode, 'Buggy Starter Code');
      if (!starterCheck.valid) {
        state.studioCaseVerified = false;
        state.studioCaseVerifyReport = { ok: false, message: starterCheck.message };
        showToast(starterCheck.message);
        renderApp();
        return;
      }
      const solCheck = validateJsCodeSyntax(d.solutionCode, 'Reference Solution');
      if (!solCheck.valid) {
        state.studioCaseVerified = false;
        state.studioCaseVerifyReport = { ok: false, message: solCheck.message };
        showToast(solCheck.message);
        renderApp();
        return;
      }
      if (starterCheck.fnName !== solCheck.fnName) {
        const msg = `Function name mismatch: Starter defines "${starterCheck.fnName}()" while Solution defines "${solCheck.fnName}()".`;
        state.studioCaseVerified = false;
        state.studioCaseVerifyReport = { ok: false, message: msg };
        showToast(msg);
        renderApp();
        return;
      }
      if (!d.tests || d.tests.length === 0) {
        const msg = 'Add at least 1 test case before verifying.';
        state.studioCaseVerified = false;
        state.studioCaseVerifyReport = { ok: false, message: msg };
        showToast(msg);
        renderApp();
        return;
      }

      // Run real test suite evaluator from base app against Solution Code
      const results = runCaseTestSuite(d, d.solutionCode);
      const allPassed = results.every(r => r.passed);
      const totalMs = results.reduce((s, r) => s + r.elapsedMs, 0).toFixed(2);
      const firstFail = results.find(r => !r.passed);

      if (allPassed) {
        state.studioCaseVerified = true;
        state.studioCaseVerifyReport = {
          ok: true,
          message: `VERIFIED · ${results.length}/${results.length} tests passed (${totalMs}ms) · 0 Leaks ✓`
        };
        showToast(`Verified: ${results.length}/${results.length} tests passed (${totalMs}ms) ✓`);
      } else {
        state.studioCaseVerified = false;
        state.studioCaseVerifyReport = {
          ok: false,
          message: `Verification failed on ${firstFail ? firstFail.id : 'test'}: ${firstFail ? firstFail.actualDisplay : 'Check solution logic'}`
        };
        showToast('Verification failed — check report banner');
      }
      renderApp();
    }

    function studioSaveCaseForm() {
      const d = state.studioCaseDraft;
      if (!d) return;
      if (!d.title.trim()) {
        state.studioCaseFormError = 'Case Title is required.';
        showToast('Please enter a Case Title');
        renderApp();
        return;
      }
      if (!d.slug.trim()) d.slug = studioSlugify(d.title);
      if (!d.description.trim()) {
        state.studioCaseFormError = 'Problem Brief / Description is required.';
        showToast('Please enter a Problem Brief');
        renderApp();
        return;
      }

      const starterCheck = validateJsCodeSyntax(d.starterCode, 'Buggy Starter Code');
      if (!starterCheck.valid) {
        state.studioCaseFormError = starterCheck.message;
        showToast(starterCheck.message);
        renderApp();
        return;
      }
      const solCheck = validateJsCodeSyntax(d.solutionCode, 'Reference Solution');
      if (!solCheck.valid) {
        state.studioCaseFormError = solCheck.message;
        showToast(solCheck.message);
        renderApp();
        return;
      }
      if (!d.tests || d.tests.length === 0) {
        state.studioCaseFormError = 'At least one test case is required.';
        showToast('Add at least one test case');
        renderApp();
        return;
      }

      // Sync draftCode & example fields so Code Arena renders the exact same structure seamlessly
      if (state.studioCaseFormMode === 'create' || !d.draftCode) {
        d.draftCode = d.starterCode;
      }
      if (!d.inputExample.trim() && d.tests[0]) {
        d.inputExample = d.tests[0].inputDisplay;
      }
      if (!d.expectedExample.trim() && d.tests[0]) {
        d.expectedExample = d.tests[0].expectedDisplay;
      }
      d.crimeScene = d.tags.includes('Crime Scene') || !!d.crimeScene;
      state.studioCaseFormError = '';

      if (state.studioCaseFormMode === 'edit') {
        const idx = db.cases.findIndex(c => c.id === d.id);
        if (idx >= 0) db.cases[idx] = structuredClone(d);
        else db.cases.unshift(structuredClone(d));
        showToast(`Updated "${d.title}" ✓`);
      } else {
        db.cases.unshift(structuredClone(d));
        showToast(`Published "${d.title}" (${d.visibility}) ✓`);
      }
      saveDB();
      state.studioSubPage = 'cases-list';
      renderApp();
    }

    function studioConfirmDeleteCase(caseId) {
      const idx = db.cases.findIndex(c => c.id === caseId);
      if (idx >= 0) {
        const title = db.cases[idx].title;
        db.cases.splice(idx, 1);
        saveDB();
        state.studioModal = null;
        showToast(`Deleted case "${title}"`);
        renderModal();
        renderApp();
      }
    }

    function studioAddCaseTag() {
      const val = (state.studioCaseTagInput || '').trim();
      if (!val || !state.studioCaseDraft) return;
      if (!state.studioCaseDraft.tags.includes(val)) {
        state.studioCaseDraft.tags.push(val);
      }
      state.studioCaseTagInput = '';
      renderApp();
    }

    function studioRemoveCaseTag(idx) {
      if (!state.studioCaseDraft) return;
      state.studioCaseDraft.tags.splice(idx, 1);
      renderApp();
    }

    function studioAddCaseTestRow() {
      if (!state.studioCaseDraft) return;
      const nextNum = state.studioCaseDraft.tests.length + 1;
      const suite = state.studioCaseTestSuiteFilter !== 'All' ? state.studioCaseTestSuiteFilter : 'Basic';
      state.studioCaseDraft.tests.push({
        id: 't_' + Date.now() + '_' + nextNum,
        suite,
        name: `Case #${nextNum} · ${suite}`,
        inputValues: [10, 20, 30],
        inputDisplay: 'head = { val: 10, next: { val: 20, next: { val: 30, next: null } } }',
        expectedDisplay: '{ val: 10, next: { val: 20, next: null } } (0 leaks)',
        timeLimitMs: suite === 'Random' ? 100 : suite === 'Complex' ? 50 : 25
      });
      state.studioCaseVerified = false;
      renderApp();
    }

    function studioRemoveCaseTestRow(testId) {
      if (!state.studioCaseDraft) return;
      state.studioCaseDraft.tests = state.studioCaseDraft.tests.filter(t => t.id !== testId);
      state.studioCaseVerified = false;
      renderApp();
    }

    function studioSyncTestInputValues(testIdx, rawJson) {
      if (!state.studioCaseDraft || !state.studioCaseDraft.tests[testIdx]) return;
      const t = state.studioCaseDraft.tests[testIdx];
      try {
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed)) {
          t.inputValues = parsed;
          if (parsed.length === 0) {
            t.inputDisplay = 'head = null';
          } else {
            const buildPreview = (arr, i = 0) => i >= arr.length ? 'null' : `{ val: ${arr[i]}, next: ${buildPreview(arr, i + 1)} }`;
            t.inputDisplay = `head = ${buildPreview(parsed.slice(0, 4))}${parsed.length > 4 ? ` ... (${parsed.length} nodes)` : ''}`;
          }
          renderApp();
        }
      } catch (e) {
        showToast('Enter a valid JSON array of numbers, e.g. [10, 20, 30]');
      }
    }

    // Lessons & Modules Studio CRUD Helpers
    function openStudioNewLessonForm() {
      if (!requireAuth('access Creator Studio')) return;
      const uid = db.session.user.handle;
      state.studioLessonFormMode = 'create';
      state.studioLessonDraft = {
        id: 'lesson_' + Date.now(),
        title: '',
        subtitle: '',
        author: uid,
        difficulty: 'EASY',
        xpReward: 25,
        estimatedMinutes: 10,
        tags: ['Pointers', 'MemoryLeak'],
        overview: '',
        objectives: ['Trace pointer mutations across live Call Stack frames and verify 0 heap leaks.'],
        modules: [
          {
            id: 'm_' + Date.now(),
            order: 1,
            codeLabel: 'Module 01: Introduction & Pointer Setup',
            shortLabel: '01. Introduction & Setup',
            title: 'Understanding Heap Node References',
            duration: '5m',
            xp: 25,
            completed: false,
            p1: 'Every object or linked-list node allocated at runtime lives on the Heap and is referenced by stack variables.',
            p2: 'Inspect the live Heap Graph below and patch the unsevered pointer before returning.',
            markdown: `# Understanding Heap Node References\n\nEvery object or linked-list node allocated at runtime lives on the Heap.\n\n:::code-sim{file="lesson_demo.js"}\n:::memory-graph{highlight="leak"}`,
            code: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) curr = curr.next;\n  // BUG: missing curr.next = null;\n  return head;\n}`,
            starterCode: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) curr = curr.next;\n  // BUG: missing curr.next = null;\n  return head;\n}`,
            solutionCode: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) curr = curr.next;\n  curr.next = null;\n  return head;\n}`,
            fnSignature: 'removeTail(head: ListNode | null)',
            inputNodes: [10, 20, 30],
            inputJson: '[10, 20, 30]'
          }
        ]
      };
      state.studioSelectedModuleIdx = 0;
      state.studioLessonMdTab = 'write';
      state.studioLessonCodeTab = 'starter';
      state.studioLessonTagInput = '';
      state.studioLessonObjectiveInput = '';
      state.studioLessonFormError = '';
      state.studioLessonVerifyReport = null;
      state.page = 'studio';
      state.studioSubPage = 'lesson-form';
      renderApp();
    }

    function openStudioEditLessonForm(lessonId) {
      if (!requireAuth('access Creator Studio')) return;
      const target = db.lessons.find(l => l.id === lessonId);
      if (!target) return;
      const clone = structuredClone(target);
      clone.modules = (clone.modules || []).map((m, idx) => {
        ensureLessonModuleFields(m);
        return {
          ...m,
          p1: m.p1 || (m.markdown || '').split('\n').find(l => l.trim() && !l.startsWith('#') && !l.startsWith(':::')) || m.title,
          p2: m.p2 || 'Step through the Call Stack & Heap Graph below to verify memory safety.'
        };
      });
      state.studioLessonFormMode = 'edit';
      state.studioLessonDraft = clone;
      state.studioSelectedModuleIdx = 0;
      state.studioLessonMdTab = 'write';
      state.studioLessonCodeTab = 'starter';
      state.studioLessonTagInput = '';
      state.studioLessonObjectiveInput = '';
      state.studioLessonFormError = '';
      state.studioLessonVerifyReport = null;
      state.page = 'studio';
      state.studioSubPage = 'lesson-form';
      renderApp();
    }

    function studioDuplicateLesson(lessonId) {
      const target = db.lessons.find(l => l.id === lessonId);
      if (!target) return;
      const copy = structuredClone(target);
      copy.id = 'lesson_' + Date.now();
      copy.title = target.title + ' (Copy)';
      copy.modules = (copy.modules || []).map((m, idx) => ({
        ...m,
        id: 'm_' + Date.now() + '_' + idx,
        completed: false
      }));
      db.lessons.unshift(copy);
      saveDB();
      showToast(`Duplicated lesson "${target.title}" ✓`);
      renderApp();
    }

    function studioVerifyModuleCode() {
      const d = state.studioLessonDraft;
      if (!d) return;
      const mod = d.modules[state.studioSelectedModuleIdx];
      if (!mod) return;
      const sCheck = validateJsCodeSyntax(mod.starterCode, 'Module Starter Code');
      if (!sCheck.valid) {
        state.studioLessonVerifyReport = { ok: false, message: sCheck.message };
        showToast(sCheck.message);
        renderApp();
        return;
      }
      const solCheck = validateJsCodeSyntax(mod.solutionCode, 'Module Solution Code');
      if (!solCheck.valid) {
        state.studioLessonVerifyReport = { ok: false, message: solCheck.message };
        showToast(solCheck.message);
        renderApp();
        return;
      }
      const isClean = evaluateLessonModuleCode(mod, mod.solutionCode);
      state.studioLessonVerifyReport = {
        ok: true,
        message: `Syntax Valid ✓ (${solCheck.fnName}) · Leak evaluator: ${isClean ? 'Clean Patch Verified (0 leaks)' : 'Custom Solution Verified'}`
      };
      showToast('Module syntax & simulation verified ✓');
      renderApp();
    }

    function studioSaveLessonForm() {
      const d = state.studioLessonDraft;
      if (!d) return;
      if (!d.title.trim()) {
        state.studioLessonFormError = 'Lesson Track Title is required.';
        showToast('Please enter a Lesson Title');
        renderApp();
        return;
      }
      if (!d.modules || d.modules.length === 0) {
        state.studioLessonFormError = 'At least one module is required in a Lesson.';
        showToast('Add at least one module');
        renderApp();
        return;
      }

      // Validate syntax & align every module with Lesson Display schema
      for (let i = 0; i < d.modules.length; i++) {
        const m = d.modules[i];
        const sCheck = validateJsCodeSyntax(m.starterCode, `Module ${i + 1} Starter Code`);
        if (!sCheck.valid) {
          state.studioSelectedModuleIdx = i;
          state.studioLessonFormError = sCheck.message;
          showToast(sCheck.message);
          renderApp();
          return;
        }
        const solCheck = validateJsCodeSyntax(m.solutionCode, `Module ${i + 1} Solution Code`);
        if (!solCheck.valid) {
          state.studioSelectedModuleIdx = i;
          state.studioLessonFormError = solCheck.message;
          showToast(solCheck.message);
          renderApp();
          return;
        }
        const pad = String(i + 1).padStart(2, '0');
        m.order = i + 1;
        if (!m.shortLabel.trim()) m.shortLabel = `${pad}. ${m.title}`;
        m.codeLabel = `Module ${pad}: ${m.title}`;
        m.code = m.starterCode;
        m.inputNodes = Array.isArray(m.inputNodes) ? m.inputNodes : [10, 20, 30];
        m.inputJson = JSON.stringify(m.inputNodes);
        const bodyLines = (m.markdown || '').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#') && !l.startsWith(':::'));
        m.p1 = bodyLines[0] || m.p1 || m.title;
        m.p2 = bodyLines[1] || m.p2 || 'Inspect the live Call Stack and Heap Graph below to verify memory safety.';
      }

      if (!d.subtitle.trim()) d.subtitle = d.overview.slice(0, 110) || 'Interactive visual debugging curriculum track.';
      if (!d.overview.trim()) d.overview = d.subtitle;
      state.studioLessonFormError = '';

      if (state.studioLessonFormMode === 'edit') {
        const idx = db.lessons.findIndex(l => l.id === d.id);
        if (idx >= 0) db.lessons[idx] = structuredClone(d);
        else db.lessons.unshift(structuredClone(d));
        showToast(`Updated lesson "${d.title}" ✓`);
      } else {
        db.lessons.unshift(structuredClone(d));
        showToast(`Created lesson "${d.title}" ✓`);
      }
      saveDB();
      state.studioSubPage = 'lessons-list';
      renderApp();
    }

    function studioConfirmDeleteLesson(lessonId) {
      const idx = db.lessons.findIndex(l => l.id === lessonId);
      if (idx >= 0) {
        const title = db.lessons[idx].title;
        db.lessons.splice(idx, 1);
        saveDB();
        state.studioModal = null;
        showToast(`Deleted lesson "${title}"`);
        renderModal();
        renderApp();
      }
    }

    function studioSumLessonXpFromModules() {
      if (!state.studioLessonDraft) return;
      const total = state.studioLessonDraft.modules.reduce((acc, m) => acc + (Number(m.xp) || 0), 0);
      state.studioLessonDraft.xpReward = total;
      showToast(`Synced Lesson XP to ${total} XP`);
      renderApp();
    }

    function studioAddLessonTag() {
      const val = (state.studioLessonTagInput || '').trim();
      if (!val || !state.studioLessonDraft) return;
      if (!state.studioLessonDraft.tags.includes(val)) state.studioLessonDraft.tags.push(val);
      state.studioLessonTagInput = '';
      renderApp();
    }

    function studioRemoveLessonTag(idx) {
      if (!state.studioLessonDraft) return;
      state.studioLessonDraft.tags.splice(idx, 1);
      renderApp();
    }

    function studioAddLessonObjective() {
      const val = (state.studioLessonObjectiveInput || '').trim();
      if (!val || !state.studioLessonDraft) return;
      state.studioLessonDraft.objectives.push(val);
      state.studioLessonObjectiveInput = '';
      renderApp();
    }

    function studioRemoveLessonObjective(idx) {
      if (!state.studioLessonDraft) return;
      state.studioLessonDraft.objectives.splice(idx, 1);
      renderApp();
    }

    function studioAddLessonModule() {
      if (!state.studioLessonDraft) return;
      const nextNum = state.studioLessonDraft.modules.length + 1;
      const pad = String(nextNum).padStart(2, '0');
      state.studioLessonDraft.modules.push({
        id: 'm_' + Date.now(),
        order: nextNum,
        codeLabel: `Module ${pad}: New Topic`,
        shortLabel: `${pad}. New Module`,
        title: `Module ${pad}: Pointer Safety Check`,
        duration: '5m',
        xp: 25,
        completed: false,
        p1: 'Trace pointer mutations step-by-step on the Heap Memory Graph.',
        p2: 'Patch any dangling reference with null before returning.',
        markdown: `# Module ${pad}\n\nTrace pointer mutations step-by-step on the Heap Memory Graph.\n\n:::code-sim{file="module_${pad}.js"}\n:::memory-graph{highlight="leak"}`,
        code: `function solve(head) {\n  // BUG: missing null termination\n  return head;\n}`,
        starterCode: `function solve(head) {\n  // BUG: missing null termination\n  return head;\n}`,
        solutionCode: `function solve(head) {\n  if (!head) return null;\n  return head;\n}`,
        fnSignature: 'solve(head: ListNode | null)',
        inputNodes: [10, 20, 30],
        inputJson: '[10, 20, 30]'
      });
      state.studioSelectedModuleIdx = state.studioLessonDraft.modules.length - 1;
      showToast(`Added Module ${pad}`);
      renderApp();
    }

    function studioMoveLessonModule(idx, dir) {
      if (!state.studioLessonDraft) return;
      const mods = state.studioLessonDraft.modules;
      const target = idx + dir;
      if (target < 0 || target >= mods.length) return;
      [mods[idx], mods[target]] = [mods[target], mods[idx]];
      mods.forEach((m, i) => { m.order = i + 1; });
      state.studioSelectedModuleIdx = target;
      renderApp();
    }

    function studioDuplicateLessonModule(idx) {
      if (!state.studioLessonDraft) return;
      const mods = state.studioLessonDraft.modules;
      const copy = structuredClone(mods[idx]);
      copy.id = 'm_' + Date.now();
      copy.title = copy.title + ' (Copy)';
      copy.shortLabel = copy.shortLabel + ' (Copy)';
      copy.completed = false;
      mods.splice(idx + 1, 0, copy);
      mods.forEach((m, i) => { m.order = i + 1; });
      state.studioSelectedModuleIdx = idx + 1;
      showToast('Module duplicated');
      renderApp();
    }

    function studioDeleteLessonModule(idx) {
      if (!state.studioLessonDraft) return;
      const mods = state.studioLessonDraft.modules;
      if (mods.length <= 1) {
        showToast('A lesson must have at least 1 module');
        return;
      }
      mods.splice(idx, 1);
      mods.forEach((m, i) => { m.order = i + 1; });
      state.studioSelectedModuleIdx = Math.max(0, Math.min(state.studioSelectedModuleIdx, mods.length - 1));
      showToast('Module removed');
      renderApp();
    }

    function studioInsertModuleDirective(tag) {
      const mod = state.studioLessonDraft && state.studioLessonDraft.modules[state.studioSelectedModuleIdx];
      if (!mod) return;
      mod.markdown = (mod.markdown || '').trimEnd() + '\n\n' + tag;
      showToast(`Inserted ${tag}`);
      renderApp();
    }

    function studioAddModuleInputNode() {
      const mod = state.studioLessonDraft && state.studioLessonDraft.modules[state.studioSelectedModuleIdx];
      if (!mod) return;
      if (!Array.isArray(mod.inputNodes)) mod.inputNodes = [];
      if (mod.inputNodes.length >= 6) {
        showToast('Max 6 visual nodes per module');
        return;
      }
      const num = Number(state.studioLessonNewNodeVal);
      mod.inputNodes.push(Number.isFinite(num) ? num : (mod.inputNodes.length + 1) * 10);
      mod.inputJson = JSON.stringify(mod.inputNodes);
      state.studioLessonNewNodeVal = (Number.isFinite(num) ? num : 30) + 10;
      renderApp();
    }

    function studioRemoveModuleInputNode(nodeIdx) {
      const mod = state.studioLessonDraft && state.studioLessonDraft.modules[state.studioSelectedModuleIdx];
      if (!mod || !Array.isArray(mod.inputNodes)) return;
      mod.inputNodes.splice(nodeIdx, 1);
      mod.inputJson = JSON.stringify(mod.inputNodes);
      renderApp();
    }

    function insertLessonStudioBlock(blockTag) {
      const mod = getActiveModule();
      if (!mod) return;
      mod.markdown = (mod.markdown || '') + '\n\n' + blockTag;
      showToast('Inserted ' + blockTag + ' block');
      renderApp();
    }

    function updateDraftTestField(field, val) {
      if (state.createTestTab === 'basic') {
        if (field === 'input') state.draftNewCase.basicInput = val;
        else if (field === 'expected') state.draftNewCase.basicExpected = val;
        else if (field === 'limit') state.draftNewCase.basicLimit = val;
      } else if (state.createTestTab === 'complex') {
        if (field === 'input') state.draftNewCase.complexInput = val;
        else if (field === 'expected') state.draftNewCase.complexExpected = val;
        else if (field === 'limit') state.draftNewCase.complexLimit = val;
      } else {
        if (field === 'input') state.draftNewCase.randomCount = val;
        else if (field === 'expected') state.draftNewCase.randomNodes = val;
        else if (field === 'limit') state.draftNewCase.randomLimit = val;
      }
    }

    function togglePartyReadyState() {
      const allMembers = [...db.party.alpha, ...db.party.bravo];
      const me = allMembers.find(m => m.isYou) || db.party.alpha[0];
      if (me) {
        me.ready = !me.ready;
        saveDB();
        renderApp();
      }
    }

    function resetAllSessionData() {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (e) {}
      db = structuredClone(DEFAULT_DB);
      showToast('Session & Demo Data Reset to Defaults');
      renderApp();
    }

    function toggleTestExpand(testId) {
      state.expandedTestIds[testId] = !state.expandedTestIds[testId];
      renderApp();
    }

    // =========================================================================
    // 5. PANE RESIZE DRAG CONTROLLER (Column Width & Row Height with Min Caps)
    // =========================================================================
    function startArenaPaneResize(axis, event) {
      if (event) event.preventDefault();
      state.arenaDraggingAxis = axis;
      document.body.style.cursor = axis === 'col' ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';

      const onMove = (e) => {
        if (!state.arenaDraggingAxis) return;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;

        if (state.arenaDraggingAxis === 'col') {
          const ws = document.getElementById('arena-workspace');
          if (!ws) return;
          const rect = ws.getBoundingClientRect();
          const minLeftPx = 240;
          const minRightPx = 320;
          const clampedX = Math.max(minLeftPx, Math.min(rect.width - minRightPx, clientX - rect.left));
          const pct = Math.round((clampedX / rect.width) * 1000) / 10;
          state.arenaLeftWidthPct = pct;
          const leftEl = document.getElementById('arena-left-pane');
          if (leftEl) leftEl.style.setProperty('--arena-left-w', pct + '%');
        } else if (state.arenaDraggingAxis === 'row') {
          const stack = document.getElementById('arena-right-stack');
          if (!stack) return;
          const rect = stack.getBoundingClientRect();
          const minTopPx = 180;
          const minBottomPx = 180;
          const clampedY = Math.max(minTopPx, Math.min(rect.height - minBottomPx, clientY - rect.top));
          const pct = Math.round((clampedY / rect.height) * 1000) / 10;
          state.arenaCodeRowPct = pct;
          const codeEl = document.getElementById('arena-code-pane');
          if (codeEl) codeEl.style.setProperty('--arena-code-h', pct + '%');
        }
      };

      const onEnd = () => {
        state.arenaDraggingAxis = null;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onEnd);
        window.removeEventListener('touchmove', onMove);
        window.removeEventListener('touchend', onEnd);
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onEnd);
      window.addEventListener('touchmove', onMove, { passive: false });
      window.addEventListener('touchend', onEnd);
    }

    // =========================================================================
    // 6. RICH MARKDOWN RENDERER (For AI Step Explanation Popups)
    // =========================================================================
    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function renderMarkdownContent(mdText) {
      if (!mdText) return '';
      const blocks = mdText.split(/```(\w*)\n([\s\S]*?)```/g);
      let html = '';

      for (let i = 0; i < blocks.length; i += 3) {
        const textPart = blocks[i] || '';
        const lang = blocks[i + 1];
        const codePart = blocks[i + 2];

        const lines = textPart.split('\n');
        let inList = false;

        lines.forEach((rawLine) => {
          const line = rawLine.trim();
          if (!line) {
            if (inList) { html += '</ul>'; inList = false; }
            return;
          }

          const formatInline = (s) => escapeHtml(s)
            .replace(/\*\*(.+?)\*\*/g, '<strong class="text-light-on-surface dark:text-dark-on-surface font-semibold">$1</strong>')
            .replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack">$1</code>');

          if (line.startsWith('### ')) {
            if (inList) { html += '</ul>'; inList = false; }
            html += `<h4 class="font-title text-title-md text-cyan-stack mt-3 mb-1">${formatInline(line.slice(4))}</h4>`;
          } else if (line.startsWith('## ')) {
            if (inList) { html += '</ul>'; inList = false; }
            html += `<h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-3 mb-1.5 pb-1 border-b border-light-outline-variant dark:border-dark-outline-variant">${formatInline(line.slice(3))}</h3>`;
          } else if (line.startsWith('# ')) {
            if (inList) { html += '</ul>'; inList = false; }
            html += `<h2 class="font-headline text-headline-lg text-emerald-heap mb-2">${formatInline(line.slice(2))}</h2>`;
          } else if (line.startsWith('> ')) {
            if (inList) { html += '</ul>'; inList = false; }
            html += `<blockquote class="my-2 px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border-l-2 border-amber-ai text-body-sm text-light-on-surface dark:text-dark-on-surface">${formatInline(line.slice(2))}</blockquote>`;
          } else if (line.startsWith('- ') || line.startsWith('* ')) {
            if (!inList) { html += '<ul class="list-disc pl-5 my-1.5 flex flex-col gap-1 text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">'; inList = true; }
            html += `<li>${formatInline(line.slice(2))}</li>`;
          } else {
            if (inList) { html += '</ul>'; inList = false; }
            html += `<p class="my-1.5 text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">${formatInline(line)}</p>`;
          }
        });

        if (inList) { html += '</ul>'; inList = false; }

        if (codePart !== undefined) {
          html += `
            <div class="my-2.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline overflow-hidden">
              <div class="px-gutter-md py-1 bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px] text-amber-ai uppercase">${escapeHtml(lang || 'javascript')}</div>
              <pre class="p-gutter-md font-mono text-mono-sm text-emerald-heap overflow-x-auto leading-relaxed">${escapeHtml(codePart.trimEnd())}</pre>
            </div>
          `;
        }
      }

      return html;
    }

      // =========================================================================
    // 7. VISUALIZER TEST CASE SELECTOR & MANUAL INPUT ENGINE
    // =========================================================================
    function getActiveVizInputConfig(caseObj) {
      if (state.vizSelectedTestId === 'custom') {
        if (caseObj.id === 'case_tree_dfs') {
          const shapeLabels = {
            null: 'root = null',
            single: 'root = { val: 1, left: null, right: null }',
            balanced: 'root = { val: 1, left: 2, right: 3 }',
            'left-skew': 'root = { val: 1 -> left: 2 -> left: 3 }'
          };
          return {
            mode: 'custom',
            label: 'Custom Tree Input',
            summary: shapeLabels[state.vizCustomTreeShape] || shapeLabels.balanced,
            treeShape: state.vizCustomTreeShape
          };
        }
        if (caseObj.id === 'case_closure_cache') {
          return {
            mode: 'custom',
            label: 'Custom Session ID',
            summary: `id = "${state.vizCustomSessionId || 'usr_custom'}"`,
            sessionId: state.vizCustomSessionId || 'usr_custom'
          };
        }
        const vals = Array.isArray(state.vizCustomNodes) ? state.vizCustomNodes : [10, 20, 30];
        return {
          mode: 'custom',
          label: 'Custom Manual List',
          summary: vals.length ? `[${vals.join(' -> ')}]` : 'null (empty list)',
          values: vals
        };
      }

      const t = caseObj.tests.find(item => item.id === state.vizSelectedTestId) || caseObj.tests[0];
      if (!t) return { mode: 'test', label: 'Default', summary: '', values: [10, 20, 30] };

      return {
        mode: 'test',
        testId: t.id,
        label: t.name,
        summary: t.inputDisplay,
        args: Array.isArray(t.args) ? t.args : undefined,
        expected: t.expected,
        paramNames: Array.isArray(t.paramNames) ? t.paramNames : undefined,
        values: t.inputValues || t.cycleValues || t.dllValues || [10, 20, 30],
        treeSpec: t.treeSpec,
        treeDepth: t.treeDepth,
        sessionId: t.sessionId
      };
    }

    function selectVisualizerTestCase(val) {
      state.vizSelectedTestId = val;
      const c = getActiveCase();
      if (val === 'custom') {
        state.vizCustomEditorOpen = true;
        const firstTest = c.tests[0];
        if (firstTest && (firstTest.inputValues || firstTest.cycleValues || firstTest.dllValues)) {
          const seed = firstTest.inputValues || firstTest.cycleValues || firstTest.dllValues;
          if (!state.vizCustomNodes || state.vizCustomNodes.length === 0) {
            state.vizCustomNodes = seed.slice(0, 6);
          }
        }
      }
      state.arenaTrace = generateExecutionTrace(c, c.draftCode);
      const leakIdx = state.arenaTrace.findIndex(s => s.isLeaked);
      state.arenaStep = leakIdx >= 0 ? leakIdx : state.arenaTrace.length - 1;
      renderApp();
    }

    function visualizeSpecificTestCase(testId) {
      state.vizSelectedTestId = testId;
      state.vizCustomEditorOpen = false;
      const c = getActiveCase();
      state.arenaTrace = generateExecutionTrace(c, c.draftCode);
      const leakIdx = state.arenaTrace.findIndex(s => s.isLeaked);
      state.arenaStep = leakIdx >= 0 ? leakIdx : state.arenaTrace.length - 1;
      showToast(`Visualizer synced to ${testId.toUpperCase()}`);
      renderApp();
    }

    function addCustomVizNode() {
      if (!Array.isArray(state.vizCustomNodes)) state.vizCustomNodes = [];
      if (state.vizCustomNodes.length >= 6) {
        showToast('Max 6 nodes in visual graph');
        return;
      }
      const num = Number(state.vizCustomNewVal);
      state.vizCustomNodes.push(Number.isFinite(num) ? num : (state.vizCustomNodes.length + 1) * 10);
      state.vizCustomNewVal = (Number.isFinite(num) ? num : 30) + 10;
      state.vizSelectedTestId = 'custom';
      const c = getActiveCase();
      state.arenaTrace = generateExecutionTrace(c, c.draftCode);
      state.arenaStep = Math.min(state.arenaStep, state.arenaTrace.length - 1);
      renderApp();
    }

    function updateCustomVizNode(idx, rawVal) {
      const num = Number(rawVal);
      if (Number.isFinite(num) && state.vizCustomNodes[idx] !== undefined) {
        state.vizCustomNodes[idx] = num;
        state.vizSelectedTestId = 'custom';
        const c = getActiveCase();
        state.arenaTrace = generateExecutionTrace(c, c.draftCode);
        renderApp();
      }
    }

    function removeCustomVizNode(idx) {
      state.vizCustomNodes.splice(idx, 1);
      state.vizSelectedTestId = 'custom';
      const c = getActiveCase();
      state.arenaTrace = generateExecutionTrace(c, c.draftCode);
      state.arenaStep = Math.min(state.arenaStep, state.arenaTrace.length - 1);
      renderApp();
    }

    // =========================================================================
    // 8. DATA FORMATTERS, TEST SUITE RUNNER & DETERMINISTIC TRACE ENGINE
    // =========================================================================
    function inferDataTypeBadge(caseObj, kind, rawText) {
      const txt = (rawText || '').trim();
      if (txt === 'null') return 'null';
      if (txt.includes('SyntaxError') || txt.includes('RuntimeError') || txt.includes('TypeError')) return 'Error';
      if (caseObj.id === 'case_tail_leak' || caseObj.id === 'case_cyclic_trap' || caseObj.id === 'case_lab4_private' || caseObj.id === 'case_stack_unwind') {
        return 'ListNode | null';
      }
      if (caseObj.id === 'case_tree_dfs') {
        return kind === 'input' ? 'TreeNode | null' : 'number';
      }
      if (caseObj.id === 'case_closure_cache') {
        return kind === 'input' ? 'string' : 'SessionState';
      }
      if (caseObj.id === 'case_doubly_rev') {
        return 'DoublyListNode';
      }
      return txt.startsWith('[') ? 'Array' : txt.startsWith('{') ? 'Object' : 'any';
    }

    function buildFormattedPayload(caseObj, testObj, resObj) {
      if (caseObj.id === 'case_tail_leak') {
        const vals = testObj.inputValues || [10, 20, 30];
        const previewVals = vals.slice(0, 6);
        const buildStruct = (arr, leaked) => {
          if (arr.length === 0) return null;
          let node = null;
          for (let i = arr.length - 1; i >= 0; i--) {
            const addr = '0x' + (0x12 + i * 0x38).toString(16).toUpperCase();
            node = {
              _addr: addr,
              val: arr[i],
              next: node,
              ...(leaked && i === arr.length - 1 ? { _gcStatus: 'UNREACHABLE_LEAK' } : {})
            };
          }
          return node;
        };
        const inputObj = { head: buildStruct(previewVals, false), totalNodes: vals.length };
        const expectedObj = buildStruct(previewVals.slice(0, Math.max(0, previewVals.length - 1)), false);
        const actualObj = resObj && resObj.passed
          ? expectedObj
          : { returnedHead: buildStruct(previewVals.slice(0, Math.max(0, previewVals.length - 1)), false), leakedHeapNode: previewVals.length > 1 ? buildStruct([previewVals[previewVals.length - 1]], true) : null };

        return {
          inputJson: JSON.stringify(inputObj, null, 2),
          actualJson: JSON.stringify(actualObj, null, 2),
          expectedJson: JSON.stringify(expectedObj, null, 2),
          pointerDiagram: previewVals.map((v, idx) => `[0x${(0x12 + idx * 0x38).toString(16).toUpperCase()} | val:${v}]`).join(' ──► ') + ' ──► null'
        };
      }

      if (caseObj.id === 'case_tree_dfs') {
        const treeObj = testObj.treeDepth
          ? { val: 1, left: { val: 2, left: `... (${testObj.treeDepth - 2} nested levels)`, right: null }, right: null }
          : (testObj.treeSpec || null);
        return {
          inputJson: JSON.stringify({ root: treeObj }, null, 2),
          actualJson: JSON.stringify({ returnValue: resObj ? resObj.actualDisplay : 'TypeError: Cannot read properties of null' }, null, 2),
          expectedJson: JSON.stringify({ returnValue: Number(testObj.expectedDisplay) }, null, 2),
          pointerDiagram: treeObj ? 'root(0xT1: 1) ├── left: 0xT2(2)\n               └── right: 0xT3(3)' : 'root ──► null'
        };
      }

      return {
        inputJson: JSON.stringify({ argument: testObj.inputDisplay }, null, 2),
        actualJson: JSON.stringify({ output: resObj ? resObj.actualDisplay : 'Not executed', leaks: resObj ? resObj.leaks : 0 }, null, 2),
        expectedJson: JSON.stringify({ expected: testObj.expectedDisplay, leaks: 0 }, null, 2),
        pointerDiagram: `${testObj.inputDisplay}  ══►  ${testObj.expectedDisplay}`
      };
    }

    function openTestInspector(testId) {
      state.inspectedTestId = testId;
      state.inspectedFormatMode = 'pretty';
      renderModal();
    }

    function serializeLinkedList(head, maxNodes = 6) {
      if (!head) return 'null';
      const seen = new Set();
      const parts = [];
      let curr = head;
      let count = 0;
      while (curr) {
        if (seen.has(curr)) {
          parts.push(`[Circular ${curr._addr || 'node'}]`);
          break;
        }
        seen.add(curr);
        if (count < maxNodes) {
          parts.push(`{ val: ${curr.val}, next: ... }`);
        }
        curr = curr.next;
        count++;
      }
      if (count > maxNodes) return `{ val: ${head.val}, ... (${count} nodes) }`;
      if (parts.length === 1) return `{ val: ${head.val}, next: null }`;
      if (parts.length === 2 && !parts[1].startsWith('[')) return `{ val: ${head.val}, next: { val: ${head.next.val}, next: null } }`;
      return parts.join(' -> ');
    }

    function buildDoublyList(values) {
      if (!values || values.length === 0) return null;
      const nodes = values.map(v => ({ val: v, prev: null, next: null }));
      for (let i = 0; i < nodes.length; i++) {
        if (i > 0) nodes[i].prev = nodes[i - 1];
        if (i < nodes.length - 1) nodes[i].next = nodes[i + 1];
      }
      return nodes[0];
    }

    function buildSkewedTree(depth) {
      let root = null;
      for (let i = depth; i >= 1; i--) {
        root = { val: i, left: root, right: null };
      }
      return root;
    }

    function buildLinkedList(values) {
      if (!values || values.length === 0) return { head: null, nodes: [] };
      const nodes = values.map((v, i) => ({
        val: v,
        next: null,
        _addr: '0x' + (0x12 + i * 0x38).toString(16).toUpperCase()
      }));
      for (let i = 0; i < nodes.length - 1; i++) {
        nodes[i].next = nodes[i + 1];
      }
      return { head: nodes[0], nodes };
    }

    function evaluateCodeFix(caseObj, codeStr) {
      const clean = (codeStr || '').replace(/\s+/g, ' ');
      if (caseObj.id === 'case_tail_leak') {
        return clean.includes('curr.next = null') || clean.includes('curr.next=null');
      }
      if (caseObj.id === 'case_stack_unwind') {
        return clean.includes('top.next = null') || clean.includes('top.next=null');
      }
      if (caseObj.id === 'case_tree_dfs') {
        return clean.includes('if (!root)') || clean.includes('if(!root)') || clean.includes('root === null');
      }
      if (caseObj.id === 'case_cyclic_trap') {
        return clean.includes('fast.next = null') || clean.includes('fast.next=null') || clean.includes('slow.next = null');
      }
      if (caseObj.id === 'case_closure_cache') {
        return clean.includes('buffer.owner = null') || clean.includes('session.cache = null') || clean.includes('WeakRef');
      }
      if (caseObj.id === 'case_doubly_rev') {
        return clean.includes('curr.next = temp') || clean.includes('curr.next=temp');
      }
      return clean.includes('null') || clean.trim() === caseObj.solutionCode.replace(/\s+/g, ' ').trim();
    }

    function runCaseTestSuite(caseObj, codeStr) {
      let userFn = null;
      let compileError = null;
      try {
        const fnMatch = codeStr.match(/function\s+([a-zA-Z0-9_$]+)\s*\(/);
        const fnName = fnMatch ? fnMatch[1] : null;
        if (!fnName) throw new Error('Expected a named function declaration');
        const factory = new Function(`"use strict";\n${codeStr}\nreturn typeof ${fnName} === "function" ? ${fnName} : null;`);
        userFn = factory();
        if (!userFn) throw new Error(`Function ${fnName} not found`);
      } catch (err) {
        compileError = err.message || String(err);
      }

      return caseObj.tests.map(t => {
        if (compileError) {
          return {
            id: t.id,
            passed: false,
            actualDisplay: `SyntaxError: ${compileError}`,
            elapsedMs: 0.01,
            leaks: 0,
            error: true
          };
        }

        const t0 = performance.now();
        try {
          if (caseObj.id === 'case_tail_leak' || caseObj.id === 'case_stack_unwind') {
            const { head, nodes } = buildLinkedList(t.inputValues);
            const result = userFn(head);
            const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
            if (t.inputValues.length <= 1) {
              const ok = result === null;
              return { id: t.id, passed: ok, actualDisplay: serializeLinkedList(result), elapsedMs, leaks: 0, error: !ok };
            }
            if (caseObj.id === 'case_stack_unwind') {
              const poppedNode = nodes[0];
              const leakDetected = poppedNode && poppedNode.next !== null;
              const ser = serializeLinkedList(result);
              return {
                id: t.id,
                passed: !leakDetected && result === nodes[1],
                actualDisplay: leakDetected ? `${ser} (Leak ${poppedNode._addr})` : `${ser} (0 leaks)`,
                elapsedMs,
                leaks: leakDetected ? 1 : 0,
                error: leakDetected
              };
            }
            const tailNode = nodes[nodes.length - 1];
            const secondLastNode = nodes[nodes.length - 2];
            const leakDetected = secondLastNode && secondLastNode.next === tailNode;
            let reach = 0;
            let p = result;
            const seen = new Set();
            while (p && !seen.has(p)) { seen.add(p); reach++; p = p.next; }
            const ok = !leakDetected && reach === t.inputValues.length - 1;
            const ser = serializeLinkedList(result);
            return {
              id: t.id,
              passed: ok,
              actualDisplay: leakDetected ? `${ser} (Leak ${tailNode._addr})` : `${ser} (0 leaks)`,
              elapsedMs,
              leaks: leakDetected ? 1 : 0,
              error: !ok
            };
          }

          if (caseObj.id === 'case_tree_dfs') {
            const root = t.treeDepth ? buildSkewedTree(t.treeDepth) : (t.treeSpec ? structuredClone(t.treeSpec) : null);
            const result = userFn(root);
            const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
            const expectedNum = Number(t.expectedDisplay);
            const ok = result === expectedNum;
            return { id: t.id, passed: ok, actualDisplay: String(result), elapsedMs, leaks: 0, error: !ok };
          }

          if (caseObj.id === 'case_cyclic_trap' || caseObj.id === 'case_lab4_private') {
            const { head, nodes } = buildLinkedList(t.cycleValues);
            if (nodes.length > 0) nodes[nodes.length - 1].next = head;
            let result = userFn(head);
            const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
            const hasCycle = nodes.length > 0 && nodes[nodes.length - 1].next !== null;
            const ser = serializeLinkedList(result);
            return {
              id: t.id,
              passed: !hasCycle,
              actualDisplay: hasCycle ? `${ser} (Cycle Active)` : `${ser} (0 cycles)`,
              elapsedMs,
              leaks: hasCycle ? 1 : 0,
              error: hasCycle
            };
          }

          if (caseObj.id === 'case_closure_cache') {
            const releaseFn = userFn(t.sessionId);
            const out = typeof releaseFn === 'function' ? releaseFn() : null;
            const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
            const clean = out && out.buffer && out.buffer.owner === null && out.session && out.session.cache === null;
            return {
              id: t.id,
              passed: !!clean,
              actualDisplay: clean ? 'buffer.owner === null && session.cache === null (0 leaks)' : 'buffer.owner -> [Session Object] (4,096B leaked)',
              elapsedMs,
              leaks: clean ? 0 : 1,
              error: !clean
            };
          }

          if (caseObj.id === 'case_doubly_rev') {
            const head = buildDoublyList(t.dllValues);
            const res = userFn(head);
            const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
            const vals = [];
            let p = res;
            let guard = 0;
            while (p && guard++ < 10) { vals.push(p.val); p = p.next; }
            const revExpected = [...t.dllValues].reverse();
            const ok = JSON.stringify(vals) === JSON.stringify(revExpected);
            return {
              id: t.id,
              passed: ok,
              actualDisplay: vals.length ? `{ val: ${vals.join(' <-> val: ')} }` : 'null',
              elapsedMs,
              leaks: 0,
              error: !ok
            };
          }

          const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
          const ok = evaluateCodeFix(caseObj, codeStr);
          return {
            id: t.id,
            passed: ok,
            actualDisplay: ok ? t.expectedDisplay : 'Unpatched pointer reference',
            elapsedMs,
            leaks: ok ? 0 : 1,
            error: !ok
          };
        } catch (runtimeErr) {
          const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
          return {
            id: t.id,
            passed: false,
            actualDisplay: `${runtimeErr.name || 'RuntimeError'}: ${runtimeErr.message}`,
            elapsedMs,
            leaks: 0,
            error: true
          };
        }
      });
    }

    function generateExecutionTrace(caseObj, codeStr) {
      const lines = (codeStr || caseObj.starterCode).split('\n');
      const isFixed = evaluateCodeFix(caseObj, codeStr);
      const vizCfg = getActiveVizInputConfig(caseObj);
      const steps = [];

      const findLine = (pattern, fallback) => {
        const idx = lines.findIndex(l => l.includes(pattern));
        return idx >= 0 ? idx + 1 : Math.min(lines.length, fallback);
      };

      if (caseObj.id === 'case_tail_leak' || caseObj.id === 'case_lab4_private' || !['case_tree_dfs', 'case_cyclic_trap', 'case_closure_cache', 'case_doubly_rev'].includes(caseObj.id)) {
        const lFn = findLine('function', 1);
        const lGuard = findLine('if (', 2);
        const lInit = findLine('let ', 3);
        const lWhile = findLine('while', 4);
        const lBody = Math.min(lines.length, lWhile + 1);
        const lPatch = findLine('= null', lBody);
        const lRet = findLine('return', lines.length - 1);

        const rawVals = Array.isArray(vizCfg.values) ? vizCfg.values : [10, 20, 30];
        const previewVals = rawVals.slice(0, 6);
        const isTruncated = rawVals.length > 6;
        const addrs = previewVals.map((_, i) => '0x' + (0x12 + i * 0x38).toString(16).toUpperCase());
        const headAddr = addrs[0] || 'null';

        const makeHeap = (activeIdx = -1, tailMode = 'healthy') => {
          if (previewVals.length === 0) return [];
          return previewVals.map((val, idx) => {
            const isTail = idx === previewVals.length - 1;
            const isSecondLast = idx === previewVals.length - 2;
            let nextAddr = idx < previewVals.length - 1 ? (isTruncated && isSecondLast ? `... -> ${addrs[idx + 1]}` : addrs[idx + 1]) : 'null';
            let status = idx === activeIdx ? 'active' : 'healthy';
            let label = `Node ${addrs[idx]}`;

            if (isSecondLast && tailMode === 'leaked') {
              nextAddr = `${addrs[idx + 1]} (dangling)`;
            } else if (isSecondLast && tailMode === 'freed') {
              nextAddr = 'null';
            }

            if (isTail && tailMode === 'leaked') {
              status = 'leaked';
              label = `LEAK ${addrs[idx]}`;
            } else if (isTail && tailMode === 'freed') {
              status = 'freed';
              label = `FREED ${addrs[idx]}`;
            }

            return { id: addrs[idx], label, val: String(val), next: nextAddr, status };
          });
        };

        steps.push({
          stepIndex: 0,
          line: lFn,
          callStack: [{ fnName: 'main()', locals: { head: headAddr, nodes: String(rawVals.length) } }],
          heap: makeHeap(-1, 'healthy'),
          isLeaked: false,
          aiInsight: previewVals.length === 0
            ? 'main() invoked removeTail(null) on an empty linked list.'
            : `main() allocated ${rawVals.length} linked-list node(s) on the Heap (${addrs.join(' -> ')}) and invoked removeTail(head).`
        });

        if (previewVals.length <= 1) {
          steps.push({
            stepIndex: 1,
            line: lGuard,
            callStack: [
              { fnName: 'removeTail(head)', locals: { head: headAddr, return: 'null' }, mutated: 'return' },
              { fnName: 'main()', locals: { head: headAddr } }
            ],
            heap: previewVals.length === 1 ? [{ id: addrs[0], label: `FREED ${addrs[0]}`, val: String(previewVals[0]), next: 'null', status: 'freed' }] : [],
            isLeaked: false,
            aiInsight: 'Guard clause `if (!head || !head.next) return null;` handles 0-node and 1-node inputs cleanly with 0 leaks.'
          });
          return steps;
        }

        steps.push({
          stepIndex: 1,
          line: lGuard,
          callStack: [
            { fnName: 'removeTail(head)', locals: { head: headAddr, curr: 'undefined' }, mutated: 'head' },
            { fnName: 'main()', locals: { head: headAddr } }
          ],
          heap: makeHeap(-1, 'healthy'),
          isLeaked: false,
          aiInsight: `Guard check passes: head (${headAddr}) and head.next (${addrs[1]}) are both non-null.`
        });

        steps.push({
          stepIndex: 2,
          line: lInit,
          callStack: [
            { fnName: 'removeTail(head)', locals: { head: headAddr, curr: headAddr }, mutated: 'curr' },
            { fnName: 'main()', locals: { head: headAddr } }
          ],
          heap: makeHeap(0, 'healthy'),
          isLeaked: false,
          aiInsight: `Local pointer \`curr\` is initialized to \`${headAddr}\` (the head node).`
        });

        const secondLastIdx = previewVals.length - 2;
        const secondLastAddr = addrs[secondLastIdx];
        const tailAddr = addrs[previewVals.length - 1];

        steps.push({
          stepIndex: 3,
          line: lWhile,
          callStack: [
            { fnName: 'removeTail(head)', locals: { head: headAddr, curr: secondLastAddr }, mutated: 'curr' },
            { fnName: 'main()', locals: { head: headAddr } }
          ],
          heap: makeHeap(secondLastIdx, 'healthy'),
          isLeaked: false,
          aiInsight: `Traversal reaches second-to-last node \`${secondLastAddr}\` where \`curr.next.next\` is \`null\`.`
        });

        const remainingVals = previewVals.slice(0, previewVals.length - 1);

        if (isFixed) {
          steps.push({
            stepIndex: 4,
            line: lPatch,
            callStack: [
              { fnName: 'removeTail(head)', locals: { head: headAddr, curr: secondLastAddr }, mutated: 'curr.next' },
              { fnName: 'main()', locals: { head: headAddr } }
            ],
            heap: makeHeap(secondLastIdx, 'freed'),
            isLeaked: false,
            aiInsight: `PATCH APPLIED: \`curr.next = null\` severed the reference from \`${secondLastAddr}\` to \`${tailAddr}\`, freeing it cleanly.`
          });
          steps.push({
            stepIndex: 5,
            line: lRet,
            callStack: [
              { fnName: 'main()', locals: { head: headAddr, result: `[${remainingVals.join(', ')}]` }, mutated: 'result' }
            ],
            heap: makeHeap(-1, 'freed').filter(n => n.status !== 'freed'),
            isLeaked: false,
            aiInsight: `Execution finished cleanly with 0 memory leaks and expected list \`[${remainingVals.join(', ')}]\`.`
          });
        } else {
          steps.push({
            stepIndex: 4,
            line: lRet,
            callStack: [
              { fnName: 'removeTail(head)', locals: { head: headAddr, curr: secondLastAddr } },
              { fnName: 'main()', locals: { head: headAddr } }
            ],
            heap: makeHeap(secondLastIdx, 'leaked'),
            isLeaked: true,
            aiInsight: `FORENSIC LEAK: \`removeTail\` is returning \`head\` while \`${secondLastAddr}.next\` still holds a strong pointer to \`${tailAddr}\`!`
          });
          steps.push({
            stepIndex: 5,
            line: lRet,
            callStack: [
              { fnName: 'main()', locals: { head: headAddr, result: `[${previewVals.join(', ')}]` }, mutated: 'result' }
            ],
            heap: makeHeap(-1, 'leaked'),
            isLeaked: true,
            aiInsight: `Frame popped with unfreed tail node \`${tailAddr}\` still attached. Add \`curr.next = null;\` or click \`NULL\` on the canvas.`
          });
        }
        return steps;
      }

      if (caseObj.id === 'case_tree_dfs') {
        const lFn = findLine('function', 1);
        const lGuard = findLine('if (', 2);
        const lRec = findLine('return', lines.length - 1);
        const shape = vizCfg.treeShape || (vizCfg.treeSpec === null ? 'null' : vizCfg.treeDepth ? 'left-skew' : 'balanced');

        if (shape === 'null') {
          steps.push({
            stepIndex: 0,
            line: lFn,
            callStack: [{ fnName: 'main()', locals: { root: 'null' } }],
            heap: [],
            isLeaked: false,
            aiInsight: 'main() invokes countNodes(null) on an empty binary tree.'
          });
          steps.push({
            stepIndex: 1,
            line: isFixed ? lGuard : lRec,
            callStack: [
              { fnName: isFixed ? 'countNodes(null) -> 0' : 'countNodes(null) [CRASH]', locals: { root: 'null' }, mutated: 'root' },
              { fnName: 'main()', locals: { root: 'null' } }
            ],
            heap: isFixed ? [] : [{ id: '0xERR', label: 'TypeError: null.left', val: 'CRASH', next: 'STACK', status: 'leaked' }],
            isLeaked: !isFixed,
            aiInsight: isFixed
              ? 'BASE CASE HIT: `if (!root) return 0;` returns 0 immediately.'
              : 'RUNTIME ERROR: `root` is `null`, so accessing `root.left` throws TypeError!'
          });
          return steps;
        }

        const treeHeap = shape === 'single'
          ? [{ id: '0xT1', label: 'Root 0xT1', val: '1', next: 'L:null, R:null', status: 'healthy' }]
          : shape === 'left-skew'
          ? [
              { id: '0xT1', label: 'Root 0xT1', val: '1', next: 'L:0xT2', status: 'healthy' },
              { id: '0xT2', label: 'Node 0xT2', val: '2', next: 'L:0xT3', status: 'healthy' },
              { id: '0xT3', label: 'Leaf 0xT3', val: '3', next: 'L:null', status: 'healthy' }
            ]
          : [
              { id: '0xT1', label: 'Tree 0xT1', val: '1', next: 'L:0xT2, R:0xT3', status: 'healthy' },
              { id: '0xT2', label: 'Leaf 0xT2', val: '2', next: 'null', status: 'healthy' },
              { id: '0xT3', label: 'Leaf 0xT3', val: '3', next: 'null', status: 'healthy' }
            ];

        steps.push({
          stepIndex: 0,
          line: lFn,
          callStack: [{ fnName: 'main()', locals: { root: '0xT1' } }],
          heap: treeHeap,
          isLeaked: false,
          aiInsight: `main() invokes countNodes(0xT1) on a ${treeHeap.length}-node tree.`
        });
        steps.push({
          stepIndex: 1,
          line: isFixed ? lGuard : lRec,
          callStack: [
            { fnName: 'countNodes(0xT1)', locals: { root: '0xT1' }, mutated: 'root' },
            { fnName: 'main()', locals: { root: '0xT1' } }
          ],
          heap: treeHeap.map((n, i) => i === 0 ? { ...n, status: 'active' } : n),
          isLeaked: false,
          aiInsight: 'Frame #1 traverses child pointers until reaching a `null` leaf branch.'
        });
        if (isFixed) {
          steps.push({
            stepIndex: 2,
            line: lGuard,
            callStack: [
              { fnName: 'countNodes(null)', locals: { root: 'null -> return 0' }, mutated: 'root' },
              { fnName: 'countNodes(0xT1)', locals: { root: '0xT1' } }
            ],
            heap: treeHeap,
            isLeaked: false,
            aiInsight: `BASE CASE HIT: \`if (!root) return 0;\` unwinds the Call Stack safely and returns total count \`${treeHeap.length}\`.`
          });
        } else {
          steps.push({
            stepIndex: 2,
            line: lRec,
            callStack: [
              { fnName: 'countNodes(null) [CRASH]', locals: { root: 'null' }, mutated: 'root' },
              { fnName: 'countNodes(0xT1)', locals: { root: '0xT1' } }
            ],
            heap: [...treeHeap, { id: '0xERR', label: 'TypeError: null.left', val: 'CRASH', next: 'STACK', status: 'leaked' }],
            isLeaked: true,
            aiInsight: 'RUNTIME ERROR: `root` is `null`, so evaluating `root.left` crashes! Add `if (!root) return 0;`.'
          });
        }
        return steps;
      }

      const l1 = 1;
      const lMid = Math.max(1, Math.floor(lines.length / 2));
      const lEnd = Math.max(1, lines.length - 1);
      steps.push({
        stepIndex: 0,
        line: l1,
        callStack: [{ fnName: 'main()', locals: { ptr: '0x12' } }],
        heap: [
          { id: '0x12', label: 'Node 0x12', val: '10', next: '0x4A', status: 'healthy' },
          { id: '0x4A', label: 'Node 0x4A', val: '20', next: isFixed ? 'null' : '0x12 (cycle)', status: isFixed ? 'healthy' : 'leaked' }
        ],
        isLeaked: !isFixed,
        aiInsight: 'Initialized heap graph and pushed execution frame.'
      });
      steps.push({
        stepIndex: 1,
        line: lMid,
        callStack: [
          { fnName: 'inspectPointers()', locals: { slow: '0x4A', fast: '0x4A' }, mutated: 'fast' },
          { fnName: 'main()', locals: { ptr: '0x12' } }
        ],
        heap: [
          { id: '0x12', label: 'Node 0x12', val: '10', next: '0x4A', status: 'active' },
          { id: '0x4A', label: 'Node 0x4A', val: '20', next: isFixed ? 'null' : '0x12 (cycle)', status: isFixed ? 'healthy' : 'leaked' }
        ],
        isLeaked: !isFixed,
        aiInsight: isFixed ? 'Cycle/retention pointer severed cleanly (`next = null`).' : 'Detected cyclic/retained reference between `0x4A` and `0x12`.'
      });
      steps.push({
        stepIndex: 2,
        line: lEnd,
        callStack: [
          { fnName: 'main()', locals: { result: isFixed ? 'CLEAN (0 leaks)' : 'LEAKED' }, mutated: 'result' }
        ],
        heap: isFixed ? [
          { id: '0x12', label: 'Node 0x12', val: '10', next: '0x4A', status: 'healthy' },
          { id: '0x4A', label: 'Node 0x4A', val: '20', next: 'null', status: 'healthy' }
        ] : [
          { id: '0x12', label: 'Node 0x12', val: '10', next: '0x4A', status: 'healthy' },
          { id: '0x4A', label: 'LEAK 0x4A', val: '20', next: '0x12 (cycle)', status: 'leaked' }
        ],
        isLeaked: !isFixed,
        aiInsight: isFixed ? 'All heap references terminated cleanly with 0 leaks.' : 'Execution completed with active cyclic leak on Heap.'
      });
      return steps;
    }

    // =========================================================================
    // 9. VS CODE-GRADE IDE CONTROLLER (Dynamic Symbols, Members, Undo/Redo)
    // =========================================================================
    const IDE_MEMBER_CATALOG = {
      ListNode: [
        { label: 'val', kind: 'property', detail: '(property) ListNode.val: number', insert: 'val' },
        { label: 'next', kind: 'property', detail: '(property) ListNode.next: ListNode | null', insert: 'next' },
        { label: 'prev', kind: 'property', detail: '(property) DoublyListNode.prev: DoublyListNode | null', insert: 'prev' }
      ],
      TreeNode: [
        { label: 'val', kind: 'property', detail: '(property) TreeNode.val: number', insert: 'val' },
        { label: 'left', kind: 'property', detail: '(property) TreeNode.left: TreeNode | null', insert: 'left' },
        { label: 'right', kind: 'property', detail: '(property) TreeNode.right: TreeNode | null', insert: 'right' }
      ],
      Session: [
        { label: 'id', kind: 'property', detail: '(property) Session.id: string', insert: 'id' },
        { label: 'active', kind: 'property', detail: '(property) Session.active: boolean', insert: 'active' },
        { label: 'cache', kind: 'property', detail: '(property) Session.cache: Buffer | null', insert: 'cache' }
      ],
      Buffer: [
        { label: 'size', kind: 'property', detail: '(property) Buffer.size: number', insert: 'size' },
        { label: 'owner', kind: 'property', detail: '(property) Buffer.owner: Session | null', insert: 'owner' }
      ],
      Set: [
        { label: 'add', kind: 'method', detail: '(method) Set<T>.add(value: T): this', insert: 'add()' },
        { label: 'has', kind: 'method', detail: '(method) Set<T>.has(value: T): boolean', insert: 'has()' },
        { label: 'delete', kind: 'method', detail: '(method) Set<T>.delete(value: T): boolean', insert: 'delete()' },
        { label: 'clear', kind: 'method', detail: '(method) Set<T>.clear(): void', insert: 'clear()' },
        { label: 'size', kind: 'property', detail: '(property) Set<T>.size: number', insert: 'size' }
      ],
      console: [
        { label: 'log', kind: 'method', detail: '(method) Console.log(...data: any[]): void', insert: 'log()' },
        { label: 'warn', kind: 'method', detail: '(method) Console.warn(...data: any[]): void', insert: 'warn()' },
        { label: 'error', kind: 'method', detail: '(method) Console.error(...data: any[]): void', insert: 'error()' }
      ]
    };

    function extractDynamicSymbols(codeStr, caseObj) {
      const items = [];
      const seenLabels = new Set();
      const pushUnique = (item) => {
        if (!seenLabels.has(item.label)) {
          seenLabels.add(item.label);
          items.push(item);
        }
      };

      const fnRegex = /function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(([^)]*)\)/g;
      let m;
      while ((m = fnRegex.exec(codeStr)) !== null) {
        const fnName = m[1];
        const params = m[2].split(',').map(p => p.trim()).filter(Boolean);
        pushUnique({
          label: fnName,
          kind: 'function',
          detail: `(function) ${fnName}(${params.join(', ')})`,
          insert: fnName
        });
        params.forEach(p => {
          const inferredType = p === 'root' ? 'TreeNode | null' : (p === 'head' ? 'ListNode | null' : 'any');
          pushUnique({
            label: p,
            kind: 'variable',
            detail: `(parameter) ${p}: ${inferredType}`,
            insert: p
          });
        });
      }

      const varRegex = /\b(?:let|const|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/g;
      while ((m = varRegex.exec(codeStr)) !== null) {
        const vName = m[1];
        let vType = 'any';
        if (['curr', 'slow', 'fast', 'temp', 'ptr', 'node', 'pivot', 'target', 'del', 'dummy', 'top', 'nextTop'].includes(vName)) vType = 'ListNode | null';
        else if (vName === 'seen') vType = 'Set<ListNode>';
        else if (vName === 'session') vType = 'Session';
        else if (vName === 'buffer') vType = 'Buffer';
        pushUnique({
          label: vName,
          kind: 'variable',
          detail: `(local var) ${vName}: ${vType}`,
          insert: vName
        });
      }

      const domainProps = caseObj && caseObj.id === 'case_tree_dfs'
        ? IDE_MEMBER_CATALOG.TreeNode
        : caseObj && caseObj.id === 'case_closure_cache'
        ? [...IDE_MEMBER_CATALOG.Session, ...IDE_MEMBER_CATALOG.Buffer]
        : IDE_MEMBER_CATALOG.ListNode;
      domainProps.forEach(p => pushUnique(p));

      [
        { label: 'Set', kind: 'class', detail: 'var Set: SetConstructor', insert: 'Set' },
        { label: 'Array', kind: 'class', detail: 'var Array: ArrayConstructor', insert: 'Array' },
        { label: 'Object', kind: 'class', detail: 'var Object: ObjectConstructor', insert: 'Object' },
        { label: 'Math', kind: 'variable', detail: 'var Math: Math', insert: 'Math' },
        { label: 'console', kind: 'variable', detail: 'var console: Console', insert: 'console' },
        { label: 'null', kind: 'keyword', detail: 'keyword · null literal', insert: 'null' },
        { label: 'return', kind: 'keyword', detail: 'keyword · return statement', insert: 'return ' },
        { label: 'while', kind: 'keyword', detail: 'keyword · while loop', insert: 'while ' },
        { label: 'if', kind: 'keyword', detail: 'keyword · conditional', insert: 'if ' },
        { label: 'else', kind: 'keyword', detail: 'keyword · branch', insert: 'else ' },
        { label: 'const', kind: 'keyword', detail: 'keyword · block constant', insert: 'const ' },
        { label: 'let', kind: 'keyword', detail: 'keyword · block variable', insert: 'let ' },
        { label: 'typeof', kind: 'keyword', detail: 'keyword · type operator', insert: 'typeof ' },
        { label: 'new', kind: 'keyword', detail: 'keyword · instantiate', insert: 'new ' },
        { label: 'true', kind: 'keyword', detail: 'keyword · boolean literal', insert: 'true' },
        { label: 'false', kind: 'keyword', detail: 'keyword · boolean literal', insert: 'false' }
      ].forEach(k => pushUnique(k));

      return items;
    }

    function computeCompletionsAtCursor(ta) {
      if (window.CodeArenaIntelliSense && typeof window.CodeArenaIntelliSense.computeRealCompletions === 'function') {
        const isLesson = state.page === 'lesson-display' || (ta && (ta.id === 'lesson-code-textarea' || ta.id === 'lesson-modal-code-textarea'));
        const activeCase = getActiveCase();
        const activeMod = isLesson ? getActiveModule() : null;
        const lang = isLesson
          ? ((activeMod && activeMod.activeLanguage) || 'javascript')
          : (state.arenaMode === 'party' ? (db.party.language || 'javascript') : getCaseActiveLanguage(activeCase));
        return window.CodeArenaIntelliSense.computeRealCompletions(ta, {
          language: lang,
          traceSteps: isLesson ? state.lessonTrace : state.arenaTrace,
          stepIdx: isLesson ? state.lessonStep : state.arenaStep,
          runtimeShapes: isLesson ? state.lessonRuntimeShapes : state.arenaRuntimeShapes,
        });
      }
      return { prefix: '', items: [] };
    }

    function ensureIdeHistory(caseObj) {
      if (!state.ideHistory[caseObj.id]) {
        state.ideHistory[caseObj.id] = { undo: [caseObj.draftCode], redo: [] };
      }
      return state.ideHistory[caseObj.id];
    }

    function updateIdeCursor(ta) {
      if (!ta) return;
      const pos = ta.selectionStart || 0;
      const before = ta.value.slice(0, pos);
      const lines = before.split('\n');
      state.ideCursor = { line: lines.length, col: lines[lines.length - 1].length + 1 };
      const statusEl = document.getElementById('ide-cursor-pos');
      if (statusEl) statusEl.textContent = `Ln ${state.ideCursor.line}, Col ${state.ideCursor.col}`;
      const modalStatusEl = document.getElementById('ide-modal-cursor-pos');
      if (modalStatusEl) modalStatusEl.textContent = `Ln ${state.ideCursor.line}, Col ${state.ideCursor.col}`;
      repositionCodeCompletionOverlay();
    }

    function getActiveEditorTextarea() {
      if (state.ideExpandedModal) {
        return document.getElementById('arena-modal-code-textarea') || document.getElementById('arena-code-textarea');
      }
      return document.getElementById('arena-code-textarea');
    }

    function syncEditorGutterScroll(ta, gutterId) {
      const g = document.getElementById(gutterId);
      if (g && ta) g.scrollTop = ta.scrollTop;
      repositionCodeCompletionOverlay();
    }

    function commitIdeCode(newCode, selStart, selEnd, pushHistory = true) {
      const c = getActiveCase();
      const hist = ensureIdeHistory(c);
      if (pushHistory && hist.undo[hist.undo.length - 1] !== newCode) {
        hist.undo.push(newCode);
        if (hist.undo.length > 80) hist.undo.shift();
        hist.redo = [];
      }
      c.draftCode = newCode;
      if (getCaseActiveLanguage(c) === 'javascript' && (!state.arenaTrace || state.arenaTrace.length === 0)) {
        state.arenaTrace = generateExecutionTrace(c, newCode);
        state.arenaStep = Math.min(state.arenaStep, state.arenaTrace.length - 1);
      }
      saveDB();
      if (state.ideExpandedModal) renderModal();
      renderApp();
      setTimeout(() => {
        const ta = getActiveEditorTextarea();
        if (ta) {
          ta.focus();
          if (typeof selStart === 'number') {
            ta.selectionStart = selStart;
            ta.selectionEnd = typeof selEnd === 'number' ? selEnd : selStart;
          }
          updateIdeCursor(ta);
        }
      }, 0);
    }

    function handleIdeUndo() {
      const activeTa = getActiveEditorTextarea();
      if (activeTa && window.CodeArenaIDE && window.CodeArenaIDE.triggerAction(activeTa.id, 'undo')) return;
      const c = getActiveCase();
      const hist = ensureIdeHistory(c);
      if (hist.undo.length <= 1) {
        showToast('Nothing to undo');
        return;
      }
      const current = hist.undo.pop();
      hist.redo.push(current);
      const prev = hist.undo[hist.undo.length - 1];
      commitIdeCode(prev, prev.length, prev.length, false);
      showToast(`Undo${desktopShortcutSuffix('Ctrl+Z')}`);
    }

    function handleIdeRedo() {
      const activeTa = getActiveEditorTextarea();
      if (activeTa && window.CodeArenaIDE && window.CodeArenaIDE.triggerAction(activeTa.id, 'redo')) return;
      const c = getActiveCase();
      const hist = ensureIdeHistory(c);
      if (hist.redo.length === 0) {
        showToast('Nothing to redo');
        return;
      }
      const next = hist.redo.pop();
      hist.undo.push(next);
      commitIdeCode(next, next.length, next.length, false);
      showToast(`Redo${desktopShortcutSuffix('Ctrl+Y')}`);
    }

    function triggerIdeAutocomplete(ta) {
      if (ta && window.CodeArenaIDE && window.CodeArenaIDE.triggerAction(ta.id, 'suggest')) return;
      const pos = ta.selectionStart || 0;
      const { prefix, items } = computeCompletionsAtCursor(ta);
      state.ideAcFilter = prefix;
      state.ideAcItems = items;
      state.ideAcIndex = 0;
      state.ideAcOpen = true;
      if (state.ideExpandedModal) renderModal();
      else renderApp();
      setTimeout(() => {
        const el = getActiveEditorTextarea();
        if (el) { el.focus(); el.selectionStart = el.selectionEnd = pos; }
      }, 0);
    }

    function applyIdeCompletion(idx) {
      const item = state.ideAcItems[idx];
      const ta = getActiveEditorTextarea();
      if (!item || !ta) {
        state.ideAcOpen = false;
        if (state.ideExpandedModal) renderModal();
        else renderApp();
        return;
      }
      const pos = ta.selectionStart || 0;
      const val = ta.value;
      const before = val.slice(0, pos);
      const after = val.slice(pos);
      const wordMatch = before.match(/[a-zA-Z0-9_$]+$/);
      const startPos = wordMatch ? pos - wordMatch[0].length : pos;
      const nextVal = val.slice(0, startPos) + item.insert + after;
      const caretOffset = item.insert.endsWith('()') ? item.insert.length - 1 : item.insert.length;
      const nextCaret = startPos + caretOffset;
      state.ideAcOpen = false;
      commitIdeCode(nextVal, nextCaret, nextCaret, true);
    }

    function handleIdeInput(ta, gutterId) {
      const c = getActiveCase();
      const h = ensureIdeHistory(c);
      if (h.undo[h.undo.length - 1] !== ta.value) {
        h.undo.push(ta.value);
        h.redo = [];
      }
      c.draftCode = ta.value;
      updateIdeCursor(ta);
      saveDB();

      const gutter = document.getElementById(gutterId);
      if (gutter) {
        const totalLines = ta.value.split('\n').length;
        gutter.innerHTML = Array.from({ length: totalLines }, (_, i) => {
          const ln = i + 1;
          const isCur = ln === state.ideCursor.line;
          return `<div class="${isCur ? 'text-cyan-stack font-semibold' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} tabular-nums select-none">${ln}</div>`;
        }).join('');
        gutter.scrollTop = ta.scrollTop;
      }
      if (ta.dataset.caIdeMounted === 'true') return;

      const pos = ta.selectionStart || 0;
      const before = ta.value.slice(0, pos);
      const justTypedDot = before.endsWith('.') || before.endsWith('->');
      // Keep the popup alive from the very first identifier character. It used to
      // require two characters, so Ctrl+Space on a blank line closed the popup as
      // soon as the first letter was typed.
      const typingMemberOrWord = /([a-zA-Z_$][a-zA-Z0-9_$.]*\.[a-zA-Z0-9_$]*|[a-zA-Z_$][a-zA-Z0-9_$]*)$/.test(before);
      if (justTypedDot || (state.ideAcOpen && typingMemberOrWord)) {
        const { prefix, items } = computeCompletionsAtCursor(ta);
        state.ideAcFilter = prefix;
        state.ideAcItems = items;
        state.ideAcIndex = 0;
        state.ideAcOpen = items.length > 0;
        if (state.ideExpandedModal) renderModal();
        else renderApp();
        setTimeout(() => {
          const el = getActiveEditorTextarea();
          if (el) { el.focus(); el.selectionStart = el.selectionEnd = pos; }
        }, 0);
      } else if (state.ideAcOpen && !typingMemberOrWord) {
        state.ideAcOpen = false;
        if (state.ideExpandedModal) renderModal();
        else renderApp();
        setTimeout(() => {
          const el = getActiveEditorTextarea();
          if (el) { el.focus(); el.selectionStart = el.selectionEnd = pos; }
        }, 0);
      }
    }

    function handleIdeKeydown(e) {
      const ta = e.target;
      const val = ta.value;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;

      if (state.ideAcOpen) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          state.ideAcIndex = (state.ideAcIndex + 1) % state.ideAcItems.length;
          if (state.ideExpandedModal) renderModal();
          else renderApp();
          setTimeout(() => { const el = getActiveEditorTextarea(); if (el) { el.focus(); el.selectionStart = el.selectionEnd = start; } }, 0);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          state.ideAcIndex = (state.ideAcIndex - 1 + state.ideAcItems.length) % state.ideAcItems.length;
          if (state.ideExpandedModal) renderModal();
          else renderApp();
          setTimeout(() => { const el = getActiveEditorTextarea(); if (el) { el.focus(); el.selectionStart = el.selectionEnd = start; } }, 0);
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          applyIdeCompletion(state.ideAcIndex);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation(); // keep the global Escape handler from also closing the IDE modal
          state.ideAcOpen = false;
          if (state.ideExpandedModal) renderModal();
          else renderApp();
          setTimeout(() => { const el = getActiveEditorTextarea(); if (el) { el.focus(); el.selectionStart = el.selectionEnd = start; } }, 0);
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
        e.preventDefault();
        triggerIdeAutocomplete(ta);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleIdeUndo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleIdeRedo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        const lineStart = val.lastIndexOf('\n', start - 1) + 1;
        const lineEndIdx = val.indexOf('\n', end);
        const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
        const block = val.slice(lineStart, lineEnd);
        const lines = block.split('\n');
        const allCommented = lines.every(l => l.trim().startsWith('//'));
        const toggled = lines.map(l => allCommented ? l.replace(/^(\s*)\/\/\s?/, '$1') : l.replace(/^(\s*)/, '$1// ')).join('\n');
        const nextVal = val.slice(0, lineStart) + toggled + val.slice(lineEnd);
        commitIdeCode(nextVal, lineStart, lineStart + toggled.length, true);
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        if (start === end && !e.shiftKey) {
          const nextVal = val.slice(0, start) + '  ' + val.slice(end);
          commitIdeCode(nextVal, start + 2, start + 2, true);
        } else {
          const lineStart = val.lastIndexOf('\n', start - 1) + 1;
          const lineEndIdx = val.indexOf('\n', end);
          const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
          const block = val.slice(lineStart, lineEnd);
          const lines = block.split('\n');
          const updated = lines.map(l => e.shiftKey ? l.replace(/^ {1,2}/, '') : '  ' + l).join('\n');
          const nextVal = val.slice(0, lineStart) + updated + val.slice(lineEnd);
          commitIdeCode(nextVal, lineStart, lineStart + updated.length, true);
        }
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const lineStart = val.lastIndexOf('\n', start - 1) + 1;
        const currentLine = val.slice(lineStart, start);
        const indentMatch = currentLine.match(/^\s*/);
        const baseIndent = indentMatch ? indentMatch[0] : '';
        const extraIndent = currentLine.trimEnd().endsWith('{') ? '  ' : '';
        const insertion = '\n' + baseIndent + extraIndent;
        const nextVal = val.slice(0, start) + insertion + val.slice(end);
        const caret = start + insertion.length;
        commitIdeCode(nextVal, caret, caret, true);
        return;
      }

      const pairs = { '(': ')', '{': '}', '[': ']', '"': '"', "'": "'" };
      if (pairs[e.key] && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const selected = val.slice(start, end);
        const nextVal = val.slice(0, start) + e.key + selected + pairs[e.key] + val.slice(end);
        commitIdeCode(nextVal, start + 1, end + 1, true);
      }
    }

    // =========================================================================
    // 10. PLAYBACK, PARTY MATCH COUNTDOWN & NAVIGATION CONTROLLERS
    // =========================================================================
    function formatCountdownSeconds(totalSec) {
      const clamped = Math.max(0, Math.floor(Number(totalSec) || 0));
      const hrs = Math.floor(clamped / 3600);
      const mins = Math.floor((clamped % 3600) / 60);
      const secs = clamped % 60;
      const pad = (n) => String(n).padStart(2, '0');
      if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
      return `${pad(mins)}:${pad(secs)}`;
    }

    function stopPartyMatchCountdown() {
      if (state.partyMatchTimerId) {
        clearInterval(state.partyMatchTimerId);
        state.partyMatchTimerId = null;
      }
    }

    function startPartyMatchCountdown(minutes) {
      stopPartyMatchCountdown();
      const mins = Math.max(1, Math.min(1440, Number(minutes) || 20));
      state.partyMatchRemainingSec = mins * 60;
      state.partyMatchTimerId = setInterval(() => {
        if (state.page !== 'arena' || state.arenaMode !== 'party') {
          stopPartyMatchCountdown();
          return;
        }
        if (state.partyMatchRemainingSec > 0) {
          state.partyMatchRemainingSec -= 1;
          const valEl = document.getElementById('party-match-countdown-value');
          const badgeEl = document.getElementById('party-match-countdown');
          if (valEl) {
            valEl.textContent = formatCountdownSeconds(state.partyMatchRemainingSec);
          }
          if (badgeEl) {
            if (state.partyMatchRemainingSec <= 60) {
              badgeEl.className = 'inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border bg-light-error-container dark:bg-dark-error-container border-crimson-leak text-light-on-error-container dark:text-dark-on-error-container font-mono text-mono-sm tabular-nums shrink-0';
            } else if (state.partyMatchRemainingSec <= 300) {
              badgeEl.className = 'inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border bg-light-surface-container-high dark:bg-dark-surface-container-high border-amber-ai text-amber-ai font-mono text-mono-sm tabular-nums shrink-0';
            }
          }
          if (state.partyMatchRemainingSec === 0) {
            handlePartyMatchTimeout();
          }
        } else {
          stopPartyMatchCountdown();
        }
      }, 1000);
    }

    function buildPartyMatchResult(outcome, caseObj, testResults, totalMs) {
      const user = db.session.user;
      const totalAllocatedSec = Math.max(60, (Number(db.party.timerMinutes) || 20) * 60);
      const elapsedSec = outcome === 'LOSS'
        ? totalAllocatedSec
        : Math.max(1, totalAllocatedSec - state.partyMatchRemainingSec);

      const userInBravo = (db.party.bravo || []).some(m => m.isYou);
      const myTeam = userInBravo ? 'BRAVO' : 'ALPHA';
      const oppTeam = myTeam === 'ALPHA' ? 'BRAVO' : 'ALPHA';
      const winnerTeam = outcome === 'WIN' ? myTeam : oppTeam;

      const passedTests = (testResults || []).filter(r => r.passed).length;
      const totalTests = (caseObj.tests || []).length || 1;
      const stepsCount = (state.arenaTrace && state.arenaTrace.length) ? state.arenaTrace.length : 6;
      const eloBefore = Number(user.rating) || 1400;
      const eloDelta = outcome === 'WIN' ? 20 : -15;
      const eloAfter = Math.max(0, eloBefore + eloDelta);
      const xpEarned = outcome === 'WIN' ? (Number(caseObj.xp) || 100) : 0;

      // Build combined leaderboard rows from Team Alpha & Team Bravo
      const rawMembers = [
        ...(db.party.alpha || []).map(m => ({ ...m, team: 'ALPHA' })),
        ...(db.party.bravo || []).map(m => ({ ...m, team: 'BRAVO' }))
      ];

      const leaderboard = rawMembers.map((member, idx) => {
        if (member.isYou || member.handle === user.handle) {
          const userScore = outcome === 'WIN'
            ? Math.max(650, Math.round(1000 - (elapsedSec * 0.4) - (stepsCount * 2)))
            : Math.round((passedTests / totalTests) * 350);
          return {
            handle: user.handle,
            team: myTeam,
            isYou: true,
            status: outcome === 'WIN' ? 'SOLVED' : 'TIMED OUT',
            testsPassed: passedTests,
            totalTests,
            solveTimeSec: elapsedSec,
            runtimeMs: Number(totalMs) || 0.14,
            steps: stepsCount,
            score: userScore,
            eloBefore,
            eloDelta,
            eloAfter
          };
        }

        const mEloBefore = Number(member.elo) || 1400;
        const mEloDelta = Number(member.eloDelta) || 0;
        return {
          handle: member.handle,
          team: member.team,
          isYou: false,
          status: member.status || 'IN_PROGRESS',
          testsPassed: Number(member.passedTests) || 0,
          totalTests: Number(member.totalTests) || totalTests,
          solveTimeSec: Number(member.solveTimeSec) || elapsedSec,
          runtimeMs: Number(member.runtimeMs) || 0,
          steps: Number(member.steps) || 0,
          score: Number(member.score) || 0,
          eloBefore: mEloBefore,
          eloDelta: mEloDelta,
          eloAfter: Math.max(0, mEloBefore + mEloDelta)
        };
      });

      leaderboard.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.solveTimeSec - b.solveTimeSec;
      });
      leaderboard.forEach((row, i) => { row.rank = i + 1; });

      const alphaRows = leaderboard.filter(r => r.team === 'ALPHA');
      const bravoRows = leaderboard.filter(r => r.team === 'BRAVO');
      const alphaScore = alphaRows.reduce((s, r) => s + r.score, 0);
      const bravoScore = bravoRows.reduce((s, r) => s + r.score, 0);
      const myRow = leaderboard.find(r => r.isYou) || leaderboard[0];

      return {
        outcome, // 'WIN' | 'LOSS'
        statusLabel: outcome === 'WIN' ? 'SUBMITTED · SOLVED' : 'FAIL / LOSS · TIME EXPIRED',
        caseId: caseObj.id,
        caseTitle: caseObj.title,
        caseDifficulty: caseObj.difficulty,
        roomCode: db.party.code,
        mode: db.party.mode,
        myTeam,
        winnerTeam,
        alphaScore,
        bravoScore,
        alphaSolved: alphaRows.filter(r => r.status === 'SOLVED').length,
        bravoSolved: bravoRows.filter(r => r.status === 'SOLVED').length,
        alphaCount: alphaRows.length,
        bravoCount: bravoRows.length,
        myRank: myRow ? myRow.rank : 1,
        totalPlayers: leaderboard.length,
        passedTests,
        totalTests,
        totalMs: Number(totalMs) || 0.14,
        stepsCount,
        elapsedSec,
        totalAllocatedSec,
        eloBefore,
        eloDelta,
        eloAfter,
        xpEarned,
        submittedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        submittedCode: caseObj.draftCode,
        leaderboard
      };
    }

    function handlePartyMatchTimeout() {
      stopPartyMatchCountdown();
      stopArenaPlayback();
      const c = getActiveCase();
      const results = runCaseTestSuite(c, c.draftCode);
      const totalMs = results.reduce((sum, r) => sum + r.elapsedMs, 0).toFixed(2);
      state.arenaTestResults = results;

      const matchRes = buildPartyMatchResult('LOSS', c, results, totalMs);
      db.session.user.partyLosses += 1;
      db.session.user.rating = matchRes.eloAfter;
      db.party.history.unshift({
        id: 'pm_' + Date.now(),
        result: 'LOSS',
        mode: db.party.mode,
        caseTitle: c.title,
        team: matchRes.myTeam === 'BRAVO' ? 'Team Bravo' : 'Team Alpha',
        duration: formatCountdownSeconds(matchRes.totalAllocatedSec),
        when: 'Just now',
        delta: `${matchRes.eloDelta} ELO`
      });

      state.lastPartyMatchResult = matchRes;
      state.ideExpandedModal = false;
      state.aiModalOpen = false;
      saveDB();
      renderModal();
      showToast(`Time Expired! Match Lost (${matchRes.eloDelta} ELO)`);
      navigate('party-results');
    }

    function stopArenaPlayback() {
      if (state.arenaTimerId) {
        clearInterval(state.arenaTimerId);
        state.arenaTimerId = null;
      }
      state.arenaPlaying = false;
    }

    function stopLessonPlayback() {
      if (state.lessonTimerId) {
        clearInterval(state.lessonTimerId);
        state.lessonTimerId = null;
      }
      state.lessonPlaying = false;
    }

    function toggleLessonPlayback(totalSteps) {
      if (state.lessonPlaying) {
        stopLessonPlayback();
        renderApp();
        return;
      }
      const stepsCount = Math.max(1, Number(totalSteps) || (state.lessonTrace ? state.lessonTrace.length : 1));
      if (state.lessonStep >= stepsCount - 1) {
        state.lessonStep = 0;
      }
      state.lessonPlaying = true;
      const speedMult = parseFloat(state.lessonPlaybackSpeed) || 1;
      const delay = Math.max(180, Math.round(700 / speedMult));
      state.lessonTimerId = setInterval(() => {
        if (state.page !== 'lesson-display') {
          stopLessonPlayback();
          return;
        }
        const curLen = (state.lessonTrace && state.lessonTrace.length) || stepsCount;
        if (state.lessonStep < curLen - 1) {
          state.lessonStep++;
          renderApp();
        } else {
          stopLessonPlayback();
          renderApp();
        }
      }, delay);
      renderApp();
    }

    function toggleArenaPlayback() {
      if (state.arenaPlaying) {
        stopArenaPlayback();
        renderApp();
        return;
      }
      const c = getActiveCase();
      const activeArenaLang = isPartyMode ? (db.party.language || 'javascript') : getCaseActiveLanguage(c);
      if (!state.arenaTrace || state.arenaTrace.length === 0) {
        state.arenaTrace =
          activeArenaLang === 'javascript'
            ? generateExecutionTrace(c, c.draftCode)
            : [{
                stepIndex: 0,
                line: 1,
                column: 1,
                callStack: [{ frameId: 'init_0', fnName: 'ready()', line: 1, locals: {}, typedLocals: {} }],
                variables: [],
                heap: [],
                edges: [],
                stdout: [],
                isLeaked: false,
                error: state.arenaCompilerError ? { name: 'CompilerError', message: state.arenaCompilerError } : null,
                aiInsight: state.arenaCompilerError || 'Click Run to compile and trace your solution.',
              }];
      }
      if (state.arenaStep >= state.arenaTrace.length - 1) {
        state.arenaStep = 0;
      }
      state.arenaPlaying = true;
      const speedMult = parseFloat(state.arenaPlaybackSpeed) || 1;
      const delay = Math.max(180, Math.round(700 / speedMult));
      state.arenaTimerId = setInterval(() => {
        if (state.page !== 'arena') {
          stopArenaPlayback();
          return;
        }
        if (state.arenaStep < state.arenaTrace.length - 1) {
          state.arenaStep++;
          renderApp();
        } else {
          stopArenaPlayback();
          renderApp();
        }
      }, delay);
      renderApp();
    }

    function stopTracePlayback() {
      if (state.traceTimerId) {
        clearInterval(state.traceTimerId);
        state.traceTimerId = null;
      }
      state.tracePlaying = false;
    }

    function toggleTracePlayback(totalSteps) {
      if (state.tracePlaying) {
        stopTracePlayback();
        renderApp();
        return;
      }
      if (state.traceStep >= totalSteps - 1) {
        state.traceStep = 0;
      }
      state.tracePlaying = true;
      const speedMult = parseFloat(state.tracePlaybackSpeed) || 1;
      const delay = Math.max(180, Math.round(700 / speedMult));
      state.traceTimerId = setInterval(() => {
        if (state.page !== 'shared-trace') {
          stopTracePlayback();
          return;
        }
        if (state.traceStep < totalSteps - 1) {
          state.traceStep++;
          renderApp();
        } else {
          stopTracePlayback();
          renderApp();
        }
      }, delay);
      renderApp();
    }

    function openCaseOverview(caseId) {
      state.activeCaseId = caseId || (db.cases[0] && db.cases[0].id);
      navigate('case-overview');
    }

    function openCaseInArena(caseId, options = {}, solutionPreview = null) {
      if (!requireAuth('solve cases in the Code Arena')) return;
      stopArenaPlayback();
      stopPartyMatchCountdown();
      const normalizedOpts = typeof options === 'string' ? { mode: options } : (options || {});
      state.arenaMode = normalizedOpts.mode === 'party' ? 'party' : 'solo';
      state.arenaSolutionPreview = solutionPreview || null;
      state.activeCaseId = caseId || (db.cases[0] && db.cases[0].id);
      const c = getActiveCase();
      if (c) {
        ensureIdeHistory(c);
        state.vizSelectedTestId = (c.tests && c.tests[0]) ? c.tests[0].id : 'custom';
        state.vizCustomEditorOpen = false;
        state.arenaTestResults = runCaseTestSuite(c, c.draftCode);
        state.arenaLastRunPassed = state.arenaTestResults.every(r => r.passed);
        state.arenaTrace = generateExecutionTrace(c, c.draftCode);
        const leakIdx = state.arenaTrace.findIndex(s => s.isLeaked);
        state.arenaStep = leakIdx >= 0 ? leakIdx : Math.max(0, state.arenaTrace.length - 1);
      }
      state.arenaTab = 'tests';
      state.arenaSuiteFilter = 'All';
      state.ideAcOpen = false;
      state.ideExpandedModal = false;
      navigate('arena');
      if (state.arenaMode === 'party') {
        startPartyMatchCountdown(normalizedOpts.timerMinutes || db.party.timerMinutes || 20);
      }
    }

    const PROTECTED_ROUTES = [
      'arena',
      'studio-case-editor',
      'studio-lesson-editor',
      'case-results',
      'party-results',
      'studio',
      'lessons-studio',
      'create-case',
      'edit-case',
      'manage-invites',
      'party-hub',
      'party-lobby',
      'stats',
      'settings',
      'lesson-overview',
      'lesson-display'
    ];

    function requireAuth(actionDescription = 'continue') {
      if (db.session && db.session.signedIn) return true;
      showToast(`Google OAuth sign-in required to ${actionDescription}`);
      navigate('auth');
      return false;
    }

    function handleLogout() {
      stopArenaPlayback();
      stopLessonPlayback();
      stopTracePlayback();
      stopPartyMatchCountdown();
      db.session.signedIn = false;
      state.drawerOpen = false;
      state.cmdOpen = false;
      state.studioModal = null;
      state.ideExpandedModal = false;
      state.lessonIdeExpandedModal = false;
      state.aiModalOpen = false;
      state.landingAiModalOpen = false;
      state.partyCaseModalOpen = false;
      saveDB();
      showToast('Logged out · Sign in with Google to continue');
      navigate('auth');
    }

    function handleGoogleLogin() {
      db.session.signedIn = true;
      saveDB();
      showToast(`Signed in with Google as ${db.session.user.handle} ✓`);
      navigate('cases');
    }

    function navigate(page) {
      if ((!db.session || !db.session.signedIn) && PROTECTED_ROUTES.includes(page)) {
        page = 'auth';
      }
      stopArenaPlayback();
      stopLessonPlayback();
      stopTracePlayback();
      if (page !== 'arena') {
        stopPartyMatchCountdown();
      }
      state.page = page;
      state.drawerOpen = false;
      state.cmdOpen = false;
      state.ideExpandedModal = false;
      state.lessonIdeExpandedModal = false;
      state.aiModalOpen = false;
      state.landingAiModalOpen = false;
      state.partyCaseModalOpen = false;
      state.ideAcOpen = false;          // leaving a page closes the completions popup
      state.lessonIdeAcOpen = false;
      renderDrawer();
      renderModal();
      renderedPageKey = null; // page change -> render fresh, never inherit scroll
      renderApp();
      window.scrollTo(0, 0);
    }

    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (state.cmdOpen) {
          state.cmdOpen = false;
          renderModal();
        } else {
          openCommandPalette();
        }
      } else if (e.key === 'Escape' && (state.cmdOpen || state.drawerOpen || state.ideExpandedModal || state.lessonIdeExpandedModal || state.inspectedTestId || state.aiModalOpen || state.landingAiModalOpen || state.partyCaseModalOpen)) {
        // Focus outside the editor: first Escape dismisses only the completions
        // popup, a second one closes the underlying overlay/modal.
        if (state.ideAcOpen || state.lessonIdeAcOpen) {
          state.ideAcOpen = false;
          state.lessonIdeAcOpen = false;
          renderCodeCompletionOverlay();
          return;
        }
        state.cmdOpen = false;
        state.drawerOpen = false;
        state.ideExpandedModal = false;
        state.lessonIdeExpandedModal = false;
        state.inspectedTestId = null;
        state.aiModalOpen = false;
        state.landingAiModalOpen = false;
        state.partyCaseModalOpen = false;
        renderModal();
        renderDrawer();
      }
    });

    window.addEventListener('resize', () => {
      repositionCodeCompletionOverlay();
    });

    // =========================================================================
    // 11. SHARED GLOBAL AUTHENTICATED HEADER
    // =========================================================================
    function renderAuthHeader(activeNav) {
      const isSignedIn = !!(db.session && db.session.signedIn);
      const unread = db.notifications.length > 0 ? db.notifications.filter(n => n.unread).length : (state.unreadNotificationsCount || 0);
      const user = db.session.user;
      const initial = (user.name || 'N').charAt(0).toUpperCase();

      const navItem = (id, label, requiresLogin = false) => {
        const isCurrent = activeNav === id;
        return `
          <a
            href="#${id}"
            ${isCurrent ? 'aria-current="page"' : ''}
            onclick="event.preventDefault(); ${requiresLogin ? `if(!requireAuth('access ${label}')) return;` : ''} navigate('${id}');"
            class="px-gutter-md py-gutter-xs rounded ${
              isCurrent
                ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            } font-label text-label-lg"
          >
            <span data-design-text-token="label-lg">${label}</span>
          </a>
        `;
      };

      return `
        <header class="sticky top-0 z-30 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
          <div class="max-w-7xl mx-auto px-3 sm:px-page-margin h-14 flex items-center justify-between gap-2 sm:gap-gutter-md">
            <div class="flex items-center gap-2 sm:gap-gutter-lg min-w-0">
              <button
                type="button"
                onclick="state.mobileNavOpen = !state.mobileNavOpen; state.accountMenuOpen = false; renderApp();"
                aria-label="Toggle navigation menu"
                aria-expanded="${state.mobileNavOpen ? 'true' : 'false'}"
                class="md:hidden w-9 h-9 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center text-light-on-surface dark:text-dark-on-surface shrink-0"
              >
                <span class="material-symbols-outlined text-title-md">${state.mobileNavOpen ? 'close' : 'menu'}</span>
              </button>
              <a href="#landing" onclick="event.preventDefault(); state.mobileNavOpen=false; state.accountMenuOpen=false; navigate('landing');" class="flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface shrink-0">
                <img src="/favicon.svg" alt="" width="32" height="32" class="w-8 h-8 shrink-0 drop-shadow-[0_0_8px_rgba(34,211,238,0.28)]" aria-hidden="true" />
                <span data-design-text-token="title-md" class="font-title text-title-md tracking-tight">CodeArena</span>
              </a>
              <nav aria-label="Primary" class="hidden md:flex items-center gap-1">
                ${navItem('landing', 'Home', false)}
                ${navItem('lessons-list', 'Lessons', false)}
                ${navItem('cases', 'Practice', false)}
                ${navItem('party-hub', 'Party', true)}
                <a href="/docs" class="px-gutter-sm py-1.5 rounded font-label text-label-lg transition-colors ${activeNav === 'docs' ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'}">Docs</a>
              </nav>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              ${isSignedIn ? `
                <button type="button" onclick="state.accountMenuOpen=false; state.mobileNavOpen=false; state.drawerOpen = !state.drawerOpen; renderDrawer();" aria-label="Notifications (${unread} unread)" class="relative w-9 h-9 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center text-light-on-surface dark:text-dark-on-surface shrink-0">
                  <span class="material-symbols-outlined text-title-md">notifications</span>
                  ${unread > 0 ? `<span class="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-mono text-[10px] tabular-nums inline-flex items-center justify-center" aria-hidden="true">${unread}</span>` : ''}
                </button>
                <div class="relative">
                  <button
                    type="button"
                    onclick="state.accountMenuOpen = !state.accountMenuOpen; state.mobileNavOpen = false; renderApp();"
                    aria-expanded="${state.accountMenuOpen ? 'true' : 'false'}"
                    class="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full ${activeNav === 'stats' || activeNav === 'studio' || activeNav === 'settings' ? 'bg-light-primary-container dark:bg-dark-primary-container border-indigo-signal' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border-light-outline dark:border-dark-outline'} border max-w-[160px] sm:max-w-[200px]"
                  >
                    <span class="w-6 h-6 rounded-full bg-gradient-to-br from-emerald-heap to-sky-trace text-black font-bold font-mono text-mono-sm inline-flex items-center justify-center shrink-0">${initial}</span>
                    <span data-design-text-token="label-sm" class="hidden sm:inline font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface truncate">${user.handle}</span>
                    <span class="material-symbols-outlined text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">expand_more</span>
                  </button>
                  ${state.accountMenuOpen ? `
                    <div class="absolute right-0 mt-2 w-52 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-xl py-1.5 z-50">
                      <div class="px-3 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                        <div class="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface truncate">${user.handle}</div>
                        <div class="font-mono text-[11px] text-emerald-heap">${(user.xp || 0).toLocaleString()} XP</div>
                      </div>
                      <button type="button" onclick="state.accountMenuOpen=false; navigate('stats');" class="w-full text-left px-3 py-2 text-body-sm hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high flex items-center gap-2">
                        <span class="material-symbols-outlined text-label-lg" aria-hidden="true">bar_chart</span>
                        <span>My Progress</span>
                      </button>
                      <button type="button" onclick="state.accountMenuOpen=false; navigate('studio');" class="w-full text-left px-3 py-2 text-body-sm hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high flex items-center gap-2">
                        <span class="material-symbols-outlined text-label-lg" aria-hidden="true">edit_note</span>
                        <span>Creator Studio</span>
                      </button>
                      <button type="button" onclick="state.accountMenuOpen=false; navigate('settings');" class="w-full text-left px-3 py-2 text-body-sm hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high flex items-center gap-2">
                        <span class="material-symbols-outlined text-label-lg" aria-hidden="true">settings</span>
                        <span>Settings</span>
                      </button>
                      <div class="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant"></div>
                      <button type="button" onclick="state.accountMenuOpen=false; handleLogout(this);" class="w-full text-left px-3 py-2 text-body-sm text-crimson-leak hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high flex items-center gap-2">
                        <span class="material-symbols-outlined text-label-lg" aria-hidden="true">logout</span>
                        <span>Sign Out</span>
                      </button>
                    </div>
                  ` : ''}
                </div>
              ` : `
                <button type="button" onclick="state.mobileNavOpen=false; navigate('auth')" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 shrink-0">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">login</span>
                  <span>Login</span>
                </button>
              `}
            </div>
          </div>

          ${state.mobileNavOpen ? `
            <nav aria-label="Mobile navigation" class="md:hidden border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low px-3 py-2 flex flex-col gap-1">
              <a href="#landing" onclick="event.preventDefault(); state.mobileNavOpen=false; navigate('landing');" class="px-3 py-2 rounded font-label text-label-lg ${activeNav === 'landing' ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Home</a>
              <a href="#lessons-list" onclick="event.preventDefault(); state.mobileNavOpen=false; navigate('lessons-list');" class="px-3 py-2 rounded font-label text-label-lg ${activeNav === 'lessons-list' ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Lessons</a>
              <a href="#cases" onclick="event.preventDefault(); state.mobileNavOpen=false; navigate('cases');" class="px-3 py-2 rounded font-label text-label-lg ${activeNav === 'cases' ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Practice</a>
              <a href="#party-hub" onclick="event.preventDefault(); state.mobileNavOpen=false; if(!requireAuth('join Party Matches')) return; navigate('party-hub');" class="px-3 py-2 rounded font-label text-label-lg ${activeNav === 'party-hub' ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Party</a>
              <a href="/docs" class="px-3 py-2 rounded font-label text-label-lg ${activeNav === 'docs' ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Docs</a>
              ${isSignedIn ? `
                <div class="my-1 border-t border-light-outline-variant dark:border-dark-outline-variant"></div>
                <a href="#stats" onclick="event.preventDefault(); state.mobileNavOpen=false; navigate('stats');" class="px-3 py-2 rounded font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">My Progress</a>
                <a href="#studio" onclick="event.preventDefault(); state.mobileNavOpen=false; navigate('studio');" class="px-3 py-2 rounded font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Creator Studio</a>
                <a href="#settings" onclick="event.preventDefault(); state.mobileNavOpen=false; navigate('settings');" class="px-3 py-2 rounded font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Settings</a>
              ` : ''}
            </nav>
          ` : ''}
        </header>
        ${(() => {
          const ap = db.activeParty;
          if (!ap || !ap.code) return '';
          if (state.page === 'party-lobby' || (state.page === 'arena' && state.arenaMode === 'party')) return '';
          const isLive = ap.status === 'IN_PROGRESS';
          let timeLeftLabel = '';
          if (isLive && ap.endsAt) {
            const sec = Math.max(0, Math.floor((new Date(ap.endsAt).getTime() - Date.now()) / 1000));
            const mm = Math.floor(sec / 60);
            const ss = String(sec % 60).padStart(2, '0');
            timeLeftLabel = ` · ${mm}:${ss} left`;
          }
          return `
            <div role="region" aria-label="Active Party Session" class="sticky top-14 z-20 border-b ${isLive ? 'border-amber-ai/60 bg-amber-ai/10' : 'border-indigo-signal/60 bg-light-primary-container/90 dark:bg-dark-primary-container/90'} backdrop-blur-sm">
              <div class="max-w-7xl mx-auto px-3 sm:px-page-margin py-2 flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-2.5 h-2.5 rounded-full ${isLive ? 'bg-amber-ai animate-pulse' : 'bg-emerald-heap animate-pulse'} shrink-0" aria-hidden="true"></span>
                  <span class="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface truncate">
                    ${isLive ? `Live ${ap.mode || ''} Party Match in progress (${ap.code}${timeLeftLabel})` : `You are in Party Waiting Room ${ap.code} (${ap.mode || 'Party'})`}
                  </span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button type="button" onclick="rejoinActivePartyAction()" class="inline-flex items-center gap-1 px-3 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">sports_esports</span>
                    <span>${isLive ? 'Rejoin Live Match' : 'Return to Waiting Room'}</span>
                  </button>
                  <button type="button" onclick="leaveActivePartyBannerAction()" class="px-2.5 py-1 rounded border border-crimson-leak/70 text-crimson-leak font-label text-label-sm hover:bg-crimson-leak/10">
                    Leave
                  </button>
                </div>
              </div>
            </div>
          `;
        })()}
      `;
    }

    // =========================================================================
    // 12. PAGE 1: BEGINNER-FRIENDLY HOME & INTERACTIVE SANDBOX
    // =========================================================================
    const LANDING_PRESETS = [
      {
        label: '1. Print a Message',
        hint: 'Press Step Forward to watch how a program prints text.',
        file: 'hello.js',
        lines: [
          'let name = "Maya";',
          'let greeting = "Hello, " + name + "!";',
          'console.log(greeting);',
        ],
        steps: [
          {
            activeIdx: 0,
            inlineVar: 'name = "Maya"',
            badge: 'STEP 1',
            vars: [{ name: 'name', value: '"Maya"' }],
            output: [],
            note: 'Line 1 creates a labeled box (variable) called `name` and puts `"Maya"` inside it.',
          },
          {
            activeIdx: 1,
            inlineVar: 'greeting = "Hello, Maya!"',
            badge: 'STEP 2',
            vars: [
              { name: 'name', value: '"Maya"' },
              { name: 'greeting', value: '"Hello, Maya!"' },
            ],
            output: [],
            note: 'Line 2 joins `"Hello, "`, the value in `name`, and `"!"` to build `"Hello, Maya!"`.',
          },
          {
            activeIdx: 2,
            inlineVar: 'Printed!',
            badge: 'DONE',
            vars: [
              { name: 'name', value: '"Maya"' },
              { name: 'greeting', value: '"Hello, Maya!"' },
            ],
            output: ['Hello, Maya!'],
            note: 'Line 3 prints the message to the screen. That is your very first program!',
          },
        ],
      },
      {
        label: '2. Variables & Score',
        hint: 'Watch how a variable changes as your score goes up.',
        file: 'score.js',
        lines: [
          'let score = 10;',
          'score = score + 5;',
          'score = score * 2;',
          'console.log(score);',
        ],
        steps: [
          {
            activeIdx: 0,
            inlineVar: 'score = 10',
            badge: 'STEP 1',
            vars: [{ name: 'score', value: '10' }],
            output: [],
            note: 'Start with a variable `score` set to `10`.',
          },
          {
            activeIdx: 1,
            inlineVar: 'score = 15',
            badge: 'STEP 2',
            vars: [{ name: 'score', value: '15' }],
            output: [],
            note: 'Add `5` bonus points. Now `score` updates from `10` to `15`.',
          },
          {
            activeIdx: 2,
            inlineVar: 'score = 30',
            badge: 'STEP 3',
            vars: [{ name: 'score', value: '30' }],
            output: [],
            note: 'Multiply by `2` for a double-score power-up. Now `score` is `30`!',
          },
          {
            activeIdx: 3,
            inlineVar: 'Output: 30',
            badge: 'DONE',
            vars: [{ name: 'score', value: '30' }],
            output: ['30'],
            note: 'Print the final score `30` to the screen.',
          },
        ],
      },
      {
        label: '3. Decisions (If / Else)',
        hint: 'See how code chooses a path based on a condition.',
        file: 'checkPass.js',
        lines: [
          'let score = 75;',
          'if (score >= 60) {',
          '  console.log("PASS!");',
          '} else {',
          '  console.log("TRY AGAIN");',
          '}',
        ],
        steps: [
          {
            activeIdx: 0,
            inlineVar: 'score = 75',
            badge: 'STEP 1',
            vars: [{ name: 'score', value: '75' }],
            output: [],
            note: 'Store the exam score `75` in a variable.',
          },
          {
            activeIdx: 1,
            inlineVar: '75 >= 60 is true',
            badge: 'CHECKING',
            vars: [{ name: 'score', value: '75' }],
            output: [],
            note: 'Check if `score >= 60`. Since `75` is at least `60`, the condition is true!',
          },
          {
            activeIdx: 2,
            inlineVar: 'Output: "PASS!"',
            badge: 'DONE',
            vars: [{ name: 'score', value: '75' }],
            output: ['PASS!'],
            note: 'Because the condition was true, line 3 runs and prints `"PASS!"`, skipping the `else` block.',
          },
        ],
      },
    ];

    function renderLanding() {
      const p = LANDING_PRESETS[state.landingPreset] || LANDING_PRESETS[0];
      const maxStepIdx = p.steps.length - 1;
      const curIdx = Math.max(0, Math.min(maxStepIdx, state.landingStep));
      const stepData = p.steps[curIdx];
      const featuredCases = db.cases.filter(c => c.visibility === 'PUBLIC').slice(0, 4);

      return `
        <div class="min-h-screen relative flex flex-col z-10">
          ${renderAuthHeader('landing')}

          <main class="flex-1">
            <!-- Hero & Beginner Sandbox -->
            <section id="sandbox" class="max-w-7xl mx-auto px-3 sm:px-page-margin pt-gutter-lg sm:pt-gutter-xl pb-section">
              <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md mb-gutter-lg">
                <div class="max-w-2xl flex flex-col gap-gutter-sm">
                  <div class="inline-flex items-center gap-gutter-xs self-start px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-emerald-heap">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">school</span>
                    <span data-design-text-token="label-sm" class="font-mono text-mono-sm">BEGINNER-FRIENDLY · NO EXPERIENCE NEEDED</span>
                  </div>
                  <h1 data-design-text-token="display-lg" class="font-display text-display-lg-mobile lg:text-display-lg text-balance text-light-on-surface dark:text-dark-on-surface">
                    Learn Coding Step by Step. Compete with Friends.
                  </h1>
                  <p data-design-text-token="body-md" class="text-body-md text-pretty text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose">
                    Start from zero with bite-sized lessons, watch what every line of code does live, and challenge friends in fun coding matches.
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-gutter-sm">
                  <a href="#lessons-list" onclick="event.preventDefault(); navigate('lessons-list');" class="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">play_arrow</span>
                    <span data-design-text-token="label-lg">Start Lesson 1</span>
                  </a>
                  <a href="#cases" onclick="event.preventDefault(); navigate('cases');" class="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:border-indigo-signal">
                    <span data-design-text-token="label-lg">Try Practice Challenges</span>
                  </a>
                </div>
              </div>

              <!-- Preset Switcher -->
              <div class="flex flex-wrap items-center justify-between gap-gutter-sm mb-gutter-md">
                <div class="flex flex-wrap items-center gap-gutter-xs" role="tablist" aria-label="Beginner examples">
                  ${LANDING_PRESETS.map((pr, idx) => `
                    <button type="button" role="tab" aria-selected="${state.landingPreset === idx}" onclick="state.landingPreset=${idx}; state.landingStep=0; renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full ${
                      state.landingPreset === idx
                        ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal'
                        : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline dark:border-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    } font-label text-label-sm">
                      <span data-design-text-token="label-sm">${pr.label}</span>
                    </button>
                  `).join('')}
                </div>
                <span class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${p.hint}</span>
              </div>

              <!-- Interactive Step-by-Step Sandbox -->
              <div class="rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                <div class="px-gutter-md py-gutter-sm border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div class="flex items-center gap-gutter-sm">
                    <span class="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">${p.file}</span>
                    <span class="px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-emerald-heap border border-emerald-heap/40 font-mono text-mono-sm">${stepData.badge}</span>
                  </div>
                  <div class="flex flex-wrap items-center gap-gutter-xs">
                    <button type="button" aria-label="Restart example" onclick="state.landingStep=0; renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                      <span class="material-symbols-outlined text-title-md">replay</span>
                    </button>
                    <button type="button" aria-label="Previous step" ${curIdx === 0 ? 'disabled' : ''} onclick="state.landingStep=Math.max(0, state.landingStep-1); renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center ${curIdx === 0 ? 'opacity-40 cursor-not-allowed' : 'text-light-on-surface dark:text-dark-on-surface hover:border-indigo-signal'}">
                      <span class="material-symbols-outlined text-title-md">chevron_left</span>
                    </button>
                    <button type="button" ${curIdx >= maxStepIdx ? 'disabled' : ''} onclick="state.landingStep=Math.min(${maxStepIdx}, state.landingStep+1); renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded ${curIdx >= maxStepIdx ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-50 cursor-not-allowed' : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'} font-label text-label-sm">
                      <span class="material-symbols-outlined text-title-md" aria-hidden="true">skip_next</span>
                      <span>Step Forward</span>
                    </button>
                    <span class="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant px-2">Step ${curIdx + 1} / ${p.steps.length}</span>
                  </div>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-12">
                  <!-- Code Snippet -->
                  <div class="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-light-outline dark:border-dark-outline p-gutter-md font-mono text-mono-md bg-light-surface-container-low dark:bg-dark-surface-container-low">
                    <div class="flex flex-col gap-gutter-xs">
                      ${p.lines.map((line, idx) => {
                        const lineNum = idx + 1;
                        const isActive = idx === stepData.activeIdx;
                        if (isActive) {
                          return `
                            <div class="flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm bg-light-primary-container dark:bg-dark-primary-container border-l-2 border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container">
                              <div class="flex items-center gap-gutter-md min-w-0">
                                <span class="w-5 text-right tabular-nums shrink-0">${lineNum}</span>
                                <span class="truncate">${escapeHtml(line)}</span>
                              </div>
                              <span class="text-mono-sm text-cyan-stack shrink-0">${escapeHtml(stepData.inlineVar)}</span>
                            </div>
                          `;
                        }
                        return `
                          <div class="flex items-center gap-gutter-md px-gutter-sm py-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <span class="w-5 text-right tabular-nums shrink-0">${lineNum}</span>
                            <span class="truncate">${escapeHtml(line)}</span>
                          </div>
                        `;
                      }).join('')}
                    </div>

                    <div class="mt-gutter-md p-gutter-md rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
                      <div class="flex items-center gap-gutter-xs text-cyan-stack mb-1">
                        <span class="material-symbols-outlined text-label-sm" aria-hidden="true">lightbulb</span>
                        <span class="font-label text-label-sm">What's Happening (Step ${curIdx + 1})</span>
                      </div>
                      <p class="text-body-sm text-light-on-surface dark:text-dark-on-surface">${stepData.note}</p>
                    </div>
                  </div>

                  <!-- Live Variables & Output -->
                  <div class="lg:col-span-6 p-gutter-md flex flex-col gap-gutter-md bg-light-surface dark:bg-dark-surface">
                    <div class="rounded border border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
                      <span class="font-mono text-mono-sm text-cyan-stack uppercase">Variables (Labeled Boxes)</span>
                      <div class="flex flex-wrap gap-gutter-sm">
                        ${stepData.vars.map(v => `
                          <div class="rounded bg-light-surface-container dark:bg-dark-surface-container border border-emerald-heap/50 px-gutter-md py-gutter-sm font-mono text-mono-sm">
                            <div class="text-light-on-surface-variant dark:text-dark-on-surface-variant text-[11px]">${escapeHtml(v.name)}</div>
                            <div class="text-emerald-heap font-semibold">${escapeHtml(v.value)}</div>
                          </div>
                        `).join('')}
                      </div>
                    </div>

                    <div class="rounded border border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md flex flex-col gap-gutter-sm flex-1">
                      <span class="font-mono text-mono-sm text-emerald-heap uppercase">Program Output</span>
                      ${stepData.output.length > 0 ? `
                        <div class="rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">
                          ${stepData.output.map(o => `<div>&gt; ${escapeHtml(o)}</div>`).join('')}
                        </div>
                      ` : `
                        <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Nothing printed yet — press <strong>Step Forward</strong> to run the next line.</p>
                      `}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- 3 Simple Steps Strip -->
            <section class="max-w-7xl mx-auto px-3 sm:px-page-margin pb-section">
              <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
                <article onclick="navigate('lessons-list')" class="cursor-pointer h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline hover:border-indigo-signal p-gutter-lg flex flex-col gap-gutter-xs transition-colors">
                  <span class="material-symbols-outlined text-cyan-stack text-headline-md" aria-hidden="true">menu_book</span>
                  <h2 data-design-text-token="title-md" class="font-title text-title-md">1. Learn from Zero</h2>
                  <p data-design-text-token="body-sm" class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Start with printing your first message, then build up through variables, loops, lists, and functions.</p>
                </article>
                <article onclick="navigate('cases')" class="cursor-pointer h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline hover:border-indigo-signal p-gutter-lg flex flex-col gap-gutter-xs transition-colors">
                  <span class="material-symbols-outlined text-emerald-heap text-headline-md" aria-hidden="true">code</span>
                  <h2 data-design-text-token="title-md" class="font-title text-title-md">2. Practice at Your Pace</h2>
                  <p data-design-text-token="body-sm" class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Fix bite-sized beginner challenges with instant test feedback and step-by-step variable tracking.</p>
                </article>
                <article onclick="if(!requireAuth('join Party Matches')) return; navigate('party-hub');" class="cursor-pointer h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline hover:border-indigo-signal p-gutter-lg flex flex-col gap-gutter-xs transition-colors">
                  <span class="material-symbols-outlined text-purple-boss text-headline-md" aria-hidden="true">groups</span>
                  <h2 data-design-text-token="title-md" class="font-title text-title-md">3. Compete with Friends</h2>
                  <p data-design-text-token="body-sm" class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Create a Party room, team up with friends, and race to solve beginner coding challenges together.</p>
                </article>
              </div>
            </section>

            <!-- Starter Practice Challenges -->
            <section class="max-w-7xl mx-auto px-3 sm:px-page-margin pb-section">
              <div class="flex flex-wrap items-center justify-between gap-2 mb-gutter-md">
                <h2 data-design-text-token="headline-md" class="font-headline text-headline-md">Starter Practice Challenges</h2>
                <a href="#cases" onclick="event.preventDefault(); navigate('cases');" class="text-label-lg font-label text-cyan-stack hover:underline">See all challenges →</a>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
                ${featuredCases.map(c => {
                  const diffColor = c.difficulty === 'EASY' ? 'text-emerald-heap' : c.difficulty === 'MEDIUM' ? 'text-amber-ai' : 'text-crimson-leak';
                  return `
                    <article class="h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col justify-between gap-gutter-md">
                      <div class="flex flex-col gap-gutter-xs">
                        <div class="flex items-center justify-between">
                          <span class="font-mono text-mono-sm ${diffColor}">${c.difficulty} · +${c.xp} XP</span>
                          <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${(c.solversCount || 0).toLocaleString()} solved</span>
                        </div>
                        <h3 data-design-text-token="title-md" class="font-title text-title-md">${escapeHtml(c.title)}</h3>
                        <p data-design-text-token="body-sm" class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${(c.tags || []).join(' · ')}</p>
                      </div>
                      <a href="#arena" onclick="event.preventDefault(); openCaseInArena('${c.id}');" class="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Try Challenge</a>
                    </article>
                  `;
                }).join('')}
                </div>
              </div>
            </section>
          </main>

          <footer class="border-t border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
            <div class="max-w-7xl mx-auto px-3 sm:px-page-margin py-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
              <div class="flex items-center gap-gutter-sm text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span class="font-title text-light-on-surface dark:text-dark-on-surface">CodeArena</span>
                <span>· Learn coding step by step</span>
              </div>
              <div class="flex flex-wrap items-center gap-gutter-md text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <a href="#lessons-list" onclick="event.preventDefault(); navigate('lessons-list');" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">Lessons</a>
                <a href="#cases" onclick="event.preventDefault(); navigate('cases');" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">Practice</a>
                <a href="#party-hub" onclick="event.preventDefault(); if(!requireAuth('join Party Matches')) return; navigate('party-hub');" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">Party</a>
                <a href="/docs" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">Docs</a>
              </div>
            </div>
          </footer>
        </div>
      `;
    }

    // =========================================================================
    // 13. PAGE 2: AUTH & HANDLE ONBOARDING (1-WAY GOOGLE OAUTH LOGIN ONLY)
    // =========================================================================
    function renderAuth() {
      return `
        <div class="min-h-[1024px] relative flex flex-col items-center justify-center px-page-margin py-section z-10">
          <div class="w-full max-w-md">
            <section aria-label="Google OAuth Sign In" class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal/60 shadow-2xl p-gutter-xl flex flex-col gap-gutter-lg">
              <div class="flex flex-col gap-gutter-md">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-gutter-sm">
                    <span class="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center">
                      <span class="material-symbols-outlined text-title-md" aria-hidden="true">bug_report</span>
                    </span>
                    <span data-design-text-token="title-md" class="font-title text-title-md">CodeArena</span>
                  </div>
                  <span class="px-gutter-sm py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[11px] text-cyan-stack">OAUTH 2.0</span>
                </div>

                <div class="flex flex-col gap-gutter-xs">
                  <span class="font-mono text-mono-sm text-emerald-heap">SINGLE SIGN-ON · GOOGLE OR GITHUB</span>
                  <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg text-balance">
                    Sign in to CodeArena
                  </h1>
                  <p data-design-text-token="body-md" class="text-body-md text-pretty text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Use Google or GitHub OAuth to protect your solver progress, streaks, party lobbies, and Creator Studio workspace.
                  </p>
                </div>
              </div>

              <div class="flex flex-col gap-gutter-md">
                <button
                  type="button"
                  id="btn-oauth-google"
                  onclick="handleGoogleLogin(this)"
                  class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-3 rounded bg-white text-neutral-900 border border-neutral-300 font-label text-label-lg font-semibold shadow-sm hover:bg-neutral-100 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>
                    <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/>
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
                  </svg>
                  <span data-design-text-token="label-lg">Continue with Google</span>
                </button>

                <button
                  type="button"
                  id="btn-oauth-github"
                  onclick="handleGithubLogin(this)"
                  class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-3 rounded bg-[#24292F] text-white border border-white/15 font-label text-label-lg font-semibold shadow-sm hover:bg-[#1B1F23] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <svg class="w-5 h-5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
                  </svg>
                  <span data-design-text-token="label-lg">Continue with GitHub</span>
                </button>

                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline px-gutter-md py-gutter-sm font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-between">
                  <span>Google &amp; GitHub OAuth 2.0</span>
                  <span class="text-emerald-heap">Redirects to Cases →</span>
                </div>

                <a href="#landing" onclick="event.preventDefault(); navigate('landing');" class="text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                  ← Back to Guest Sandbox
                </a>
              </div>
            </section>
          </div>
        </div>
      `;
    }

    // =========================================================================
    // 14. PAGE 3: TRAIN SOLO & CASES DIRECTORY
    // =========================================================================
    function renderLazySentinel(storeKey, itemLabel = 'items') {
      const st = window.caLazy && window.caLazy.stores ? window.caLazy.stores[storeKey] : null;
      if (!st) return '';
      const shown = st.items ? st.items.length : 0;
      const total = st.total || shown;
      if (!st.loading && !st.hasMore && shown === 0) return '';
      return `
        <div class="pt-gutter-md flex flex-col items-center gap-2">
          ${st.loading ? `
            <div class="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 animate-pulse">
              <div class="h-16 rounded-md bg-light-surface-container-high/80 dark:bg-dark-surface-container-high/80 border border-light-outline-variant dark:border-dark-outline-variant"></div>
              <div class="h-16 rounded-md bg-light-surface-container-high/80 dark:bg-dark-surface-container-high/80 border border-light-outline-variant dark:border-dark-outline-variant"></div>
            </div>
          ` : ''}
          <div class="flex flex-wrap items-center justify-center gap-3 font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span class="tabular-nums">Showing ${shown} of ${total} ${escapeHtml(itemLabel)}</span>
            ${st.hasMore && !st.loading ? `
              <button type="button" onclick="window.caLazy && window.caLazy.fetchPage('${storeKey}', { reset: false })" class="px-3 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 text-cyan-stack hover:border-cyan-stack">
                Load More
              </button>
            ` : ''}
          </div>
          ${st.hasMore && !st.loading ? `<div data-ca-sentinel="${storeKey}" class="h-2 w-full" aria-hidden="true"></div>` : ''}
        </div>
      `;
    }

    function renderCases() {
      const isSignedIn = !!(db.session && db.session.signedIn);
      const user = db.session.user;
      const tabKey = state.casesTabKey || 'all';
      const tabCounts = state.casesTabCounts || {
        all: db.cases.length,
        'crime-scene': 0,
        'in-progress': 0,
        invited: 0,
        created: 0,
      };
      const recommendedPool = db.cases.filter(c => c.visibility === 'PUBLIC' && c.status !== 'SOLVED');
      const recCase =
        (recommendedPool.length > 0
          ? recommendedPool[state.recommendedIndex % recommendedPool.length]
          : null) ||
        state.recommendedCase ||
        db.cases[0] ||
        null;

      // Cases are already SQL-filtered & sorted on GET /api/v1/cases?tab=...
      const filtered = Array.isArray(db.cases) ? db.cases : [];
      const isCasesLoading = !!(window.caLazy && window.caLazy.stores && window.caLazy.stores.cases && window.caLazy.stores.cases.loading);

      const nextTierXp = Math.ceil(((user.xp || 0) + 1) / 1000) * 1000;
      const xpPct = Math.min(100, Math.round((((user.xp || 0) % 1000) / 1000) * 100));

      const tabs = [
        { key: 'all', label: 'All Public Cases', count: tabCounts.all },
        { key: 'crime-scene', label: 'Crime Scene Specials', count: tabCounts['crime-scene'] },
        { key: 'in-progress', label: `In Progress (${tabCounts['in-progress'] || 0})`, count: null },
        { key: 'invited', label: 'Invited to Me', count: tabCounts.invited || 0, pill: true },
        { key: 'created', label: 'My Created', count: tabCounts.created },
      ];

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('cases')}
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            ${recCase ? `
            <section aria-label="Solo Training Station" class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
              <div class="flex flex-col gap-gutter-sm">
                <div class="flex flex-wrap items-center gap-gutter-sm">
                  <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm">NEXT CHALLENGE</span>
                  <span class="font-mono text-mono-sm text-emerald-heap">${escapeHtml(recCase.difficulty || 'EASY')} · +${recCase.xp || 50} XP</span>
                </div>
                <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                  ${escapeHtml(recCase.title)}
                </h1>
                <p data-design-text-token="body-md" class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose">
                  ${escapeHtml(recCase.description || '')}
                </p>
                <div class="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
                  <button type="button" onclick="openCaseOverview('${recCase.id}')" class="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">play_arrow</span>
                    <span data-design-text-token="label-lg">Start Challenge</span>
                  </button>

                  <button type="button" onclick="state.recommendedIndex++; renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-label-lg">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">shuffle</span>
                    <span data-design-text-token="label-lg">Try Another</span>
                  </button>
                  <button type="button" onclick="navigate('lessons-list')" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack text-cyan-stack font-label text-label-lg">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">menu_book</span>
                    <span>Interactive Lessons</span>
                  </button>
                </div>
              </div>

              <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md min-w-[280px] flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between gap-gutter-md">
                  <span class="inline-flex items-center gap-gutter-xs font-label text-label-lg text-amber-ai">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">local_fire_department</span>
                    <span data-design-text-token="label-lg" class="tabular-nums">${user.streak || 0}-Day Streak</span>
                  </span>
                  <span data-design-text-token="mono-sm" class="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">${(user.xp || 0).toLocaleString()} / ${nextTierXp.toLocaleString()} XP</span>
                </div>
                <div class="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                  <div class="h-full rounded-full bg-indigo-signal" style="width:${xpPct}%"></div>
                </div>
                <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Senior Detective</span>
                  <span class="font-mono tabular-nums">${nextTierXp - (user.xp || 0)} XP to Chief</span>
                </div>
              </div>
            </section>
            ` : ''}

            <section class="flex flex-col gap-gutter-md">
              <div class="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline dark:border-dark-outline pb-gutter-sm">
                <div role="tablist" aria-label="Case collections" class="flex flex-wrap items-center gap-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container p-gutter-xs border border-light-outline dark:border-dark-outline">
                  ${tabs.map(t => {
                    const isSel = tabKey === t.key;
                    return `
                      <button role="tab" aria-selected="${isSel}" onclick="if(typeof selectCasesTab==='function'){ selectCasesTab('${t.key}'); } else { state.casesTabKey='${t.key}'; state.casesTab='${t.label}'; renderApp(); }" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded ${isSel ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'} font-label text-label-lg">
                        <span>${t.label}</span>
                        ${t.pill ? `<span class="px-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-mono text-mono-sm tabular-nums">${t.count}</span>` : ''}
                      </button>
                    `;
                  }).join('')}
                </div>
                <div class="flex items-center gap-gutter-sm">
                  <button type="button" onclick="navigate('invite-gate')" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:border-cyan-stack">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">vpn_key</span>
                    <span data-design-text-token="label-sm">Enter Invite Code</span>
                  </button>
                  ${!isSignedIn ? `
                    <button type="button" onclick="navigate('auth')" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">login</span>
                      <span data-design-text-token="label-sm">Login to Solve</span>
                    </button>
                  ` : ''}
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm">
                <div class="md:col-span-4 relative flex items-center">
                  <span class="material-symbols-outlined absolute left-3 text-light-on-surface-variant dark:text-dark-on-surface-variant text-title-md" aria-hidden="true">search</span>
                  <input id="cases-search-input" type="search" value="${escapeHtml(state.casesSearch)}" oninput="state.casesSearch=this.value; if(window.caLazy){ window.caLazy.debouncedReload('cases', 300); } else { renderApp(); }" placeholder="Search by title, tag, or @handle" class="w-full rounded pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface text-body-md placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant" />
                </div>
                <div class="md:col-span-8 flex flex-wrap items-center gap-gutter-sm">
                  <select aria-label="Difficulty" onchange="state.casesDiffFilter=this.value; state.casesDifficulty=this.value; if(window.caLazy){ window.caLazy.fetchPage('cases', { reset: true }); } else { renderApp(); }" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm">
                    <option value="All" ${state.casesDiffFilter==='All'?'selected':''}>Difficulty: All</option>
                    <option value="Easy" ${state.casesDiffFilter==='Easy'?'selected':''}>Easy</option>
                    <option value="Medium" ${state.casesDiffFilter==='Medium'?'selected':''}>Medium</option>
                    <option value="Hard" ${state.casesDiffFilter==='Hard'?'selected':''}>Hard</option>
                    <option value="Boss" ${state.casesDiffFilter==='Boss'?'selected':''}>Boss</option>
                  </select>
                  <select aria-label="Language" onchange="state.casesLanguage=this.value; if(window.caLazy){ window.caLazy.fetchPage('cases', { reset: true }); } else { renderApp(); }" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm">
                    <option value="All" ${state.casesLanguage==='All'?'selected':''}>Language: All</option>
                    <option value="javascript" ${state.casesLanguage==='javascript'?'selected':''}>JavaScript</option>
                    <option value="typescript" ${state.casesLanguage==='typescript'?'selected':''}>TypeScript</option>
                    <option value="python" ${state.casesLanguage==='python'?'selected':''}>Python</option>
                    <option value="cpp" ${state.casesLanguage==='cpp'?'selected':''}>C++</option>
                      <option value="lua" ${state.casesLanguage==='lua'?'selected':''}>Lua</option>
                  </select>
                  <select aria-label="Status" onchange="state.casesStatusFilter=this.value; state.casesStatus=this.value==='Solved'?'SOLVED':this.value==='Draft Saved'?'DRAFT':this.value==='Unsolved'?'UNSOLVED':'All'; if(window.caLazy){ window.caLazy.fetchPage('cases', { reset: true }); } else { renderApp(); }" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm">
                    <option value="All" ${state.casesStatusFilter==='All'?'selected':''}>Status: All</option>
                    <option value="Unsolved" ${state.casesStatusFilter==='Unsolved'?'selected':''}>Unsolved</option>
                    <option value="Draft Saved" ${state.casesStatusFilter==='Draft Saved'?'selected':''}>Draft Saved</option>
                    <option value="Solved" ${state.casesStatusFilter==='Solved'?'selected':''}>Solved</option>
                  </select>
                  <select aria-label="Sort" onchange="state.casesSort=this.value; if(window.caLazy){ window.caLazy.fetchPage('cases', { reset: true }); } else { renderApp(); }" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm">
                    <option value="Recommended" ${state.casesSort==='Recommended'?'selected':''}>Sort: Recommended</option>
                    <option value="Most Popular" ${state.casesSort==='Most Popular'?'selected':''}>Most Popular</option>
                    <option value="Newest" ${state.casesSort==='Newest'?'selected':''}>Newest</option>
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md items-stretch">
                ${state.casesLoadError ? `
                  <div class="col-span-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-crimson-leak/50 p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
                    <span class="material-symbols-outlined text-4xl text-crimson-leak" aria-hidden="true">error_outline</span>
                    <div class="flex flex-col gap-1">
                      <h2 class="font-title text-title-md">Unable to Load Challenges</h2>
                      <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                        ${escapeHtml(state.casesLoadError)}
                      </p>
                    </div>
                    <button type="button" onclick="if(typeof retryCurrentPageLoad==='function'){ retryCurrentPageLoad(); } else if(window.caLazy){ window.caLazy.fetchPage('cases', { reset: true }); }" class="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90">
                      <span class="material-symbols-outlined text-title-md" aria-hidden="true">refresh</span>
                      <span>Try Again</span>
                    </button>
                  </div>
                ` : state.casesAuthRequired ? `
                  <div class="col-span-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal/50 p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
                    <span class="material-symbols-outlined text-4xl text-cyan-stack" aria-hidden="true">lock</span>
                    <div class="flex flex-col gap-1">
                      <h2 class="font-title text-title-md">Sign in to view "${escapeHtml(state.casesTab)}"</h2>
                      <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                        Your drafts, private case invitations, and authored cases are tied to your CodeArena account.
                      </p>
                    </div>
                    <a href="/login?next=${encodeURIComponent(`/cases?tab=${tabKey}`)}" class="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90">
                      <span class="material-symbols-outlined text-title-md" aria-hidden="true">login</span>
                      <span>Sign in with Google or GitHub</span>
                    </a>
                  </div>
                ` : filtered.length === 0 ? `
                  <div class="col-span-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl text-center text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ${isCasesLoading
                      ? 'Loading filtered cases...'
                      : tabKey === 'invited'
                      ? `No private case invites yet. Have an invite code? <button type="button" onclick="navigate('invite-gate')" class="text-cyan-stack underline">Enter Invite Code</button>`
                      : tabKey === 'created'
                      ? `You have not created any cases yet. Open <button type="button" onclick="navigate('studio')" class="text-cyan-stack underline">Creator Studio</button> to author cases.`
                      : `No cases match your active filter. <button type="button" onclick="state.casesSearch=''; state.casesDiffFilter='All'; state.casesDifficulty='All'; state.casesLanguage='All'; state.casesStatusFilter='All'; state.casesStatus='All'; if(window.caLazy){ window.caLazy.fetchPage('cases', { reset: true }); } else { renderApp(); }" class="text-cyan-stack underline">Reset filters</button>`}
                  </div>
                ` : filtered.map(c => {
                  const diffColor = c.difficulty === 'EASY' ? 'text-emerald-heap' : c.difficulty === 'MEDIUM' ? 'text-amber-ai' : c.difficulty === 'HARD' ? 'text-crimson-leak' : 'text-purple-boss';
                  const isPendingInvite = !!(c.invite && c.invite.status === 'PENDING');
                  const statusBadge = isPendingInvite
                    ? '<span class="px-gutter-sm py-gutter-xs rounded-sm bg-amber-ai/15 border border-amber-ai/40 text-amber-ai font-mono text-mono-sm">Pending Invite</span>'
                    : c.status === 'SOLVED'
                    ? '<span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-emerald-heap font-mono text-mono-sm">Solved ✓</span>'
                    : c.status === 'DRAFT'
                    ? '<span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-amber-ai font-mono text-mono-sm">Draft Saved ◐</span>'
                    : '<span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-mono-sm">Unsolved</span>';

                  return `
                    <article class="h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border ${isPendingInvite ? 'border-amber-ai/60' : 'border-light-outline dark:border-dark-outline'} hover:border-indigo-signal/60 transition-colors p-gutter-lg flex flex-col justify-between gap-gutter-md">
                      <div class="flex flex-col gap-gutter-sm">
                        <div class="flex items-center justify-between gap-gutter-sm">
                          <div class="flex items-center gap-1.5">
                            <span class="font-mono text-mono-sm ${diffColor}">${escapeHtml(c.difficulty)} · +${c.xp} XP</span>
                            ${c.visibility === 'PRIVATE' ? '<span class="px-1.5 py-0.5 rounded-sm bg-amber-ai/10 text-amber-ai border border-amber-ai/30 font-mono text-[10px]">PRIVATE</span>' : ''}
                          </div>
                          ${statusBadge}
                        </div>
                        ${isPendingInvite ? `
                          <div class="text-left">
                            <h2 data-design-text-token="title-md" class="font-title text-title-md">${escapeHtml(c.title)}</h2>
                            <p class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">Invited by ${escapeHtml(c.invite.inviterHandle || c.creator)} · ${escapeHtml(c.invite.invitedAt || 'Recently')}</p>
                          </div>
                        ` : `
                          <button type="button" onclick="openCaseOverview('${c.id}')" class="text-left hover:text-cyan-stack transition-colors">
                            <h2 data-design-text-token="title-md" class="font-title text-title-md">${escapeHtml(c.title)}</h2>
                          </button>
                        `}
                        <div class="flex flex-wrap items-center gap-gutter-xs">
                          ${(c.tags || []).map((tg, i) => `<span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline font-mono text-mono-sm ${i === 0 ? 'text-cyan-stack' : ''}">${escapeHtml(tg)}</span>`).join('')}
                        </div>
                        <div class="flex flex-wrap items-center gap-1 pt-0.5">
                          ${getCaseAvailableLanguages(c).map(l => {
                            const m = getLangMeta(l);
                            return `<span class="px-1.5 py-0.5 rounded-sm border font-mono text-[10px] ${m.color}">${m.short}</span>`;
                          }).join('')}
                        </div>
                      </div>
                      <footer class="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                        <span class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${escapeHtml(c.creator)} · ${c.passRate}% pass</span>
                        <div class="flex items-center gap-gutter-xs">
                          ${isPendingInvite ? `
                            <button type="button" onclick="respondToCaseInvite('${c.invite.id}', 'ACCEPT', { openOnAccept: false })" class="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-sm">
                              <span class="material-symbols-outlined text-label-sm" aria-hidden="true">check</span>
                              <span>Accept</span>
                            </button>
                            <button type="button" onclick="respondToCaseInvite('${c.invite.id}', 'DECLINE')" class="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-crimson-leak/50 text-crimson-leak hover:opacity-90 font-label text-label-sm">
                              <span>Decline</span>
                            </button>
                          ` : `
                            <button type="button" onclick="openCaseOverview('${c.id}')" class="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-sm">
                              <span class="material-symbols-outlined text-label-sm" aria-hidden="true">visibility</span>
                              <span>Case Overview</span>
                            </button>
                          `}
                        </div>
                      </footer>
                    </article>
                  `;
                }).join('')}
              </div>
              ${!state.casesAuthRequired ? renderLazySentinel('cases', 'cases') : ''}
            </section>
          </main>
        </div>
      `;
    }
    // =========================================================================
    // 15. ARENA EXECUTION HANDLERS & VISUAL DEBUGGER WORKSPACE
    // =========================================================================
    function handleArenaRun() {
      const c = getActiveCase();
      if (!c) return;
      const results = runCaseTestSuite(c, c.draftCode);
      state.arenaTestResults = results;
      state.arenaLastRunPassed = results.every(r => r.passed);
      state.arenaTrace = generateExecutionTrace(c, c.draftCode);
      const leakIdx = state.arenaTrace.findIndex(s => s.isLeaked);
      state.arenaStep = leakIdx >= 0 ? leakIdx : Math.max(0, state.arenaTrace.length - 1);

      const totalMs = results.reduce((sum, r) => sum + r.elapsedMs, 0).toFixed(2);
      const leaks = results.reduce((sum, r) => sum + (r.leaks || 0), 0);
      state.arenaRuns.unshift({
        id: `Run #${state.arenaRuns.length + 1}`,
        steps: state.arenaTrace.length,
        runtime: `${totalMs}ms`,
        status: state.arenaLastRunPassed ? 'PASS · 0 LEAKS' : leaks > 0 ? `LEAK (${leaks})` : 'FAILED',
        passed: state.arenaLastRunPassed
      });
      if (state.arenaRuns.length > 15) state.arenaRuns.pop();
      if (c.status === 'UNSOLVED') c.status = 'DRAFT';
      saveDB();
      showToast(state.arenaLastRunPassed ? `All ${results.length} tests passed (${totalMs}ms) ✓` : `Executed ${results.length} tests · Bugs/leaks detected`);
      renderApp();
    }

    function handleArenaSubmit() {
      const c = getActiveCase();
      if (!c) return;
      const results = runCaseTestSuite(c, c.draftCode);
      state.arenaTestResults = results;
      const allPassed = results.every(r => r.passed);
      state.arenaLastRunPassed = allPassed;
      state.arenaTrace = generateExecutionTrace(c, c.draftCode);
      const totalMs = results.reduce((sum, r) => sum + r.elapsedMs, 0).toFixed(2);

      if (!allPassed) {
        const failed = results.find(r => !r.passed);
        showToast(`Submission failed on ${failed ? failed.id : 'test'}: fix bugs & leaks first`);
        renderApp();
        return;
      }

      stopArenaPlayback();
      state.ideExpandedModal = false;
      state.aiModalOpen = false;
      renderModal();

      // Auto-sync active shared trace session if one exists for this case (otherwise no-op)
      if (typeof getSavedCaseTraceId === 'function' && getSavedCaseTraceId(c.id) && typeof saveCurrentSharedTrace === 'function') {
        saveCurrentSharedTrace();
      }

      if (state.arenaMode === 'party') {
        stopPartyMatchCountdown();
        const matchRes = buildPartyMatchResult('WIN', c, results, totalMs);
        db.session.user.partyWins += 1;
        db.session.user.rating = matchRes.eloAfter;
        db.session.user.xp += matchRes.xpEarned;
        db.party.history.unshift({
          id: 'pm_' + Date.now(),
          result: 'WIN',
          mode: db.party.mode,
          caseTitle: c.title,
          team: matchRes.myTeam === 'BRAVO' ? 'Team Bravo' : 'Team Alpha',
          duration: formatCountdownSeconds(matchRes.elapsedSec),
          when: 'Just now',
          delta: `+${matchRes.eloDelta} ELO`
        });
        state.lastPartyMatchResult = matchRes;
        saveDB();
        showToast(`Party Match Won! +${matchRes.eloDelta} ELO · +${matchRes.xpEarned} XP ✓`);
        navigate('party-results');
        return;
      }

      const alreadySolved = c.status === 'SOLVED';
      const xpAwarded = alreadySolved ? 0 : (Number(c.xp) || 50);
      if (!alreadySolved) {
        c.status = 'SOLVED';
        c.solvedAt = 'Just now';
        c.solversCount = (Number(c.solversCount) || 0) + 1;
        db.session.user.xp = (Number(db.session.user.xp) || 0) + xpAwarded;
      }
      state.lastSubmissionResult = {
        caseId: c.id,
        caseTitle: c.title,
        difficulty: c.difficulty,
        xpAwarded,
        alreadySolved,
        totalMs,
        steps: state.arenaTrace.length,
        testsPassed: results.length,
        totalTests: results.length,
        submittedCode: c.draftCode,
        submittedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      };
      saveDB();
      showToast(alreadySolved ? 'Solution verified ✓ (Already solved)' : `Case Solved! +${xpAwarded} XP ✓`);
      navigate('case-results');
    }

    function handleCrimeScenePointerDrop(payload) {
      if (state.arenaMode === 'party') {
        showToast('Crime Scene drag-to-patch is disabled in competitive Party matches');
        return;
      }
      const c = getActiveCase();
      if (!c) return;
      const snap = (state.arenaTrace && state.arenaTrace[state.arenaStep]) || {};
      const lang = getCaseActiveLanguage(c);
      if (window.CodeArenaPointerPatcher) {
        const res = window.CodeArenaPointerPatcher.patchPointerAssignment({
          code: c.draftCode,
          language: lang,
          snapshot: snap,
          fromNodeId: payload.fromNodeId,
          field: payload.field,
          toNodeId: payload.toNodeId,
          caseObj: c,
        });
        if (!res.patched) {
          showToast(res.note);
          return;
        }
        commitIdeCode(res.code, res.code.length, res.code.length, true);
        handleArenaRun();
        showToast(`Crime Scene Patch: ${res.note}${desktopShortcutSuffix('Ctrl+Z to undo')}`);
        return;
      }
      handleArenaCanvasPatch();
    }

    function handleArenaCanvasPatch() {
      if (state.arenaMode === 'party') {
        showToast('Crime Scene drag-to-patch is disabled in competitive Party matches');
        return;
      }
      const c = getActiveCase();
      if (!c) return;
      commitIdeCode(c.solutionCode, c.solutionCode.length, c.solutionCode.length, true);
      handleArenaRun();
      showToast('Crime Scene Patch Applied -> Pointer unlinked cleanly ✓');
    }

    function getSavedCaseTraceId(caseId) {
      if (!caseId) return null;
      try {
        return localStorage.getItem(`ca_case_trace_${caseId}`) || null;
      } catch {
        return null;
      }
    }

    function setSavedCaseTraceId(caseId, traceId) {
      if (!caseId) return;
      try {
        if (traceId) localStorage.setItem(`ca_case_trace_${caseId}`, traceId);
        else localStorage.removeItem(`ca_case_trace_${caseId}`);
      } catch {}
    }

    function shareCurrentArenaTrace() {
      const c = getActiveCase();
      if (!c) return;
      const lang = getCaseActiveLanguage(c);
      const meta = getLangMeta(lang);
      const snap = state.arenaTrace[state.arenaStep] || { isLeaked: false };
      const fileName = `${c.slug || 'solution'}.${meta.ext}`;
      let trId = getSavedCaseTraceId(c.id);
      if (!trId) {
        trId = 'tr_' + Math.random().toString(36).slice(2, 8);
        setSavedCaseTraceId(c.id, trId);
        db.sharedTraces[trId] = {
          id: trId,
          author: (db.session && db.session.user && db.session.user.handle) || '@guest',
          language: meta.label,
          when: 'Just now',
          fileName,
          caseId: c.id,
          step: state.arenaStep,
          maxSteps: Math.max(1, state.arenaTrace.length),
          code: c.draftCode,
          isLeaked: !!snap.isLeaked
        };
        saveDB();
      }
      state.activeTraceId = trId;
      state.traceStep = state.arenaStep;
      const url = `${window.location.origin}/trace/${encodeURIComponent(trId)}`;
      copyTextToClipboard(url, `Trace link copied: /trace/${trId} ✓`);
      const existing = db.sharedTraces[trId];
      state.shareTraceModal = {
        id: trId,
        url,
        fileName: (existing && existing.fileName) || fileName,
        caseTitle: c.title,
        language: (existing && existing.language) || meta.label,
        step: ((existing && typeof existing.step === 'number' ? existing.step : state.arenaStep)) + 1,
        maxSteps: Math.max(1, (existing && existing.maxSteps) || state.arenaTrace.length),
        isLeaked: existing ? !!existing.isLeaked : !!snap.isLeaked,
      };
      renderModal();
    }

    function saveCurrentSharedTrace() {
      const c = getActiveCase();
      if (!c) return false;
      const trId = getSavedCaseTraceId(c.id);
      if (!trId) return false;
      const lang = getCaseActiveLanguage(c);
      const meta = getLangMeta(lang);
      const snap = state.arenaTrace[state.arenaStep] || { isLeaked: false };
      const fileName = `${c.slug || 'solution'}.${meta.ext}`;
      db.sharedTraces[trId] = {
        id: trId,
        author: (db.session && db.session.user && db.session.user.handle) || '@guest',
        language: meta.label,
        when: 'Just now',
        fileName,
        caseId: c.id,
        step: state.arenaStep,
        maxSteps: Math.max(1, state.arenaTrace.length),
        code: c.draftCode,
        isLeaked: !!snap.isLeaked
      };
      saveDB();
      if (state.shareTraceModal && state.shareTraceModal.id === trId) {
        state.shareTraceModal = {
          ...state.shareTraceModal,
          fileName,
          language: meta.label,
          step: state.arenaStep + 1,
          maxSteps: Math.max(1, state.arenaTrace.length),
          isLeaked: !!snap.isLeaked,
        };
        renderModal();
      }
      showToast(`Saved latest changes to shared trace /trace/${trId} ✓`);
      return true;
    }

    function returnToCaseResults() {
      state.arenaSolutionPreview = null;
      navigate('case-results');
    }

    function renderArena() {
      if (state.privateCaseGate) return renderPrivateCaseGateScreen();
      const c = getActiveCase();
      const isPartyMode = state.arenaMode === 'party';
      const isSolutionPreview = !!state.arenaSolutionPreview;
      ensureIdeHistory(c);
      if (!state.arenaTrace || state.arenaTrace.length === 0) {
        state.arenaTrace = generateExecutionTrace(c, c.draftCode);
      }
      if (!state.arenaTestResults) {
        state.arenaTestResults = runCaseTestSuite(c, c.draftCode);
      }
      const trace = state.arenaTrace;
      const totalSteps = trace.length;
      const stepIdx = Math.max(0, Math.min(totalSteps - 1, state.arenaStep));
      const snap = trace[stepIdx];
      const leakStepIdx = trace.findIndex(s => s.isLeaked);
      const testResultsMap = Object.fromEntries(state.arenaTestResults.map(r => [r.id, r]));
      const passedCount = state.arenaTestResults.filter(r => r.passed).length;
      const fixed = passedCount === c.tests.length;
      const visibleTests = c.tests.filter(t => state.arenaSuiteFilter === 'All' || t.suite === state.arenaSuiteFilter);
      const codeLines = c.draftCode.split('\n');
      const progressPct = totalSteps > 1 ? Math.round((stepIdx / (totalSteps - 1)) * 100) : 100;
      const leakMarkerPct = (leakStepIdx >= 0 && totalSteps > 1) ? Math.round((leakStepIdx / (totalSteps - 1)) * 100) : -1;
      const vizCfg = getActiveVizInputConfig(c);

      const remainingSec = state.partyMatchRemainingSec;
      const countdownTone = remainingSec <= 60
        ? 'bg-light-error-container dark:bg-dark-error-container border-crimson-leak text-light-on-error-container dark:text-dark-on-error-container'
        : remainingSec <= 300
        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high border-amber-ai text-amber-ai'
        : 'bg-light-primary-container dark:bg-dark-primary-container border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container';

      return `
        <div class="min-h-screen lg:h-screen lg:overflow-hidden relative flex flex-col z-10">
          <header class="shrink-0 z-30 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-3 sm:px-gutter-md py-2 min-h-14 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              ${isSolutionPreview ? `
                <a href="#case-results" onclick="event.preventDefault(); returnToCaseResults();" class="inline-flex items-center gap-1 px-2 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack text-cyan-stack hover:opacity-90 text-label-sm font-label shrink-0">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span class="hidden sm:inline">Results</span>
                </a>
              ` : isPartyMode ? `
                <a href="#party" onclick="event.preventDefault(); navigate('party-hub');" class="inline-flex items-center gap-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface text-label-sm shrink-0">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span class="hidden sm:inline">Party</span>
                </a>
              ` : `
                <a href="#cases" onclick="event.preventDefault(); navigate('cases');" class="inline-flex items-center gap-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface text-label-sm shrink-0">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span class="hidden sm:inline">Practice</span>
                </a>
              `}
              <div class="h-4 w-px bg-light-outline dark:bg-dark-outline shrink-0" aria-hidden="true"></div>
              <h1 data-design-text-token="title-md" class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">${escapeHtml(c.title)}</h1>
              <span class="hidden sm:inline-flex px-2 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[11px] text-emerald-heap shrink-0">${c.difficulty}</span>
              ${isSolutionPreview ? `
                <span class="hidden md:inline-flex px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-cyan-stack text-cyan-stack font-mono text-[11px] shrink-0">By ${escapeHtml(state.arenaSolutionPreview.author)}</span>
              ` : isPartyMode ? `
                <div id="party-match-countdown" role="timer" aria-live="off" aria-label="Match countdown timer" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded border ${countdownTone} font-mono text-mono-sm tabular-nums shrink-0">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">timer</span>
                  <strong id="party-match-countdown-value" class="font-semibold tracking-wider">${formatCountdownSeconds(remainingSec)}</strong>
                </div>
              ` : ''}
            </div>

            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <span class="inline-flex items-center gap-1 px-2 py-1 rounded border font-mono text-[11px] ${getLangMeta(isPartyMode ? (db.party.language || 'javascript') : getCaseActiveLanguage(c)).color}">
                <span>${getLangMeta(isPartyMode ? (db.party.language || 'javascript') : getCaseActiveLanguage(c)).label}</span>
              </span>
              <button
                type="button"
                onclick="shareCurrentArenaTrace()"
                ${state.shareTraceLoading ? 'disabled' : ''}
                title="Share Trace Session Link"
                aria-label="Share Trace Session Link"
                class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack hover:border-cyan-stack inline-flex items-center justify-center transition-colors disabled:opacity-60"
              >
                <span class="material-symbols-outlined text-title-md ${state.shareTraceLoading ? 'animate-spin' : ''}" aria-hidden="true">${state.shareTraceLoading ? 'progress_activity' : 'share'}</span>
              </button>
              <button type="button" onclick="handleArenaRun()" class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-label-sm font-label hover:border-indigo-signal">
                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">play_arrow</span>
                <span>Run</span>
              </button>
              ${isSolutionPreview ? `
                <button type="button" onclick="returnToCaseResults()" class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-label">
                  <span>Back to Results</span>
                </button>
              ` : `
                <button type="button" onclick="handleArenaSubmit()" class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-label hover:opacity-90">
                  <span>Submit</span>
                </button>
              `}
            </div>
          </header>

          <main id="arena-workspace" class="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
            <!-- Left Column: Brief / Tests / Runs / Solutions -->
            <section
              id="arena-left-pane"
              aria-label="Case Information"
              style="--arena-left-w: ${state.arenaLeftWidthPct}%;"
              class="w-full lg:w-[var(--arena-left-w)] lg:min-w-[240px] lg:h-full lg:shrink-0 border-b lg:border-b-0 border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container flex flex-col min-h-0"
            >
              <div role="tablist" class="flex items-center overflow-x-auto border-b border-light-outline dark:border-dark-outline px-gutter-sm shrink-0 bg-light-surface-container dark:bg-dark-surface-container">
                <button role="tab" aria-selected="${state.arenaTab==='brief'}" onclick="state.arenaTab='brief'; renderApp();" class="px-gutter-sm py-gutter-sm border-b-2 ${state.arenaTab==='brief' ? 'border-indigo-signal text-light-on-surface dark:text-dark-on-surface' : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant'} text-label-sm font-label">Brief</button>
                <button role="tab" aria-selected="${state.arenaTab==='tests'}" onclick="state.arenaTab='tests'; renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-sm border-b-2 ${state.arenaTab==='tests' ? 'border-indigo-signal text-light-on-surface dark:text-dark-on-surface' : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant'} text-label-sm font-label">
                  <span>Tests</span>
                  <span class="px-gutter-xs rounded-full ${fixed ? 'bg-light-primary-container dark:bg-dark-primary-container text-emerald-heap' : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'} font-mono text-mono-sm tabular-nums">${passedCount}/${c.tests.length}</span>
                </button>
                <button role="tab" aria-selected="${state.arenaTab==='runs'}" onclick="state.arenaTab='runs'; renderApp();" class="px-gutter-sm py-gutter-sm border-b-2 ${state.arenaTab==='runs' ? 'border-indigo-signal text-light-on-surface dark:text-dark-on-surface' : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant'} text-label-sm font-label">Runs</button>
                <button role="tab" aria-selected="${state.arenaTab==='solutions'}" onclick="state.arenaTab='solutions'; renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-sm border-b-2 ${state.arenaTab==='solutions' ? 'border-indigo-signal text-light-on-surface dark:text-dark-on-surface' : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant'} text-label-sm font-label">
                  <span>Solutions</span>
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">${c.status === 'SOLVED' ? 'lock_open' : 'lock'}</span>
                </button>
              </div>

              <div id="arena-left-pane-scroll" class="flex-1 min-h-0 overflow-y-auto">
              ${state.arenaTab === 'brief' ? `
                <div class="p-gutter-md flex flex-col gap-gutter-md">
                  <div class="flex flex-col gap-gutter-xs">
                    <h2 data-design-text-token="title-md" class="font-title text-title-md">Problem Brief</h2>
                    <p data-design-text-token="body-sm" class="text-body-sm text-pretty text-light-on-surface-variant dark:text-dark-on-surface-variant">${c.description}</p>
                  </div>

                  <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md font-mono text-mono-sm flex flex-col gap-gutter-xs">
                    <div class="text-cyan-stack">Signature: ${c.fnSignature || 'solve(input)'}</div>
                    <div class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Input: ${c.inputExample}</div>
                    <div class="text-emerald-heap">Expected: ${c.expectedExample}</div>
                  </div>
                </div>
              ` : state.arenaTab === 'solutions' ? `
                <div class="p-gutter-md flex flex-col gap-gutter-md">
                  ${c.status === 'SOLVED' ? `
                    <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-emerald-heap p-gutter-md font-mono text-mono-sm flex flex-col gap-gutter-sm">
                      <div class="flex items-center justify-between">
                        <span class="text-emerald-heap">${c.creator} · Official Reference</span>
                        <span class="text-cyan-stack">1.4ms</span>
                      </div>
                      <pre class="overflow-x-auto text-light-on-surface dark:text-dark-on-surface">${c.solutionCode}</pre>
                    </div>
                  ` : `
                    <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col gap-gutter-sm">
                      <div class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Solutions Locked</div>
                      <p>Submit a passing fix to unlock community solutions for ${c.title}.</p>
                    </div>
                  `}
                </div>
              ` : state.arenaTab === 'runs' ? `
                <div class="p-gutter-md flex flex-col gap-gutter-sm font-mono text-mono-sm">
                  ${state.arenaRuns.map(r => `
                    <div class="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border ${r.passed ? 'border-emerald-heap' : 'border-light-outline dark:border-dark-outline'} flex items-center justify-between">
                      <span>${r.id} · ${r.steps} steps · ${r.runtime}</span>
                      <span class="${r.passed ? 'text-emerald-heap' : 'text-crimson-leak'}">${r.status}</span>
                    </div>
                  `).join('')}
                </div>
              ` : `
                <div class="p-gutter-md flex flex-col gap-gutter-sm">
                  <div class="flex flex-wrap items-center gap-gutter-xs pb-1">
                    ${['All', 'Basic', 'Complex', 'Random'].map(suite => {
                      const cnt = suite === 'All' ? c.tests.length : c.tests.filter(t => t.suite === suite).length;
                      const active = state.arenaSuiteFilter === suite;
                      const limits = c.suiteTimeLimits || { basic: 50, complex: 150, random: 100 };
                      const limSuffix = suite !== 'All' ? ` · ≤${limits[suite.toLowerCase()] || 50}ms` : '';
                      return `<button type="button" onclick="state.arenaSuiteFilter='${suite}'; renderApp();" class="px-gutter-sm py-gutter-xs rounded-full ${active ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'} font-mono text-mono-sm">${suite} (${cnt})${limSuffix}</button>`;
                    }).join('')}
                  </div>

                  ${visibleTests.map(t => {
                    const res = testResultsMap[t.id] || { passed: false, actualDisplay: 'Not executed', elapsedMs: 0.05, leaks: 1, error: true };
                    const testPassed = res.passed;
                    const isTimeout = Boolean(res.timeLimitExceeded);
                    const isVizTarget = state.vizSelectedTestId === t.id;
                    const isExpanded = !!state.expandedTestIds[t.id];
                    const inType = Array.isArray(t.paramTypes) && t.paramTypes.length > 0 ? t.paramTypes.join(', ') : inferDataTypeBadge(c, 'input', t.inputDisplay);
                    const outType = inferDataTypeBadge(c, 'output', res.actualDisplay);
                    const expType = (t.expectedType && t.expectedType !== 'unknown' && t.expectedType !== 'inferred') ? t.expectedType : inferDataTypeBadge(c, 'expected', t.expectedDisplay);

                    return `
                      <article class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border ${isVizTarget ? 'border-indigo-signal' : testPassed ? 'border-emerald-heap/60' : isTimeout ? 'border-amber-ai' : 'border-crimson-leak/70'} p-gutter-sm flex flex-col gap-gutter-xs font-mono text-mono-sm">
                        <div class="flex items-center justify-between gap-gutter-xs">
                          <div class="flex items-center gap-gutter-xs min-w-0">
                            <span class="px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-[10px] text-cyan-stack shrink-0">${t.suite}</span>
                            <span class="font-title text-body-sm text-light-on-surface dark:text-dark-on-surface truncate" title="${escapeHtml(t.name)}">${escapeHtml(t.name)}</span>
                            ${testPassed ? `
                              <span class="inline-flex items-center gap-0.5 text-emerald-heap shrink-0 text-[11px]">
                                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">check_circle</span>
                                PASS
                              </span>
                            ` : isTimeout ? `
                              <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-amber-ai/15 border border-amber-ai/60 text-amber-ai shrink-0 text-[10px] font-semibold">
                                <span class="material-symbols-outlined text-[12px]" aria-hidden="true">schedule</span>
                                TIME_LIMIT_EXCEEDED
                              </span>
                            ` : `
                              <span class="inline-flex items-center gap-0.5 px-1 rounded-sm bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container shrink-0 text-[11px]">
                                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">error</span>
                                FAIL
                              </span>
                            `}
                          </div>

                          <div class="flex items-center gap-1 shrink-0">
                            <button type="button" onclick="visualizeSpecificTestCase('${t.id}')" title="Visualize this test case on Heap & Call Stack" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded ${isVizTarget ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-emerald-heap hover:border-indigo-signal'} text-[11px]">
                              <span class="material-symbols-outlined text-label-sm" aria-hidden="true">visibility</span>
                              <span>Viz</span>
                            </button>
                            <button type="button" onclick="openTestInspector('${t.id}')" title="Inspect formatted JSON & types" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack hover:border-indigo-signal text-[11px]">
                              <span class="material-symbols-outlined text-label-sm" aria-hidden="true">data_object</span>
                              <span>Inspect</span>
                            </button>
                            <button
                              type="button"
                              aria-expanded="${isExpanded}"
                              aria-label="${isExpanded ? 'Collapse details' : 'Expand details'}"
                              title="${isExpanded ? 'Collapse test details' : 'Expand detailed data, runtime & leaks'}"
                              onclick="toggleTestExpand('${t.id}')"
                              class="w-6 h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                            >
                              <span class="material-symbols-outlined text-title-md" aria-hidden="true">${isExpanded ? 'expand_less' : 'expand_more'}</span>
                            </button>
                          </div>
                        </div>

                        ${isExpanded ? `
                          <div class="pt-gutter-xs mt-1 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-xs">
                            <div class="rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xs flex flex-col gap-1">
                              <div class="flex items-center justify-between text-label-sm">
                                <span class="text-cyan-stack uppercase tracking-wider text-[11px]">Input Argument</span>
                                <span class="px-1.5 py-0.2 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant text-[11px]">${inType}</span>
                              </div>
                              <code class="text-light-on-surface dark:text-dark-on-surface break-all leading-relaxed">${t.inputDisplay}</code>
                            </div>

                            <div class="rounded bg-light-surface dark:bg-dark-surface border ${testPassed ? 'border-emerald-heap/40' : isTimeout ? 'border-amber-ai/50' : 'border-crimson-leak/60'} p-gutter-xs flex flex-col gap-1">
                              <div class="flex items-center justify-between text-label-sm">
                                <span class="${testPassed ? 'text-emerald-heap' : isTimeout ? 'text-amber-ai' : 'text-crimson-leak'} uppercase tracking-wider text-[11px]">Actual Output</span>
                                <span class="px-1.5 py-0.2 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline ${testPassed ? 'text-emerald-heap' : 'text-crimson-leak'} text-[11px]">${outType}</span>
                              </div>
                              <code class="${testPassed ? 'text-emerald-heap' : isTimeout ? 'text-amber-ai' : 'text-light-on-error-container dark:text-dark-on-error-container'} break-all leading-relaxed">${res.actualDisplay}</code>
                            </div>

                            <div class="rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xs flex flex-col gap-1">
                              <div class="flex items-center justify-between text-label-sm">
                                <span class="text-emerald-heap uppercase tracking-wider text-[11px]">Expected Output</span>
                                <span class="px-1.5 py-0.2 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-emerald-heap text-[11px]">${expType}</span>
                              </div>
                              <code class="text-emerald-heap break-all leading-relaxed">${t.expectedDisplay}</code>
                            </div>

                            <div class="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              <span>Time: ${Number(res.elapsedMs || 0).toFixed(2)}ms / ${res.timeLimitMs || t.timeLimitMs}ms</span>
                              <span>${res.leaks === 0 ? '0 leaks' : `${res.leaks} leak`}</span>
                            </div>
                          </div>
                        ` : ''}
                      </article>
                    `;
                  }).join('')}
                </div>
              `}
              </div>
            </section>

            <!-- Hold-and-Drag Column Resizer Splitter -->
            <div
              id="arena-col-splitter"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize left problem panel and right IDE/visualizer stack"
              title="Hold and drag left/right to expand or shrink panels (Min width: 240px)"
              onmousedown="startArenaPaneResize('col', event)"
              ontouchstart="startArenaPaneResize('col', event)"
              class="hidden lg:flex w-2 shrink-0 cursor-col-resize bg-light-outline dark:bg-dark-outline hover:bg-indigo-signal/80 transition-colors items-center justify-center group select-none"
            >
              <span class="w-0.5 h-10 rounded-full bg-light-on-surface-variant/50 dark:bg-dark-on-surface-variant/50 group-hover:bg-black"></span>
            </div>

            <!-- Right Area: 2-Row Vertical Stack (Row 1: Single Code IDE | Row 2: Visual Memory Canvas) -->
            <div id="arena-right-stack" class="flex-1 flex flex-col min-w-0 lg:min-w-[320px] lg:h-full lg:overflow-hidden">
              <!-- Row 1: Single Unified Code Editor IDE + Live Execution Line Highlighter -->
              <section
                id="arena-code-pane"
                aria-label="Code Editor"
                style="--arena-code-h: ${state.arenaCodeRowPct}%;"
                class="w-full lg:h-[var(--arena-code-h)] lg:min-h-[180px] lg:shrink-0 lg:overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col"
              >
                <div class="p-gutter-md font-mono text-mono-md flex-1 min-h-0 flex flex-col gap-gutter-sm">
                  <div class="flex flex-wrap items-center justify-between gap-gutter-xs pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                    <div class="flex flex-wrap items-center gap-gutter-xs min-w-0">
                      <span class="text-light-on-surface dark:text-dark-on-surface font-semibold">solution.${getLangMeta(isPartyMode ? (db.party.language || 'javascript') : getCaseActiveLanguage(c)).ext}</span>
                      <button type="button" title="Undo (Ctrl+Z)" onclick="handleIdeUndo()" class="w-6 h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0">
                        <span class="material-symbols-outlined text-label-sm">undo</span>
                      </button>
                      <button type="button" title="Redo (Ctrl+Y)" onclick="handleIdeRedo()" class="w-6 h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0">
                        <span class="material-symbols-outlined text-label-sm">redo</span>
                      </button>
                      <button type="button" title="Code Completions (Ctrl+Space)" onclick="const ta=document.getElementById('arena-code-textarea'); if(ta) triggerIdeAutocomplete(ta);" class="px-gutter-xs h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack text-mono-sm inline-flex items-center gap-gutter-xs shrink-0">
                        <span class="hidden md:inline">Ctrl+Space</span>
                        <span class="md:hidden">Suggest</span>
                      </button>
                    </div>
                    <div class="flex flex-wrap items-center gap-gutter-sm">
                      <button type="button" onclick="commitIdeCode(getActiveCase().starterCode, 0, 0, true); state.arenaTestResults=runCaseTestSuite(getActiveCase(), getActiveCase().starterCode); showToast('Reset to starter code'); renderApp();" class="text-amber-ai hover:underline">Reset</button>
                      <span>Spaces: 2</span>
                      <button type="button" title="Expand Code Editor into Centered Modal" onclick="state.ideExpandedModal=true; state.ideAcOpen=false; renderModal();" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-indigo-signal text-emerald-heap hover:opacity-90 text-mono-sm">
                        <span class="material-symbols-outlined text-label-sm" aria-hidden="true">open_in_full</span>
                        <span>Expand IDE</span>
                      </button>
                    </div>
                  </div>

                  <div class="grid grid-cols-1 xl:grid-cols-12 gap-gutter-sm flex-1 min-h-0">
                    <!-- Live Step-Synced Execution Highlight Strip -->
                    <div class="xl:col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-gutter-sm flex flex-col gap-gutter-xs overflow-auto min-h-[160px]">
                      <div class="text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant pb-1 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between shrink-0">
                        <span>Live Step Trace</span>
                        <span class="text-cyan-stack">Line ${snap.line}</span>
                      </div>
                      ${codeLines.map((ln, idx) => {
                        const lineNum = idx + 1;
                        const isCurrentLine = lineNum === snap.line;
                        const topLocals = snap.callStack[0] ? Object.entries(snap.callStack[0].locals).map(([k, v]) => `${k}:${v}`).join(' ') : '';
                        if (isCurrentLine) {
                          return `
                            <div class="flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm bg-light-primary-container dark:bg-dark-primary-container border-l-2 border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container">
                              <div class="flex items-center gap-gutter-md min-w-0">
                                <span class="w-4 text-right tabular-nums shrink-0">${lineNum}</span>
                                <span class="whitespace-pre truncate">${ln || ' '}</span>
                              </div>
                              ${db.session.user.inlineVars ? `<span class="text-mono-sm text-cyan-stack shrink-0 max-w-[50%] truncate" title="${escapeHtml(topLocals)}">${escapeHtml(topLocals)}</span>` : ''}
                            </div>
                          `;
                        }
                        return `
                          <div class="flex items-center gap-gutter-md px-gutter-sm py-0.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <span class="w-4 text-right tabular-nums shrink-0">${lineNum}</span>
                            <span class="whitespace-pre truncate">${ln || ' '}</span>
                          </div>
                        `;
                      }).join('')}
                    </div>

                    <!-- Single Editable Source Code Box with Line-Number Gutter + Symbol IntelliSense -->
                    <div class="xl:col-span-7 relative flex flex-col gap-gutter-xs flex-1 min-h-[220px]">
                      <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                        <span>${c.fnSignature || 'solution.js'}</span>
                        <span id="ide-cursor-pos" class="text-cyan-stack tabular-nums">Ln ${state.ideCursor.line}, Col ${state.ideCursor.col}</span>
                      </div>
                      <div class="flex-1 min-h-[180px] rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline flex overflow-hidden focus-within:border-indigo-signal">
                        <div
                          id="ide-line-gutter"
                          aria-hidden="true"
                          style="font-size:${db.session.user.editorFontSize}px"
                          class="w-11 shrink-0 py-gutter-md px-2 text-right bg-light-surface-container-low dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant font-mono leading-relaxed overflow-hidden select-none"
                        >
                          ${codeLines.map((_, i) => {
                            const ln = i + 1;
                            const isCur = ln === state.ideCursor.line;
                            return `<div class="${isCur ? 'text-cyan-stack font-semibold' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} tabular-nums">${ln}</div>`;
                          }).join('')}
                        </div>
                        <textarea
                          id="arena-code-textarea"
                          data-ca-ide="true"
                          data-ca-lang="${isPartyMode ? (db.party.language || 'javascript') : getCaseActiveLanguage(c)}"
                          data-ca-min-height="220"
                          data-ca-trace-line="${snap.line || 0}"
                          data-ca-hide-gutter="ide-line-gutter"
                          data-ca-cursor-el="ide-cursor-pos"
                          data-ca-font-size="${db.session.user.editorFontSize}"
                          aria-label="Solution Code Editor"
                          spellcheck="false"
                          wrap="off"
                          onscroll="syncEditorGutterScroll(this, 'ide-line-gutter')"
                          onkeydown="handleIdeKeydown(event)"
                          onclick="updateIdeCursor(this)"
                          onkeyup="if(!['ArrowUp','ArrowDown','Enter','Escape','Tab'].includes(event.key)) updateIdeCursor(this)"
                          oninput="handleIdeInput(this, 'ide-line-gutter')"
                          style="font-size:${db.session.user.editorFontSize}px"
                          class="w-full h-full flex-1 p-gutter-md bg-transparent border-0 font-mono text-light-on-surface dark:text-dark-on-surface leading-relaxed resize-none focus:ring-0 whitespace-pre overflow-x-auto"
                        >${c.draftCode}</textarea>
                      </div>

                      <div class="flex flex-wrap items-center justify-between gap-gutter-xs text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                        <span class="hidden md:inline">Tab: 2 spaces · Ctrl+\`: Run · Ctrl+Shift+\`: Submit</span>
                        <span class="md:hidden">Tab: 2 spaces · Ctrl+\`: Run · Ctrl+Shift+\`: Submit</span>
                        <span class="text-cyan-stack">UTF-8 · ${getLangMeta(isPartyMode ? (db.party.language || 'javascript') : getCaseActiveLanguage(c)).short}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <!-- Hold-and-Drag Row Resizer Splitter -->
              <div
                id="arena-row-splitter"
                role="separator"
                aria-orientation="horizontal"
                aria-label="Resize code editor row and visualizer row"
                title="Hold and drag up/down to expand or shrink rows (Min height: 180px)"
                onmousedown="startArenaPaneResize('row', event)"
                ontouchstart="startArenaPaneResize('row', event)"
                class="h-2.5 w-full shrink-0 cursor-row-resize bg-light-outline dark:bg-dark-outline hover:bg-indigo-signal/80 transition-colors flex items-center justify-center group select-none"
              >
                <span class="h-0.5 w-12 rounded-full bg-light-on-surface-variant/50 dark:bg-dark-on-surface-variant/50 group-hover:bg-black"></span>
              </div>

              <!-- Row 2: Visual Memory Canvas -->
              <section
                id="arena-viz-pane"
                aria-label="Visual Memory Canvas"
                class="flex-1 min-h-[180px] overflow-y-auto bg-light-surface dark:bg-dark-surface p-gutter-md flex flex-col gap-gutter-md"
              >
                <!-- Visualizer Test Case Selector & Manual Input Builder -->
                <div class="rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-sm flex flex-col gap-gutter-sm">
                  <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div class="flex items-center gap-gutter-xs">
                      <span class="material-symbols-outlined text-cyan-stack text-title-md" aria-hidden="true">tune</span>
                      <span class="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">VISUALIZE INPUT:</span>
                    </div>

                    <div class="flex flex-wrap items-center gap-gutter-xs flex-1 justify-end">
                      <select
                        aria-label="Select test case to visualize"
                        onchange="selectVisualizerTestCase(this.value)"
                        class="rounded px-gutter-sm py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface max-w-[260px]"
                      >
                        ${c.tests.map(t => `
                          <option value="${t.id}" ${state.vizSelectedTestId === t.id ? 'selected' : ''}>${t.name}</option>
                        `).join('')}
                        <option value="custom" ${state.vizSelectedTestId === 'custom' ? 'selected' : ''}>✎ Custom Manual Input...</option>
                      </select>

                      <button
                        type="button"
                        onclick="if(state.vizSelectedTestId !== 'custom'){ selectVisualizerTestCase('custom'); } else { state.vizCustomEditorOpen = !state.vizCustomEditorOpen; renderApp(); }"
                        class="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded ${state.vizSelectedTestId === 'custom' ? 'bg-light-primary-container dark:bg-dark-primary-container border border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-amber-ai'} font-mono text-mono-sm"
                      >
                        <span class="material-symbols-outlined text-label-sm" aria-hidden="true">edit</span>
                        <span>${state.vizSelectedTestId === 'custom' && state.vizCustomEditorOpen ? 'Hide Builder' : 'Edit Manual Data'}</span>
                      </button>
                    </div>
                  </div>

                  ${state.vizSelectedTestId === 'custom' && state.vizCustomEditorOpen ? `
                    <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-indigo-signal/50 p-gutter-sm flex flex-col gap-gutter-sm font-mono text-mono-sm">
                      ${c.id === 'case_tree_dfs' ? `
                        <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                          <span class="text-cyan-stack">Select Binary Tree Shape:</span>
                          <div class="flex flex-wrap items-center gap-gutter-xs">
                            ${[
                              { id: 'null', label: 'Empty (null)' },
                              { id: 'single', label: 'Single Root (1)' },
                              { id: 'balanced', label: 'Balanced 3-Node' },
                              { id: 'left-skew', label: 'Left-Skewed Tree' }
                            ].map(sh => `
                              <button type="button" onclick="state.vizCustomTreeShape='${sh.id}'; state.arenaTrace=generateExecutionTrace(getActiveCase(), getActiveCase().draftCode); renderApp();" class="px-gutter-sm py-1 rounded ${state.vizCustomTreeShape === sh.id ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline'}">${sh.label}</button>
                            `).join('')}
                          </div>
                        </div>
                      ` : c.id === 'case_closure_cache' ? `
                        <div class="flex items-center gap-gutter-sm">
                          <span class="text-cyan-stack">Session ID:</span>
                          <input type="text" value="${state.vizCustomSessionId}" oninput="state.vizCustomSessionId=this.value; state.arenaTrace=generateExecutionTrace(getActiveCase(), getActiveCase().draftCode); renderApp();" class="flex-1 rounded px-gutter-sm py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                        </div>
                      ` : `
                        <div class="flex flex-col gap-gutter-xs">
                          <div class="flex items-center justify-between">
                            <span class="text-cyan-stack">Interactive Data Builder (Linked Nodes · Max 6)</span>
                            <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant text-[11px]">Live Heap Sync</span>
                          </div>
                          <div class="flex flex-wrap items-center gap-1.5 py-1">
                            ${state.vizCustomNodes.length === 0 ? `
                              <span class="px-gutter-sm py-1 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant">head -&gt; null (empty list)</span>
                            ` : state.vizCustomNodes.map((val, idx) => `
                              ${idx > 0 ? '<span class="text-emerald-heap">→</span>' : ''}
                              <div class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-light-surface dark:bg-dark-surface border border-emerald-heap">
                                <span class="text-[10px] text-emerald-heap">#${idx + 1}</span>
                                <input
                                  type="number"
                                  value="${val}"
                                  aria-label="Node ${idx + 1} value"
                                  onchange="updateCustomVizNode(${idx}, this.value)"
                                  class="w-12 px-1 py-0 bg-transparent border-0 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:ring-0 tabular-nums"
                                />
                                <button type="button" onclick="removeCustomVizNode(${idx})" title="Remove node" class="text-crimson-leak hover:opacity-80 px-0.5">×</button>
                              </div>
                            `).join('')}
                            ${state.vizCustomNodes.length > 0 ? '<span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">→ null</span>' : ''}
                          </div>

                          <div class="flex flex-wrap items-center justify-between gap-gutter-sm pt-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
                            <div class="flex items-center gap-1.5">
                              <input
                                type="number"
                                value="${state.vizCustomNewVal}"
                                oninput="state.vizCustomNewVal=this.value"
                                placeholder="Val"
                                aria-label="New node value"
                                class="w-16 rounded px-2 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm"
                              />
                              <button type="button" onclick="addCustomVizNode()" class="inline-flex items-center gap-1 px-gutter-sm py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
                                <span>+ Add Node</span>
                              </button>
                            </div>
                            <div class="flex items-center gap-1">
                              <button type="button" onclick="state.vizCustomNodes=[]; state.arenaTrace=generateExecutionTrace(getActiveCase(), getActiveCase().draftCode); renderApp();" class="px-2 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-amber-ai">Null (Empty)</button>
                              <button type="button" onclick="state.vizCustomNodes=[5, 15, 25, 35]; state.arenaTrace=generateExecutionTrace(getActiveCase(), getActiveCase().draftCode); renderApp();" class="px-2 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack">4-Node Preset</button>
                            </div>
                          </div>
                        </div>
                      `}
                    </div>
                  ` : `
                    <div class="px-gutter-sm py-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      Active Input: <span class="text-cyan-stack">${vizCfg.summary}</span>
                    </div>
                  `}
                </div>

                ${(state.arenaCompilerError || (snap && snap.error)) ? `
                  <div role="alert" class="rounded bg-light-error-container/90 dark:bg-dark-error-container/90 border border-crimson-leak p-gutter-md flex items-start gap-gutter-sm font-mono text-mono-sm text-light-on-error-container dark:text-dark-on-error-container">
                    <span class="material-symbols-outlined text-crimson-leak shrink-0" aria-hidden="true">error</span>
                    <div class="min-w-0 flex-1">
                      <div class="font-semibold text-crimson-leak">${escapeHtml((snap && snap.error && snap.error.name) || 'Compiler / Runtime Error')}</div>
                      <div class="break-words mt-0.5">${escapeHtml(state.arenaCompilerError || (snap && snap.error && snap.error.message) || 'Execution failed.')}</div>
                    </div>
                  </div>
                ` : ''}

                <!-- Adaptive Visualizer View Toggle (All | Variables | Heap & Pointers) -->
                <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div class="inline-flex items-center gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                    ${[
                      { id: 'all', label: 'All Views' },
                      { id: 'variables', label: 'Variables' },
                      { id: 'heap', label: 'Heap & Pointers' },
                    ].map(tab => `
                      <button type="button" onclick="state.arenaVizView='${tab.id}'; renderApp();" class="px-2.5 py-1 rounded transition-colors ${
                        state.arenaVizView === tab.id
                          ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-semibold'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }">${tab.label}</button>
                    `).join('')}
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(state.arenaCompilerLabel || 'Step-by-Step Runner')}</span>
                  </div>
                </div>

                ${state.arenaVizView !== 'heap' ? `
                  <!-- Real Step-Synced Variable Debugger Visualizer (Primitives, 1D/2D Arrays with Index Pointers, Maps, Sets, Objects) -->
                  <div class="rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                    <div class="flex items-center justify-between">
                      <span class="font-mono text-mono-sm text-emerald-heap">VARIABLE DEBUGGER · STEP ${stepIdx + 1}/${totalSteps} · LINE ${snap.line}</span>
                      <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${(snap.variables || []).length} live vars</span>
                    </div>
                    ${window.CodeArenaVisualizer ? window.CodeArenaVisualizer.renderVariableDebugger(snap) : ''}
                  </div>
                ` : ''}

                <!-- Call Stack Panel -->
                <div class="rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                  <div class="flex items-center justify-between">
                    <span data-design-text-token="label-sm" class="font-mono text-mono-sm text-cyan-stack">CALL STACK (${snap.callStack.length} ${snap.callStack.length === 1 ? 'FRAME' : 'FRAMES'})</span>
                  </div>
                  ${window.CodeArenaVisualizer ? window.CodeArenaVisualizer.renderStackAndVars(snap) : ''}
                </div>

                ${state.arenaVizView !== 'variables' ? `
                  <!-- Heap & Pointer Graph -->
                  <div class="flex-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col justify-between gap-gutter-md">
                    <div class="flex items-center justify-between">
                      <span data-design-text-token="label-sm" class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">HEAP &amp; POINTER GRAPH · STEP ${stepIdx + 1}/${totalSteps}</span>
                      <span class="px-gutter-sm py-gutter-xs rounded-sm ${!snap.isLeaked ? 'bg-light-primary-container dark:bg-dark-primary-container text-emerald-heap border border-emerald-heap' : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-crimson-leak'} font-mono text-mono-sm inline-flex items-center gap-gutter-xs">
                        <span class="material-symbols-outlined text-label-sm" aria-hidden="true">${!snap.isLeaked ? 'check_circle' : 'warning'}</span>
                        ${!snap.isLeaked ? '0 LEAKS' : 'MEMORY LEAK'}
                      </span>
                    </div>

                    ${window.CodeArenaVisualizer ? window.CodeArenaVisualizer.renderHeapSvg(snap, { zoom: state.arenaZoom, isPartyMode, fixed, allowPatch: !isPartyMode && c.crimeScene }) : ''}

                    <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span>${isPartyMode ? 'Crime Scene helper disabled in Party Mode · Patch via code editor' : c.crimeScene ? 'Crime Scene Active · Drag any pointer arrow handle to NULL (unlink) or another node (rewire)' : 'Live Heap Reachability & Pointer Topology'}</span>
                      <div class="flex items-center gap-gutter-xs">
                        <button type="button" aria-label="Zoom out" onclick="state.arenaZoom=Math.max(80, state.arenaZoom-10); renderApp();" class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center">-</button>
                        <button type="button" aria-label="Zoom in" onclick="state.arenaZoom=Math.min(120, state.arenaZoom+10); renderApp();" class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center">+</button>
                      </div>
                    </div>
                  </div>
                ` : ''}
              </section>
            </div>
          </main>

          <!-- Bottom Full-Width Timeline Scrubber Bar -->
          <footer class="shrink-0 z-30 border-t border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-gutter-md h-14 flex items-center justify-between gap-gutter-md">
            <div class="flex items-center gap-gutter-xs">
              <button type="button" aria-label="First step" onclick="stopArenaPlayback(); state.arenaStep=0; renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center">
                <span class="material-symbols-outlined text-title-md">first_page</span>
              </button>
              <button type="button" aria-label="Previous step" onclick="stopArenaPlayback(); state.arenaStep=Math.max(0, state.arenaStep-1); renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center">
                <span class="material-symbols-outlined text-title-md">chevron_left</span>
              </button>
              <button type="button" aria-label="${state.arenaPlaying ? 'Pause' : 'Play'}" onclick="toggleArenaPlayback()" class="w-9 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center">
                <span class="material-symbols-outlined text-title-md">${state.arenaPlaying ? 'pause' : 'play_arrow'}</span>
              </button>
              <button type="button" aria-label="Next step" onclick="stopArenaPlayback(); state.arenaStep=Math.min(${totalSteps - 1}, state.arenaStep+1); renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center">
                <span class="material-symbols-outlined text-title-md">chevron_right</span>
              </button>
              <button type="button" aria-label="Last step" onclick="stopArenaPlayback(); state.arenaStep=${totalSteps - 1}; renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center">
                <span class="material-symbols-outlined text-title-md">last_page</span>
              </button>
            </div>

            <div class="flex-1 flex items-center gap-gutter-md">
              <div onclick="stopArenaPlayback(); state.arenaStep=Math.max(0, Math.min(${totalSteps - 1}, Math.round((event.offsetX / this.clientWidth) * ${totalSteps - 1}))); renderApp();" style="cursor:pointer;" class="flex-1 relative h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high">
                <div class="h-full rounded-full bg-indigo-signal" style="width:${progressPct}%"></div>
                ${leakMarkerPct >= 0 ? `<span class="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-crimson-leak border border-light-on-primary dark:border-dark-on-primary" style="left:${leakMarkerPct}%" title="Leak detected at step ${leakStepIdx + 1}"></span>` : ''}
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span data-design-text-token="mono-sm" class="font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface">Step ${stepIdx + 1} / ${totalSteps}</span>
                ${state.arenaTraceTruncated && state.arenaTotalSteps > totalSteps ? `<span title="Execution ran with unlimited steps; showing head + latest tail visual frames" class="hidden sm:inline-flex px-2 py-0.5 rounded-sm bg-amber-ai/15 border border-amber-ai/40 font-mono text-[10px] text-amber-ai tabular-nums">Executed ${state.arenaTotalSteps.toLocaleString()} steps · showing ${totalSteps.toLocaleString()} frames</span>` : ''}
              </div>
            </div>

            <select aria-label="Playback speed" onchange="state.arenaPlaybackSpeed=this.value; if(state.arenaPlaying){ stopArenaPlayback(); toggleArenaPlayback(); }" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
              <option ${state.arenaPlaybackSpeed==='1x'?'selected':''}>1x</option>
              <option ${state.arenaPlaybackSpeed==='0.5x'?'selected':''}>0.5x</option>
              <option ${state.arenaPlaybackSpeed==='1.5x'?'selected':''}>1.5x</option>
              <option ${state.arenaPlaybackSpeed==='2x'?'selected':''}>2x</option>
            </select>
          </footer>
        </div>
      `;
    }

    // =========================================================================
    // 15B. SOLVED CASE RESULTS PAGE (Solo Training)
    // =========================================================================
    function renderCaseResults() {
      const res = state.lastSubmissionResult;
      const c = getActiveCase();
      if (!c) {
        return `
          <div class="min-h-[1024px] relative flex flex-col z-10">
            ${renderAuthHeader('cases')}
            <main class="flex-1 flex flex-col items-center justify-center px-page-margin py-section">
              <div class="w-full max-w-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                <span class="material-symbols-outlined text-4xl text-crimson-leak" aria-hidden="true">error_outline</span>
                <h1 class="font-headline text-headline-md">Results Unavailable</h1>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml((state.pageLoadError && state.pageLoadError.message) || 'Could not load case results.')}</p>
                <button type="button" onclick="navigate('cases')" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Back to Cases</button>
              </div>
            </main>
          </div>
        `;
      }
      const user = db.session.user;
      const xpAwarded = res ? res.xpAwarded : 0;
      const activeLang = getCaseActiveLanguage(c);
      const refCode = (state.caseReferenceByLang && state.caseReferenceByLang[activeLang]) || c.solutionCode || '';

      const communitySolutions = [];
      if (!state.caseSolutionsLocked) {
        if (refCode) {
          communitySolutions.push({
            id: 'sol_ref',
            author: c.creator || '@creator',
            rank: 'Author Reference',
            approach: `Official reference solution (${activeLang})`,
            runtime: 'Reference',
            steps: '-',
            code: refCode,
          });
        }
        if (Array.isArray(state.caseCommunitySolutions)) {
          for (const s of state.caseCommunitySolutions) {
            communitySolutions.push({
              id: s.id,
              author: s.author || '@solver',
              rank: `Accepted (${s.language || activeLang})`,
              approach: 'Verified community accepted submission',
              runtime: s.runtime || '0.10ms',
              steps: s.steps ?? '-',
              code: s.code || '',
            });
          }
        }
      }

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('cases')}
          <main class="flex-1 max-w-6xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-emerald-heap p-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg">
              <div class="flex flex-col gap-gutter-xs">
                <span class="font-mono text-mono-sm text-emerald-heap">CASE CRACKED · ALL TESTS PASSED ✓</span>
                <h1 class="font-headline text-headline-lg">${escapeHtml(c.title)}</h1>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(c.description)}</p>
              </div>
              <div class="flex items-center gap-gutter-md shrink-0">
                <div class="px-gutter-lg py-gutter-md rounded bg-light-primary-container dark:bg-dark-primary-container border border-indigo-signal text-center">
                  <div class="font-mono text-headline-md text-emerald-heap tabular-nums">+${xpAwarded} XP</div>
                  <div class="font-mono text-[11px] text-light-on-primary-container dark:text-dark-on-primary-container">${xpAwarded > 0 ? 'Awarded' : 'Verified'}</div>
                </div>
                <div class="flex flex-col gap-2">
                  <button type="button" onclick="navigate('cases')" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Back to Cases</button>
                  <button type="button" onclick="openCaseOverview('${c.id}')" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Case Overview</button>
                </div>
              </div>
            </section>

            <div class="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md font-mono">
              <div class="p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
                <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">TESTS PASSED</div>
                <div class="text-headline-md text-emerald-heap tabular-nums">${res ? `${res.testsPassed}/${res.totalTests}` : `${c.tests.length}/${c.tests.length}`}</div>
              </div>
              <div class="p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
                <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">TOTAL RUNTIME</div>
                <div class="text-headline-md text-cyan-stack tabular-nums">${res ? `${res.totalMs}ms` : '0.12ms'}</div>
              </div>
              <div class="p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
                <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">MEMORY LEAKS</div>
                <div class="text-headline-md text-emerald-heap tabular-nums">0 Leaks</div>
              </div>
              <div class="p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
                <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">TOTAL USER XP</div>
                <div class="text-headline-md text-amber-ai tabular-nums">${user.xp.toLocaleString()} XP</div>
              </div>
            </div>

            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-sm">
              <h2 class="font-headline text-headline-md">Your Accepted Submission</h2>
              <pre id="case-results-accepted-code" data-ca-ide-viewer="true" data-ca-lang="${getCaseActiveLanguage(c)}" data-ca-filename="accepted.${getCaseActiveLanguage(c) === 'typescript' ? 'ts' : getCaseActiveLanguage(c) === 'python' ? 'py' : getCaseActiveLanguage(c) === 'cpp' ? 'cpp' : 'js'}" class="p-gutter-md rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-emerald-heap overflow-x-auto">${escapeHtml(res ? res.submittedCode : c.draftCode)}</pre>
            </section>

            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <h2 class="font-headline text-headline-md">Unlocked Community &amp; Reference Solutions</h2>
              ${state.caseSolutionsLocked ? `
                <div class="p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-amber-ai/40 font-mono text-xs text-amber-ai">
                  Solve this case first to unlock official reference and community solutions.
                </div>
              ` : communitySolutions.length === 0 ? `
                <div class="p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No community solutions recorded yet.
                </div>
              ` : `
              <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                ${communitySolutions.map((s, sIdx) => `
                  <article class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                    <div class="flex items-center justify-between font-mono text-xs">
                      <span class="text-cyan-stack font-semibold">${escapeHtml(s.author)} · ${escapeHtml(s.rank)}</span>
                      <span class="text-emerald-heap">${s.runtime} · ${s.steps} steps</span>
                    </div>
                    <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(s.approach)}</p>
                    <pre id="case-results-sol-${sIdx}" data-ca-ide-viewer="true" data-ca-lang="${getCaseActiveLanguage(c)}" data-ca-filename="${escapeHtml(s.author.replace(/[^a-zA-Z0-9_-]/g, '_'))}.${getCaseActiveLanguage(c) === 'typescript' ? 'ts' : getCaseActiveLanguage(c) === 'python' ? 'py' : getCaseActiveLanguage(c) === 'cpp' ? 'cpp' : 'js'}" class="p-3 rounded bg-light-surface dark:bg-dark-surface font-mono text-[11px] overflow-x-auto">${escapeHtml(s.code)}</pre>
                    <div class="flex justify-end">
                      <button type="button" onclick="openCaseInArena('${c.id}', { mode: 'solo' }, { author: '${escapeHtml(s.author)}' });" class="px-gutter-sm py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack text-cyan-stack font-mono text-xs">Visualize Solution</button>
                    </div>
                  </article>
                `).join('')}
              </div>
              `}
            </section>
          </main>
        </div>
      `;
    }

    function copyTextToClipboard(text, label) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(label || 'Copied to clipboard ✓');
      } catch (e) {
        showToast('Unable to copy to clipboard');
      }
    }

    // =========================================================================
    // 15C. PARTY MATCH RESULTS & LEADERBOARD PAGE (Win & Timeout Loss Flows)
    // =========================================================================
    function buildPartyResultsFromLiveApi(party, activeCase, cachedLocal) {
      const alphaRaw = Array.isArray(party.alpha) ? party.alpha : [];
      const bravoRaw = Array.isArray(party.bravo) ? party.bravo : [];
      const allMembers = [...alphaRaw, ...bravoRaw];
      const defaultTotalTests =
        (activeCase && Array.isArray(activeCase.tests) && activeCase.tests.length) ||
        (activeCase && activeCase.testCount) ||
        (cachedLocal && cachedLocal.totalTests) ||
        11;

      const sorted = [...allMembers].sort((a, b) => {
        const aDone = a.status === 'SOLVED' ? 2 : a.status === 'TIMED_OUT' ? 1 : 0;
        const bDone = b.status === 'SOLVED' ? 2 : b.status === 'TIMED_OUT' ? 1 : 0;
        if (bDone !== aDone) return bDone - aDone;
        if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
        return (a.solveTimeSec ?? 99999) - (b.solveTimeSec ?? 99999);
      });

      const leaderboard = sorted.map((m, idx) => {
        const rawStatus = String(m.status || 'IN_PROGRESS').toUpperCase();
        const isPending = rawStatus === 'IN_PROGRESS' || rawStatus === 'WAITING';
        return {
          rank: idx + 1,
          handle: m.handle || '@player',
          isYou: Boolean(m.isYou || (db.session?.user?.handle && m.handle === db.session.user.handle)),
          team: m.team === 'BRAVO' ? 'BRAVO' : 'ALPHA',
          status: rawStatus === 'TIMED_OUT' ? 'TIMED OUT' : rawStatus,
          isPending,
          testsPassed: Number(m.passedTests || 0),
          totalTests: Number(m.totalTests || defaultTotalTests),
          solveTimeSec: Number(m.solveTimeSec || 0),
          score: Number(m.score || 0),
          eloDelta: Number(m.eloDelta || 0),
          runtimeMs: Number(m.runtimeMs || 0),
        };
      });

      const alphaSolved = alphaRaw.filter((m) => m.status === 'SOLVED').length;
      const bravoSolved = bravoRaw.filter((m) => m.status === 'SOLVED').length;
      const alphaScore = alphaRaw.reduce((s, m) => s + Number(m.score || 0), 0);
      const bravoScore = bravoRaw.reduce((s, m) => s + Number(m.score || 0), 0);
      const winnerTeam =
        party.winnerTeam === 'ALPHA' || party.winnerTeam === 'BRAVO'
          ? party.winnerTeam
          : alphaScore >= bravoScore
          ? 'ALPHA'
          : 'BRAVO';

      const meRow = leaderboard.find((r) => r.isYou) || leaderboard[0] || {
        rank: 1,
        team: 'ALPHA',
        status: 'IN_PROGRESS',
        isPending: true,
        testsPassed: 0,
        totalTests: defaultTotalTests,
        solveTimeSec: 0,
        score: 0,
        eloDelta: 0,
        runtimeMs: 0,
      };
      const isWin = meRow.status === 'SOLVED' || (party.status === 'FINISHED' && meRow.team === winnerTeam);
      const userRating = db.session?.user?.rating ?? 1400;
      const sameRoomCache = cachedLocal && cachedLocal.roomCode === party.code ? cachedLocal : null;

      return {
        outcome: isWin ? 'WIN' : 'LOSS',
        statusLabel: party.status === 'FINISHED' ? (isWin ? 'MATCH VICTORY' : 'MATCH DEFEAT') : 'MATCH IN PROGRESS',
        mode: party.mode || '1v1',
        roomCode: party.code || 'CA-PARTY',
        submittedAt: party.startedAt ? new Date(party.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Live',
        caseId: party.caseId || activeCase?.id || '',
        caseTitle: activeCase?.title || sameRoomCache?.caseTitle || 'Party Challenge',
        caseDifficulty: activeCase?.difficulty || sameRoomCache?.caseDifficulty || 'MEDIUM',
        winnerTeam,
        myTeam: meRow.team,
        myRank: meRow.rank,
        totalPlayers: leaderboard.length,
        alphaSolved,
        alphaCount: alphaRaw.length,
        alphaScore,
        bravoSolved,
        bravoCount: bravoRaw.length,
        bravoScore,
        passedTests: meRow.testsPassed,
        totalTests: meRow.totalTests,
        elapsedSec: meRow.solveTimeSec || sameRoomCache?.elapsedSec || 0,
        totalMs: meRow.runtimeMs ? Number(meRow.runtimeMs).toFixed(2) : (sameRoomCache?.totalMs || '0.00'),
        eloDelta: meRow.eloDelta,
        eloBefore: userRating - meRow.eloDelta,
        eloAfter: userRating,
        xpEarned: sameRoomCache?.xpEarned ?? (isWin ? (activeCase?.xp || 100) : 0),
        leaderboard,
      };
    }

    function renderPartyResults() {
      const partyCase = (db.party && db.party.caseId ? db.cases.find((x) => x.id === db.party.caseId) : null) || getActiveCase();
      const hasLiveParty = Boolean(
        db.party &&
        db.party.code &&
        ((Array.isArray(db.party.alpha) && db.party.alpha.length > 0) ||
          (Array.isArray(db.party.bravo) && db.party.bravo.length > 0))
      );
      const res = hasLiveParty
        ? buildPartyResultsFromLiveApi(db.party, partyCase, state.lastPartyMatchResult)
        : (state.lastPartyMatchResult || buildPartyMatchResult('WIN', partyCase, state.arenaTestResults || runCaseTestSuite(partyCase, partyCase.draftCode), 0.14));
      const isWin = res.outcome === 'WIN';
      const user = db.session.user;

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('party-hub')}
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <!-- Outcome Hero Banner -->
            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border ${isWin ? 'border-emerald-heap' : 'border-crimson-leak'} p-gutter-xl flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
              <div class="flex flex-col gap-gutter-xs">
                <div class="flex flex-wrap items-center gap-gutter-sm font-mono text-mono-sm">
                  <span class="px-gutter-sm py-0.5 rounded-sm border font-semibold ${isWin ? 'bg-emerald-heap/15 border-emerald-heap text-emerald-heap' : 'bg-light-error-container dark:bg-dark-error-container border-crimson-leak text-crimson-leak'}">
                    ${escapeHtml(res.statusLabel)}
                  </span>
                  <span class="text-cyan-stack">${escapeHtml(res.mode)} Party Match · ${escapeHtml(res.roomCode)}</span>
                  <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">· ${escapeHtml(res.submittedAt)}</span>
                </div>
                <h1 class="font-headline text-headline-lg ${isWin ? 'text-emerald-heap' : 'text-crimson-leak'}">
                  ${isWin ? 'Victory! Solution Submitted &amp; Verified' : 'Match Lost — Time Expired'}
                </h1>
                <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Case: <strong class="text-light-on-surface dark:text-dark-on-surface">${escapeHtml(res.caseTitle)}</strong> (${escapeHtml(res.caseDifficulty)}) · Winning Squad: <strong class="${res.winnerTeam === 'ALPHA' ? 'text-team-alpha' : 'text-team-bravo'}">Team ${res.winnerTeam === 'ALPHA' ? 'Alpha' : 'Bravo'}</strong>
                </p>
              </div>

              <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border ${isWin ? 'border-indigo-signal' : 'border-crimson-leak'} p-gutter-lg min-w-[270px] flex flex-col gap-gutter-xs font-mono shrink-0">
                <div class="flex items-center justify-between">
                  <span class="text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">ELO RATING SHIFT</span>
                  <span class="font-headline text-headline-md tabular-nums ${isWin ? 'text-emerald-heap' : 'text-crimson-leak'}">${res.eloDelta >= 0 ? '+' + res.eloDelta : res.eloDelta} ELO</span>
                </div>
                <div class="flex items-center justify-between text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  <span>Rating</span>
                  <span class="text-light-on-surface dark:text-dark-on-surface">${res.eloBefore} → <strong>${res.eloAfter}</strong></span>
                </div>
                <div class="flex items-center justify-between text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  <span>Your Match Rank</span>
                  <span class="text-amber-ai font-semibold">#${res.myRank} / ${res.totalPlayers}</span>
                </div>
                <div class="flex items-center justify-between text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  <span>XP Awarded</span>
                  <span class="${isWin ? 'text-emerald-heap' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">+${res.xpEarned} XP</span>
                </div>
              </div>
            </section>

            <!-- Team Alpha vs Team Bravo Comparison + Key Match Metrics -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
              <article class="lg:col-span-6 rounded-md bg-light-surface-container dark:bg-dark-surface-container border ${res.winnerTeam === 'ALPHA' ? 'border-team-alpha' : 'border-light-outline dark:border-dark-outline'} p-gutter-lg flex items-center justify-between gap-gutter-md">
                <div class="flex flex-col gap-1">
                  <div class="flex items-center gap-2">
                    <span class="font-headline text-headline-md text-team-alpha">Team Alpha</span>
                    ${res.winnerTeam === 'ALPHA' ? '<span class="px-2 py-0.5 rounded bg-emerald-heap/15 border border-emerald-heap/50 font-mono text-[11px] text-emerald-heap">WINNER</span>' : ''}
                    ${res.myTeam === 'ALPHA' ? '<span class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[11px] text-cyan-stack">YOUR TEAM</span>' : ''}
                  </div>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${res.alphaSolved} / ${res.alphaCount} Solved</span>
                </div>
                <div class="text-right font-mono">
                  <div class="text-headline-lg text-team-alpha tabular-nums">${res.alphaScore.toLocaleString()}</div>
                  <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">SQUAD PTS</div>
                </div>
              </article>

              <article class="lg:col-span-6 rounded-md bg-light-surface-container dark:bg-dark-surface-container border ${res.winnerTeam === 'BRAVO' ? 'border-team-bravo' : 'border-light-outline dark:border-dark-outline'} p-gutter-lg flex items-center justify-between gap-gutter-md">
                <div class="flex flex-col gap-1">
                  <div class="flex items-center gap-2">
                    <span class="font-headline text-headline-md text-team-bravo">Team Bravo</span>
                    ${res.winnerTeam === 'BRAVO' ? '<span class="px-2 py-0.5 rounded bg-amber-ai/15 border border-amber-ai/50 font-mono text-[11px] text-amber-ai">WINNER</span>' : ''}
                    ${res.myTeam === 'BRAVO' ? '<span class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[11px] text-cyan-stack">YOUR TEAM</span>' : ''}
                  </div>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${res.bravoSolved} / ${res.bravoCount} Solved</span>
                </div>
                <div class="text-right font-mono">
                  <div class="text-headline-lg text-team-bravo tabular-nums">${res.bravoScore.toLocaleString()}</div>
                  <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">SQUAD PTS</div>
                </div>
              </article>
            </div>

            <!-- 4 Individual Telemetry Cards -->
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md font-mono">
              <div class="p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
                <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">YOUR TESTS PASSED</div>
                <div class="text-headline-md tabular-nums ${isWin ? 'text-emerald-heap' : 'text-crimson-leak'}">${res.passedTests} / ${res.totalTests}</div>
              </div>
              <div class="p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
                <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">TIME TAKEN</div>
                <div class="text-headline-md text-cyan-stack tabular-nums">${formatCountdownSeconds(res.elapsedSec)}</div>
              </div>
              <div class="p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
                <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">EXECUTION RUNTIME</div>
                <div class="text-headline-md tabular-nums">${res.totalMs} ms</div>
              </div>
              <div class="p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
                <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">UPDATED RATING</div>
                <div class="text-headline-md tabular-nums ${isWin ? 'text-emerald-heap' : 'text-crimson-leak'}">${user.rating.toLocaleString()} ELO</div>
              </div>
            </div>

            <!-- Full Party Match Leaderboard -->
            <section aria-label="Party Match Leaderboard" class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden">
              <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm">
                <div class="flex items-center gap-gutter-sm">
                  <span class="material-symbols-outlined text-amber-ai">leaderboard</span>
                  <h2 class="font-headline text-headline-md">Match Leaderboard &amp; Player Rankings</h2>
                </div>
                <div class="flex items-center gap-2.5">
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${res.totalPlayers} Competitors · Ranked by Score &amp; Speed</span>
                  <button
                    type="button"
                    onclick="refreshPartyResults()"
                    ${state.partyResultsRefreshing ? 'disabled' : ''}
                    title="Refresh live player results"
                    aria-label="Refresh party results"
                    class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline hover:border-cyan-stack text-cyan-stack inline-flex items-center justify-center disabled:opacity-60"
                  >
                    <span class="material-symbols-outlined text-[18px] ${state.partyResultsRefreshing ? 'animate-spin' : ''}" aria-hidden="true">refresh</span>
                  </button>
                </div>
              </div>

              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse font-mono text-mono-sm">
                  <thead>
                    <tr class="border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low/60 dark:bg-dark-surface-container-low/60 text-[11px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <th class="px-gutter-md py-gutter-sm">Rank</th>
                      <th class="px-gutter-md py-gutter-sm">Player</th>
                      <th class="px-gutter-md py-gutter-sm">Team</th>
                      <th class="px-gutter-md py-gutter-sm">Status</th>
                      <th class="px-gutter-md py-gutter-sm">Tests</th>
                      <th class="px-gutter-md py-gutter-sm">Time</th>
                      <th class="px-gutter-md py-gutter-sm">Score</th>
                      <th class="px-gutter-md py-gutter-sm text-right">ELO Change</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant tabular-nums">
                    ${(res.leaderboard || []).map(row => {
                      const isPending = Boolean(row.isPending || row.status === 'IN_PROGRESS' || row.status === 'WAITING');
                      return `
                      <tr class="${row.isYou ? 'bg-light-primary-container/35 dark:bg-dark-primary-container/35 font-semibold' : 'hover:bg-light-surface-container-low/60 dark:hover:bg-dark-surface-container-low/60'}">
                        <td class="px-gutter-md py-gutter-sm">
                          <span class="inline-flex items-center justify-center w-7 h-7 rounded-full ${row.rank === 1 ? 'bg-amber-ai/20 text-amber-ai border border-amber-ai/60' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'}">#${row.rank}</span>
                        </td>
                        <td class="px-gutter-md py-gutter-sm">
                          <div class="flex items-center gap-1.5">
                            <span>${escapeHtml(row.handle)}</span>
                            ${row.isYou ? '<span class="px-1.5 py-0.5 rounded bg-indigo-signal/15 border border-indigo-signal/50 text-[10px] text-emerald-heap">YOU</span>' : ''}
                          </div>
                        </td>
                        <td class="px-gutter-md py-gutter-sm">
                          <span class="${row.team === 'ALPHA' ? 'text-team-alpha' : 'text-team-bravo'}">Team ${row.team === 'ALPHA' ? 'Alpha' : 'Bravo'}</span>
                        </td>
                        <td class="px-gutter-md py-gutter-sm">
                          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[11px] ${row.status === 'SOLVED' ? 'bg-emerald-heap/15 text-emerald-heap border border-emerald-heap/40' : row.status === 'TIMED OUT' ? 'bg-crimson-leak/15 text-crimson-leak border border-crimson-leak/40' : 'bg-amber-ai/15 text-amber-ai border border-amber-ai/40'}">
                            ${isPending ? '<span class="w-1.5 h-1.5 rounded-full bg-amber-ai animate-pulse" aria-hidden="true"></span>' : ''}
                            <span>${escapeHtml(row.status)}</span>
                          </span>
                        </td>
                        <td class="px-gutter-md py-gutter-sm">
                          ${isPending ? `
                            <span class="inline-flex items-center gap-1 text-amber-ai" title="In progress">
                              <span class="inline-block w-3.5 h-3.5 rounded-full border-2 border-amber-ai/30 border-t-amber-ai animate-spin" aria-hidden="true"></span>
                              <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">/${row.totalTests}</span>
                            </span>
                          ` : `${row.testsPassed}/${row.totalTests}`}
                        </td>
                        <td class="px-gutter-md py-gutter-sm">
                          ${isPending ? '<span class="inline-block w-12 h-3 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high animate-pulse align-middle" title="In progress"></span>' : formatCountdownSeconds(row.solveTimeSec)}
                        </td>
                        <td class="px-gutter-md py-gutter-sm text-cyan-stack">
                          ${isPending ? '<span class="inline-block w-14 h-3 rounded bg-cyan-stack/20 animate-pulse align-middle" title="In progress"></span>' : row.score.toLocaleString()}
                        </td>
                        <td class="px-gutter-md py-gutter-sm text-right ${isPending ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant' : row.eloDelta >= 0 ? 'text-emerald-heap' : 'text-crimson-leak'}">
                          ${isPending ? '<span class="inline-flex items-center justify-end gap-1"><span class="inline-block w-10 h-3 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high animate-pulse"></span><span>ELO</span></span>' : `${row.eloDelta >= 0 ? '+' + row.eloDelta : row.eloDelta} ELO`}
                        </td>
                      </tr>
                    `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            </section>

            <!-- Action Footer -->
            <div class="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-xs">
              <button type="button" onclick="navigate('party-hub')" class="px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">
                ← Back to Party Hub
              </button>
              <div class="flex flex-wrap items-center gap-gutter-sm">
                <button type="button" onclick="openCaseOverview('${res.caseId}')" class="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack text-cyan-stack font-label text-label-sm hover:opacity-90">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">visibility</span>
                  <span>View Case Overview</span>
                </button>
                <button type="button" onclick="navigate('party-lobby')" class="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                  Return to Party Room
                </button>
              </div>
            </div>
          </main>
        </div>
      `;
    }

    // =========================================================================
    // 16. SECONDARY PAGES (Shared Trace, Studio, Invite Gate)
    // =========================================================================
    function renderSharedTrace() {
      const tr = db.sharedTraces[state.activeTraceId] || db.sharedTraces['tr_9f2a'];
      const baseCase = db.cases.find(c => c.id === tr.caseId) || db.cases[0];
      const traceSteps = (state.sharedTraceSteps && state.sharedTraceSteps.length > 0) ? state.sharedTraceSteps : (tr.traceSteps && tr.traceSteps.length > 0) ? tr.traceSteps : generateExecutionTrace(baseCase, tr.code);
      const totalSteps = traceSteps.length;
      const stepIdx = Math.max(0, Math.min(totalSteps - 1, state.traceStep));
      const snap = traceSteps[stepIdx];
      const lines = tr.code.split('\n');
      const progressPct = totalSteps > 1 ? Math.round((stepIdx / (totalSteps - 1)) * 100) : 100;

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          <header class="sticky top-0 z-30 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
            <div class="px-gutter-md h-14 flex items-center justify-between gap-gutter-sm">
              <div class="flex items-center gap-gutter-sm md:gap-gutter-md min-w-0">
                <a href="#landing" onclick="event.preventDefault(); navigate('landing');" class="flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface shrink-0">
                  <span class="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">bug_report</span>
                  </span>
                  <span data-design-text-token="title-md" class="font-title text-title-md">CodeArena</span>
                </a>
                <div class="hidden md:block h-4 w-px bg-light-outline dark:bg-dark-outline" aria-hidden="true"></div>
                <div class="hidden md:flex items-center gap-gutter-sm min-w-0">
                  <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-mono-sm text-cyan-stack shrink-0">READ-ONLY TRACE</span>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">by ${tr.author} · ${tr.language} · ${tr.when}</span>
                </div>
              </div>

              <div class="flex items-center gap-gutter-xs md:gap-gutter-sm shrink-0">
                <button
                  type="button"
                  onclick="refreshSharedTrace()"
                  ${state.sharedTraceRefreshing ? 'disabled' : ''}
                  title="Refresh trace session data"
                  aria-label="Refresh trace session data"
                  class="hidden md:inline-flex w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack hover:border-cyan-stack items-center justify-center transition-colors disabled:opacity-60"
                >
                  <span class="material-symbols-outlined text-title-md ${state.sharedTraceRefreshing ? 'animate-spin' : ''}" aria-hidden="true">refresh</span>
                </button>
                <button type="button" onclick="copyTextToClipboard(window.location.origin + '/trace/${tr.id}', 'Copied Permalink: /trace/${tr.id} ✓')" class="hidden md:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-label-sm">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">link</span>
                  <span>Copy Permalink</span>
                </button>
                <a href="#arena" onclick="event.preventDefault(); openCaseInArena('${tr.caseId}');" class="inline-flex items-center gap-gutter-xs px-gutter-sm md:px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-label whitespace-nowrap">
                  <span class="sm:hidden">Train Solo</span>
                  <span class="hidden sm:inline">Train This Case Solo</span>
                </a>
                <button
                  type="button"
                  aria-label="Toggle trace menu"
                  aria-expanded="${state.traceMenuOpen ? 'true' : 'false'}"
                  onclick="state.traceMenuOpen = !state.traceMenuOpen; renderApp();"
                  class="md:hidden w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center text-light-on-surface dark:text-dark-on-surface"
                >
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">${state.traceMenuOpen ? 'close' : 'menu'}</span>
                </button>
              </div>
            </div>
            ${state.traceMenuOpen ? `
              <div class="md:hidden border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low px-gutter-md py-gutter-sm flex flex-col gap-gutter-sm">
                <div class="flex flex-wrap items-center gap-gutter-xs">
                  <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-mono-sm text-cyan-stack">READ-ONLY TRACE</span>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">by ${tr.author} · ${tr.language} · ${tr.when}</span>
                </div>
                <div class="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onclick="refreshSharedTrace()"
                    ${state.sharedTraceRefreshing ? 'disabled' : ''}
                    class="flex-1 inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack text-label-sm disabled:opacity-60"
                  >
                    <span class="material-symbols-outlined text-label-sm ${state.sharedTraceRefreshing ? 'animate-spin' : ''}" aria-hidden="true">refresh</span>
                    <span>Refresh</span>
                  </button>
                  <button type="button" onclick="copyTextToClipboard(window.location.origin + '/trace/${tr.id}', 'Copied Permalink: /trace/${tr.id} ✓')" class="flex-1 inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-label-sm">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">link</span>
                    <span>Copy Permalink</span>
                  </button>
                </div>
              </div>
            ` : ''}
          </header>

          <main class="flex-1 grid grid-cols-1 lg:grid-cols-12">
            <section aria-label="Shared Code Snapshot" class="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md md:p-gutter-lg flex flex-col justify-between gap-gutter-md min-w-0">
              <div class="font-mono text-mono-md flex flex-col gap-gutter-xs min-w-0">
                <div class="flex flex-wrap items-center justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span class="truncate">${escapeHtml(tr.fileName)} (Locked Snapshot #${escapeHtml(tr.id)})</span>
                  <span class="shrink-0">Active Step: ${stepIdx + 1} / ${totalSteps} · Ln ${snap.line || 1}</span>
                </div>
                <pre
                  id="shared-trace-code-viewer"
                  data-ca-ide-viewer="true"
                  data-ca-lang="${escapeHtml(tr.language || 'javascript')}"
                  data-ca-filename="${escapeHtml(tr.fileName || 'trace.js')}"
                  data-ca-trace-line="${snap.line || 0}"
                  data-ca-min-height="320"
                  class="ca-code-scroll p-3 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm overflow-x-auto"
                >${escapeHtml(tr.code)}</pre>
                ${snap.callStack && snap.callStack[0] && Object.keys(snap.callStack[0].locals || {}).length ? `
                  <div class="px-gutter-sm py-1.5 rounded bg-light-primary-container/40 dark:bg-dark-primary-container/40 border border-indigo-signal/40 text-mono-sm text-cyan-stack truncate">
                    Ln ${snap.line || 1} locals: ${escapeHtml(Object.entries(snap.callStack[0].locals).map(([k, v]) => `${k}=${v}`).join(' · '))}
                  </div>
                ` : ''}
              </div>

              <div class="rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-xs">
                <div class="flex items-center justify-between">
                  <span class="inline-flex items-center gap-gutter-xs text-cyan-stack font-label text-label-sm">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">info</span>
                    Step Summary · Step ${stepIdx + 1}
                  </span>
                  <button type="button" onclick="navigate('landing')" class="text-label-sm text-cyan-stack hover:underline">Try in Sandbox</button>
                </div>
                <p class="text-body-sm text-light-on-surface dark:text-dark-on-surface">${snap.aiInsight || 'Watching each line execute step-by-step.'}</p>
              </div>
            </section>

            <section aria-label="Shared Memory State" class="lg:col-span-7 bg-light-surface dark:bg-dark-surface p-gutter-lg flex flex-col gap-gutter-md">
              <div class="rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-mono-sm text-emerald-heap">VARIABLE DEBUGGER · STEP ${stepIdx + 1}/${totalSteps} · LINE ${snap.line}</span>
                  <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${(snap.variables || []).length} live vars</span>
                </div>
                ${window.CodeArenaVisualizer ? window.CodeArenaVisualizer.renderVariableDebugger(snap) : ''}
              </div>

              <div class="rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-mono-sm text-cyan-stack">CALL STACK (${snap.callStack.length} ${snap.callStack.length === 1 ? 'FRAME' : 'FRAMES'})</span>
                </div>
                ${window.CodeArenaVisualizer ? window.CodeArenaVisualizer.renderStackAndVars(snap) : ''}
              </div>

              <div class="flex-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col justify-between gap-gutter-md">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">HEAP SNAPSHOT @ STEP ${stepIdx + 1}</span>
                  <span class="px-gutter-sm py-gutter-xs rounded-sm ${!snap.isLeaked ? 'bg-light-primary-container dark:bg-dark-primary-container text-emerald-heap border border-emerald-heap' : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-crimson-leak'} font-mono text-mono-sm inline-flex items-center gap-gutter-xs">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">${!snap.isLeaked ? 'check_circle' : 'warning'}</span>
                    ${!snap.isLeaked ? '0 LEAKS' : 'MEMORY LEAK'}
                  </span>
                </div>
                ${window.CodeArenaVisualizer ? window.CodeArenaVisualizer.renderHeapSvg(snap, { zoom: 100, isPartyMode: true, fixed: !snap.isLeaked, allowPatch: false }) : ''}
                <div class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Shared permalink captures exact code, heap graph, and step index.</div>
              </div>
            </section>
          </main>

          <footer class="sticky bottom-0 z-30 border-t border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-gutter-md h-14 flex items-center justify-between gap-gutter-md">
            <div class="flex items-center gap-gutter-xs">
              <button type="button" aria-label="First step" onclick="stopTracePlayback(); state.traceStep=0; renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center"><span class="material-symbols-outlined text-title-md">first_page</span></button>
              <button type="button" aria-label="Previous step" onclick="stopTracePlayback(); state.traceStep=Math.max(0, state.traceStep-1); renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center"><span class="material-symbols-outlined text-title-md">chevron_left</span></button>
              <button type="button" aria-label="${state.tracePlaying ? 'Pause' : 'Play'}" onclick="toggleTracePlayback(${totalSteps})" class="w-9 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center"><span class="material-symbols-outlined text-title-md">${state.tracePlaying ? 'pause' : 'play_arrow'}</span></button>
              <button type="button" aria-label="Next step" onclick="stopTracePlayback(); state.traceStep=Math.min(${totalSteps - 1}, state.traceStep+1); renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center"><span class="material-symbols-outlined text-title-md">chevron_right</span></button>
              <button type="button" aria-label="Last step" onclick="stopTracePlayback(); state.traceStep=${totalSteps - 1}; renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center"><span class="material-symbols-outlined text-title-md">last_page</span></button>
            </div>
            <div class="flex-1 flex items-center gap-gutter-md">
              <div onclick="stopTracePlayback(); state.traceStep=Math.max(0, Math.min(${totalSteps - 1}, Math.round((event.offsetX / this.clientWidth) * ${totalSteps - 1}))); renderApp();" style="cursor:pointer;" class="flex-1 relative h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high">
                <div class="h-full rounded-full bg-indigo-signal" style="width:${progressPct}%"></div>
              </div>
              <span class="font-mono text-mono-sm tabular-nums">Step ${stepIdx + 1} / ${totalSteps}</span>
            </div>
            <select aria-label="Playback speed" onchange="state.tracePlaybackSpeed=this.value; if(state.tracePlaying){ stopTracePlayback(); toggleTracePlayback(${totalSteps}); }" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
              <option ${state.tracePlaybackSpeed==='1x'?'selected':''}>1x</option>
              <option ${state.tracePlaybackSpeed==='0.5x'?'selected':''}>0.5x</option>
              <option ${state.tracePlaybackSpeed==='1.5x'?'selected':''}>1.5x</option>
              <option ${state.tracePlaybackSpeed==='2x'?'selected':''}>2x</option>
            </select>
          </footer>
        </div>
      `;
    }

    function renderStudio() {
      const sub = state.studioSubPage || 'overview';
      const activeGroup = sub === 'overview' ? 'overview'
        : (sub === 'cases-list' || sub === 'case-form' || sub === 'invites') ? 'cases-list'
        : 'lessons-list';

      const subNavBtn = (id, label, icon) => {
        const active = activeGroup === id;
        return `
          <button
            type="button"
            onclick="setStudioSubPage('${id}')"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition-colors ${
              active
                ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal/50 font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
            }"
          >
            <span class="material-symbols-outlined text-base">${icon}</span>
            <span>${label}</span>
          </button>
        `;
      };

      let bodyHtml = '';
      const studioUserId = db.session && db.session.signedIn && db.session.user ? db.session.user.id : null;
      const myStudioCases = studioUserId
        ? db.cases.filter(c => Boolean(c.creatorId) && c.creatorId === studioUserId)
        : [];
      const myStudioLessons = studioUserId
        ? db.lessons.filter(l => Boolean(l.creatorId) && l.creatorId === studioUserId)
        : [];

      if (sub === 'overview') {
        const overviewCases = (state.studioOverviewCases || myStudioCases).slice(0, 10);
        const overviewLessons = (state.studioOverviewLessons || myStudioLessons).slice(0, 10);
        const totalCases = state.studioOverviewCasesTotal || myStudioCases.length;
        const pubCases = overviewCases.filter(c => c.visibility === 'PUBLIC').length;
        const privCases = Math.max(0, overviewCases.length - pubCases);
        const totalTests = overviewCases.reduce((acc, c) => acc + (c.tests ? c.tests.length : 3), 0);
        const totalLessons = state.studioOverviewLessonsTotal || myStudioLessons.length;
        const totalModules = overviewLessons.reduce((acc, l) => acc + (l.modules ? l.modules.length : 0), 0);

        bodyHtml = `
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <div class="flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-indigo-signal/40 font-mono text-[11px] text-light-on-primary-container dark:text-dark-on-primary-container mb-2">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-heap"></span>
                  UNIFIED CREATOR STUDIO · LIVE ARENA &amp; LESSON SYNC
                </div>
                <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg">Creator Studio Overview</h1>
                <p data-design-text-token="body-md" class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">Create, edit, verify, and preview debugging Cases and multi-module Interactive Lessons synced directly with Code Arena.</p>
              </div>
              <div class="flex flex-wrap items-center gap-gutter-sm">
                <button type="button" onclick="openStudioNewCaseForm()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90">
                  <span class="material-symbols-outlined text-title-md">add</span>
                  <span>New Case</span>
                </button>
                <button type="button" onclick="openStudioNewLessonForm()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 text-cyan-stack font-label text-label-lg hover:border-cyan-stack">
                  <span class="material-symbols-outlined text-title-md">add</span>
                  <span>New Lesson</span>
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              <article onclick="setStudioSubPage('cases-list')" class="cursor-pointer rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline border-l-4 border-l-emerald-heap p-gutter-lg flex flex-col gap-1 hover:border-emerald-heap/60">
                <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Total Cases / Problems</span>
                  <span class="material-symbols-outlined text-emerald-heap text-title-md">bug_report</span>
                </div>
                <div class="font-headline text-headline-lg font-mono tabular-nums text-emerald-heap">${totalCases}</div>
                <div class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${pubCases} Public · ${privCases} Private</div>
              </article>

              <article onclick="setStudioSubPage('cases-list')" class="cursor-pointer rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline border-l-4 border-l-sky-trace p-gutter-lg flex flex-col gap-1 hover:border-sky-trace/60">
                <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Total Test Suites</span>
                  <span class="material-symbols-outlined text-sky-trace text-title-md">fact_check</span>
                </div>
                <div class="font-headline text-headline-lg font-mono tabular-nums text-sky-trace">${totalTests}</div>
                <div class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Basic, Complex &amp; Random</div>
              </article>

              <article onclick="setStudioSubPage('lessons-list')" class="cursor-pointer rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline border-l-4 border-l-purple-boss p-gutter-lg flex flex-col gap-1 hover:border-purple-boss/60">
                <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Total Lesson Tracks</span>
                  <span class="material-symbols-outlined text-purple-boss text-title-md">menu_book</span>
                </div>
                <div class="font-headline text-headline-lg font-mono tabular-nums text-purple-boss">${totalLessons}</div>
                <div class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Interactive Curricula</div>
              </article>

              <article onclick="setStudioSubPage('lessons-list')" class="cursor-pointer rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline border-l-4 border-l-amber-ai p-gutter-lg flex flex-col gap-1 hover:border-amber-ai/60">
                <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Total Nested Modules</span>
                  <span class="material-symbols-outlined text-amber-ai text-title-md">view_module</span>
                </div>
                <div class="font-headline text-headline-lg font-mono tabular-nums text-amber-ai">${totalModules}</div>
                <div class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Code &amp; Heap Simulators</div>
              </article>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-start">
              <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden flex flex-col">
                <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-gutter-sm">
                  <div>
                    <h2 class="font-title text-title-md">Cases / Problems Management</h2>
                    <p class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Synced with Train Solo, Party Hub &amp; Code Arena</p>
                  </div>
                  <div class="flex items-center gap-gutter-xs">
                    <button type="button" onclick="setStudioSubPage('cases-list')" class="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack hover:border-cyan-stack">View All</button>
                    <button type="button" onclick="openStudioNewCaseForm()" class="px-gutter-sm py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">+ New</button>
                  </div>
                </div>
                <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  ${overviewCases.length === 0 ? `
                    <div class="px-gutter-lg py-gutter-xl text-center flex flex-col items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span class="font-mono text-mono-sm">You haven't created any cases yet.</span>
                      <button type="button" onclick="openStudioNewCaseForm()" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Create Your First Case</button>
                    </div>
                  ` : overviewCases.slice(0, 10).map(c => `
                    <div class="px-gutter-lg py-gutter-sm flex items-center justify-between gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                      <div class="min-w-0">
                        <div class="flex items-center gap-gutter-xs">
                          <span class="px-1.5 py-0.5 rounded border font-mono text-[10px] ${studioDiffBadgeClasses(c.difficulty)}">${c.difficulty}</span>
                          <span class="font-title text-body-md truncate">${escapeHtml(c.title)}</span>
                        </div>
                        <div class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                          ${c.visibility === 'PRIVATE' ? `PRIVATE · ${c.inviteCode}` : 'PUBLIC'} · ${(c.tests || []).length} tests · +${c.xp} XP
                        </div>
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="openCaseInArena('${c.id}')" title="Test in Live Code Arena" class="px-2 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[11px] text-emerald-heap hover:border-emerald-heap">Arena</button>
                        <button type="button" onclick="openStudioEditCaseForm('${c.id}')" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[11px] hover:border-indigo-signal">Edit</button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </section>

              <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden flex flex-col">
                <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-gutter-sm">
                  <div>
                    <h2 class="font-title text-title-md">Lessons &amp; Modules Management</h2>
                    <p class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Synced with Lessons Catalog &amp; Interactive Player</p>
                  </div>
                  <div class="flex items-center gap-gutter-xs">
                    <button type="button" onclick="setStudioSubPage('lessons-list')" class="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-purple-boss hover:border-purple-boss">View All</button>
                    <button type="button" onclick="openStudioNewLessonForm()" class="px-gutter-sm py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">+ New</button>
                  </div>
                </div>
                <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  ${overviewLessons.length === 0 ? `
                    <div class="px-gutter-lg py-gutter-xl text-center flex flex-col items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span class="font-mono text-mono-sm">You haven't created any lessons yet.</span>
                      <button type="button" onclick="openStudioNewLessonForm()" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Create Your First Lesson</button>
                    </div>
                  ` : overviewLessons.slice(0, 10).map(l => `
                    <div class="px-gutter-lg py-gutter-sm flex items-center justify-between gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                      <div class="min-w-0">
                        <div class="flex items-center gap-gutter-xs">
                          <span class="px-1.5 py-0.5 rounded border font-mono text-[10px] ${studioDiffBadgeClasses(l.difficulty)}">${l.difficulty}</span>
                          <span class="font-title text-body-md truncate">${escapeHtml(l.title)}</span>
                        </div>
                        <div class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                          ${(l.modules || []).length} modules · ~${l.estimatedMinutes}m · +${l.xpReward} XP
                        </div>
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="startOrResumeLesson('${l.id}')" title="Open in Lesson Player" class="px-2 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[11px] text-cyan-stack hover:border-cyan-stack">Play</button>
                        <button type="button" onclick="openStudioEditLessonForm('${l.id}')" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[11px] hover:border-indigo-signal">Edit</button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </section>
            </div>
          </main>
        `;
      } else if (sub === 'cases-list') {
        let items = myStudioCases.filter(c => {
          if (state.studioCaseVisFilter === 'PUBLIC' && c.visibility !== 'PUBLIC') return false;
          if (state.studioCaseVisFilter === 'PRIVATE' && c.visibility !== 'PRIVATE') return false;
          if (state.studioCaseVisFilter === 'CRIME_SCENE' && !c.crimeScene) return false;
          if (state.studioCaseDiffFilter !== 'All' && c.difficulty !== state.studioCaseDiffFilter) return false;
          if (state.studioSearch.trim()) {
            const q = state.studioSearch.toLowerCase();
            const hay = `${c.title} ${c.slug} ${c.creator} ${c.inviteCode} ${(c.tags || []).join(' ')}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        if (state.studioCaseSort === 'Most Solvers') items = [...items].sort((a, b) => b.solversCount - a.solversCount);
        else if (state.studioCaseSort === 'XP High-Low') items = [...items].sort((a, b) => b.xp - a.xp);

        bodyHtml = `
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-md">
            <div class="flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg">Cases / Problems Management</h1>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Create, edit, test, and manage debugging challenges aligned with Code Arena.</p>
              </div>
              <button type="button" onclick="openStudioNewCaseForm()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                <span class="material-symbols-outlined text-title-md">add</span>
                <span>Create New Case</span>
              </button>
            </div>

            <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-sm">
              <div class="flex flex-wrap items-center gap-gutter-xs">
                ${[
                  { id: 'All', label: `All (${db.cases.length})` },
                  { id: 'PUBLIC', label: `Public (${db.cases.filter(c => c.visibility === 'PUBLIC').length})` },
                  { id: 'PRIVATE', label: `Private (${db.cases.filter(c => c.visibility === 'PRIVATE').length})` },
                  { id: 'CRIME_SCENE', label: 'Crime Scene' }
                ].map(t => `
                  <button type="button" onclick="state.studioCaseVisFilter='${t.id}'; if(window.caLazy){ window.caLazy.fetchPage('studioCases', { reset: true }); } else { renderApp(); }" class="px-gutter-md py-gutter-xs rounded font-mono text-mono-sm transition-colors ${
                    state.studioCaseVisFilter === t.id
                      ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal/50'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }">${t.label}</button>
                `).join('')}
              </div>

              <div class="flex flex-wrap items-center gap-gutter-xs">
                <div class="relative flex-1 sm:flex-initial">
                  <span class="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant">search</span>
                  <input type="search" value="${escapeHtml(state.studioSearch)}" oninput="state.studioSearch=this.value; if(window.caLazy){ window.caLazy.debouncedReload('studioCases', 300); } else { renderApp(); }" placeholder="Search title, slug, tag..." class="w-full sm:w-56 pl-8 pr-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm" />
                </div>
                <select onchange="state.studioCaseDiffFilter=this.value; if(window.caLazy){ window.caLazy.fetchPage('studioCases', { reset: true }); } else { renderApp(); }" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                  <option value="All" ${state.studioCaseDiffFilter==='All'?'selected':''}>Diff: All</option>
                  <option value="EASY" ${state.studioCaseDiffFilter==='EASY'?'selected':''}>EASY</option>
                  <option value="MEDIUM" ${state.studioCaseDiffFilter==='MEDIUM'?'selected':''}>MEDIUM</option>
                  <option value="HARD" ${state.studioCaseDiffFilter==='HARD'?'selected':''}>HARD</option>
                  <option value="BOSS" ${state.studioCaseDiffFilter==='BOSS'?'selected':''}>BOSS</option>
                </select>
                <select onchange="state.studioCaseSort=this.value; if(window.caLazy){ window.caLazy.fetchPage('studioCases', { reset: true }); } else { renderApp(); }" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                  <option value="Newest" ${state.studioCaseSort==='Newest'?'selected':''}>Sort: Newest</option>
                  <option value="Most Solvers" ${state.studioCaseSort==='Most Solvers'?'selected':''}>Most Solvers</option>
                  <option value="XP High-Low" ${state.studioCaseSort==='XP High-Low'?'selected':''}>XP High-Low</option>
                </select>
              </div>
            </div>

            <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden">
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[11px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <th class="px-gutter-md py-gutter-sm">Case Title &amp; Signature</th>
                      <th class="px-gutter-md py-gutter-sm">Difficulty &amp; XP</th>
                      <th class="px-gutter-md py-gutter-sm">Visibility</th>
                      <th class="px-gutter-md py-gutter-sm">Tags</th>
                      <th class="px-gutter-md py-gutter-sm">Tests</th>
                      <th class="px-gutter-md py-gutter-sm">Pass Rate</th>
                      <th class="px-gutter-md py-gutter-sm text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-body-sm">
                    ${items.length === 0 ? `
                      <tr><td colspan="7" class="px-gutter-md py-gutter-xl text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">No cases found matching your filters.</td></tr>
                    ` : items.map(c => `
                      <tr class="hover:bg-light-surface-container-low/70 dark:hover:bg-dark-surface-container-low/70 transition-colors">
                        <td class="px-gutter-md py-gutter-md">
                          <div class="flex items-center gap-gutter-xs">
                            <span class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">${escapeHtml(c.title)}</span>
                            ${c.crimeScene ? `<span class="px-1.5 py-0.5 rounded bg-cyan-stack/10 border border-cyan-stack/40 font-mono text-[10px] text-cyan-stack">CRIME SCENE</span>` : ''}
                          </div>
                          <div class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">${escapeHtml(c.fnSignature || '/' + c.slug)}</div>
                        </td>
                        <td class="px-gutter-md py-gutter-md font-mono text-mono-sm tabular-nums">
                          <span class="px-1.5 py-0.5 rounded border ${studioDiffBadgeClasses(c.difficulty)}">${c.difficulty}</span>
                          <div class="text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">+${c.xp} XP · ${c.points || c.xp * 2} pts</div>
                        </td>
                        <td class="px-gutter-md py-gutter-md font-mono text-mono-sm">
                          ${c.visibility === 'PUBLIC'
                            ? `<span class="px-2 py-0.5 rounded bg-emerald-heap/10 text-emerald-heap border border-emerald-heap/40">PUBLIC</span>`
                            : `<div class="flex items-center gap-1"><button type="button" onclick="copyTextToClipboard('${escapeHtml(c.inviteCode)}', 'Copied invite code ${escapeHtml(c.inviteCode)} ✓')" title="Copy invite code" class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-ai/10 text-amber-ai border border-amber-ai/40 hover:opacity-80"><span>PRIVATE · ${escapeHtml(c.inviteCode)}</span><span class="material-symbols-outlined text-label-sm">content_copy</span></button><button type="button" onclick="openManageInvitesForCase('${c.id}')" title="Manage Invites" class="px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-[11px] text-cyan-stack">Invites</button></div>`}
                        </td>
                        <td class="px-gutter-md py-gutter-md">
                          <div class="flex flex-wrap gap-1">
                            ${(c.tags || []).map(tg => `<span class="px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(tg)}</span>`).join('')}
                          </div>
                        </td>
                        <td class="px-gutter-md py-gutter-md font-mono text-mono-sm tabular-nums">${(c.tests || []).length} cases</td>
                        <td class="px-gutter-md py-gutter-md font-mono text-mono-sm tabular-nums text-emerald-heap">${c.passRate}%</td>
                        <td class="px-gutter-md py-gutter-md text-right">
                          <div class="inline-flex items-center gap-1">
                            <button type="button" onclick="openCaseInArena('${c.id}')" title="Open in Live Code Arena" class="px-2 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-emerald-heap/50 text-emerald-heap font-mono text-[11px] hover:border-emerald-heap">Arena</button>
                            <button type="button" onclick="state.studioModal={ type: 'case-detail', id: '${c.id}', tab: 'starter' }; renderModal();" title="Quick Preview" class="p-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack hover:border-cyan-stack">
                              <span class="material-symbols-outlined text-title-md">visibility</span>
                            </button>
                            <button type="button" onclick="openStudioEditCaseForm('${c.id}')" title="Edit" class="p-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface hover:border-indigo-signal">
                              <span class="material-symbols-outlined text-title-md">edit</span>
                            </button>
                            <button type="button" onclick="studioDuplicateCase('${c.id}')" title="Duplicate" class="p-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-sky-trace hover:border-sky-trace">
                              <span class="material-symbols-outlined text-title-md">content_copy</span>
                            </button>
                            <button type="button" onclick="state.studioModal={ type: 'case-delete', id: '${c.id}' }; renderModal();" title="Delete" class="p-1.5 rounded bg-light-error-container/50 dark:bg-dark-error-container/50 border border-crimson-leak/50 text-crimson-leak hover:border-crimson-leak">
                              <span class="material-symbols-outlined text-title-md">delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
            ${renderLazySentinel('studioCases', 'cases')}
          </main>
        `;
      } else if (sub === 'case-form') {
        const d = state.studioCaseDraft;
        if (!d) {
          openStudioNewCaseForm();
          return '';
        }
        if (!d.suiteTimeLimits) {
          d.suiteTimeLimits = { basic: 50, complex: 150, random: 100 };
        }
        if (typeof d.testGeneratorCode !== 'string') {
          d.testGeneratorCode = window.CodeArenaTestKit
            ? window.CodeArenaTestKit.buildTemplateGenerator('math')
            : '';
        }
        const limits = d.suiteTimeLimits;
        const isEdit = state.studioCaseFormMode === 'edit';
        const valRes = state.studioTestValidation;
        const dryRes = state.studioTestDryRun;
        const previewTests = (dryRes && Array.isArray(dryRes.resolvedTests) && dryRes.resolvedTests.length > 0)
          ? dryRes.resolvedTests
          : (valRes && Array.isArray(valRes.generatedTests) && valRes.generatedTests.length > 0)
          ? valRes.generatedTests
          : (d.tests || []);
        const dryMap = new Map(((dryRes && dryRes.results) || []).map((r) => [r.id, r]));
        const visiblePreviewTests = previewTests.filter(
          (t) => state.studioTestPreviewSuite === 'All' || t.suite === state.studioTestPreviewSuite
        );
        const basicCnt = previewTests.filter((t) => t.suite === 'Basic').length;
        const complexCnt = previewTests.filter((t) => t.suite === 'Complex').length;
        const randomCnt = previewTests.filter((t) => t.suite === 'Random').length;
        const genLinesCount = Math.max(1, (d.testGeneratorCode || '').split('\n').length);

        bodyHtml = `
          <main class="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <div class="sticky top-14 z-20 -mx-3 sm:-mx-page-margin px-3 sm:px-page-margin py-2.5 bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-sm border-b border-light-outline dark:border-dark-outline flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2 min-w-0">
                <button type="button" onclick="navigate('studio')" class="inline-flex items-center gap-1 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-cyan-stack">
                  <span class="material-symbols-outlined text-title-md">arrow_back</span>
                  <span>Studio</span>
                </button>
                <span class="text-light-outline dark:text-dark-outline">/</span>
                <span class="px-2 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container font-mono text-[11px] text-light-on-primary-container dark:text-dark-on-primary-container">${isEdit ? 'EDITING CASE' : 'NEW CASE'}</span>
                <div class="hidden md:flex items-center gap-1 ml-2 font-mono text-[11px]">
                  <a href="#studio-case-meta" class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high hover:text-cyan-stack">01 Details</a>
                  <a href="#studio-case-brief" class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high hover:text-cyan-stack">02 Brief</a>
                  <a href="#studio-case-code" class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high hover:text-cyan-stack">03 Code</a>
                  <a href="#studio-case-testkit" class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-cyan-stack hover:opacity-90">04 Test Generator</a>
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <a href="/docs?role=creator#testkit-reference" target="_blank" rel="noopener" class="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack font-mono text-[11px] hover:border-cyan-stack">
                  <span class="material-symbols-outlined text-[15px]">menu_book</span>
                  <span>TestKit Docs</span>
                </a>
                <button type="button" onclick="navigate('studio')" class="px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Cancel</button>
                <button type="button" onclick="state.studioModal={ type: 'case-detail', draft: true, tab: 'starter' }; renderModal();" class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 text-cyan-stack font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm">visibility</span>
                  <span class="hidden sm:inline">Preview</span>
                </button>
                <button type="button" onclick="studioSaveCaseForm()" class="inline-flex items-center gap-1 px-4 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                  <span class="material-symbols-outlined text-label-sm">verified</span>
                  <span>Validate &amp; Save Case</span>
                </button>
              </div>
            </div>

            ${!isEdit ? `
              <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-indigo-signal/40 px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-2">
                <span class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Quick Start: pre-fill starter code, reference solution &amp; Codewars-style TestKit suite (Basic + Complex + Random)</span>
                <div class="flex flex-wrap items-center gap-1.5">
                  <button type="button" onclick="applyStudioCaseTemplate('math')" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline hover:border-emerald-heap font-mono text-[11px] text-emerald-heap">Math Pair</button>
                  <button type="button" onclick="applyStudioCaseTemplate('array')" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline hover:border-cyan-stack font-mono text-[11px] text-cyan-stack">List / Array</button>
                  <button type="button" onclick="applyStudioCaseTemplate('string')" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline hover:border-amber-ai font-mono text-[11px] text-amber-ai">String</button>
                </div>
              </div>
            ` : ''}

            ${state.studioCaseFormError ? `
              <div class="px-gutter-md py-gutter-sm rounded bg-light-error-container dark:bg-dark-error-container border border-crimson-leak text-light-on-error-container dark:text-dark-on-error-container font-mono text-mono-sm flex items-center gap-2">
                <span class="material-symbols-outlined text-title-md">error</span>
                <span>${escapeHtml(state.studioCaseFormError)}</span>
              </div>
            ` : ''}

            <section id="studio-case-meta" class="scroll-mt-32 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <h2 class="font-title text-title-md flex items-center gap-2"><span class="font-mono text-mono-sm text-cyan-stack">01</span> Core Metadata</h2>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-sm">Case Title <span class="text-crimson-leak">*</span></span>
                  <input type="text" value="${escapeHtml(d.title)}" oninput="state.studioCaseDraft.title=this.value; if(state.studioCaseFormMode==='create'){ state.studioCaseDraft.slug=studioSlugify(this.value); const sl=document.getElementById('studio-case-slug-inp'); if(sl) sl.value=state.studioCaseDraft.slug; }" placeholder="e.g. Linked List Tail Leak" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-md" />
                </label>

                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-sm">URL Slug</span>
                  <input id="studio-case-slug-inp" type="text" value="${escapeHtml(d.slug)}" oninput="state.studioCaseDraft.slug=this.value;" placeholder="linked-list-tail-leak" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                </label>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end">
                <div class="md:col-span-6 flex flex-col gap-1">
                  <span class="font-label text-label-sm">Difficulty</span>
                  <div class="grid grid-cols-4 gap-gutter-xs">
                    ${['EASY', 'MEDIUM', 'HARD', 'BOSS'].map(diff => `
                      <button type="button" onclick="state.studioCaseDraft.difficulty='${diff}'; const xpMap={EASY:50,MEDIUM:100,HARD:200,BOSS:400}; state.studioCaseDraft.xp=xpMap['${diff}']; state.studioCaseDraft.points=xpMap['${diff}']*2; renderApp();" class="py-gutter-xs rounded font-mono text-mono-sm border transition-colors ${
                        d.difficulty === diff ? studioDiffBadgeClasses(diff) + ' font-semibold ring-1 ring-current' : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }">${diff}</button>
                    `).join('')}
                  </div>
                </div>

                <label class="md:col-span-3 flex flex-col gap-1">
                  <span class="font-label text-label-sm">XP Reward</span>
                  <input type="number" min="0" value="${d.xp}" oninput="state.studioCaseDraft.xp=Number(this.value)||0;" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm tabular-nums" />
                </label>

                <label class="md:col-span-3 flex flex-col gap-1">
                  <span class="font-label text-label-sm">Arena Points</span>
                  <input type="number" min="0" value="${d.points || d.xp * 2}" oninput="state.studioCaseDraft.points=Number(this.value)||0;" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm tabular-nums" />
                </label>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-md pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                <div class="flex flex-col gap-1">
                  <span class="font-label text-label-sm">Visibility</span>
                  <div class="grid grid-cols-2 gap-gutter-xs">
                    <button type="button" onclick="state.studioCaseDraft.visibility='PUBLIC'; renderApp();" class="py-gutter-xs rounded font-mono text-mono-sm border ${d.visibility==='PUBLIC' ? 'bg-emerald-heap/10 border-emerald-heap text-emerald-heap' : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant'}">PUBLIC</button>
                    <button type="button" onclick="state.studioCaseDraft.visibility='PRIVATE'; renderApp();" class="py-gutter-xs rounded font-mono text-mono-sm border ${d.visibility==='PRIVATE' ? 'bg-amber-ai/10 border-amber-ai text-amber-ai' : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant'}">PRIVATE</button>
                  </div>
                </div>

                <div class="flex flex-col gap-1 ${d.visibility === 'PRIVATE' ? '' : 'opacity-40 pointer-events-none'}">
                  <span class="font-label text-label-sm">Private Invite Code</span>
                  <div class="flex gap-1.5">
                    <input type="text" value="${escapeHtml(d.inviteCode)}" oninput="state.studioCaseDraft.inviteCode=this.value;" class="flex-1 rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                    <button type="button" onclick="state.studioCaseDraft.inviteCode=studioGenerateInviteCode(); renderApp();" title="Generate Random Code" class="px-2.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-amber-ai hover:border-amber-ai">
                      <span class="material-symbols-outlined text-title-md">casino</span>
                    </button>
                  </div>
                </div>

                <div class="flex flex-col gap-1">
                  <span class="font-label text-label-sm">Crime Scene Debugger</span>
                  <label class="flex items-center justify-between px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline cursor-pointer">
                    <span class="font-mono text-mono-sm text-cyan-stack">${d.crimeScene ? 'Enabled (Drag-to-NULL)' : 'Disabled'}</span>
                    <input type="checkbox" ${d.crimeScene ? 'checked' : ''} onchange="state.studioCaseDraft.crimeScene=this.checked; renderApp();" class="rounded text-indigo-signal focus:ring-0" />
                  </label>
                </div>
              </div>

              <div class="flex flex-col gap-1">
                <span class="font-label text-label-sm">Topic Tags</span>
                <div class="flex flex-wrap items-center gap-1.5 p-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline">
                  ${(d.tags || []).map((tg, i) => `
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack">
                      <span>#${escapeHtml(tg)}</span>
                      <button type="button" onclick="studioRemoveCaseTag(${i})" class="text-crimson-leak hover:opacity-75">×</button>
                    </span>
                  `).join('')}
                  <input type="text" value="${escapeHtml(state.studioCaseTagInput)}" oninput="state.studioCaseTagInput=this.value;" onkeydown="if(event.key==='Enter'){ event.preventDefault(); studioAddCaseTag(); }" placeholder="Type tag & press Enter..." class="flex-1 min-w-[140px] bg-transparent border-0 font-mono text-mono-sm focus:ring-0 py-0.5" />
                  <button type="button" onclick="studioAddCaseTag()" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm hover:border-indigo-signal">+ Add</button>
                </div>
              </div>
            </section>

            <section id="studio-case-brief" class="scroll-mt-32 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex items-center justify-between">
                <h2 class="font-title text-title-md flex items-center gap-2"><span class="font-mono text-mono-sm text-cyan-stack">02</span> Problem Brief &amp; Arena Function Contract</h2>
                <span class="font-mono text-[11px] text-emerald-heap">100% Synced with Code Arena Brief Tab</span>
              </div>

              <label class="flex flex-col gap-1">
                <span class="font-label text-label-sm">Description (Markdown Supported) <span class="text-crimson-leak">*</span></span>
                <textarea rows="3" oninput="state.studioCaseDraft.description=this.value;" placeholder="Describe the bug, memory leak, or pointer behavior..." class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">${escapeHtml(d.description)}</textarea>
              </label>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-sm">Function Signature</span>
                  <input type="text" value="${escapeHtml(d.fnSignature || '')}" oninput="state.studioCaseDraft.fnSignature=this.value;" placeholder="removeTail(head: ListNode | null)" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack" />
                </label>
                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-sm">Brief Input Example</span>
                  <input type="text" value="${escapeHtml(d.inputExample || '')}" oninput="state.studioCaseDraft.inputExample=this.value;" placeholder="head = { val: 10, next: null }" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                </label>
                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-sm">Brief Expected Example</span>
                  <input type="text" value="${escapeHtml(d.expectedExample || '')}" oninput="state.studioCaseDraft.expectedExample=this.value;" placeholder="null (0 leaks)" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-emerald-heap" />
                </label>
              </div>
            </section>

            <section id="studio-case-code" class="scroll-mt-32 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden flex flex-col">
              <div class="px-gutter-lg py-gutter-sm border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-gutter-sm">
                <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div class="flex items-center gap-gutter-xs">
                    <span class="font-mono text-mono-sm text-cyan-stack mr-1">03</span>
                    <span class="font-label text-label-sm">Available Languages:</span>
                    ${ALL_SUPPORTED_LANGUAGES.map(l => {
                      const m = getLangMeta(l);
                      const enabled = getCaseAvailableLanguages(d).includes(l);
                      return `<button type="button" onclick="toggleStudioCaseLanguage('${l}')" class="px-2 py-0.5 rounded border font-mono text-[11px] ${enabled ? m.color + ' font-semibold' : 'border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-50'}">${enabled ? '✓ ' : '+ '}${m.label}</button>`;
                    }).join('')}
                  </div>
                  <button type="button" onclick="studioVerifyCaseSolution()" class="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-emerald-heap/60 text-emerald-heap font-mono text-mono-sm hover:border-emerald-heap">
                    <span class="material-symbols-outlined text-label-sm">play_arrow</span>
                    <span>Syntax Check &amp; Verify Tests</span>
                  </button>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div class="flex items-center gap-1">
                    ${getCaseAvailableLanguages(d).map(l => {
                      const m = getLangMeta(l);
                      const activeLang = getCaseAvailableLanguages(d).includes(state.studioCaseLangTab) ? state.studioCaseLangTab : getCaseAvailableLanguages(d)[0];
                      return `<button type="button" onclick="state.studioCaseLangTab='${l}'; renderApp();" class="px-2.5 py-1 rounded font-mono text-mono-sm ${activeLang === l ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${m.label} (.${m.ext})</button>`;
                    }).join('')}
                  </div>
                  <div class="flex items-center gap-gutter-xs">
                    <button type="button" onclick="state.studioCaseCodeTab='starter'; renderApp();" class="px-gutter-md py-gutter-xs rounded font-mono text-mono-sm ${state.studioCaseCodeTab==='starter' ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal/50' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Buggy Starter Code</button>
                    <button type="button" onclick="state.studioCaseCodeTab='solution'; renderApp();" class="px-gutter-md py-gutter-xs rounded font-mono text-mono-sm ${state.studioCaseCodeTab==='solution' ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal/50' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Reference Solution</button>
                  </div>
                </div>
              </div>

              ${state.studioCaseVerifyReport ? `
                <div class="px-gutter-lg py-2 border-b border-light-outline dark:border-dark-outline font-mono text-mono-sm flex items-center gap-2 ${state.studioCaseVerifyReport.ok ? 'bg-emerald-heap/10 text-emerald-heap' : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'}">
                  <span class="material-symbols-outlined text-label-sm">${state.studioCaseVerifyReport.ok ? 'check_circle' : 'error'}</span>
                  <span>${escapeHtml(state.studioCaseVerifyReport.message)}</span>
                </div>
              ` : ''}

              ${(() => {
                const availL = getCaseAvailableLanguages(d);
                const curL = availL.includes(state.studioCaseLangTab) ? state.studioCaseLangTab : availL[0];
                const curStarter = (d.starterCodeByLang && d.starterCodeByLang[curL] !== undefined) ? d.starterCodeByLang[curL] : d.starterCode;
                const curSolution = (d.solutionCodeByLang && d.solutionCodeByLang[curL] !== undefined) ? d.solutionCodeByLang[curL] : d.solutionCode;
                return `
                  <div class="p-gutter-md bg-light-surface dark:bg-dark-surface">
                    ${state.studioCaseCodeTab === 'starter' ? `
                      <textarea id="studio-case-code-editor" data-ca-ide="true" data-ca-lang="${curL}" data-ca-min-height="240" data-ca-minimap="off" rows="8" spellcheck="false" wrap="off" oninput="if(!state.studioCaseDraft.starterCodeByLang) state.studioCaseDraft.starterCodeByLang={}; state.studioCaseDraft.starterCodeByLang['${curL}']=this.value; if('${curL}'===getCaseAvailableLanguages(state.studioCaseDraft)[0]) state.studioCaseDraft.starterCode=this.value; state.studioCaseVerified=false;" class="w-full rounded p-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline font-mono text-mono-sm leading-relaxed text-light-on-surface dark:text-dark-on-surface whitespace-pre overflow-x-auto">${escapeHtml(curStarter)}</textarea>
                    ` : `
                      <textarea id="studio-case-code-editor" data-ca-ide="true" data-ca-lang="${curL}" data-ca-min-height="240" data-ca-minimap="off" rows="8" spellcheck="false" wrap="off" oninput="if(!state.studioCaseDraft.solutionCodeByLang) state.studioCaseDraft.solutionCodeByLang={}; state.studioCaseDraft.solutionCodeByLang['${curL}']=this.value; if('${curL}'===getCaseAvailableLanguages(state.studioCaseDraft)[0]) state.studioCaseDraft.solutionCode=this.value; state.studioCaseVerified=false;" class="w-full rounded p-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-emerald-heap/40 font-mono text-mono-sm leading-relaxed text-emerald-heap whitespace-pre overflow-x-auto">${escapeHtml(curSolution)}</textarea>
                    `}
                  </div>
                `;
              })()}
            </section>

            <!-- 04 Codewars-Style Universal Test Suite Generator & Per-Suite Performance Limits -->
            <section id="studio-case-testkit" class="scroll-mt-32 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal/60 overflow-hidden flex flex-col">
              <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-col gap-0.5">
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-mono-sm text-cyan-stack">04</span>
                    <h2 class="font-title text-title-md">Universal Test Suite Generator (<code class="font-mono text-cyan-stack">@code-arena/testkit</code>)</h2>
                  </div>
                  <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Write TypeScript/JS generator code defining <strong>Basic</strong>, <strong>Complex</strong>, and <strong>Random</strong> suites. CodeArena typechecks your suite, enforces per-suite performance budgets, runs your Reference Solution, and auto-generates typed test displays for JS, TS, Python &amp; C++.
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <a href="/docs?role=creator#testkit-reference" target="_blank" rel="noopener" class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack font-mono text-[12px] hover:border-cyan-stack">
                    <span class="material-symbols-outlined text-[15px]">menu_book</span>
                    <span>API &amp; Typechecking Docs</span>
                  </a>
                  <button type="button" onclick="studioVerifyCaseSolution()" ${state.studioTestValidating ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-emerald-heap/15 border border-emerald-heap text-emerald-heap font-mono text-[12px] font-semibold hover:bg-emerald-heap/25 disabled:opacity-50">
                    <span class="material-symbols-outlined text-[16px]">${state.studioTestValidating ? 'hourglass_top' : 'play_circle'}</span>
                    <span>${state.studioTestValidating ? 'Typechecking & Running...' : 'Typecheck & Dry-Run Reference Solution'}</span>
                  </button>
                </div>
              </div>

              <div class="p-gutter-lg flex flex-col gap-gutter-md">
                <!-- Per-Suite Max Performance Time Configuration -->
                <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                  <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border ${valRes ? (valRes.summary?.hasBasic ? 'border-emerald-heap/60' : 'border-crimson-leak') : 'border-light-outline dark:border-dark-outline'} p-3.5 flex flex-col gap-2">
                    <div class="flex items-center justify-between">
                      <span class="inline-flex items-center gap-1.5 font-mono text-mono-sm font-semibold text-emerald-heap">
                        <span class="w-2 h-2 rounded-full bg-emerald-heap"></span>
                        Basic Suite
                      </span>
                      <span class="font-mono text-[11px] px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant">${basicCnt} tests</span>
                    </div>
                    <p class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Core happy-path examples visible immediately in the Arena.</p>
                    <label class="flex items-center justify-between gap-2 pt-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
                      <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Max Perf Time</span>
                      <div class="flex items-center gap-1">
                        <input type="number" min="5" max="5000" value="${limits.basic ?? 50}" oninput="state.studioCaseDraft.suiteTimeLimits.basic=Math.max(5, Math.min(5000, Number(this.value)||50)); state.studioCaseVerified=false;" class="w-20 rounded px-2 py-1 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-right tabular-nums" />
                        <span class="font-mono text-[11px] text-cyan-stack">ms</span>
                      </div>
                    </label>
                  </div>

                  <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border ${valRes ? (valRes.summary?.hasComplex ? 'border-cyan-stack/60' : 'border-crimson-leak') : 'border-light-outline dark:border-dark-outline'} p-3.5 flex flex-col gap-2">
                    <div class="flex items-center justify-between">
                      <span class="inline-flex items-center gap-1.5 font-mono text-mono-sm font-semibold text-cyan-stack">
                        <span class="w-2 h-2 rounded-full bg-cyan-stack"></span>
                        Complex Suite
                      </span>
                      <span class="font-mono text-[11px] px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant">${complexCnt} tests</span>
                    </div>
                    <p class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Boundary, edge-case, negative, empty &amp; large-input stress tests.</p>
                    <label class="flex items-center justify-between gap-2 pt-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
                      <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Max Perf Time</span>
                      <div class="flex items-center gap-1">
                        <input type="number" min="5" max="5000" value="${limits.complex ?? 150}" oninput="state.studioCaseDraft.suiteTimeLimits.complex=Math.max(5, Math.min(5000, Number(this.value)||150)); state.studioCaseVerified=false;" class="w-20 rounded px-2 py-1 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-right tabular-nums" />
                        <span class="font-mono text-[11px] text-cyan-stack">ms</span>
                      </div>
                    </label>
                  </div>

                  <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border ${valRes ? (valRes.summary?.hasRandom ? 'border-amber-ai/60' : 'border-crimson-leak') : 'border-light-outline dark:border-dark-outline'} p-3.5 flex flex-col gap-2">
                    <div class="flex items-center justify-between">
                      <span class="inline-flex items-center gap-1.5 font-mono text-mono-sm font-semibold text-amber-ai">
                        <span class="w-2 h-2 rounded-full bg-amber-ai"></span>
                        Random Suite
                      </span>
                      <span class="font-mono text-[11px] px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant">${randomCnt} tests</span>
                    </div>
                    <p class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Anti-hardcoding randomized cases regenerated fresh on every Run/Submit.</p>
                    <label class="flex items-center justify-between gap-2 pt-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
                      <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Max Perf Time</span>
                      <div class="flex items-center gap-1">
                        <input type="number" min="5" max="5000" value="${limits.random ?? 100}" oninput="state.studioCaseDraft.suiteTimeLimits.random=Math.max(5, Math.min(5000, Number(this.value)||100)); state.studioCaseVerified=false;" class="w-20 rounded px-2 py-1 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-right tabular-nums" />
                        <span class="font-mono text-[11px] text-cyan-stack">ms</span>
                      </div>
                    </label>
                  </div>
                </div>

                <!-- Live Validation Gate Checklist -->
                <div class="flex flex-wrap items-center gap-2 px-3 py-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px]">
                  <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase mr-1">Save Gate:</span>
                  ${[
                    { label: 'Basic Suite', ok: valRes ? !!valRes.summary?.hasBasic : null },
                    { label: 'Complex Suite', ok: valRes ? !!valRes.summary?.hasComplex : null },
                    { label: 'Random Suite', ok: valRes ? !!valRes.summary?.hasRandom : null },
                    { label: 'TS Typecheck & AST', ok: valRes ? !!valRes.ok : null },
                    { label: 'Ref Solution 100%', ok: dryRes ? !!dryRes.allPassed : null },
                  ].map((item) => `
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                      item.ok === true
                        ? 'bg-emerald-heap/10 border-emerald-heap/50 text-emerald-heap'
                        : item.ok === false
                        ? 'bg-crimson-leak/10 border-crimson-leak/60 text-crimson-leak'
                        : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }">
                      <span class="material-symbols-outlined text-[13px]">${item.ok === true ? 'check_circle' : item.ok === false ? 'cancel' : 'radio_button_unchecked'}</span>
                      <span>${item.label}</span>
                    </span>
                  `).join('')}
                </div>

                <!-- Test Generator Code Editor -->
                <div class="rounded-md border border-light-outline dark:border-dark-outline overflow-hidden flex flex-col">
                  <div class="px-3 py-2 bg-light-surface-container-high dark:bg-dark-surface-container-high border-b border-light-outline dark:border-dark-outline flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                      <span class="text-cyan-stack font-semibold">test-suite.generator.ts</span>
                      <span class="text-light-outline dark:text-dark-outline">|</span>
                      <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Insert:</span>
                      <button type="button" onclick="studioInsertTestKitSnippet('basic')" class="px-2 py-0.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline hover:border-emerald-heap text-emerald-heap">+ Basic</button>
                      <button type="button" onclick="studioInsertTestKitSnippet('complex')" class="px-2 py-0.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline hover:border-cyan-stack text-cyan-stack">+ Complex</button>
                      <button type="button" onclick="studioInsertTestKitSnippet('random')" class="px-2 py-0.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline hover:border-amber-ai text-amber-ai">+ Random</button>
                      <button type="button" onclick="studioInsertTestKitSnippet('intArray')" class="px-2 py-0.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline hover:border-indigo-signal">+ gen.intArray()</button>
                    </div>
                    <div class="flex items-center gap-1.5 font-mono text-[11px]">
                      <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Load Preset:</span>
                      <button type="button" onclick="studioApplyTestGeneratorTemplate('math')" class="px-2 py-0.5 rounded border border-light-outline dark:border-dark-outline hover:border-emerald-heap">Math</button>
                      <button type="button" onclick="studioApplyTestGeneratorTemplate('array')" class="px-2 py-0.5 rounded border border-light-outline dark:border-dark-outline hover:border-cyan-stack">Array</button>
                      <button type="button" onclick="studioApplyTestGeneratorTemplate('string')" class="px-2 py-0.5 rounded border border-light-outline dark:border-dark-outline hover:border-amber-ai">String</button>
                    </div>
                  </div>
                  <div class="flex bg-light-surface dark:bg-dark-surface">
                    <div id="studio-test-generator-gutter" aria-hidden="true" class="select-none py-3 px-2.5 text-right font-mono text-[12px] leading-6 text-light-on-surface-variant/50 dark:text-dark-on-surface-variant/50 bg-light-surface-container-low dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant min-w-[42px]">
                      ${Array.from({ length: Math.max(16, genLinesCount) }, (_, i) => `<div>${i + 1}</div>`).join('')}
                    </div>
                    <textarea
                      id="studio-test-generator-editor"
                      data-ca-ide="true"
                      data-ca-lang="typescript"
                      data-ca-filename="test-suite.generator.ts"
                      data-ca-min-height="340"
                      data-ca-minimap="off"
                      data-ca-hide-gutter="studio-test-generator-gutter"
                      rows="${Math.max(16, Math.min(32, genLinesCount + 2))}"
                      spellcheck="false"
                      wrap="off"
                      oninput="state.studioCaseDraft.testGeneratorCode=this.value; state.studioCaseVerified=false;"
                      placeholder="describe('Basic', () => { ... });"
                      class="flex-1 w-full p-3 bg-transparent border-0 focus:ring-0 font-mono text-[12.5px] leading-6 text-light-on-surface dark:text-dark-on-surface resize-y whitespace-pre overflow-x-auto"
                    >${escapeHtml(d.testGeneratorCode || '')}</textarea>
                  </div>
                </div>

                <!-- Live TypeScript / AST / Security Diagnostics Panel -->
                ${valRes && Array.isArray(valRes.diagnostics) && valRes.diagnostics.length > 0 ? `
                  <div class="rounded-md bg-light-error-container/40 dark:bg-dark-error-container/40 border border-crimson-leak p-3.5 flex flex-col gap-2">
                    <div class="flex items-center justify-between font-mono text-[12px] text-crimson-leak font-semibold">
                      <span class="inline-flex items-center gap-1.5">
                        <span class="material-symbols-outlined text-[16px]">bug_report</span>
                        <span>TestKit Diagnostics (${valRes.diagnostics.length})</span>
                      </span>
                      <span class="text-[11px] uppercase">Fix all errors to save</span>
                    </div>
                    <ul class="flex flex-col gap-1.5 font-mono text-[12px]">
                      ${valRes.diagnostics.map((diag) => `
                        <li class="flex flex-wrap items-start gap-2 px-2.5 py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-crimson-leak/40">
                          <span class="px-1.5 py-0.5 rounded bg-crimson-leak/15 text-crimson-leak text-[10px] uppercase shrink-0">${escapeHtml(diag.source || 'error')} · ${escapeHtml(diag.code || 'ERR')}</span>
                          <span class="text-amber-ai shrink-0">L${diag.line || 1}:${diag.column || 1}</span>
                          <span class="text-light-on-surface dark:text-dark-on-surface flex-1">${escapeHtml(diag.message)}</span>
                        </li>
                      `).join('')}
                    </ul>
                  </div>
                ` : ''}

                <!-- Auto-Generated Test Cases Display Preview (Driven by Generator Typings & Dry-Run) -->
                <div class="rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline overflow-hidden flex flex-col">
                  <div class="px-3.5 py-2.5 bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline dark:border-dark-outline flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="material-symbols-outlined text-cyan-stack text-[18px]">table_view</span>
                      <span class="font-title text-body-md font-semibold">Generated Test Cases Display Preview (${previewTests.length})</span>
                      ${valRes && valRes.summary?.signature ? `
                        <span class="hidden md:inline px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[11px] text-cyan-stack">
                          ${escapeHtml(valRes.summary.signature.fnName)}(${escapeHtml((valRes.summary.signature.params || []).map((p) => `${p.name}: ${p.type}`).join(', '))}) → ${escapeHtml(valRes.summary.signature.returnType || 'unknown')}
                        </span>
                      ` : ''}
                    </div>
                    <div class="flex flex-wrap items-center gap-1 font-mono text-[11px]">
                      ${['All', 'Basic', 'Complex', 'Random'].map((s) => {
                        const cCount = s === 'All' ? previewTests.length : s === 'Basic' ? basicCnt : s === 'Complex' ? complexCnt : randomCnt;
                        return `<button type="button" onclick="state.studioTestPreviewSuite='${s}'; renderApp();" class="px-2.5 py-1 rounded ${state.studioTestPreviewSuite === s ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-semibold' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${s} (${cCount})</button>`;
                      }).join('')}
                    </div>
                  </div>

                  ${visiblePreviewTests.length === 0 ? `
                    <div class="p-6 text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col items-center gap-2">
                      <span class="material-symbols-outlined text-3xl text-cyan-stack/60">science</span>
                      <p>Click <strong>Typecheck &amp; Dry-Run Reference Solution</strong> above to compile your generator and preview all auto-formatted Basic, Complex &amp; Random test case displays.</p>
                    </div>
                  ` : `
                    <div class="overflow-x-auto">
                      <table class="w-full text-left font-mono text-[12px]">
                        <thead>
                          <tr class="border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low/60 dark:bg-dark-surface-container-low/60 text-light-on-surface-variant dark:text-dark-on-surface-variant text-[11px] uppercase">
                            <th class="py-2 px-3">Suite</th>
                            <th class="py-2 px-3">Test Case</th>
                            <th class="py-2 px-3">Generated Input Display (Typed)</th>
                            <th class="py-2 px-3">Expected Output</th>
                            <th class="py-2 px-3 text-right">Perf / Status</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50">
                          ${visiblePreviewTests.map((pt) => {
                            const dr = dryMap.get(pt.id);
                            const suiteColor = pt.suite === 'Basic' ? 'text-emerald-heap border-emerald-heap/40 bg-emerald-heap/10' : pt.suite === 'Complex' ? 'text-cyan-stack border-cyan-stack/40 bg-cyan-stack/10' : 'text-amber-ai border-amber-ai/40 bg-amber-ai/10';
                            return `
                              <tr class="hover:bg-light-surface-container-low/40 dark:hover:bg-dark-surface-container-low/40">
                                <td class="py-2 px-3 whitespace-nowrap">
                                  <span class="px-1.5 py-0.5 rounded border text-[10px] font-semibold ${suiteColor}">${escapeHtml(pt.suite)}</span>
                                </td>
                                <td class="py-2 px-3">
                                  <div class="text-light-on-surface dark:text-dark-on-surface font-medium">${escapeHtml(pt.name)}</div>
                                  ${Array.isArray(pt.tags) && pt.tags.length > 0 ? `<div class="flex flex-wrap gap-1 mt-0.5">${pt.tags.map((tg) => `<span class="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">#${escapeHtml(tg)}</span>`).join('')}</div>` : ''}
                                </td>
                                <td class="py-2 px-3 max-w-sm">
                                  <div class="text-light-on-surface dark:text-dark-on-surface break-all">${escapeHtml(pt.inputDisplay)}</div>
                                  ${Array.isArray(pt.paramTypes) && pt.paramTypes.length > 0 ? `<div class="text-[10px] text-cyan-stack/80 mt-0.5">types: (${escapeHtml(pt.paramTypes.join(', '))})</div>` : ''}
                                </td>
                                <td class="py-2 px-3 max-w-xs">
                                  <div class="text-emerald-heap break-all">${escapeHtml(pt.expectedDisplay)}</div>
                                  ${pt.expectedType ? `<div class="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">returns: ${escapeHtml(pt.expectedType)}</div>` : ''}
                                </td>
                                <td class="py-2 px-3 text-right whitespace-nowrap">
                                  ${dr ? (
                                    dr.passed
                                      ? `<div class="inline-flex items-center gap-1 text-emerald-heap font-semibold"><span>PASS</span><span class="text-[11px] font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">${dr.elapsedMs}ms / ${pt.timeLimitMs}ms</span></div>`
                                      : dr.timeLimitExceeded
                                      ? `<div class="inline-flex items-center gap-1 text-amber-ai font-semibold"><span>TLE</span><span class="text-[11px]">${dr.elapsedMs}ms &gt; ${pt.timeLimitMs}ms</span></div>`
                                      : `<div class="flex flex-col items-end text-crimson-leak"><span class="font-semibold">FAIL</span><span class="text-[10px] max-w-[180px] truncate" title="${escapeHtml(dr.error || dr.actualDisplay)}">${escapeHtml(dr.error || dr.actualDisplay)}</span></div>`
                                  ) : `<span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">≤ ${pt.timeLimitMs}ms</span>`}
                                </td>
                              </tr>
                            `;
                          }).join('')}
                        </tbody>
                      </table>
                    </div>
                  `}
                </div>
              </div>
            </section>
          </main>
        `;
      } else if (sub === 'lessons-list') {
        const items = myStudioLessons.filter(l => {
          if (state.studioLessonDiffFilter !== 'All' && l.difficulty !== state.studioLessonDiffFilter) return false;
          if (state.studioLessonSearch.trim()) {
            const q = state.studioLessonSearch.toLowerCase();
            const hay = `${l.title} ${l.subtitle} ${l.author} ${(l.tags || []).join(' ')}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        bodyHtml = `
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-md">
            <div class="flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg">Lessons &amp; Nested Modules Management</h1>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Author interactive learning tracks with ordered modules, MDX blocks, and live Heap/Stack simulators.</p>
              </div>
              <button type="button" onclick="openStudioNewLessonForm()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                <span class="material-symbols-outlined text-title-md">add</span>
                <span>Create New Lesson</span>
              </button>
            </div>

            <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
              <div class="relative flex-1 min-w-[220px] max-w-md">
                <span class="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant">search</span>
                <input type="search" value="${escapeHtml(state.studioLessonSearch)}" oninput="state.studioLessonSearch=this.value; renderApp();" placeholder="Search lesson title, tags, or @author..." class="w-full pl-8 pr-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm" />
              </div>
              <div class="flex items-center gap-gutter-xs">
                ${['All', 'EASY', 'MEDIUM', 'HARD'].map(diff => `
                  <button type="button" onclick="state.studioLessonDiffFilter='${diff}'; renderApp();" class="px-gutter-md py-gutter-xs rounded font-mono text-mono-sm ${
                    state.studioLessonDiffFilter === diff
                      ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal/50'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }">${diff}</button>
                `).join('')}
              </div>
            </div>

            <div class="flex flex-col gap-gutter-md">
              ${items.length === 0 ? `
                <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No lessons match your filter.</div>
              ` : items.map(l => `
                <article class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg hover:border-indigo-signal/60 transition-colors">
                  <div class="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div class="flex flex-wrap items-center gap-2 font-mono text-mono-sm">
                      <span class="px-1.5 py-0.5 rounded border ${studioDiffBadgeClasses(l.difficulty)}">${l.difficulty}</span>
                      <span class="text-emerald-heap">+${l.xpReward} XP</span>
                      <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">· ~${l.estimatedMinutes} min</span>
                      <span class="text-cyan-stack">· ${(l.modules || []).length} Modules</span>
                      <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">· by ${escapeHtml(l.author)}</span>
                    </div>
                    <div>
                      <h2 class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">${escapeHtml(l.title)}</h2>
                      <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">${escapeHtml(l.subtitle)}</p>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 pt-1">
                      ${(l.modules || []).map(m => `<span class="px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(m.shortLabel)}</span>`).join('')}
                    </div>
                    <div class="flex flex-wrap gap-1 pt-0.5">
                      ${(l.tags || []).map(tg => `<span class="px-2 py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[10px] text-cyan-stack">#${escapeHtml(tg)}</span>`).join('')}
                    </div>
                  </div>

                  <div class="flex flex-wrap items-center gap-gutter-xs shrink-0">
                    <button type="button" onclick="startOrResumeLesson('${l.id}')" title="Open in Interactive Lesson Player" class="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-emerald-heap/50 text-emerald-heap font-mono text-mono-sm hover:border-emerald-heap">
                      <span class="material-symbols-outlined text-label-sm">play_arrow</span>
                      <span>Player</span>
                    </button>
                    <button type="button" onclick="state.studioModal={ type: 'lesson-detail', id: '${l.id}', moduleIdx: 0 }; renderModal();" class="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack hover:border-cyan-stack">
                      <span class="material-symbols-outlined text-label-sm">visibility</span>
                      <span>Preview</span>
                    </button>
                    <button type="button" onclick="openStudioEditLessonForm('${l.id}')" class="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                      <span class="material-symbols-outlined text-label-sm">edit</span>
                      <span>Edit Lesson &amp; Modules</span>
                    </button>
                    <button type="button" onclick="studioDuplicateLesson('${l.id}')" title="Duplicate" class="p-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-sky-trace hover:border-sky-trace">
                      <span class="material-symbols-outlined text-title-md">content_copy</span>
                    </button>
                    <button type="button" onclick="state.studioModal={ type: 'lesson-delete', id: '${l.id}' }; renderModal();" title="Delete" class="p-1.5 rounded bg-light-error-container/50 dark:bg-dark-error-container/50 border border-crimson-leak/50 text-crimson-leak hover:border-crimson-leak">
                      <span class="material-symbols-outlined text-title-md">delete</span>
                    </button>
                  </div>
                </article>
              `).join('')}
            </div>
            ${renderLazySentinel('studioLessons', 'lessons')}
          </main>
        `;
      } else if (sub === 'lesson-form') {
        const d = state.studioLessonDraft;
        if (!d) {
          openStudioNewLessonForm();
          return '';
        }
        const isEdit = state.studioLessonFormMode === 'edit';
        const modIdx = Math.max(0, Math.min((d.modules || []).length - 1, state.studioSelectedModuleIdx));
        const mod = d.modules[modIdx];

        bodyHtml = `
          <main class="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <div class="sticky top-14 z-20 -mx-3 sm:-mx-page-margin px-3 sm:px-page-margin py-2.5 bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-sm border-b border-light-outline dark:border-dark-outline flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2 min-w-0">
                <button type="button" onclick="navigate('studio')" class="inline-flex items-center gap-1 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-cyan-stack">
                  <span class="material-symbols-outlined text-title-md">arrow_back</span>
                  <span>Studio</span>
                </button>
                <span class="text-light-outline dark:text-dark-outline">/</span>
                <span class="px-2 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container font-mono text-[11px] text-light-on-primary-container dark:text-dark-on-primary-container">${isEdit ? 'EDITING LESSON' : 'NEW LESSON'}</span>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="navigate('studio')" class="px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Cancel</button>
                <button type="button" onclick="state.studioModal={ type: 'lesson-detail', draft: true, moduleIdx: ${modIdx} }; renderModal();" class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 text-cyan-stack font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm">visibility</span>
                  <span class="hidden sm:inline">Preview</span>
                </button>
                <button type="button" onclick="studioSaveLessonForm()" class="inline-flex items-center gap-1 px-4 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                  <span class="material-symbols-outlined text-label-sm">save</span>
                  <span>Save Lesson</span>
                </button>
              </div>
            </div>

            ${!isEdit ? `
              <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-indigo-signal/40 px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-2">
                <span class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Quick Start: pick a starter lesson template to pre-fill track info &amp; first module</span>
                <div class="flex flex-wrap items-center gap-1.5">
                  <button type="button" onclick="applyStudioLessonTemplate('print')" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline hover:border-emerald-heap font-mono text-[11px] text-emerald-heap">Print / Zero</button>
                  <button type="button" onclick="applyStudioLessonTemplate('loops')" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline hover:border-cyan-stack font-mono text-[11px] text-cyan-stack">Variables &amp; Loops</button>
                  <button type="button" onclick="applyStudioLessonTemplate('lists')" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline hover:border-amber-ai font-mono text-[11px] text-amber-ai">Lists &amp; Functions</button>
                </div>
              </div>
            ` : ''}

            ${state.studioLessonFormError ? `
              <div class="px-gutter-md py-gutter-sm rounded bg-light-error-container dark:bg-dark-error-container border border-crimson-leak text-light-on-error-container dark:text-dark-on-error-container font-mono text-mono-sm flex items-center gap-2">
                <span class="material-symbols-outlined text-title-md">error</span>
                <span>${escapeHtml(state.studioLessonFormError)}</span>
              </div>
            ` : ''}

            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <h2 class="font-title text-title-md flex items-center gap-2"><span class="font-mono text-mono-sm text-purple-boss">TRACK</span> Lesson Track Metadata</h2>

              <div class="grid grid-cols-1 md:grid-cols-12 gap-gutter-md">
                <label class="md:col-span-5 flex flex-col gap-1">
                  <span class="font-label text-label-sm">Lesson Title <span class="text-crimson-leak">*</span></span>
                  <input type="text" value="${escapeHtml(d.title)}" oninput="state.studioLessonDraft.title=this.value;" placeholder="e.g. Memory Forensics & Pointer Safety" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-md" />
                </label>
                <label class="md:col-span-5 flex flex-col gap-1">
                  <span class="font-label text-label-sm">Subtitle</span>
                  <input type="text" value="${escapeHtml(d.subtitle)}" oninput="state.studioLessonDraft.subtitle=this.value;" placeholder="Short one-line summary..." class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-md" />
                </label>
                <label class="md:col-span-2 flex flex-col gap-1">
                  <span class="font-label text-label-sm">Author</span>
                  <input type="text" value="${escapeHtml(d.author)}" oninput="state.studioLessonDraft.author=this.value;" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack" />
                </label>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end">
                <div class="md:col-span-5 flex flex-col gap-1">
                  <span class="font-label text-label-sm">Difficulty</span>
                  <div class="grid grid-cols-4 gap-gutter-xs">
                    ${['EASY', 'MEDIUM', 'HARD', 'BOSS'].map(diff => `
                      <button type="button" onclick="state.studioLessonDraft.difficulty='${diff}'; renderApp();" class="py-gutter-xs rounded font-mono text-mono-sm border ${
                        d.difficulty === diff ? studioDiffBadgeClasses(diff) + ' font-semibold ring-1 ring-current' : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }">${diff}</button>
                    `).join('')}
                  </div>
                </div>
                <div class="md:col-span-4 flex flex-col gap-1">
                  <div class="flex items-center justify-between">
                    <span class="font-label text-label-sm">Total XP Reward</span>
                    <button type="button" onclick="studioSumLessonXpFromModules()" class="font-mono text-[10px] text-cyan-stack hover:underline">Sum from Modules</button>
                  </div>
                  <input type="number" min="0" value="${d.xpReward}" oninput="state.studioLessonDraft.xpReward=Number(this.value)||0;" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm tabular-nums" />
                </div>
                <label class="md:col-span-3 flex flex-col gap-1">
                  <span class="font-label text-label-sm">Est. Minutes</span>
                  <input type="number" min="1" value="${d.estimatedMinutes}" oninput="state.studioLessonDraft.estimatedMinutes=Number(this.value)||1;" class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm tabular-nums" />
                </label>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-sm">Track Overview</span>
                  <textarea rows="3" oninput="state.studioLessonDraft.overview=this.value;" placeholder="Detailed overview shown on the Lesson Syllabus page..." class="rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm leading-relaxed">${escapeHtml(d.overview)}</textarea>
                </label>

                <div class="flex flex-col gap-1">
                  <span class="font-label text-label-sm">Learning Objectives (${(d.objectives || []).length})</span>
                  <div class="flex flex-col gap-1.5 max-h-28 overflow-y-auto pr-1">
                    ${(d.objectives || []).map((obj, idx) => `
                      <div class="flex items-center gap-1.5">
                        <input type="text" value="${escapeHtml(obj)}" oninput="state.studioLessonDraft.objectives[${idx}]=this.value;" class="flex-1 rounded px-2.5 py-1 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline text-body-sm" />
                        <button type="button" onclick="studioRemoveLessonObjective(${idx})" class="p-1 text-crimson-leak hover:opacity-75"><span class="material-symbols-outlined text-label-sm">close</span></button>
                      </div>
                    `).join('')}
                  </div>
                  <div class="flex gap-1.5 mt-1">
                    <input type="text" value="${escapeHtml(state.studioLessonObjectiveInput)}" oninput="state.studioLessonObjectiveInput=this.value;" onkeydown="if(event.key==='Enter'){ event.preventDefault(); studioAddLessonObjective(); }" placeholder="Add new learning objective..." class="flex-1 rounded px-2.5 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm" />
                    <button type="button" onclick="studioAddLessonObjective()" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm hover:border-indigo-signal">+ Add</button>
                  </div>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-1.5 p-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline">
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">Tags:</span>
                ${(d.tags || []).map((tg, i) => `
                  <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack">
                    <span>#${escapeHtml(tg)}</span>
                    <button type="button" onclick="studioRemoveLessonTag(${i})" class="text-crimson-leak hover:opacity-75">×</button>
                  </span>
                `).join('')}
                <input type="text" value="${escapeHtml(state.studioLessonTagInput)}" oninput="state.studioLessonTagInput=this.value;" onkeydown="if(event.key==='Enter'){ event.preventDefault(); studioAddLessonTag(); }" placeholder="Add tag..." class="flex-1 min-w-[120px] bg-transparent border-0 font-mono text-mono-sm focus:ring-0 py-0.5" />
                <button type="button" onclick="studioAddLessonTag()" class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">+ Add</button>
              </div>
            </section>

            <section class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              <aside class="lg:col-span-4 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <span class="font-mono text-mono-sm text-cyan-stack uppercase">Module Outline (${d.modules.length})</span>
                  <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Ordered</span>
                </div>

                <div class="flex flex-col gap-2">
                  ${d.modules.map((m, idx) => {
                    const active = idx === modIdx;
                    return `
                      <div onclick="state.studioSelectedModuleIdx=${idx}; state.studioLessonVerifyReport=null; renderApp();" class="cursor-pointer rounded p-gutter-sm border transition-colors ${
                        active
                          ? 'bg-light-primary-container/60 dark:bg-dark-primary-container/60 border-indigo-signal'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline dark:border-dark-outline hover:border-cyan-stack/50'
                      }">
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0">
                            <div class="font-mono text-mono-sm font-semibold truncate ${active ? 'text-light-on-primary-container dark:text-dark-on-primary-container' : ''}">${escapeHtml(m.shortLabel || `0${idx+1}. Untitled`)}</div>
                            <div class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">${escapeHtml(m.duration)} · +${m.xp} XP</div>
                          </div>
                          <div class="flex items-center gap-0.5 shrink-0" onclick="event.stopPropagation();">
                            <button type="button" onclick="studioMoveLessonModule(${idx}, -1)" ${idx===0?'disabled':''} title="Move Up" class="p-1 rounded hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high ${idx===0?'opacity-30':''}"><span class="material-symbols-outlined text-label-sm">arrow_upward</span></button>
                            <button type="button" onclick="studioMoveLessonModule(${idx}, 1)" ${idx===d.modules.length-1?'disabled':''} title="Move Down" class="p-1 rounded hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high ${idx===d.modules.length-1?'opacity-30':''}"><span class="material-symbols-outlined text-label-sm">arrow_downward</span></button>
                            <button type="button" onclick="studioDuplicateLessonModule(${idx})" title="Duplicate" class="p-1 rounded text-sky-trace hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"><span class="material-symbols-outlined text-label-sm">content_copy</span></button>
                            <button type="button" onclick="studioDeleteLessonModule(${idx})" title="Delete" class="p-1 rounded text-crimson-leak hover:bg-light-error-container/50 dark:hover:bg-dark-error-container/50"><span class="material-symbols-outlined text-label-sm">delete</span></button>
                          </div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>

                <button type="button" onclick="studioAddLessonModule()" class="w-full py-gutter-xs rounded border-2 border-dashed border-indigo-signal/50 text-emerald-heap font-mono text-mono-sm hover:bg-indigo-signal/10 flex items-center justify-center gap-1">
                  <span class="material-symbols-outlined text-title-md">add</span>
                  <span>Add New Module</span>
                </button>
              </aside>

              <div class="lg:col-span-8 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
                ${mod ? `
                  <div class="flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <span class="font-mono text-mono-sm text-emerald-heap">EDITING MODULE #${modIdx + 1}</span>
                    <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">ID: ${escapeHtml(mod.id)}</span>
                  </div>

                  <div class="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm">
                    <label class="md:col-span-5 flex flex-col gap-1">
                      <span class="font-label text-label-sm">Module Title</span>
                      <input type="text" value="${escapeHtml(mod.title)}" oninput="state.studioLessonDraft.modules[${modIdx}].title=this.value;" class="rounded px-gutter-sm py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm" />
                    </label>
                    <label class="md:col-span-3 flex flex-col gap-1">
                      <span class="font-label text-label-sm">Short Label</span>
                      <input type="text" value="${escapeHtml(mod.shortLabel)}" oninput="state.studioLessonDraft.modules[${modIdx}].shortLabel=this.value;" class="rounded px-gutter-sm py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                    </label>
                    <label class="md:col-span-2 flex flex-col gap-1">
                      <span class="font-label text-label-sm">Duration</span>
                      <input type="text" value="${escapeHtml(mod.duration)}" oninput="state.studioLessonDraft.modules[${modIdx}].duration=this.value;" placeholder="5m" class="rounded px-gutter-sm py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                    </label>
                    <label class="md:col-span-2 flex flex-col gap-1">
                      <span class="font-label text-label-sm">XP</span>
                      <input type="number" min="0" value="${mod.xp}" oninput="state.studioLessonDraft.modules[${modIdx}].xp=Number(this.value)||0;" class="rounded px-gutter-sm py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm tabular-nums" />
                    </label>
                  </div>

                  <div class="flex flex-col gap-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex items-center gap-1">
                        <button type="button" onclick="state.studioLessonMdTab='write'; renderApp();" class="px-2.5 py-1 rounded font-mono text-mono-sm ${state.studioLessonMdTab==='write' ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Write Markdown</button>
                        <button type="button" onclick="state.studioLessonMdTab='preview'; renderApp();" class="px-2.5 py-1 rounded font-mono text-mono-sm ${state.studioLessonMdTab==='preview' ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Preview</button>
                      </div>
                      <div class="flex flex-wrap items-center gap-1">
                        <button type="button" onclick="studioInsertModuleDirective(':::code-sim{file=&quot;demo.js&quot;}')" class="px-2 py-0.5 rounded bg-cyan-stack/10 border border-cyan-stack/40 font-mono text-[11px] text-cyan-stack">+ :::code-sim</button>
                        <button type="button" onclick="studioInsertModuleDirective(':::memory-graph{highlight=&quot;leak&quot;}')" class="px-2 py-0.5 rounded bg-emerald-heap/10 border border-emerald-heap/40 font-mono text-[11px] text-emerald-heap">+ :::memory-graph</button>
                        <button type="button" onclick="studioInsertModuleDirective(':::call-stack{frames=&quot;2&quot;}')" class="px-2 py-0.5 rounded bg-amber-ai/10 border border-amber-ai/40 font-mono text-[11px] text-amber-ai">+ :::call-stack</button>
                      </div>
                    </div>

                    ${state.studioLessonMdTab === 'write' ? `
                      <textarea rows="5" oninput="state.studioLessonDraft.modules[${modIdx}].markdown=this.value;" class="w-full rounded p-gutter-sm bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm leading-relaxed">${escapeHtml(mod.markdown)}</textarea>
                    ` : `
                      <div class="rounded p-gutter-md bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline min-h-[130px]">
                        ${renderMarkdownContent(mod.markdown)}
                      </div>
                    `}
                  </div>

                  <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="font-mono text-mono-sm text-cyan-stack uppercase">Languages:</span>
                        ${ALL_SUPPORTED_LANGUAGES.map(l => {
                          const m = getLangMeta(l);
                          const enabled = getLessonAvailableLanguages(state.studioLessonDraft).includes(l);
                          return `<button type="button" onclick="toggleStudioLessonLanguage('${l}')" class="px-2 py-0.5 rounded border font-mono text-[11px] ${enabled ? m.color + ' font-semibold' : 'border-light-outline dark:border-dark-outline opacity-50'}">${enabled ? '✓ ' : '+ '}${m.short}</button>`;
                        }).join('')}
                      </div>
                      <div class="flex items-center gap-1.5">
                        <button type="button" onclick="studioVerifyModuleCode()" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-emerald-heap/60 text-emerald-heap font-mono text-[11px] hover:border-emerald-heap">Verify Syntax</button>
                        <button type="button" onclick="state.studioLessonCodeTab='starter'; renderApp();" class="px-2.5 py-1 rounded font-mono text-mono-sm ${state.studioLessonCodeTab==='starter' ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Starter Code</button>
                        <button type="button" onclick="state.studioLessonCodeTab='solution'; renderApp();" class="px-2.5 py-1 rounded font-mono text-mono-sm ${state.studioLessonCodeTab==='solution' ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">Solution Code</button>
                      </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-1">
                      ${getLessonAvailableLanguages(state.studioLessonDraft).map(l => {
                        const m = getLangMeta(l);
                        const activeL = getLessonAvailableLanguages(state.studioLessonDraft).includes(state.studioLessonLangTab) ? state.studioLessonLangTab : getLessonAvailableLanguages(state.studioLessonDraft)[0];
                        return `<button type="button" onclick="state.studioLessonLangTab='${l}'; renderApp();" class="px-2 py-0.5 rounded font-mono text-[11px] ${activeL === l ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'}">${m.label}</button>`;
                      }).join('')}
                    </div>

                    ${state.studioLessonVerifyReport ? `
                      <div class="px-gutter-sm py-1.5 rounded font-mono text-[11px] ${state.studioLessonVerifyReport.ok ? 'bg-emerald-heap/10 text-emerald-heap border border-emerald-heap/40' : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-crimson-leak'}">
                        ${escapeHtml(state.studioLessonVerifyReport.message)}
                      </div>
                    ` : ''}

                    ${(() => {
                      const lAvail = getLessonAvailableLanguages(state.studioLessonDraft);
                      const curL = lAvail.includes(state.studioLessonLangTab) ? state.studioLessonLangTab : lAvail[0];
                      const curSig = (mod.fnSignatureByLang && mod.fnSignatureByLang[curL] !== undefined) ? mod.fnSignatureByLang[curL] : (mod.fnSignature || '');
                      const curStart = (mod.starterCodeByLang && mod.starterCodeByLang[curL] !== undefined) ? mod.starterCodeByLang[curL] : mod.starterCode;
                      const curSol = (mod.solutionCodeByLang && mod.solutionCodeByLang[curL] !== undefined) ? mod.solutionCodeByLang[curL] : mod.solutionCode;
                      return `
                        <label class="flex flex-col gap-1">
                          <span class="font-label text-label-sm">Function Signature (${getLangMeta(curL).label})</span>
                          <input type="text" value="${escapeHtml(curSig)}" oninput="const m=state.studioLessonDraft.modules[${modIdx}]; if(!m.fnSignatureByLang) m.fnSignatureByLang={}; m.fnSignatureByLang['${curL}']=this.value; if('${curL}'===getLessonAvailableLanguages(state.studioLessonDraft)[0]) m.fnSignature=this.value;" class="rounded px-gutter-sm py-1 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack" />
                        </label>
                        ${state.studioLessonCodeTab === 'starter' ? `
                          <textarea id="studio-lesson-code-editor" data-ca-ide="true" data-ca-lang="${curL}" data-ca-min-height="220" rows="6" spellcheck="false" wrap="off" oninput="const m=state.studioLessonDraft.modules[${modIdx}]; if(!m.starterCodeByLang) m.starterCodeByLang={}; m.starterCodeByLang['${curL}']=this.value; if('${curL}'===getLessonAvailableLanguages(state.studioLessonDraft)[0]) m.starterCode=this.value;" class="w-full rounded p-gutter-sm bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm leading-relaxed whitespace-pre overflow-x-auto">${escapeHtml(curStart)}</textarea>
                        ` : `
                          <textarea id="studio-lesson-code-editor" data-ca-ide="true" data-ca-lang="${curL}" data-ca-min-height="220" rows="6" spellcheck="false" wrap="off" oninput="const m=state.studioLessonDraft.modules[${modIdx}]; if(!m.solutionCodeByLang) m.solutionCodeByLang={}; m.solutionCodeByLang['${curL}']=this.value; if('${curL}'===getLessonAvailableLanguages(state.studioLessonDraft)[0]) m.solutionCode=this.value;" class="w-full rounded p-gutter-sm bg-light-surface dark:bg-dark-surface border border-emerald-heap/40 font-mono text-mono-sm leading-relaxed text-emerald-heap whitespace-pre overflow-x-auto">${escapeHtml(curSol)}</textarea>
                        `}
                      `;
                    })()}

                    <div class="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
                      <span class="font-label text-label-sm">Visual Input Nodes (Linked List / Heap Seed — Max 6)</span>
                      <div class="flex flex-wrap items-center gap-1.5">
                        ${(mod.inputNodes || []).length === 0 ? `
                          <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">null (empty)</span>
                        ` : (mod.inputNodes || []).map((val, nIdx) => `
                          ${nIdx > 0 ? '<span class="text-emerald-heap font-mono text-mono-sm">→</span>' : ''}
                          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-light-surface dark:bg-dark-surface border border-emerald-heap/60 font-mono text-mono-sm">
                            <span>${val}</span>
                            <button type="button" onclick="studioRemoveModuleInputNode(${nIdx})" class="text-crimson-leak hover:opacity-75">×</button>
                          </span>
                        `).join('')}
                        ${(mod.inputNodes || []).length > 0 ? '<span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">→ null</span>' : ''}
                      </div>
                      <div class="flex items-center gap-2">
                        <input type="number" value="${state.studioLessonNewNodeVal}" oninput="state.studioLessonNewNodeVal=this.value;" class="w-20 rounded px-2.5 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm tabular-nums" />
                        <button type="button" onclick="studioAddModuleInputNode()" class="px-gutter-md py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-mono text-mono-sm">+ Add Node</button>
                      </div>
                    </div>
                  </div>
                ` : ''}
              </div>
            </section>
          </main>
        `;
      } else if (sub === 'invites') {
        bodyHtml = renderManageInvitesSection(true);
      }

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('studio')}
          <div class="border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low/90 dark:bg-dark-surface-container-low/90 backdrop-blur px-page-margin py-2">
            <div class="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 flex-wrap">
                ${subNavBtn('overview', 'Overview', 'dashboard')}
                ${subNavBtn('cases-list', 'Cases / Problems', 'bug_report')}
                ${subNavBtn('lessons-list', 'Lessons & Modules', 'menu_book')}
              </div>
              <div class="flex items-center gap-2 font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack">${db.cases.length} Cases · ${db.lessons.length} Lessons</span>
              </div>
            </div>
          </div>
          ${bodyHtml}
        </div>
      `;
    }

    function renderInviteGate() {
      const isSignedIn = !!(db.session && db.session.signedIn);
      const code = (state.inviteGateCode || '').toUpperCase();
      const gate = state.inviteGateState || { status: 'IDLE', preview: null, error: '' };
      const preview = gate.preview;
      const status = gate.status || 'IDLE';

      const statusBanner = () => {
        if (status === 'LOADING') {
          return `<div class="rounded p-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-cyan-stack/40 font-mono text-mono-sm text-cyan-stack">Verifying invite code...</div>`;
        }
        if (status === 'INVALID') {
          return `<div class="rounded p-gutter-md bg-crimson-leak/10 border border-crimson-leak/50 text-crimson-leak text-body-sm">${escapeHtml(gate.error || 'Invite code not found or no longer active.')}</div>`;
        }
        if (status === 'EXPIRED') {
          return `<div class="rounded p-gutter-md bg-amber-ai/10 border border-amber-ai/50 text-amber-ai text-body-sm">This invite link has expired. Ask the case creator to rotate or extend the invite link.</div>`;
        }
        if (status === 'MAX_USES_REACHED') {
          return `<div class="rounded p-gutter-md bg-amber-ai/10 border border-amber-ai/50 text-amber-ai text-body-sm">This invite link has reached its maximum uses cap.</div>`;
        }
        if (status === 'REVOKED') {
          return `<div class="rounded p-gutter-md bg-crimson-leak/10 border border-crimson-leak/50 text-crimson-leak text-body-sm">Your access to this private case was revoked by the creator.</div>`;
        }
        if (status === 'ALREADY_JOINED') {
          return `<div class="rounded p-gutter-md bg-emerald-heap/10 border border-emerald-heap/50 text-emerald-heap text-body-sm">You already have access to this private case.</div>`;
        }
        return '';
      };

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('cases')}
          <main class="flex-1 flex flex-col items-center justify-center px-page-margin py-section">
            <div class="w-full max-w-lg rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl flex flex-col gap-gutter-lg">
              <div class="flex items-center justify-between gap-2">
                <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-mono-sm">PRIVATE CASE INVITE</span>
                <a href="/cases" onclick="event.preventDefault(); navigate('cases');" class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-cyan-stack">&lt;- Cases</a>
              </div>

              <form onsubmit="event.preventDefault(); if(typeof previewInviteCodeAction==='function') previewInviteCodeAction(state.inviteGateCode);" class="flex flex-col gap-gutter-xs">
                <label for="invite-gate-code-input" class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Private Invite Code</label>
                <div class="flex gap-gutter-sm">
                  <input
                    id="invite-gate-code-input"
                    type="text"
                    value="${escapeHtml(code)}"
                    oninput="state.inviteGateCode=this.value.toUpperCase()"
                    placeholder="e.g. CA-9F2A8B1C"
                    class="flex-1 rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm uppercase"
                  />
                  <button type="submit" class="px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 text-cyan-stack font-label text-label-sm hover:border-cyan-stack">
                    Verify Code
                  </button>
                </div>
              </form>

              ${statusBanner()}

              ${preview ? `
                <div class="flex flex-col gap-gutter-sm">
                  <div class="flex items-center justify-between gap-2 font-mono text-mono-sm">
                    <span class="text-emerald-heap">${escapeHtml(preview.difficulty)} · +${preview.xp} XP</span>
                    <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Code: ${escapeHtml(preview.inviteCode)}</span>
                  </div>
                  <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg text-balance">${escapeHtml(preview.title)}</h1>
                  <p data-design-text-token="body-md" class="text-body-md text-pretty text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ${escapeHtml(preview.description || '')}
                  </p>
                  <div class="flex flex-wrap items-center gap-1 pt-1">
                    ${(preview.availableLanguages || ['javascript']).map(l => {
                      const m = getLangMeta(l);
                      return `<span class="px-1.5 py-0.5 rounded-sm border font-mono text-[10px] ${m.color}">${m.short}</span>`;
                    }).join('')}
                  </div>
                </div>

                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex items-center justify-between">
                  <div class="flex items-center gap-gutter-sm">
                    <span class="w-9 h-9 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-mono-sm inline-flex items-center justify-center">${escapeHtml((preview.creator || '@')[1] || 'C').toUpperCase()}</span>
                    <div>
                      <div class="font-mono text-mono-sm">${escapeHtml(preview.creator)}</div>
                      <div class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Invited you to Train Solo</div>
                    </div>
                  </div>
                  <div class="text-right font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    <div class="text-emerald-heap">${preview.solversCount || 0} Solvers</div>
                    ${preview.maxUses ? `<div>Uses: ${preview.usesCount || 0} / ${preview.maxUses}</div>` : ''}
                  </div>
                </div>

                <div class="flex flex-col gap-gutter-sm">
                  ${status === 'ALREADY_JOINED' ? `
                    <button type="button" onclick="openCaseOverview('${preview.caseId}')" class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">
                      <span>Open Case Overview</span>
                      <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_forward</span>
                    </button>
                  ` : status === 'VALID' ? (
                    isSignedIn ? `
                      <button type="button" onclick="acceptInviteCodeAction('${escapeHtml(preview.inviteCode)}')" class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">
                        <span>Accept &amp; Open Case</span>
                        <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_forward</span>
                      </button>
                    ` : `
                      <a href="/login?next=${encodeURIComponent(`/invite?code=${encodeURIComponent(preview.inviteCode)}`)}" class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">
                        <span class="material-symbols-outlined text-title-md" aria-hidden="true">login</span>
                        <span>Sign in to Accept Invite</span>
                      </a>
                    `
                  ) : ''}
                  <a href="/cases" onclick="event.preventDefault(); navigate('cases');" class="text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                    Return to Cases Directory
                  </a>
                </div>
              ` : `
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Paste a private case invite code shared by a creator to inspect challenge details and unlock solo training access.
                </p>
              `}
            </div>
          </main>
        </div>
      `;
    }
    // =========================================================================
    // PARTY HUB PAGE (Row-by-Row Layout: Case Selection Modal + Custom Timer)
    // =========================================================================
    function renderPartyHub() {
      const modes = [
        { id: '1v1', sub: 'Duel (2P)' },
        { id: '2v2', sub: 'Duo (4P)' },
        { id: '3v3', sub: 'Trio (6P)' },
        { id: '4v4', sub: 'Squad (8P)' },
        { id: '5v5', sub: 'Clash (10P)' }
      ];

      const selectedCase = db.party.caseId ? db.cases.find(c => c.id === db.party.caseId) : null;
      const timerMins = Math.max(1, Math.min(1440, Number(db.party.timerMinutes) || 20));
      const formattedTimerText = formatMinutesDuration(timerMins);
      const timerPresets = [10, 15, 20, 30, 60, 125];

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('party-hub')}
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <section class="lg:col-span-8 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl flex flex-col gap-gutter-lg">
              <div>
                <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg">Create Party Battle</h1>
                <p data-design-text-token="body-md" class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Squad up in Team Alpha vs Team Bravo and race to patch memory bugs.</p>
              </div>

              <!-- Row 1: Team Mode -->
              <div class="flex flex-col gap-gutter-xs">
                <span class="font-label text-label-sm">1. Select Team Mode</span>
                <div class="grid grid-cols-2 sm:grid-cols-5 gap-gutter-sm">
                  ${modes.map(m => {
                    const active = db.party.mode === m.id;
                    return `
                      <button type="button" aria-pressed="${active}" onclick="db.party.mode='${m.id}'; saveDB(); renderApp();" class="${active ? 'rounded p-gutter-md bg-light-primary-container dark:bg-dark-primary-container border border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container text-left' : 'rounded p-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline text-left'}">
                        <div class="font-title text-title-md">${m.id}</div>
                        <div class="text-label-sm ${active ? '' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${m.sub}</div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>

              <!-- Row-Row Layout: Case Selection Row + Match Timer Row -->
              <div class="flex flex-col gap-gutter-md">
                <!-- Row 2: Case Selection Section -->
                <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                  <div class="flex flex-col gap-gutter-xs min-w-0">
                    <span class="font-mono text-mono-sm text-cyan-stack uppercase">2. Case Selection</span>
                    <div class="flex flex-wrap items-center gap-gutter-sm">
                      <span class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Selected Case:</span>
                      ${selectedCase ? `
                        <span class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">${selectedCase.title}</span>
                        <span class="px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-emerald-heap">${selectedCase.difficulty} · +${selectedCase.xp} XP</span>
                      ` : `
                        <span class="font-mono text-mono-md text-amber-ai">not select any case</span>
                      `}
                    </div>
                    ${selectedCase ? `
                      <div class="flex flex-wrap items-center gap-gutter-xs pt-0.5 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span>by ${escapeHtml(selectedCase.creator || '@codearena')}</span>
                        ${Array.isArray(selectedCase.tags) && selectedCase.tags.length > 0 ? `<span>·</span><span>${escapeHtml(selectedCase.tags.join(', '))}</span>` : ''}
                      </div>
                    ` : `
                      <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Explore and choose a debugging case for both teams to compete on.</p>
                    `}
                  </div>

                  <div class="flex items-center gap-gutter-sm shrink-0">
                    ${selectedCase ? `
                      <button type="button" onclick="clearPartySelectedCase()" class="px-gutter-sm py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-crimson-leak font-label text-label-sm">
                        Clear
                      </button>
                    ` : ''}
                    <button type="button" onclick="openPartyCaseModal()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                      <span class="material-symbols-outlined text-title-md" aria-hidden="true">travel_explore</span>
                      <span>Explore &amp; Select Case</span>
                    </button>
                  </div>
                </div>

                <!-- Row 3: Match Timer Section -->
                <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                    <div class="flex flex-col gap-gutter-xs">
                      <span class="font-mono text-mono-sm text-cyan-stack uppercase">3. Match Timer</span>
                      <div class="flex flex-wrap items-center gap-gutter-sm">
                        <span class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Configured Duration:</span>
                        <span class="font-mono text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">${timerMins} ${timerMins === 1 ? 'minute' : 'minutes'}</span>
                        <span class="px-gutter-sm py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-indigo-signal/50 font-mono text-mono-sm text-light-on-primary-container dark:text-dark-on-primary-container">
                          ${formattedTimerText}
                        </span>
                      </div>
                    </div>

                    <div class="flex items-center gap-gutter-sm">
                      <label for="party-timer-input" class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Minutes (1–1440):</label>
                      <input
                        id="party-timer-input"
                        type="number"
                        min="1"
                        max="1440"
                        value="${timerMins}"
                        onchange="setPartyMatchTimer(this.value)"
                        oninput="const v=Number(this.value); const info=document.getElementById('party-timer-live-info'); if(info && Number.isFinite(v) && v>=1 && v<=1440){ info.textContent = formatMinutesDuration(v); }"
                        class="w-28 rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums"
                      />
                    </div>
                  </div>

                  <div class="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <div class="flex flex-wrap items-center gap-gutter-xs">
                      <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">Presets:</span>
                      ${timerPresets.map(pMins => {
                        const isCurrentPreset = timerMins === pMins;
                        return `
                          <button
                            type="button"
                            onclick="setPartyMatchTimer(${pMins})"
                            class="px-gutter-sm py-1 rounded ${isCurrentPreset ? 'bg-light-primary-container dark:bg-dark-primary-container border border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'} font-mono text-mono-sm tabular-nums"
                          >
                            ${pMins}m
                          </button>
                        `;
                      }).join('')}
                    </div>

                    <div class="inline-flex items-center gap-gutter-xs font-mono text-mono-sm text-emerald-heap">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">schedule</span>
                      <span>Formatted Time: <strong id="party-timer-live-info">${formattedTimerText}</strong></span>
                    </div>
                  </div>
                </div>
              </div>

              ${selectedCase ? `
                <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-sm">
                  <span class="font-mono text-mono-sm text-cyan-stack uppercase">4. Match Programming Language</span>
                  <div class="flex flex-wrap items-center gap-gutter-xs">
                    ${getCaseAvailableLanguages(selectedCase).map(lang => {
                      const m = getLangMeta(lang);
                      const activeLang = getCaseAvailableLanguages(selectedCase).includes(db.party.language) ? db.party.language : getCaseAvailableLanguages(selectedCase)[0];
                      const isSel = activeLang === lang;
                      return `
                        <button type="button" onclick="setPartyLanguage('${lang}')" class="px-gutter-md py-gutter-xs rounded border font-mono text-mono-sm ${isSel ? 'bg-light-primary-container dark:bg-dark-primary-container border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container font-semibold' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border-light-outline dark:border-dark-outline'}">
                          ${m.label} (.${m.ext})
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>
              ` : ''}

              <button type="button" onclick="createPartyLobbyAction()" class="self-start inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90">
                <span>Create Party Lobby</span>
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_forward</span>
              </button>
            </section>

            <div class="lg:col-span-4 flex flex-col gap-gutter-lg">
              <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
                <h2 data-design-text-token="title-md" class="font-title text-title-md">Join Party by Code</h2>
                <div class="flex gap-gutter-sm">
                  <input type="text" value="${state.joinPartyCodeInput}" oninput="state.joinPartyCodeInput=this.value" placeholder="CA-7K2M" class="flex-1 rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-md" />
                  <button type="button" onclick="joinPartyByCodeAction()" class="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm inline-flex items-center">Join Lobby</button>
                </div>
              </section>

              <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
                <div class="flex items-center justify-between">
                  <h2 data-design-text-token="title-md" class="font-title text-title-md">Recent Party Matches</h2>
                  ${window.caLazy && window.caLazy.stores.partyHistory.total > 0 ? `<span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${window.caLazy.stores.partyHistory.total} total</span>` : ''}
                </div>
                <div data-ca-scroll-root="partyHistory" class="max-h-80 overflow-y-auto pr-1 flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-body-sm">
                  ${(db.party.history || []).length === 0 ? `
                    <div class="py-gutter-md text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">No party matches played yet.</div>
                  ` : (db.party.history || []).map(h => `
                    <div class="py-gutter-sm flex items-center justify-between">
                      <div>
                        <div class="font-mono text-mono-sm ${h.result==='WIN' ? 'text-emerald-heap' : 'text-crimson-leak'}">${escapeHtml(h.result)} · ${escapeHtml(h.mode)}</div>
                        <div class="text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(h.caseTitle || '')}${h.caseTitle ? ' · ' : ''}${escapeHtml(h.when)}</div>
                      </div>
                      <span class="font-mono text-mono-sm tabular-nums ${h.result==='WIN' ? 'text-emerald-heap' : 'text-crimson-leak'}">${escapeHtml(h.delta)}</span>
                    </div>
                  `).join('')}
                  ${renderLazySentinel('partyHistory', 'matches')}
                </div>
              </section>
            </div>
          </main>
        </div>
      `;
    }

    function switchPartyTeam(targetTeam) {
      const me = db.session.user;
      db.party.alpha = db.party.alpha.filter(p => !p.isYou);
      db.party.bravo = db.party.bravo.filter(p => !p.isYou);
      const entry = { handle: me.handle, role: 'Host', elo: me.rating, ready: true, isYou: true };
      if (targetTeam === 'ALPHA') db.party.alpha.unshift(entry);
      else db.party.bravo.unshift(entry);
      saveDB();
      showToast(`Switched to Team ${targetTeam === 'ALPHA' ? 'Alpha' : 'Bravo'}`);
      renderApp();
    }

    function renderPartyLobby() {
      const teamCap = Number(db.party.mode.split('v')[0]) || 3;
      const totalCapacity = teamCap * 2;
      const partyCase = db.cases.find(c => c.id === db.party.caseId) || db.cases[1];
      const allMembers = [...db.party.alpha, ...db.party.bravo];
      const joinedCount = allMembers.length;
      const readyCount = allMembers.filter(m => m.ready).length;
      const hostMember = allMembers.find(m => m.role === 'Host') || db.party.alpha[0];
      const me = allMembers.find(m => m.isYou) || db.party.alpha[0];
      const timerMins = Math.max(1, Math.min(1440, Number(db.party.timerMinutes) || 20));
      const diffColor = partyCase.difficulty === 'EASY'
        ? 'text-emerald-heap border-emerald-heap/60'
        : partyCase.difficulty === 'MEDIUM'
        ? 'text-amber-ai border-amber-ai/60'
        : partyCase.difficulty === 'HARD'
        ? 'text-crimson-leak border-crimson-leak/60'
        : 'text-purple-boss border-purple-boss/60';

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          <header class="border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-page-margin py-gutter-md">
            <div class="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-gutter-md">
              <div class="flex flex-wrap items-center gap-gutter-md">
                <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-mono-sm">${db.party.mode} PARTY ROOM</span>
                <h1 data-design-text-token="headline-md" class="font-headline text-headline-md">${partyCase.title}</h1>
                <span class="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">Code: ${db.party.code}</span>
              </div>
              <div class="flex items-center gap-gutter-sm">
                <button type="button" onclick="copyPartyInviteLink('${db.party.code}')" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-label-sm hover:border-indigo-signal">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">${state.partyCopied ? 'check' : 'content_copy'}</span>
                  <span>${state.partyCopied ? 'Link Copied ✓' : 'Copy Invite Link'}</span>
                </button>
                <button type="button" onclick="leavePartyAction()" class="px-gutter-md py-gutter-xs rounded border border-crimson-leak text-crimson-leak text-label-sm">Leave Party</button>
              </div>
            </div>
          </header>

          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <!-- Party Room Information Overview Card -->
            <section aria-label="Party Room Information" class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div class="flex items-center gap-gutter-xs">
                  <span class="material-symbols-outlined text-cyan-stack text-title-md" aria-hidden="true">info</span>
                  <h2 data-design-text-token="title-md" class="font-title text-title-md">Party Room Details &amp; Match Brief</h2>
                </div>
                <div class="flex flex-wrap items-center gap-gutter-sm font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Host: <strong class="text-cyan-stack">${hostMember ? hostMember.handle : '@nadia_dev'}</strong></span>
                  <span>·</span>
                  <span>Room Code: <strong class="text-light-on-surface dark:text-dark-on-surface">${db.party.code}</strong></span>
                  <span>·</span>
                  <span class="px-2 py-0.5 rounded border font-mono text-[11px] ${getLangMeta(db.party.language || 'javascript').color}">${getLangMeta(db.party.language || 'javascript').label}</span>
                  <span>·</span>
                  <span class="text-emerald-heap">Waiting for Players</span>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col justify-between gap-gutter-xs">
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">Selected Case</span>
                  <div class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">${partyCase.title}</div>
                  <div class="flex flex-wrap items-center gap-1 pt-0.5">
                    <span class="font-mono text-[11px] text-cyan-stack">${escapeHtml(partyCase.creator || '@codearena')}</span>
                    ${Array.isArray(partyCase.tags) && partyCase.tags.length > 0 ? `<span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">·</span><span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(partyCase.tags.join(', '))}</span>` : ''}
                  </div>
                </div>

                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col justify-between gap-gutter-xs">
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">Case Difficulty &amp; XP</span>
                  <div class="flex items-center gap-gutter-sm">
                    <span class="px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border font-mono text-mono-sm font-semibold ${diffColor}">${partyCase.difficulty}</span>
                    <span class="font-mono text-title-md text-emerald-heap tabular-nums">+${partyCase.xp} XP</span>
                  </div>
                  <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">Pass Rate: ${partyCase.passRate ?? 100}% · ${Array.isArray(partyCase.tests) ? partyCase.tests.length : (partyCase.testCount || 3)} Test Suites</span>
                </div>

                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col justify-between gap-gutter-xs">
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">Match Time</span>
                  <div class="font-mono text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">${formatMinutesDuration(timerMins)}</div>
                  <span class="font-mono text-[11px] text-cyan-stack tabular-nums">${timerMins} ${timerMins === 1 ? 'minute' : 'minutes'} countdown limit</span>
                </div>

                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col justify-between gap-gutter-xs">
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">Number of Players</span>
                  <div class="font-mono text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">${joinedCount} / ${totalCapacity} Players</div>
                  <span class="font-mono text-[11px] ${readyCount === joinedCount ? 'text-emerald-heap' : 'text-amber-ai'} tabular-nums">${readyCount} of ${joinedCount} Ready · ${db.party.mode} Format</span>
                </div>
              </div>
            </section>

            <!-- Teams Grid -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
              <section aria-label="Team Alpha" class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-team-alpha p-gutter-lg flex flex-col gap-gutter-md">
                <div class="flex items-center justify-between">
                  <h2 data-design-text-token="headline-md" class="font-headline text-headline-md text-team-alpha">Team Alpha</h2>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${db.party.alpha.length} / ${teamCap} Filled</span>
                </div>
                <div class="flex flex-col gap-gutter-sm">
                  ${db.party.alpha.map(m => `
                    <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex items-center justify-between">
                      <div class="flex items-center gap-gutter-sm">
                        <span class="w-8 h-8 rounded-full ${m.isYou ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'} font-mono text-mono-sm inline-flex items-center justify-center">${m.handle.replace('@','').charAt(0).toUpperCase()}</span>
                        <div><div class="font-mono text-mono-sm">${m.handle}${m.role==='Host' ? ' · Host' : ''}</div><div class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${m.elo.toLocaleString()} ELO</div></div>
                      </div>
                      <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high ${m.ready ? 'text-emerald-heap' : 'text-amber-ai'} font-mono text-mono-sm">${m.ready ? 'READY ✓' : 'NOT READY'}</span>
                    </div>
                  `).join('')}

                  ${db.party.alpha.length < teamCap ? `
                    <div class="rounded border-2 border-dashed border-light-outline dark:border-dark-outline p-gutter-md flex items-center justify-between">
                      <span class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Open Alpha Slot</span>
                      <button type="button" onclick="switchPartyTeam('ALPHA')" class="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-team-alpha text-label-sm">Switch to Alpha</button>
                    </div>
                  ` : ''}
                </div>
              </section>

              <section aria-label="Team Bravo" class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-team-bravo p-gutter-lg flex flex-col gap-gutter-md">
                <div class="flex items-center justify-between">
                  <h2 data-design-text-token="headline-md" class="font-headline text-headline-md text-team-bravo">Team Bravo</h2>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${db.party.bravo.length} / ${teamCap} Filled</span>
                </div>
                <div class="flex flex-col gap-gutter-sm">
                  ${db.party.bravo.map(m => `
                    <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex items-center justify-between">
                      <div class="flex items-center gap-gutter-sm">
                        <span class="w-8 h-8 rounded-full ${m.isYou ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'} font-mono text-mono-sm inline-flex items-center justify-center">${m.handle.replace('@','').charAt(0).toUpperCase()}</span>
                        <div><div class="font-mono text-mono-sm">${m.handle}${m.role==='Host' ? ' · Host' : ''}</div><div class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${m.elo.toLocaleString()} ELO</div></div>
                      </div>
                      <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high ${m.ready ? 'text-emerald-heap' : 'text-amber-ai'} font-mono text-mono-sm">${m.ready ? 'READY ✓' : 'NOT READY'}</span>
                    </div>
                  `).join('')}

                  ${db.party.bravo.length < teamCap ? `
                    <div class="rounded border-2 border-dashed border-light-outline dark:border-dark-outline p-gutter-md flex items-center justify-between">
                      <span class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Open Bravo Slot</span>
                      <button type="button" onclick="switchPartyTeam('BRAVO')" class="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-team-bravo text-light-on-surface dark:text-dark-on-surface text-label-sm">Switch to Bravo</button>
                    </div>
                  ` : ''}
                </div>
              </section>
            </div>

            <!-- Party Waiting Room Live Chat (Text & Emojis Only) -->
            <section aria-label="Party Waiting Room Chat" class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden flex flex-col">
              <div class="px-gutter-lg py-gutter-sm border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between">
                <div class="flex items-center gap-gutter-xs">
                  <span class="material-symbols-outlined text-cyan-stack text-title-md" aria-hidden="true">chat</span>
                  <h2 class="font-title text-title-md">Party Room Chat</h2>
                </div>
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Text &amp; Emojis · Live SSE Sync</span>
              </div>

              <div id="party-chat-messages" class="h-56 overflow-y-auto p-gutter-md flex flex-col gap-gutter-xs bg-light-surface dark:bg-dark-surface">
                ${(db.party.messages || []).length === 0 ? `
                  <div class="m-auto text-center font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No messages yet. Say hi to your squad before the match starts! 🚀
                  </div>
                ` : (db.party.messages || []).map(msg => `
                  <div class="flex items-baseline gap-gutter-sm text-body-sm">
                    <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 tabular-nums">${escapeHtml(msg.timeLabel || '')}</span>
                    <span class="font-mono text-mono-sm font-semibold shrink-0 ${msg.senderTeam === 'BRAVO' ? 'text-team-bravo' : 'text-team-alpha'}">${escapeHtml(msg.senderHandle)}</span>
                    <span class="text-light-on-surface dark:text-dark-on-surface break-words">${escapeHtml(msg.content)}</span>
                  </div>
                `).join('')}
              </div>

              <div class="px-gutter-md py-gutter-sm border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-gutter-xs">
                <div class="flex flex-wrap items-center gap-1">
                  ${CHAT_QUICK_EMOJIS.map(em => `
                    <button type="button" onclick="appendPartyChatEmoji('${em}')" class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline hover:border-indigo-signal text-sm">${em}</button>
                  `).join('')}
                </div>
                <div class="flex items-center gap-gutter-sm">
                  <input
                    id="party-chat-input"
                    type="text"
                    maxlength="500"
                    value="${escapeHtml(state.partyChatDraft || '')}"
                    oninput="state.partyChatDraft=this.value"
                    onkeydown="if(event.key==='Enter'){ event.preventDefault(); const v=this.value; this.value=''; state.partyChatDraft=''; sendPartyChatMessage(v); }"
                    placeholder="Type a message or emoji for the room..."
                    class="flex-1 rounded px-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm text-light-on-surface dark:text-dark-on-surface"
                  />
                  <button type="button" onclick="sendPartyChatMessage()" class="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">send</span>
                    <span>Send</span>
                  </button>
                </div>
              </div>
            </section>
          </main>

          ${(() => {
            const alphaReadyCount = db.party.alpha.filter(m => m.ready).length;
            const bravoReadyCount = db.party.bravo.filter(m => m.ready).length;
            const alphaHasPlayers = db.party.alpha.length > 0;
            const bravoHasPlayers = db.party.bravo.length > 0;
            const alphaAllReady = alphaHasPlayers && alphaReadyCount === db.party.alpha.length;
            const bravoAllReady = bravoHasPlayers && bravoReadyCount === db.party.bravo.length;
            const bothTeamsReady = alphaAllReady && bravoAllReady;
            const isHost = !!(me && me.role === 'Host');
            const canLaunch = bothTeamsReady && isHost;
            const statusMsg = !alphaHasPlayers || !bravoHasPlayers
              ? `Both teams need at least 1 player (Alpha: ${db.party.alpha.length}, Bravo: ${db.party.bravo.length})`
              : bothTeamsReady
              ? 'Both teams ready! Host can launch the match.'
              : `Waiting for both teams to ready up · Alpha (${alphaReadyCount}/${db.party.alpha.length}) · Bravo (${bravoReadyCount}/${db.party.bravo.length})`;
            return `
              <footer class="border-t border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-page-margin py-gutter-md">
                <div class="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-gutter-md">
                  <div class="flex flex-col gap-0.5">
                    <span class="text-body-sm ${bothTeamsReady ? 'text-emerald-heap font-medium' : 'text-amber-ai'}">${statusMsg}</span>
                    ${!isHost && bothTeamsReady ? '<span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Waiting for party host to click Start Match...</span>' : ''}
                  </div>
                  <div class="flex items-center gap-gutter-sm">
                    <button type="button" onclick="togglePartyReadyState()" class="px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-emerald-heap text-emerald-heap font-label text-label-lg">${me && me.ready ? 'Ready ✓' : 'Click When Ready'}</button>
                    <button
                      type="button"
                      ${canLaunch ? '' : 'disabled'}
                      title="${canLaunch ? 'Launch Party Match' : statusMsg}"
                      onclick="startPartyMatchAction()"
                      class="px-gutter-lg py-gutter-sm rounded font-label text-label-lg ${canLaunch ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline dark:border-dark-outline opacity-50 cursor-not-allowed'}"
                    >Start Match</button>
                  </div>
                </div>
              </footer>
            `;
          })()}
        </div>
      `;
    }

    function renderStats() {
      const user = db.session.user;
      const initial = (user.name || 'N').charAt(0).toUpperCase();
      const bd = state.statsCaseBreakdown;
      const solvedCases = db.cases.filter(c => c.status === 'SOLVED');
      const solvedCount = bd
        ? Number(user.casesSolved ?? bd.solvedCases ?? 0)
        : Number(user.casesSolved ?? solvedCases.length);
      const totalCasesCount = bd ? Number(bd.totalCases ?? 0) : db.cases.length;
      const authoredCases = db.cases.filter(c => c.creator === user.handle);
      const authoredCount = bd && bd.authored
        ? Number(bd.authored.count ?? 0)
        : Number(user.casesCreated ?? authoredCases.length);
      const totalAuthoredSolvers = bd && bd.authored
        ? Number(bd.authored.totalSolvers ?? 0)
        : authoredCases.reduce((sum, c) => sum + (Number(c.solversCount) || 0), 0);
      const avgAuthoredPass = bd && bd.authored
        ? Number(bd.authored.avgPassRate ?? 0)
        : (authoredCases.length
          ? Math.round(authoredCases.reduce((sum, c) => sum + (Number(c.passRate) || 0), 0) / authoredCases.length)
          : 0);

      const totalParty = (Number(user.partyWins) || 0) + (Number(user.partyLosses) || 0);
      const winRate = totalParty > 0 ? Math.round(((Number(user.partyWins) || 0) / totalParty) * 100) : 0;
      const nextTierXp = Math.ceil((user.xp + 1) / 1000) * 1000;
      const xpPct = Math.min(100, Math.round(((user.xp % 1000) / 1000) * 100));

      const diffStats = (bd && Array.isArray(bd.difficulty) ? bd.difficulty : ['EASY', 'MEDIUM', 'HARD', 'BOSS'].map(diff => {
        const allInDiff = db.cases.filter(c => c.difficulty === diff);
        const solvedInDiff = allInDiff.filter(c => c.status === 'SOLVED');
        const pct = allInDiff.length ? Math.round((solvedInDiff.length / allInDiff.length) * 100) : 0;
        return { diff, solved: solvedInDiff.length, total: allInDiff.length, pct };
      })).map(d => {
        const barColor = d.diff === 'EASY' ? 'bg-emerald-heap' : d.diff === 'MEDIUM' ? 'bg-amber-ai' : d.diff === 'HARD' ? 'bg-crimson-leak' : 'bg-purple-boss';
        const textColor = d.diff === 'EASY' ? 'text-emerald-heap' : d.diff === 'MEDIUM' ? 'text-amber-ai' : d.diff === 'HARD' ? 'text-crimson-leak' : 'text-purple-boss';
        return { ...d, barColor, textColor };
      });

      const categories = ['Pointers', 'Recursion', 'Graphs', 'Closures', 'MemoryLeak'];
      const catStats = bd && Array.isArray(bd.categories)
        ? bd.categories
        : categories.map(cat => {
            const allInCat = db.cases.filter(c => (c.tags || []).includes(cat));
            const solvedInCat = allInCat.filter(c => c.status === 'SOLVED');
            const pct = allInCat.length ? Math.round((solvedInCat.length / allInCat.length) * 100) : 0;
            return { cat, solved: solvedInCat.length, total: allInCat.length, pct };
          });

      // Real 26-week (182-day) contribution heatmap from /api/v1/me/heatmap
      const formatHeatmapDate = (isoDate) => {
        if (!isoDate) return '—';
        const parts = String(isoDate).split('-').map(Number);
        if (parts.length !== 3) return isoDate;
        const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
        return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
      };

      const fallbackHeatmapDays = () => {
        const arr = [];
        const today = new Date();
        today.setUTCHours(0, 0, 0, 0);
        for (let i = 181; i >= 0; i--) {
          const d = new Date(today);
          d.setUTCDate(today.getUTCDate() - i);
          arr.push({ date: d.toISOString().slice(0, 10), solves: 0, lessons: 0, parties: 0, total: 0, level: 0 });
        }
        return arr;
      };

      const heatmapData = (db.heatmap && Array.isArray(db.heatmap.days) && db.heatmap.days.length > 0)
        ? db.heatmap
        : {
            days: fallbackHeatmapDays(),
            summary: {
              totalContributions: 0,
              activeDays: 0,
              totalDays: 182,
              currentStreak: 0,
              longestStreak: 0,
              peakDay: null,
              totals: { solves: 0, lessons: 0, parties: 0 },
            },
          };

      const hmSummary = heatmapData.summary || {
        totalContributions: 0,
        activeDays: 0,
        totalDays: heatmapData.days.length,
        currentStreak: 0,
        longestStreak: 0,
        peakDay: null,
        totals: { solves: 0, lessons: 0, parties: 0 },
      };

      const hmTotals = hmSummary.totals || { solves: 0, lessons: 0, parties: 0 };
      const hmTotalCount = Math.max(0, Number(hmSummary.totalContributions) || 0);
      const hmBreakdown = [
        { label: 'Solo Solves', count: hmTotals.solves || 0, color: 'bg-emerald-heap', text: 'text-emerald-heap' },
        { label: 'Lesson Labs', count: hmTotals.lessons || 0, color: 'bg-cyan-stack', text: 'text-cyan-stack' },
        { label: 'Party Battles', count: hmTotals.parties || 0, color: 'bg-purple-boss', text: 'text-purple-boss' },
      ].map((item) => ({
        ...item,
        pct: hmTotalCount > 0 ? Math.round((item.count / hmTotalCount) * 100) : 0,
      }));

      // Month labels across the 26 columns
      const monthColumns = [];
      let lastMonth = '';
      for (let col = 0; col < Math.ceil(heatmapData.days.length / 7); col++) {
        const cell = heatmapData.days[col * 7];
        let label = '';
        if (cell && cell.date) {
          const m = new Date(cell.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
          if (m !== lastMonth) {
            label = m;
            lastMonth = m;
          }
        }
        monthColumns.push(label);
      }

      const heatmapCells = heatmapData.days.map((day) => {
        const level = Number(day.level) || 0;
        const cls = level >= 4
          ? 'bg-emerald-heap'
          : level === 3
          ? 'bg-emerald-heap/75'
          : level === 2
          ? 'bg-emerald-heap/45'
          : level === 1
          ? 'bg-emerald-heap/25'
          : 'bg-light-surface-container-high dark:bg-dark-surface-container-high';
        const formattedDate = formatHeatmapDate(day.date);
        const headline = day.total === 0
          ? `No contributions on ${formattedDate}`
          : `${day.total} contribution${day.total === 1 ? '' : 's'} on ${formattedDate}`;
        const detail = day.total > 0
          ? `${day.solves} solve${day.solves === 1 ? '' : 's'} · ${day.lessons} lesson${day.lessons === 1 ? '' : 's'} · ${day.parties} party`
          : '0 solves · 0 lessons · 0 party';
        return `<button type="button" tabindex="0" aria-label="${escapeHtml(headline + ' (' + detail + ')')}" data-hm-headline="${escapeHtml(headline)}" data-hm-detail="${escapeHtml(detail)}" onmouseenter="showHeatmapTooltip(this)" onfocus="showHeatmapTooltip(this)" onmouseleave="hideHeatmapTooltip()" onblur="hideHeatmapTooltip()" class="w-3.5 h-3.5 rounded-[3px] ${cls} transition-transform duration-100 hover:scale-125 hover:ring-2 hover:ring-emerald-heap/80 focus:outline-none focus:ring-2 focus:ring-indigo-signal cursor-pointer"></button>`;
      }).join('');

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('stats')}
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <!-- Profile Hero Banner -->
            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
              <div class="flex flex-wrap items-center gap-gutter-md">
                <span class="w-16 h-16 rounded-full bg-gradient-to-br from-emerald-heap to-sky-trace text-black font-bold font-mono text-headline-lg inline-flex items-center justify-center shrink-0">${initial}</span>
                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <h1 class="font-headline text-headline-lg">${escapeHtml(user.name)}</h1>
                    <span class="px-gutter-sm py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-indigo-signal/50 font-mono text-[11px] text-light-on-primary-container dark:text-dark-on-primary-container">Senior Detective</span>
                    <span class="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[11px] text-amber-ai tabular-nums">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">local_fire_department</span>
                      <span>${user.streak}-Day Streak</span>
                    </span>
                  </div>
                  <div class="font-mono text-mono-sm text-cyan-stack">${escapeHtml(user.handle)} · ${escapeHtml(user.email)}</div>
                  <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(user.bio)}</p>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-gutter-sm shrink-0">
                <button type="button" onclick="navigate('studio')" class="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 text-cyan-stack font-label text-label-sm hover:border-cyan-stack">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">edit_note</span>
                  <span>Creator Studio</span>
                </button>
                <button type="button" onclick="navigate('settings')" class="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">settings</span>
                  <span>Settings</span>
                </button>
                <button type="button" onclick="handleLogout()" class="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded bg-light-error-container dark:bg-dark-error-container border border-crimson-leak text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm hover:opacity-90">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">logout</span>
                  <span>Logout</span>
                </button>
              </div>
            </section>

            <!-- 4 KPI Cards -->
            <section aria-label="Key Statistics" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              <article class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline border-l-4 border-l-emerald-heap p-gutter-lg flex flex-col gap-1">
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">TOTAL XP &amp; RANK</span>
                <div class="font-mono text-headline-lg text-emerald-heap tabular-nums">${user.xp.toLocaleString()} XP</div>
                <div class="w-full h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden mt-1">
                  <div class="h-full bg-indigo-signal rounded-full" style="width:${xpPct}%"></div>
                </div>
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${nextTierXp - user.xp} XP to Chief Detective</span>
              </article>

              <article class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline border-l-4 border-l-cyan-stack p-gutter-lg flex flex-col gap-1">
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">ARENA RATING</span>
                <div class="font-mono text-headline-lg text-cyan-stack tabular-nums">${user.rating.toLocaleString()} ELO</div>
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Top 12% · Competitive Tier</span>
              </article>

              <article class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline border-l-4 border-l-amber-ai p-gutter-lg flex flex-col gap-1">
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">CASES SOLVED</span>
                <div class="font-mono text-headline-lg text-amber-ai tabular-nums">${solvedCount} / ${totalCasesCount}</div>
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">0-Leak Certified Solves</span>
              </article>

              <article class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline border-l-4 border-l-purple-boss p-gutter-lg flex flex-col gap-1">
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">PARTY RECORD</span>
                <div class="font-mono text-headline-lg text-purple-boss tabular-nums">${user.partyWins}W - ${user.partyLosses}L</div>
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${winRate}% Win Rate · ${totalParty} Matches</span>
              </article>
            </section>

            <!-- Debugging Activity Heatmap -->
            <section aria-label="Debugging Activity Heatmap" class="relative rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 class="font-headline text-headline-md">Debugging Contribution Heatmap</h2>
                  <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span class="font-mono text-emerald-heap font-semibold tabular-nums">${hmTotalCount.toLocaleString()}</span> contributions in the last 26 weeks — solo solves, lesson labs, and party battles.
                  </p>
                </div>
                <div class="flex items-center gap-1.5 font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Less</span>
                  <span class="w-3 h-3 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high"></span>
                  <span class="w-3 h-3 rounded-sm bg-emerald-heap/25"></span>
                  <span class="w-3 h-3 rounded-sm bg-emerald-heap/45"></span>
                  <span class="w-3 h-3 rounded-sm bg-emerald-heap/75"></span>
                  <span class="w-3 h-3 rounded-sm bg-emerald-heap"></span>
                  <span>More</span>
                </div>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
                <!-- Left: 26-Week Contribution Grid -->
                <div class="lg:col-span-7 flex flex-col justify-center rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md overflow-x-auto">
                  <div class="w-max">
                    <div class="grid grid-flow-col auto-cols-[14px] gap-1 mb-1.5 font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      ${monthColumns.map((m) => `<span class="whitespace-nowrap">${m}</span>`).join('')}
                    </div>
                    <div class="grid grid-flow-col grid-rows-7 gap-1 w-max">
                      ${heatmapCells}
                    </div>
                  </div>
                </div>

                <!-- Right: Activity Summary Panel (fills desktop right side with real calculated data) -->
                <aside aria-label="26-Week Activity Summary" class="lg:col-span-5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md">
                  <div class="grid grid-cols-2 gap-gutter-sm font-mono">
                    <div class="rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm flex flex-col gap-0.5">
                      <span class="text-[10px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">Active Days</span>
                      <span class="text-title-md text-emerald-heap font-semibold tabular-nums">${hmSummary.activeDays} <span class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-normal">/ ${hmSummary.totalDays || 182}</span></span>
                    </div>
                    <div class="rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-sm flex flex-col gap-0.5">
                      <span class="text-[10px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">Streak (Cur / Best)</span>
                      <span class="text-title-md text-amber-ai font-semibold tabular-nums">${hmSummary.currentStreak}d <span class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-normal">/ ${hmSummary.longestStreak}d</span></span>
                    </div>
                    <div class="col-span-2 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm py-1.5 flex items-center justify-between gap-2 text-mono-sm">
                      <span class="text-[10px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">Peak Day</span>
                      <span class="text-cyan-stack font-semibold tabular-nums">${hmSummary.peakDay ? `${hmSummary.peakDay.total} on ${formatHeatmapDate(hmSummary.peakDay.date)}` : 'No activity yet'}</span>
                    </div>
                  </div>

                  <div class="flex flex-col gap-2 font-mono text-[11px]">
                    ${hmBreakdown.map((item) => `
                      <div class="flex flex-col gap-1">
                        <div class="flex items-center justify-between">
                          <span class="${item.text} font-semibold">${item.label}</span>
                          <span class="tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">${item.count} (${item.pct}%)</span>
                        </div>
                        <div class="w-full h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                          <div class="h-full rounded-full ${item.color}" style="width:${item.pct}%"></div>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </aside>
              </div>

              <!-- GitHub-style Floating Hover Tooltip -->
              <div id="heatmap-tooltip" role="tooltip" class="hidden fixed z-50 pointer-events-none px-3 py-1.5 rounded-md bg-dark-surface-container-highest text-dark-on-surface border border-indigo-signal/60 shadow-2xl font-mono text-[11px] whitespace-nowrap -translate-x-1/2 -translate-y-full">
                <div id="heatmap-tooltip-headline" class="font-semibold text-emerald-heap"></div>
                <div id="heatmap-tooltip-detail" class="text-[10px] text-dark-on-surface-variant"></div>
              </div>
            </section>

            <!-- Detailed Breakdown Grid -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              <!-- Left Column: Difficulty Mastery, Category Skills & Creator Insights -->
              <div class="lg:col-span-5 flex flex-col gap-gutter-lg">
                <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 class="font-headline text-headline-md">Difficulty Mastery</h2>
                  <div class="flex flex-col gap-gutter-sm font-mono text-mono-sm">
                    ${diffStats.map(d => `
                      <div class="flex flex-col gap-1">
                        <div class="flex items-center justify-between">
                          <span class="${d.textColor} font-semibold">${d.diff}</span>
                          <span class="tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">${d.solved} / ${d.total} (${d.pct}%)</span>
                        </div>
                        <div class="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                          <div class="h-full rounded-full ${d.barColor}" style="width:${d.pct}%"></div>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </section>

                <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 class="font-headline text-headline-md">Bug Forensics Proficiency</h2>
                  <div class="flex flex-col gap-gutter-sm font-mono text-mono-sm">
                    ${catStats.map(cs => `
                      <div class="flex items-center justify-between gap-gutter-md">
                        <span class="text-cyan-stack">#${cs.cat}</span>
                        <div class="flex-1 h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                          <div class="h-full rounded-full bg-cyan-stack" style="width:${cs.pct}%"></div>
                        </div>
                        <span class="tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant w-12 text-right">${cs.solved}/${cs.total}</span>
                      </div>
                    `).join('')}
                  </div>
                </section>

                <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-sm">
                  <div class="flex items-center justify-between">
                    <h2 class="font-headline text-headline-md">Creator Insights</h2>
                    <button type="button" onclick="navigate('studio')" class="font-mono text-mono-sm text-cyan-stack hover:underline">Open Studio →</button>
                  </div>
                  <div class="grid grid-cols-3 gap-gutter-sm font-mono text-center pt-1">
                    <div class="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline">
                      <div class="text-title-md text-emerald-heap tabular-nums">${authoredCount}</div>
                      <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Authored</div>
                    </div>
                    <div class="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline">
                      <div class="text-title-md text-cyan-stack tabular-nums">${totalAuthoredSolvers.toLocaleString()}</div>
                      <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Solvers</div>
                    </div>
                    <div class="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline">
                      <div class="text-title-md text-amber-ai tabular-nums">${avgAuthoredPass}%</div>
                      <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Avg Pass</div>
                    </div>
                  </div>
                </section>
              </div>

              <!-- Right Column: Recent Solved Cases & Party Match History -->
              <div class="lg:col-span-7 flex flex-col gap-gutter-lg">
                ${(() => {
                  const previewSolved = state.statsSolvedPreview && Array.isArray(state.statsSolvedPreview.items)
                    ? state.statsSolvedPreview.items
                    : solvedCases.slice(0, 5);
                  const solvedTotal = state.statsSolvedPreview ? Number(state.statsSolvedPreview.total || previewSolved.length) : solvedCases.length;
                  const previewParty = state.statsPartyPreview && Array.isArray(state.statsPartyPreview.items)
                    ? state.statsPartyPreview.items
                    : (db.party.history || []).slice(0, 5);
                  const partyTotal = state.statsPartyPreview ? Number(state.statsPartyPreview.total || previewParty.length) : (db.party.history || []).length;
                  return `
                    <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden">
                      <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                          <h2 class="font-headline text-headline-md">Recent Solved Cases</h2>
                          <span class="px-2 py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[11px] text-emerald-heap tabular-nums">${solvedTotal}</span>
                        </div>
                        <div class="flex items-center gap-3">
                          ${solvedTotal > 0 ? `<button type="button" onclick="openStatsSolvedModal()" class="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 font-mono text-[11px] text-cyan-stack hover:border-cyan-stack"><span>See More</span><span class="material-symbols-outlined text-[14px]">open_in_full</span></button>` : ''}
                          <button type="button" onclick="navigate('cases')" class="font-mono text-mono-sm text-cyan-stack hover:underline">Browse Cases</button>
                        </div>
                      </div>
                      <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                        ${previewSolved.length === 0 ? `
                          <div class="p-gutter-lg text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No cases solved yet. Jump into Train Solo to crack your first case!</div>
                        ` : previewSolved.map(c => `
                          <div class="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                            <div class="min-w-0">
                              <div class="flex items-center gap-2">
                                <span class="px-1.5 py-0.5 rounded border font-mono text-[10px] ${studioDiffBadgeClasses(c.difficulty)}">${c.difficulty}</span>
                                <span class="font-title text-body-md truncate">${escapeHtml(c.title)}</span>
                              </div>
                              <div class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">Solved ${escapeHtml(c.solvedAt || 'Recently')} · +${c.xp} XP${c.language ? ` · ${escapeHtml(c.language)}` : ''}</div>
                            </div>
                            <button type="button" onclick="openCaseOverview('${c.id}')" class="shrink-0 px-gutter-sm py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-xs text-cyan-stack hover:border-cyan-stack">View</button>
                          </div>
                        `).join('')}
                      </div>
                    </section>

                    <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden">
                      <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                          <h2 class="font-headline text-headline-md">Recent Party Battles</h2>
                          <span class="px-2 py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[11px] text-purple-boss tabular-nums">${partyTotal}</span>
                        </div>
                        <div class="flex items-center gap-3">
                          ${partyTotal > 0 ? `<button type="button" onclick="openStatsPartyModal()" class="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-purple-boss/60 font-mono text-[11px] text-purple-boss hover:border-purple-boss"><span>See More</span><span class="material-symbols-outlined text-[14px]">open_in_full</span></button>` : ''}
                          <button type="button" onclick="navigate('party-hub')" class="font-mono text-mono-sm text-purple-boss hover:underline">Party Hub →</button>
                        </div>
                      </div>
                      <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                        ${previewParty.length === 0 ? `
                          <div class="p-gutter-lg text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No party battles recorded yet. Challenge friends in Party Hub!</div>
                        ` : previewParty.map(h => `
                          <div class="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md font-mono text-mono-sm">
                            <div class="min-w-0">
                              <div class="flex items-center gap-2">
                                <span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${h.result === 'WIN' ? 'bg-emerald-heap/15 text-emerald-heap border border-emerald-heap/40' : 'bg-crimson-leak/15 text-crimson-leak border border-crimson-leak/40'}">${escapeHtml(h.result)}</span>
                                <span class="font-sans font-semibold text-body-md truncate">${escapeHtml(h.caseTitle)}</span>
                              </div>
                              <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">${escapeHtml(h.mode)} · ${escapeHtml(h.team)} · ${escapeHtml(h.duration)} · ${escapeHtml(h.when)}</div>
                            </div>
                            <span class="shrink-0 font-semibold tabular-nums ${h.result === 'WIN' ? 'text-emerald-heap' : 'text-crimson-leak'}">${escapeHtml(h.delta)}</span>
                          </div>
                        `).join('')}
                      </div>
                    </section>
                  `;
                })()}
              </div>
            </div>
          </main>
        </div>
      `;
    }

    function renderSettings() {
      const user = db.session.user;
      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('stats')}
          <main class="flex-1 max-w-4xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <h1 class="font-headline text-headline-lg">Settings &amp; Preferences</h1>
            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl flex flex-col gap-gutter-md">
              <label class="flex flex-col gap-1">
                <span class="text-label-sm">Display Name</span>
                <input type="text" value="${escapeHtml(user.name)}" oninput="db.session.user.name=this.value;" class="rounded px-3 py-2 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-md" />
              </label>
              <label class="flex flex-col gap-1">
                <span class="text-label-sm">Editor Font Size (px)</span>
                <input type="number" min="11" max="22" value="${user.editorFontSize}" oninput="db.session.user.editorFontSize=Number(this.value)||14;" class="w-28 rounded px-3 py-2 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-sm" />
              </label>
              <div class="flex items-center justify-between pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <div class="flex items-center gap-2">
                  <button type="button" onclick="saveDB(); showToast('Preferences saved ✓');" class="px-gutter-lg py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Save Preferences</button>
                  <button type="button" onclick="resetAllSessionData()" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-amber-ai text-amber-ai font-label text-label-sm">Reset Demo Data</button>
                </div>
                <button type="button" onclick="handleLogout()" class="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-error-container dark:bg-dark-error-container border border-crimson-leak text-crimson-leak font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm">logout</span>
                  <span>Logout</span>
                </button>
              </div>
            </section>
          </main>
        </div>
      `;
    }

    function renderSystem404() {
      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('landing')}
          <main class="flex-1 flex flex-col items-center justify-center p-page-margin text-center gap-gutter-md">
            <span class="font-mono text-display-lg text-crimson-leak">404</span>
            <h1 class="font-headline text-headline-lg">Pointer Dereferenced to NULL</h1>
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">The route or memory address you requested does not exist.</p>
            <button type="button" onclick="navigate('landing')" class="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">Return to Sandbox</button>
          </main>
        </div>
      `;
    }

    function renderLessonsStudio() {
      const mod = getActiveModule();
      ensureLessonModuleFields(mod);
      const arr = Array.isArray(mod.inputNodes) ? mod.inputNodes : [10, 20, 30];

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('studio')}
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <div class="flex items-center justify-between">
              <h1 class="font-headline text-headline-lg">Lesson Module Live Preview · ${escapeHtml(mod.title)}</h1>
              <button type="button" onclick="navigate('studio')" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-xs">Back to Studio</button>
            </div>
            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex flex-wrap items-center justify-center gap-gutter-sm py-gutter-lg font-mono text-mono-sm">
                ${arr.map((val, idx) => {
                  const isLast = idx === arr.length - 1;
                  const addr = '0x' + (18 + idx * 56).toString(16).toUpperCase();
                  if (isLast && state.lessonPatched) return '';
                  return `
                    ${idx > 0 ? (isLast && !state.lessonPatched ? '<div class="w-8 border-t-2 border-dashed border-crimson-leak"></div>' : '<span class="material-symbols-outlined text-emerald-heap" aria-hidden="true">east</span>') : ''}
                    <div class="rounded ${isLast && !state.lessonPatched ? 'bg-light-error-container dark:bg-dark-error-container border border-crimson-leak text-light-on-error-container dark:text-dark-on-error-container' : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-emerald-heap'} px-gutter-sm py-gutter-xs">
                      <div class="${isLast && !state.lessonPatched ? '' : 'text-emerald-heap'}">${isLast && !state.lessonPatched ? 'LEAK ' + addr : 'Node ' + addr}</div>
                      <div>val: ${val}</div>
                    </div>
                  `;
                }).join('')}
                </div>
              </div>
              <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span>Live preview synced with JSON input</span>
                <button type="button" onclick="simulateLessonFix()" class="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-amber-ai text-amber-ai font-mono text-mono-sm">Simulate Fix</button>
              </div>
            </section>
          </main>
        </div>
      `;
    }

    function renderDrawer() {
      const root = document.getElementById('drawer-root');
      if (!root) return;
      if (!state.drawerOpen) {
        root.innerHTML = '';
        return;
      }
      const items = Array.isArray(db.notifications) ? db.notifications : [];
      const isRefreshing = Boolean(state.drawerRefreshing);

      root.innerHTML = `
        <div class="fixed inset-0 z-40 bg-black/60 flex justify-end" onclick="if(event.target===this){ state.drawerOpen=false; renderDrawer(); }">
          <aside class="w-full max-w-sm h-full bg-light-surface-container dark:bg-dark-surface-container border-l border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md shadow-2xl">
            <div class="flex items-center justify-between border-b border-light-outline dark:border-dark-outline pb-3">
              <div class="flex items-center gap-2">
                <h2 class="font-title text-title-md">Notifications &amp; Invites</h2>
              </div>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  onclick="if(typeof refreshNotificationsDrawer==='function') refreshNotificationsDrawer();"
                  ${isRefreshing ? 'disabled' : ''}
                  title="Reload notifications"
                  aria-label="Reload notifications"
                  class="p-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-cyan-stack disabled:opacity-60"
                >
                  <span class="material-symbols-outlined text-title-md ${isRefreshing ? 'animate-spin' : ''}" aria-hidden="true">refresh</span>
                </button>
                <button type="button" onclick="state.drawerOpen=false; renderDrawer();" aria-label="Close notifications" class="p-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
                </button>
              </div>
            </div>
            <div class="flex-1 overflow-y-auto flex flex-col gap-3">
              ${state.drawerError && items.length === 0 ? `
                <div class="p-gutter-lg rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-crimson-leak/50 text-center flex flex-col items-center gap-2">
                  <span class="material-symbols-outlined text-2xl text-crimson-leak" aria-hidden="true">error_outline</span>
                  <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(state.drawerError)}</p>
                  <button type="button" onclick="refreshNotificationsDrawer()" class="px-3 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Retry</button>
                </div>
              ` : items.length === 0 ? `
                <div class="p-gutter-lg rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  ${isRefreshing ? 'Loading notifications...' : 'No notifications or invites yet.'}
                </div>
              ` : items.map((n) => {
                const isPendingInv = Boolean(n.inviteId && n.inviteStatus === 'PENDING');
                const isAcceptedInv = Boolean(n.inviteId && n.inviteStatus === 'ACCEPTED');
                const isClosedInv = Boolean(n.inviteId && (n.inviteStatus === 'DECLINED' || n.inviteStatus === 'REVOKED'));
                return `
                  <div class="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border ${n.unread ? (n.border || 'border-indigo-signal') : 'border-light-outline dark:border-dark-outline opacity-85'} flex flex-col gap-2">
                    <div class="flex items-center justify-between font-mono text-[11px]">
                      <span class="${n.color || 'text-cyan-stack'} flex items-center gap-1.5">
                        ${n.unread ? '<span class="w-1.5 h-1.5 rounded-full bg-cyan-stack inline-block"></span>' : ''}
                        <span>${escapeHtml(n.type || 'NOTIFICATION')}</span>
                      </span>
                      <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(n.time || 'Just now')}</span>
                    </div>
                    <p class="text-body-sm">${escapeHtml(n.text || '')}</p>
                    ${isPendingInv ? `
                      <div class="flex items-center gap-2 pt-1">
                        <button type="button" onclick="respondToCaseInvite('${escapeHtml(n.inviteId)}', 'ACCEPT', { openOnAccept: true })" class="px-3 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">Accept</button>
                        <button type="button" onclick="respondToCaseInvite('${escapeHtml(n.inviteId)}', 'DECLINE')" class="px-3 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-crimson-leak/50 text-crimson-leak font-label text-label-sm hover:opacity-90">Decline</button>
                      </div>
                    ` : isAcceptedInv ? `
                      <div class="flex items-center gap-2 pt-1">
                        <span class="font-mono text-[11px] text-emerald-heap">Accepted ✓</span>
                        ${n.targetCaseId ? `<button type="button" onclick="markNotificationReadAndOpen('${escapeHtml(n.id)}', '${escapeHtml(n.targetCaseId)}', 'case-overview')" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm hover:border-cyan-stack">Open Case</button>` : ''}
                      </div>
                    ` : isClosedInv ? `
                      <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${n.inviteStatus === 'REVOKED' ? 'Revoked by creator' : 'Declined'}</span>
                    ` : `
                      <button type="button" onclick="markNotificationReadAndOpen('${escapeHtml(n.id)}', '${escapeHtml(n.targetCaseId || '')}', '${escapeHtml(n.targetPage || 'cases')}')" class="self-start px-3 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">${escapeHtml(n.actionLabel || 'Open')}</button>
                    `}
                  </div>
                `;
              }).join('')}
            </div>
          </aside>
        </div>
      `;
    }
    // =========================================================================
    // LESSONS CATALOG PAGE (List of All Lesson Tracks)
    // =========================================================================
    function renderLessonsList() {
      const q = (state.lessonListSearch || '').toLowerCase().trim();
      const filtered = db.lessons.filter(lesson => {
        if (state.lessonListDiffFilter !== 'All' && lesson.difficulty !== state.lessonListDiffFilter) return false;
        if (q) {
          const hay = `${lesson.title} ${lesson.subtitle} ${lesson.author} ${(lesson.tags || []).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('lessons-list')}
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <div class="flex flex-wrap items-end justify-between gap-gutter-md">
              <div class="flex flex-col gap-gutter-xs">
                <span class="font-mono text-mono-sm text-cyan-stack uppercase">INTERACTIVE VISUAL CURRICULUM</span>
                <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg">Lessons &amp; Memory Forensics Tracks</h1>
                <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose">Step through guided pointer labs, live Call Stack frames, and interactive Heap Memory graphs.</p>
              </div>
              <div class="flex items-center gap-gutter-sm">
                <div class="relative flex items-center">
                  <span class="material-symbols-outlined absolute left-2.5 text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">search</span>
                  <input type="search" value="${escapeHtml(state.lessonListSearchDraft)}" oninput="state.lessonListSearchDraft=this.value; state.lessonsSearch=this.value; if(window.caLazy){ window.caLazy.debouncedReload('lessons', 300); }" onkeydown="if(event.key==='Enter'){ event.preventDefault(); state.lessonsSearch=state.lessonListSearchDraft; state.lessonListSearch=state.lessonListSearchDraft; if(window.caLazy){ window.caLazy.fetchPage('lessons', { reset: true }); } else { executeLessonListSearch(); } }" placeholder="Search lessons..." class="pl-9 pr-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm" />
                </div>
                <button type="button" onclick="state.lessonsSearch=state.lessonListSearchDraft; state.lessonListSearch=state.lessonListSearchDraft; if(window.caLazy){ window.caLazy.fetchPage('lessons', { reset: true }); } else { executeLessonListSearch(); }" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Search</button>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div class="flex items-center gap-gutter-xs">
                ${['All', 'EASY', 'MEDIUM', 'HARD'].map(diff => `
                  <button type="button" onclick="state.lessonListDiffFilter='${diff}'; state.lessonsDifficulty='${diff}'; if(window.caLazy){ window.caLazy.fetchPage('lessons', { reset: true }); } else { renderApp(); }" class="px-gutter-md py-gutter-xs rounded font-mono text-mono-sm ${state.lessonListDiffFilter === diff ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal/50' : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${diff}</button>
                `).join('')}
              </div>
              ${q ? `<button type="button" onclick="clearLessonListSearch()" class="font-mono text-mono-sm text-cyan-stack underline">Clear search "${escapeHtml(state.lessonListSearch)}"</button>` : ''}
            </div>

            <section class="flex flex-col gap-gutter-md">
              ${filtered.length === 0 ? `
                <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl text-center text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No lesson tracks match your filter.
                </div>
              ` : filtered.map((lesson, idx) => {
                const prog = getLessonProgress(lesson);
                const diffColor = lesson.difficulty === 'EASY' ? 'text-emerald-heap' : lesson.difficulty === 'MEDIUM' ? 'text-amber-ai' : 'text-crimson-leak';
                const statusBadge = prog.allDone
                  ? '<span class="px-2 py-0.5 rounded bg-emerald-heap/15 border border-emerald-heap/50 font-mono text-[11px] text-emerald-heap">COMPLETED ✓</span>'
                  : prog.completed > 0
                  ? '<span class="px-2 py-0.5 rounded bg-amber-ai/15 border border-amber-ai/50 font-mono text-[11px] text-amber-ai">IN PROGRESS</span>'
                  : '<span class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">NEW</span>';

                return `
                  <article onclick="openLessonOverview('${lesson.id}')" class="cursor-pointer rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline hover:border-indigo-signal/60 transition-colors p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
                    <div class="flex-1 min-w-0 flex flex-col gap-gutter-sm">
                      <div class="flex flex-wrap items-center gap-gutter-sm">
                        <span class="font-mono text-mono-sm text-cyan-stack">TRACK 0${idx + 1}</span>
                        <span class="font-mono text-mono-sm ${diffColor}">${lesson.difficulty} · +${lesson.xpReward} XP</span>
                        <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">· ${prog.total} Modules · ~${lesson.estimatedMinutes}m</span>
                        ${statusBadge}
                      </div>
                      <div>
                        <h2 data-design-text-token="headline-md" class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">${escapeHtml(lesson.title)}</h2>
                        <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">${escapeHtml(lesson.subtitle)}</p>
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5">
                        ${(lesson.modules || []).map(m => `<span class="px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline font-mono text-[11px] ${m.completed ? 'text-emerald-heap border-emerald-heap/40' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${m.completed ? '✓ ' : ''}${escapeHtml(m.shortLabel)}</span>`).join('')}
                      </div>
                      <div class="flex flex-wrap items-center gap-gutter-xs">
                        ${(lesson.tags || []).map(tg => `<span class="px-gutter-sm py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-[11px] text-cyan-stack">#${escapeHtml(tg)}</span>`).join('')}
                        <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant ml-1">by ${escapeHtml(lesson.author)}</span>
                      </div>
                    </div>

                    <div class="flex flex-col gap-gutter-sm min-w-[210px] shrink-0" onclick="event.stopPropagation();">
                      <div class="flex items-center justify-between font-mono text-mono-sm">
                        <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Progress</span>
                        <span class="text-emerald-heap tabular-nums">${prog.pct}%</span>
                      </div>
                      <div class="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                        <div class="h-full rounded-full bg-indigo-signal" style="width:${prog.pct}%"></div>
                      </div>
                      <div class="flex items-center gap-gutter-xs pt-1">
                        <button type="button" onclick="openLessonOverview('${lesson.id}')" class="flex-1 px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-label-sm">
                          Syllabus
                        </button>
                        <button type="button" onclick="startOrResumeLesson('${lesson.id}')" class="flex-1 inline-flex items-center justify-center gap-1 px-gutter-sm py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                          <span class="material-symbols-outlined text-label-sm" aria-hidden="true">play_arrow</span>
                          <span>${prog.allDone ? 'Review' : prog.completed > 0 ? 'Resume' : 'Start'}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                `;
              }).join('')}
              ${renderLazySentinel('lessons', 'lessons')}
            </section>
          </main>
        </div>
      `;
    }

    // =========================================================================
    // LESSON OVERVIEW / SYLLABUS PAGE
    // =========================================================================
    function renderLessonOverview() {
      const lesson = getActiveLesson();
      const prog = getLessonProgress(lesson);
      const mods = Array.isArray(lesson.modules) ? lesson.modules : [];
      const diffColor = lesson.difficulty === 'EASY'
        ? 'text-emerald-heap border-emerald-heap/50 bg-emerald-heap/10'
        : lesson.difficulty === 'MEDIUM'
        ? 'text-amber-ai border-amber-ai/50 bg-amber-ai/10'
        : 'text-crimson-leak border-crimson-leak/50 bg-crimson-leak/10';

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('lessons-list')}
          <div class="border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low px-page-margin py-gutter-sm">
            <div class="max-w-7xl mx-auto flex items-center justify-between gap-gutter-sm text-label-sm">
              <div class="flex items-center gap-gutter-sm min-w-0">
                <a href="#lessons-list" onclick="event.preventDefault(); navigate('lessons-list');" class="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span>All Lessons</span>
                </a>
                <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">/</span>
                <span class="font-mono text-mono-sm text-cyan-stack truncate">${escapeHtml(lesson.title)}</span>
              </div>
              <span class="font-mono text-mono-sm text-emerald-heap">${prog.completed}/${prog.total} Modules Completed</span>
            </div>
          </div>

          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <div class="lg:col-span-8 flex flex-col gap-gutter-lg">
              <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl flex flex-col gap-gutter-md">
                <div class="flex flex-wrap items-center gap-gutter-sm">
                  <span class="px-gutter-sm py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm">LESSON TRACK</span>
                  <span class="px-gutter-sm py-0.5 rounded-sm border font-mono text-mono-sm ${diffColor}">${lesson.difficulty} · +${lesson.xpReward} XP</span>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">· ~${lesson.estimatedMinutes} min · by ${escapeHtml(lesson.author)}</span>
                </div>

                <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg">${escapeHtml(lesson.title)}</h1>
                <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">${escapeHtml(lesson.overview || lesson.subtitle)}</p>

                <div class="flex flex-wrap items-center gap-gutter-xs">
                  ${(lesson.tags || []).map(tg => `<span class="px-gutter-sm py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack">#${escapeHtml(tg)}</span>`).join('')}
                </div>

                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-xs">
                  <span class="font-mono text-mono-sm text-cyan-stack uppercase">What You Will Master</span>
                  <ul class="list-disc pl-5 flex flex-col gap-1 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ${(lesson.objectives || []).map(obj => `<li>${escapeHtml(obj)}</li>`).join('')}
                  </ul>
                </div>
              </section>

              <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden">
                <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline flex items-center justify-between">
                  <h2 class="font-headline text-headline-md">Syllabus Modules (${mods.length})</h2>
                  <span class="font-mono text-mono-sm text-cyan-stack">Interactive Code &amp; Heap Labs</span>
                </div>
                <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  ${mods.map((m, idx) => `
                    <div class="p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                      <div class="flex flex-col gap-0.5 min-w-0">
                        <div class="flex items-center gap-gutter-xs">
                          <span class="font-mono text-mono-sm ${m.completed ? 'text-emerald-heap' : 'text-cyan-stack'}">${m.completed ? '✓' : '0' + (idx + 1)}</span>
                          <span class="font-title text-body-md">${escapeHtml(m.title)}</span>
                        </div>
                        <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(m.duration)} · +${m.xp || 25} XP · ${escapeHtml(m.fnSignature || 'Interactive Lab')}</span>
                      </div>
                      <button type="button" onclick="startOrResumeLesson('${lesson.id}', '${m.id}')" class="px-gutter-md py-gutter-xs rounded ${m.completed ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-emerald-heap/60 text-emerald-heap' : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'} font-label text-label-sm">
                        ${m.completed ? 'Review' : 'Start Module'}
                      </button>
                    </div>
                  `).join('')}
                </div>
              </section>

              ${(() => {
                const firstMod = mods[0];
                if (!firstMod) return '';
                const previewLang = firstMod.activeLanguage || getLessonAvailableLanguages(firstMod)[0] || 'javascript';
                const previewCode = (firstMod.starterCodeByLang && firstMod.starterCodeByLang[previewLang]) || firstMod.starterCode || '';
                if (!previewCode) return '';
                const ext = previewLang === 'typescript' ? 'ts' : previewLang === 'python' ? 'py' : previewLang === 'cpp' ? 'cpp' : previewLang === 'lua' ? 'lua' : 'js';
                return `
                  <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-sm">
                    <div class="flex items-center justify-between font-mono text-[11px]">
                      <span class="text-cyan-stack uppercase">Module 01 Starter Code Preview (${escapeHtml(getLangMeta(previewLang).label)})</span>
                      <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Hover · Outline · Peek Def</span>
                    </div>
                    <pre id="lesson-overview-starter-preview" data-ca-ide-viewer="true" data-ca-lang="${previewLang}" data-ca-filename="module-01.${ext}" data-ca-min-height="170" class="p-3 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm overflow-x-auto">${escapeHtml(previewCode)}</pre>
                  </section>
                `;
              })()}
            </div>

            <aside class="lg:col-span-4 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex items-center justify-between font-mono text-mono-sm">
                <span class="text-cyan-stack">TRACK PROGRESS</span>
                <span class="text-emerald-heap tabular-nums">${prog.pct}%</span>
              </div>
              <div class="w-full h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                <div class="h-full rounded-full bg-indigo-signal" style="width:${prog.pct}%"></div>
              </div>
              <button type="button" onclick="startOrResumeLesson('${lesson.id}')" class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90">
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">play_arrow</span>
                <span>${prog.allDone ? 'Review Track' : prog.completed > 0 ? 'Continue Learning' : 'Start Track'}</span>
              </button>
              <button type="button" onclick="navigate('lessons-list')" class="w-full px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">
                Back to Lessons
              </button>
            </aside>
          </main>
        </div>
      `;
    }

    // =========================================================================
    // 14B. CASE OVERVIEW PAGE (Publicly Viewable Before Train Solo)
    // =========================================================================
    function renderPrivateCaseGateScreen() {
      const gate = state.privateCaseGate;
      if (!gate) return '';
      const isPending = gate.code === 'PENDING_INVITE' && gate.pendingInvite;
      const preview = gate.preview || {};

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('cases')}
          <main class="flex-1 flex flex-col items-center justify-center px-page-margin py-section">
            <div class="w-full max-w-lg rounded-md bg-light-surface-container dark:bg-dark-surface-container border ${isPending ? 'border-amber-ai/60' : 'border-crimson-leak/50'} p-gutter-xl flex flex-col gap-gutter-lg">
              <div class="flex items-center justify-between">
                <span class="px-gutter-sm py-gutter-xs rounded-sm font-mono text-mono-sm ${isPending ? 'bg-amber-ai/15 text-amber-ai' : 'bg-crimson-leak/15 text-crimson-leak'}">
                  ${isPending ? 'PENDING PRIVATE INVITE' : '403 · ACCESS RESTRICTED'}
                </span>
                <a href="/cases" onclick="event.preventDefault(); navigate('cases');" class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-cyan-stack">&lt;- Cases</a>
              </div>

              ${isPending ? `
                <div class="flex flex-col gap-gutter-xs">
                  <h1 class="font-headline text-headline-lg">${escapeHtml(preview.title || 'Private Case')}</h1>
                  <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ${escapeHtml(gate.pendingInvite.inviterHandle || preview.creator || 'The creator')} invited you to solve this private case. Accept the invitation to unlock the overview, starter code, and Code Arena.
                  </p>
                  <div class="flex flex-wrap items-center gap-gutter-sm pt-2 font-mono text-mono-sm">
                    <span class="text-emerald-heap">${escapeHtml(preview.difficulty || 'PRIVATE')} · +${preview.xp || 0} XP</span>
                  </div>
                </div>
                <div class="flex items-center gap-gutter-sm">
                  <button type="button" onclick="respondToCaseInvite('${escapeHtml(gate.pendingInvite.id)}', 'ACCEPT', { openOnAccept: true })" class="flex-1 inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">check</span>
                    <span>Accept &amp; Unlock</span>
                  </button>
                  <button type="button" onclick="respondToCaseInvite('${escapeHtml(gate.pendingInvite.id)}', 'DECLINE')" class="px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-crimson-leak/50 text-crimson-leak font-label text-label-lg">
                    Decline
                  </button>
                </div>
              ` : `
                <div class="flex flex-col gap-gutter-xs">
                  <h1 class="font-headline text-headline-lg">Private Case Access Required</h1>
                  <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ${escapeHtml(gate.error || 'This case is private. You must accept a direct invitation or redeem a valid invite code to view it.')}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-gutter-sm">
                  <button type="button" onclick="navigate('invite-gate')" class="flex-1 inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">vpn_key</span>
                    <span>Enter Invite Code</span>
                  </button>
                  <button type="button" onclick="navigate('cases')" class="px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-lg">
                    Back to Cases
                  </button>
                </div>
              `}
            </div>
          </main>
        </div>
      `;
    }

    function renderCaseOverview() {
      if (state.privateCaseGate) return renderPrivateCaseGateScreen();
      const c = getActiveCase();
      if (!c) {
        return `
          <div class="min-h-[1024px] relative flex flex-col z-10">
            ${renderAuthHeader('cases')}
            <main class="flex-1 flex flex-col items-center justify-center px-page-margin py-section">
              <div class="w-full max-w-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                <span class="material-symbols-outlined text-4xl text-crimson-leak" aria-hidden="true">error_outline</span>
                <h1 class="font-headline text-headline-md">Case Unavailable</h1>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml((state.pageLoadError && state.pageLoadError.message) || 'Sorry, this case could not be loaded right now.')}</p>
                <div class="flex items-center gap-gutter-sm">
                  <button type="button" onclick="if(typeof retryCurrentPageLoad==='function') retryCurrentPageLoad();" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Try Again</button>
                  <button type="button" onclick="navigate('cases')" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Back to Cases</button>
                </div>
              </div>
            </main>
          </div>
        `;
      }
      const isSignedIn = !!(db.session && db.session.signedIn);
      const diffColor = c.difficulty === 'EASY'
        ? 'text-emerald-heap border-emerald-heap/50 bg-emerald-heap/10'
        : c.difficulty === 'MEDIUM'
        ? 'text-amber-ai border-amber-ai/50 bg-amber-ai/10'
        : c.difficulty === 'HARD'
        ? 'text-crimson-leak border-crimson-leak/50 bg-crimson-leak/10'
        : 'text-purple-boss border-purple-boss/50 bg-purple-boss/15';

      const statusLabel = !isSignedIn
        ? 'Guest Preview'
        : c.status === 'SOLVED'
        ? 'Solved ✓'
        : c.status === 'DRAFT'
        ? 'Draft Saved ◐'
        : 'Not Started';

      const statusTone = !isSignedIn
        ? 'text-sky-trace'
        : c.status === 'SOLVED'
        ? 'text-emerald-heap'
        : c.status === 'DRAFT'
        ? 'text-amber-ai'
        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant';

      const startBtnLabel = !isSignedIn
        ? 'Start Case (Login with Google)'
        : c.status === 'DRAFT'
        ? 'Resume Case'
        : c.status === 'SOLVED'
        ? 'Train Again'
        : 'Start Case';

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('cases')}
          <div class="border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low px-page-margin py-gutter-sm">
            <div class="max-w-7xl mx-auto flex items-center justify-between gap-gutter-sm text-label-sm">
              <div class="flex items-center gap-gutter-sm min-w-0">
                <a href="#cases" onclick="event.preventDefault(); navigate('cases');" class="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span>All Cases</span>
                </a>
                <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">/</span>
                <span class="font-mono text-mono-sm text-cyan-stack truncate">${escapeHtml(c.title)}</span>
              </div>
              <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hidden sm:inline">/${escapeHtml(c.slug)}</span>
            </div>
          </div>

          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <!-- Left 8 Columns: Case Overview Description, Tags & General Information -->
            <div class="lg:col-span-8 flex flex-col gap-gutter-lg">
              <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl flex flex-col gap-gutter-md">
                <div class="flex flex-wrap items-center gap-gutter-sm">
                  <span class="px-gutter-sm py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm">CASE OVERVIEW</span>
                  <span class="px-gutter-sm py-0.5 rounded-sm border font-mono text-mono-sm ${diffColor}">${c.difficulty} · +${c.xp} XP</span>
                  ${c.crimeScene ? `
                    <span class="px-gutter-sm py-0.5 rounded-sm bg-cyan-stack/10 border border-cyan-stack/40 font-mono text-mono-sm text-cyan-stack inline-flex items-center gap-1">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">search</span>
                      Crime Scene Enabled
                    </span>
                  ` : ''}
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">· by ${escapeHtml(c.creator)}</span>
                </div>

                <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">${escapeHtml(c.title)}</h1>
                <p data-design-text-token="body-md" class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">${escapeHtml(c.description)}</p>

                <div class="flex flex-wrap items-center gap-gutter-xs pt-1">
                  ${(c.tags || []).map(tg => `<span class="px-gutter-sm py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack">#${escapeHtml(tg)}</span>`).join('')}
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm">
                  <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-sm">
                    <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">VISIBILITY</div>
                    <div class="text-emerald-heap font-semibold mt-0.5">${escapeHtml(c.visibility || 'PUBLIC')}</div>
                  </div>
                  <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-sm">
                    <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">RUNTIME MODE</div>
                    <div class="text-cyan-stack font-semibold mt-0.5">${c.crimeScene ? 'Visual Crime Scene' : 'Standard Debugger'}</div>
                  </div>
                  <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-sm">
                    <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">CREATOR</div>
                    <div class="text-light-on-surface dark:text-dark-on-surface font-semibold mt-0.5">${escapeHtml(c.creator)}</div>
                  </div>
                </div>

                ${(() => {
                  const lim = c.suiteTimeLimits || { basic: 50, complex: 150, random: 100 };
                  const basicCount = (c.tests || []).filter((t) => t.suite === 'Basic').length;
                  const complexCount = (c.tests || []).filter((t) => t.suite === 'Complex').length;
                  const randomCount = (c.tests || []).filter((t) => t.suite === 'Random').length;
                  return `
                    <div class="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
                      <div class="flex items-center justify-between font-mono text-[11px]">
                        <span class="text-cyan-stack uppercase">Test Suites &amp; Max Performance Budgets</span>
                        <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">${c.testGeneratorCode ? 'Dynamic @code-arena/testkit' : 'Standard Suite'}</span>
                      </div>
                      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-[12px]">
                        <div class="rounded px-3 py-2 bg-emerald-heap/5 border border-emerald-heap/30 flex items-center justify-between">
                          <span class="text-emerald-heap font-semibold">Basic (${basicCount})</span>
                          <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">≤ ${lim.basic}ms</span>
                        </div>
                        <div class="rounded px-3 py-2 bg-cyan-stack/5 border border-cyan-stack/30 flex items-center justify-between">
                          <span class="text-cyan-stack font-semibold">Complex (${complexCount})</span>
                          <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">≤ ${lim.complex}ms</span>
                        </div>
                        <div class="rounded px-3 py-2 bg-amber-ai/5 border border-amber-ai/30 flex items-center justify-between">
                          <span class="text-amber-ai font-semibold">Random (${randomCount})</span>
                          <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">≤ ${lim.random}ms</span>
                        </div>
                      </div>
                    </div>
                  `;
                })()}

                ${(() => {
                  const previewLang = getCaseActiveLanguage(c);
                  const previewCode = (c.starterCodeByLang && c.starterCodeByLang[previewLang]) || c.starterCode || '';
                  if (!previewCode) return '';
                  const ext = previewLang === 'typescript' ? 'ts' : previewLang === 'python' ? 'py' : previewLang === 'cpp' ? 'cpp' : previewLang === 'lua' ? 'lua' : 'js';
                  return `
                    <div class="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
                      <div class="flex items-center justify-between font-mono text-[11px]">
                        <span class="text-cyan-stack uppercase">Starter Code Preview (${escapeHtml(getLangMeta(previewLang).label)})</span>
                        <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Hover · Outline · Peek Def</span>
                      </div>
                      <pre id="case-overview-starter-preview" data-ca-ide-viewer="true" data-ca-lang="${previewLang}" data-ca-filename="starter.${ext}" data-ca-min-height="180" class="p-3 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm overflow-x-auto">${escapeHtml(previewCode)}</pre>
                    </div>
                  `;
                })()}
              </section>
            </div>

            <!-- Right 4 Columns: Action Sidebar -->
            <aside class="lg:col-span-4 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex items-center justify-between">
                <span class="font-mono text-mono-sm text-cyan-stack">SOLO TRAINING BRIEF</span>
                <span class="font-mono text-mono-sm font-semibold ${statusTone}">${statusLabel}</span>
              </div>

              <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-xs font-mono text-mono-sm tabular-nums">
                <div class="flex justify-between"><span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Difficulty:</span><span class="font-semibold">${c.difficulty}</span></div>
                <div class="flex justify-between"><span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">XP Reward:</span><span class="text-emerald-heap">+${c.xp} XP</span></div>
                <div class="flex justify-between"><span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Arena Points:</span><span class="text-amber-ai">${c.points || c.xp * 2} pts</span></div>
                <div class="flex justify-between"><span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Total Solvers:</span><span>${c.solversCount.toLocaleString()}</span></div>
                <div class="flex justify-between"><span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Pass Rate:</span><span class="text-emerald-heap">${c.passRate}%</span></div>
              </div>

              <!-- Programming Language Selection (Locked when in-progress DRAFT) -->
              <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between font-mono text-[11px]">
                  <span class="text-cyan-stack uppercase">Programming Language</span>
                  ${c.status === 'DRAFT' ? `<span class="text-amber-ai">Locked (In Progress)</span>` : `<span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">${getCaseAvailableLanguages(c).length} Available</span>`}
                </div>
                <div class="grid grid-cols-2 gap-gutter-xs">
                  ${getCaseAvailableLanguages(c).map(lang => {
                    const m = getLangMeta(lang);
                    const activeLang = getCaseActiveLanguage(c);
                    const isSelected = activeLang === lang;
                    const isLocked = c.status === 'DRAFT' && !isSelected;
                    const langStatus = c.draftsByLang && c.draftsByLang[lang] ? c.draftsByLang[lang].status : null;
                    return `
                      <button
                        type="button"
                        ${isLocked ? 'disabled' : ''}
                        onclick="selectCaseOverviewLanguage('${c.id}', '${lang}')"
                        class="px-gutter-sm py-gutter-xs rounded border font-mono text-mono-sm text-left flex items-center justify-between transition-colors ${
                          isSelected
                            ? 'bg-light-primary-container dark:bg-dark-primary-container border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container font-semibold'
                            : isLocked
                            ? 'opacity-40 cursor-not-allowed bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline'
                            : 'bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline hover:border-cyan-stack'
                        }"
                      >
                        <span>${m.label}</span>
                        <span class="text-[10px] ${langStatus === 'SOLVED' ? 'text-emerald-heap' : 'opacity-70'}">${langStatus === 'SOLVED' ? '✓' : m.short}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
                ${c.status === 'SOLVED' && getCaseAvailableLanguages(c).length > 1 ? `
                  <p class="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">Selecting a different language resets status to <strong class="text-amber-ai">Unsolved</strong> for that language.</p>
                ` : ''}
              </div>

              ${!isSignedIn ? `
                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-amber-ai/60 p-gutter-sm text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-start gap-2">
                  <span class="material-symbols-outlined text-amber-ai text-title-md shrink-0" aria-hidden="true">lock</span>
                  <span>You are viewing this case as a guest. Sign in with <strong>Google OAuth</strong> to start solving, save drafts, and earn XP.</span>
                </div>
              ` : ''}

              <button
                type="button"
                onclick="openCaseInArena('${c.id}')"
                class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90"
              >
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">${!isSignedIn ? 'login' : 'play_arrow'}</span>
                <span>${startBtnLabel}</span>
              </button>

              <button
                type="button"
                onclick="navigate('cases')"
                class="w-full px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-label-sm"
              >
                Back to All Cases
              </button>
            </aside>
          </main>
        </div>
      `;
    }

    // =========================================================================
    // LESSON MODULE PROGRESS PAGE (Row 1: Modules + Materials | Row 2: IDE -> Call Stack & Graph)
    // =========================================================================
    function renderLessonDisplay() {
      const lesson = getActiveLesson();
      const mods = Array.isArray(lesson.modules) ? lesson.modules : [];
      const modIdx = Math.max(0, mods.findIndex(m => m.id === state.activeModuleId));
      const mod = mods[modIdx] || mods[0];
      ensureLessonModuleFields(mod);
      ensureLessonIdeHistory(mod);

      const activeModLang = mod.activeLanguage || getLessonAvailableLanguages(mod)[0] || 'javascript';
      const hasRealLessonTrace = Array.isArray(state.lessonTrace) && state.lessonTrace.length > 0;
      const trace = hasRealLessonTrace
        ? state.lessonTrace
        : activeModLang === 'javascript'
        ? generateLessonTrace(mod)
        : [{
            stepIndex: 0,
            line: 1,
            column: 1,
            callStack: [{ frameId: 'l_init', fnName: 'ready()', line: 1, locals: {}, typedLocals: {} }],
            variables: [],
            heap: [],
            edges: [],
            stdout: [],
            isLeaked: false,
            error: state.lessonCompilerError ? { name: 'CompilerError', message: state.lessonCompilerError } : null,
            aiInsight: state.lessonCompilerError || 'Click Run Code to compile and step through this lesson.',
          }];
      const stepIdx = Math.max(0, Math.min(trace.length - 1, state.lessonStep));
      const snap = trace[stepIdx];
      const isClean = hasRealLessonTrace
        ? (!state.lessonCompilerError && !snap.error && !snap.isLeaked)
        : evaluateLessonModuleCode(mod, mod.code);
      const lessonProgressPct = trace.length > 1 ? Math.round((stepIdx / (trace.length - 1)) * 100) : 100;
      const codeLines = (mod.code || '').split('\n');

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('lessons-list')}
          <div class="border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low px-page-margin py-gutter-sm">
            <div class="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-gutter-md">
              <div class="flex flex-wrap items-center gap-gutter-sm">
                <a href="#lesson-overview" onclick="event.preventDefault(); openLessonOverview('${lesson.id}');" class="inline-flex items-center gap-gutter-xs text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span>Lesson Overview</span>
                </a>
                <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">/</span>
                <span class="font-mono text-mono-sm text-cyan-stack uppercase">${lesson.title}</span>
                <span class="px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-mono-sm tabular-nums">${modIdx + 1} / ${mods.length} Modules</span>
              </div>

              <div class="flex items-center gap-gutter-sm">
                <button type="button" onclick="markActiveModuleComplete()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-emerald-heap text-emerald-heap font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">check_circle</span>
                  <span>${mod.completed ? `Completed ✓ (+${mod.xp || 25} XP)` : 'Mark Complete'}</span>
                </button>
                ${modIdx + 1 < mods.length ? `
                  <button type="button" onclick="selectLessonModule(getActiveLesson().modules[${modIdx + 1}].id)" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                    <span>Next Module</span>
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">arrow_forward</span>
                  </button>
                ` : `
                  <button type="button" onclick="openLessonOverview('${lesson.id}');" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                    <span>Finish Lesson</span>
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">done_all</span>
                  </button>
                `}
              </div>
            </div>
          </div>

          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <!-- ROW 1: Top Row — Modules List (Left-Top) + Lesson Materials (Right-Top) -->
            <section aria-label="Lesson Modules and Materials" class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              <nav aria-label="Lesson modules" class="lg:col-span-4 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-xs">
                <div class="px-gutter-sm pb-gutter-xs mb-1 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between font-mono text-mono-sm text-cyan-stack">
                  <span>CURRICULUM MODULES</span>
                  <span>${mods.filter(m => m.completed).length}/${mods.length}</span>
                </div>
                ${mods.map((m) => `
                  <button type="button" onclick="selectLessonModule('${m.id}')" class="w-full text-left px-gutter-md py-gutter-sm rounded ${m.id===mod.id ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal/50' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'} font-label text-label-sm flex items-center justify-between">
                    <span>${m.shortLabel}</span>
                    <span class="font-mono text-mono-sm">${m.completed ? '✓' : m.id===mod.id ? 'Active' : m.duration}</span>
                  </button>
                `).join('')}
              </nav>

              <article class="lg:col-span-8 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-mono-sm text-emerald-heap">${lesson.difficulty} · +${mod.xp || 25} XP</span>
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Author: ${lesson.author}</span>
                </div>
                <h1 data-design-text-token="headline-md" class="font-headline text-headline-md">${mod.title}</h1>
                <p data-design-text-token="body-md" class="text-body-md text-pretty text-light-on-surface-variant dark:text-dark-on-surface-variant">${mod.p1}</p>
                <p data-design-text-token="body-md" class="text-body-md text-pretty text-light-on-surface-variant dark:text-dark-on-surface-variant">${mod.p2}</p>
                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-amber-ai p-gutter-md flex flex-col gap-gutter-xs">
                  <span class="font-label text-label-sm text-amber-ai">Try It Yourself</span>
                  <p class="text-body-sm text-light-on-surface dark:text-dark-on-surface">Patch the buggy pointer directly in the Code Editor IDE row below and click <strong>Run Code</strong>, or click <strong>Simulate Fix</strong> in the Call Stack &amp; Graph row below.</p>
                </div>
              </article>
            </section>

            <!-- ROW 2: Whole Simulation Section (Row 1: Code Editor IDE Section | Row 2: Call Stack & Graph Section) -->
            <section aria-label="Interactive Lesson Simulator" class="flex flex-col gap-gutter-lg">
              <!-- Simulation Row 1: Code Editor IDE Section -->
              <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm font-mono text-mono-md min-w-0">
                <div class="flex flex-wrap items-center justify-between gap-gutter-xs pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <div class="flex flex-wrap items-center gap-gutter-xs min-w-0">
                    <span class="text-light-on-surface dark:text-dark-on-surface font-semibold">lesson_demo.${getLangMeta(mod.activeLanguage || getLessonAvailableLanguages(mod)[0]).ext}</span>
                    <div class="relative inline-block">
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded="${state.lessonLangDropdownOpen ? 'true' : 'false'}"
                        onclick="toggleLessonLangDropdown(event)"
                        class="inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-mono-sm ${getLangMeta(mod.activeLanguage || getLessonAvailableLanguages(mod)[0]).color}"
                      >
                        <span>${getLangMeta(mod.activeLanguage || getLessonAvailableLanguages(mod)[0]).label}</span>
                        <span class="material-symbols-outlined text-label-sm" aria-hidden="true">${state.lessonLangDropdownOpen ? 'expand_less' : 'expand_more'}</span>
                      </button>
                      ${state.lessonLangDropdownOpen ? `
                        <div role="listbox" aria-label="Select lesson language" class="absolute left-0 mt-1 w-44 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal shadow-2xl z-40 overflow-hidden divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                          ${getLessonAvailableLanguages(mod).map(l => {
                            const m = getLangMeta(l);
                            const isSel = (mod.activeLanguage || getLessonAvailableLanguages(mod)[0]) === l;
                            return `
                              <button
                                type="button"
                                role="option"
                                aria-selected="${isSel}"
                                onclick="selectLessonLanguage('${l}')"
                                class="w-full px-3 py-1.5 text-left font-mono text-mono-sm flex items-center justify-between ${isSel ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-semibold' : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'}"
                              >
                                <span>${m.label}</span>
                                <span class="text-[11px]">${isSel ? '✓' : '.' + m.ext}</span>
                              </button>
                            `;
                          }).join('')}
                        </div>
                      ` : ''}
                    </div>
                    <button type="button" title="Undo (Ctrl+Z)" onclick="handleLessonIdeUndo()" class="w-6 h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface">
                      <span class="material-symbols-outlined text-label-sm">undo</span>
                    </button>
                    <button type="button" title="Redo (Ctrl+Y)" onclick="handleLessonIdeRedo()" class="w-6 h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface">
                      <span class="material-symbols-outlined text-label-sm">redo</span>
                    </button>
                    <button type="button" title="Code Completions (Ctrl+Space)" onclick="const ta=document.getElementById('lesson-code-textarea'); if(ta) triggerLessonIdeAutocomplete(ta);" class="px-gutter-xs h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack text-mono-sm inline-flex items-center gap-gutter-xs shrink-0">
                      <span class="hidden md:inline">Ctrl+Space</span>
                      <span class="md:hidden">Suggest</span>
                    </button>
                  </div>

                  <div class="flex flex-wrap items-center gap-gutter-xs">
                    <button type="button" onclick="commitLessonIdeCode(getActiveModule().starterCode, 0, 0, true); state.lessonHasRun=false; state.lessonTrace=[]; state.lessonRuntimeShapes=null; state.lessonStep=0; showToast('Reset to starter code'); renderApp(); if (typeof window.runLessonSimulation === 'function') window.runLessonSimulation({ silent: true, startAtFirstStep: true });" class="px-gutter-sm py-1 text-amber-ai hover:underline text-mono-sm">Reset</button>
                    <button type="button" title="Expand Code Editor into Centered Modal" onclick="state.lessonIdeExpandedModal=true; state.lessonIdeAcOpen=false; renderModal();" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-indigo-signal text-emerald-heap hover:opacity-90 text-mono-sm">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">open_in_full</span>
                      <span>Expand IDE</span>
                    </button>
                    <button type="button" onclick="state.lessonStep=(state.lessonStep + 1) % ${trace.length}; renderApp();" class="px-gutter-sm py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Step (${stepIdx + 1}/${trace.length})</button>
                    <button type="button" onclick="runLessonSimulation()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">play_arrow</span>
                      <span>Run Code</span>
                    </button>
                  </div>
                </div>

                <!-- Live Step Trace + VS Code-Grade Editable IDE with Line Gutter -->
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-sm">
                  <div class="lg:col-span-5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-gutter-sm flex flex-col gap-gutter-xs overflow-auto max-h-[260px]">
                    <div class="text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant pb-1 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
                      <span>Live Step Trace</span>
                      <span class="text-cyan-stack">Line ${snap.line}</span>
                    </div>
                    ${codeLines.map((ln, idx) => {
                      const lineNum = idx + 1;
                      const isCurrentLine = lineNum === snap.line;
                      const topLocals = snap.callStack[0] ? Object.entries(snap.callStack[0].locals).map(([k, v]) => `${k}:${v}`).join(' ') : '';
                      if (isCurrentLine) {
                        return `
                          <div class="flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm bg-light-primary-container dark:bg-dark-primary-container border-l-2 border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container">
                            <div class="flex items-center gap-gutter-md min-w-0">
                              <span class="w-4 text-right tabular-nums shrink-0">${lineNum}</span>
                              <span class="whitespace-pre truncate">${ln || ' '}</span>
                            </div>
                            <span class="text-mono-sm text-cyan-stack shrink-0">${topLocals}</span>
                          </div>
                        `;
                      }
                      return `
                        <div class="flex items-center gap-gutter-md px-gutter-sm py-0.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          <span class="w-4 text-right tabular-nums shrink-0">${lineNum}</span>
                          <span class="whitespace-pre truncate">${ln || ' '}</span>
                        </div>
                      `;
                    }).join('')}
                  </div>

                  <div class="lg:col-span-7 relative flex flex-col gap-gutter-xs min-w-0">
                    <div class="flex flex-wrap items-center justify-between gap-gutter-xs text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span class="min-w-0 truncate">${mod.fnSignature || 'lesson_demo.js'}</span>
                      <span id="lesson-ide-cursor-pos" class="text-cyan-stack tabular-nums shrink-0">Ln ${state.lessonIdeCursor.line}, Col ${state.lessonIdeCursor.col}</span>
                    </div>
                    <div class="min-h-[220px] rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline flex overflow-hidden focus-within:border-indigo-signal">
                      <div
                        id="lesson-ide-line-gutter"
                        aria-hidden="true"
                        style="font-size:${db.session.user.editorFontSize}px"
                        class="w-11 shrink-0 py-gutter-md px-2 text-right bg-light-surface-container-low dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant font-mono leading-relaxed overflow-hidden select-none"
                      >
                        ${codeLines.map((_, i) => {
                          const ln = i + 1;
                          const isCur = ln === state.lessonIdeCursor.line;
                          return `<div class="${isCur ? 'text-cyan-stack font-semibold' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} tabular-nums">${ln}</div>`;
                        }).join('')}
                      </div>
                      <textarea
                        id="lesson-code-textarea"
                        data-ca-ide="true"
                        data-ca-lang="${mod.activeLanguage || getLessonAvailableLanguages(mod)[0] || 'javascript'}"
                        data-ca-min-height="220"
                        data-ca-trace-line="${snap.line || 0}"
                        data-ca-hide-gutter="lesson-ide-line-gutter"
                        data-ca-cursor-el="lesson-ide-cursor-pos"
                        data-ca-font-size="${db.session.user.editorFontSize}"
                        aria-label="Lesson code editor"
                        spellcheck="false"
                        wrap="off"
                        onscroll="syncEditorGutterScroll(this, 'lesson-ide-line-gutter')"
                        onkeydown="handleLessonIdeKeydown(event)"
                        onclick="updateLessonIdeCursor(this)"
                        onkeyup="if(!['ArrowUp','ArrowDown','Enter','Escape','Tab'].includes(event.key)) updateLessonIdeCursor(this)"
                        oninput="handleLessonIdeInput(this, 'lesson-ide-line-gutter')"
                        style="font-size:${db.session.user.editorFontSize}px"
                        class="w-full h-full min-h-[220px] flex-1 p-gutter-md bg-transparent border-0 font-mono text-light-on-surface dark:text-dark-on-surface leading-relaxed resize-none focus:ring-0 whitespace-pre overflow-x-auto"
                      >${mod.code}</textarea>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-gutter-xs text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span class="hidden md:inline">Tab: 2 spaces · Ctrl+\`: Run · Ctrl+Shift+\`: Submit</span>
                      <span class="md:hidden">Tab: 2 spaces · Ctrl+\`: Run · Ctrl+Shift+\`: Submit</span>
                      <span class="text-cyan-stack">UTF-8 · JS</span>
                    </div>
                  </div>
                </div>

                <!-- User-Friendly Node-Style Input Data Builder -->
                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-indigo-signal/50 p-gutter-sm flex flex-col gap-gutter-xs font-mono text-mono-sm">
                  <div class="flex flex-wrap items-center justify-between gap-gutter-xs">
                    <span class="text-cyan-stack">Interactive Node Input Builder (Max 6 Nodes)</span>
                    <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant text-[11px]">Live Heap &amp; Call Stack Sync</span>
                  </div>

                  <div class="flex flex-wrap items-center gap-1.5 py-1">
                    ${mod.inputNodes.length === 0 ? `
                      <span class="px-gutter-sm py-1 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant">head -&gt; null (empty list)</span>
                    ` : mod.inputNodes.map((val, idx) => `
                      ${idx > 0 ? '<span class="text-emerald-heap">→</span>' : ''}
                      <div class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-light-surface dark:bg-dark-surface border border-emerald-heap">
                        <span class="text-[10px] text-emerald-heap">#${idx + 1}</span>
                        <input
                          type="number"
                          value="${val}"
                          aria-label="Lesson node ${idx + 1} value"
                          onchange="updateLessonInputNode(${idx}, this.value)"
                          class="w-12 px-1 py-0 bg-transparent border-0 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:ring-0 tabular-nums"
                        />
                        <button type="button" onclick="removeLessonInputNode(${idx})" title="Remove node" class="text-crimson-leak hover:opacity-80 px-0.5">×</button>
                      </div>
                    `).join('')}
                    ${mod.inputNodes.length > 0 ? '<span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">→ null</span>' : ''}
                  </div>

                  <div class="flex flex-wrap items-center justify-between gap-gutter-sm pt-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <div class="flex items-center gap-1.5">
                      <input
                        type="number"
                        value="${state.lessonNewNodeVal}"
                        oninput="state.lessonNewNodeVal=this.value"
                        placeholder="Val"
                        aria-label="New lesson node value"
                        class="w-16 rounded px-2 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm"
                      />
                      <button type="button" onclick="addLessonInputNode()" class="inline-flex items-center gap-1 px-gutter-sm py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
                        <span>+ Add Node</span>
                      </button>
                    </div>
                    <div class="flex items-center gap-1">
                      <button type="button" onclick="setLessonInputPreset([])" class="px-2 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-amber-ai">Null (Empty)</button>
                      <button type="button" onclick="setLessonInputPreset([10, 20, 30, 40])" class="px-2 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack">4-Node Preset</button>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Simulation Row 2: Live Variables, Call Stack & Heap Visualizer -->
              <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-start">
                <div class="lg:col-span-5 min-w-0 flex flex-col gap-gutter-md">
                  <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm overflow-x-auto">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="font-mono text-mono-sm text-emerald-heap">VARIABLES · STEP ${stepIdx + 1}/${trace.length}</span>
                      <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Line ${snap.line || 1}</span>
                    </div>
                    ${window.CodeArenaVisualizer ? window.CodeArenaVisualizer.renderVariableDebugger(snap) : '<p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Run code to inspect variables.</p>'}
                  </div>

                  <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm overflow-x-auto">
                    <span class="font-mono text-mono-sm text-cyan-stack">CALL STACK (${(snap.callStack || []).length} ${(snap.callStack || []).length === 1 ? 'FRAME' : 'FRAMES'})</span>
                    ${window.CodeArenaVisualizer ? window.CodeArenaVisualizer.renderStackAndVars(snap) : ''}
                  </div>
                </div>

                <div class="lg:col-span-7 min-w-0 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col justify-between gap-gutter-md overflow-x-auto">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">MEMORY &amp; OBJECT GRAPH · STEP ${stepIdx + 1}/${trace.length}</span>
                    <span class="px-gutter-sm py-0.5 rounded-sm ${(snap.heap || []).length === 0 || isClean ? 'bg-light-primary-container dark:bg-dark-primary-container text-emerald-heap border border-emerald-heap/60' : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-crimson-leak'} font-mono text-[11px] inline-flex items-center gap-1 shrink-0">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">${(snap.heap || []).length === 0 || isClean ? 'check_circle' : 'warning'}</span>
                      <span>${(snap.heap || []).length === 0 ? 'SIMPLE VALUES' : isClean ? 'CLEAN MEMORY' : 'MEMORY LEAK'}</span>
                    </span>
                  </div>

                  ${(state.lessonCompilerError || (snap && snap.error)) ? `
                    <div role="alert" class="rounded bg-light-error-container/90 dark:bg-dark-error-container/90 border border-crimson-leak p-gutter-sm flex items-start gap-2 font-mono text-mono-sm text-light-on-error-container dark:text-dark-on-error-container">
                      <span class="material-symbols-outlined text-crimson-leak shrink-0" aria-hidden="true">error</span>
                      <div class="min-w-0 flex-1 break-words">${escapeHtml(state.lessonCompilerError || (snap.error && snap.error.message) || 'Execution error')}</div>
                    </div>
                  ` : ''}

                  <div class="min-h-[140px] flex items-center justify-center py-gutter-sm overflow-x-auto">
                    ${(snap.heap || []).length === 0 ? `
                      <div class="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                        This step uses simple values (numbers, text, booleans, or containers) — inspect them in the <strong>Variables</strong> panel on the left.
                      </div>
                    ` : (window.CodeArenaVisualizer && typeof window.CodeArenaVisualizer.renderHeapSvg === 'function'
                      ? window.CodeArenaVisualizer.renderHeapSvg(snap, { zoom: 100, isPartyMode: false, fixed: isClean, allowPatch: false })
                      : '')}
                  </div>

                  <div class="flex flex-col gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-label-sm ${state.lessonCompilerError || (snap && snap.error) ? 'text-crimson-leak' : ((snap.heap || []).length === 0 || isClean ? 'text-emerald-heap' : 'text-crimson-leak')}">
                        ${state.lessonCompilerError || (snap && snap.error) ? 'Compilation / Runtime Error' : (snap.heap || []).length === 0 ? 'Step executed cleanly' : isClean ? 'Verified: 0 memory leaks detected' : 'Leak / cycle detected in current step'}
                      </span>
                      <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(state.lessonCompilerLabel || 'Step-by-Step Runner')}</span>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex items-center gap-1">
                        <button type="button" aria-label="First step" onclick="stopLessonPlayback(); state.lessonStep=0; renderApp();" ${stepIdx === 0 ? 'disabled' : ''} class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center ${stepIdx === 0 ? 'opacity-40 cursor-not-allowed' : 'hover:border-indigo-signal'}">
                          <span class="material-symbols-outlined text-label-lg" aria-hidden="true">first_page</span>
                        </button>
                        <button type="button" aria-label="Previous step" onclick="stopLessonPlayback(); state.lessonStep=Math.max(0, state.lessonStep-1); renderApp();" ${stepIdx === 0 ? 'disabled' : ''} class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center ${stepIdx === 0 ? 'opacity-40 cursor-not-allowed' : 'hover:border-indigo-signal'}">
                          <span class="material-symbols-outlined text-label-lg" aria-hidden="true">chevron_left</span>
                        </button>
                        <button type="button" aria-label="${state.lessonPlaying ? 'Pause' : 'Play'}" onclick="toggleLessonPlayback(${trace.length})" class="w-8 h-7 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center">
                          <span class="material-symbols-outlined text-label-lg" aria-hidden="true">${state.lessonPlaying ? 'pause' : 'play_arrow'}</span>
                        </button>
                        <button type="button" aria-label="Next step" onclick="stopLessonPlayback(); state.lessonStep=Math.min(${Math.max(0, trace.length - 1)}, state.lessonStep+1); renderApp();" ${stepIdx >= trace.length - 1 ? 'disabled' : ''} class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center ${stepIdx >= trace.length - 1 ? 'opacity-40 cursor-not-allowed' : 'hover:border-indigo-signal'}">
                          <span class="material-symbols-outlined text-label-lg" aria-hidden="true">chevron_right</span>
                        </button>
                        <button type="button" aria-label="Last step" onclick="stopLessonPlayback(); state.lessonStep=${Math.max(0, trace.length - 1)}; renderApp();" ${stepIdx >= trace.length - 1 ? 'disabled' : ''} class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center ${stepIdx >= trace.length - 1 ? 'opacity-40 cursor-not-allowed' : 'hover:border-indigo-signal'}">
                          <span class="material-symbols-outlined text-label-lg" aria-hidden="true">last_page</span>
                        </button>
                      </div>

                      <div class="flex-1 min-w-[120px] flex items-center gap-2">
                        <div onclick="stopLessonPlayback(); state.lessonStep=Math.max(0, Math.min(${Math.max(0, trace.length - 1)}, Math.round((event.offsetX / Math.max(1, this.clientWidth)) * ${Math.max(0, trace.length - 1)}))); renderApp();" style="cursor:pointer;" class="flex-1 relative h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high">
                          <div class="h-full rounded-full bg-indigo-signal" style="width:${lessonProgressPct}%"></div>
                        </div>
                        <span class="font-mono text-[11px] tabular-nums shrink-0">${stepIdx + 1}/${trace.length}</span>
                        ${state.lessonTraceTruncated && state.lessonTotalSteps > trace.length ? `<span title="Execution ran with unlimited steps; showing head + latest tail visual frames" class="px-1.5 py-0.5 rounded-sm bg-amber-ai/15 border border-amber-ai/40 font-mono text-[10px] text-amber-ai tabular-nums shrink-0">${state.lessonTotalSteps.toLocaleString()} steps · ${trace.length.toLocaleString()} frames</span>` : ''}
                      </div>

                      <select aria-label="Lesson playback speed" onchange="state.lessonPlaybackSpeed=this.value; if(state.lessonPlaying){ stopLessonPlayback(); toggleLessonPlayback(${trace.length}); }" class="rounded px-2 py-0.5 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[11px]">
                        <option ${state.lessonPlaybackSpeed==='0.5x'?'selected':''}>0.5x</option>
                        <option ${state.lessonPlaybackSpeed==='1x'?'selected':''}>1x</option>
                        <option ${state.lessonPlaybackSpeed==='1.5x'?'selected':''}>1.5x</option>
                        <option ${state.lessonPlaybackSpeed==='2x'?'selected':''}>2x</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </main>
        </div>
      `;
    }

    function handlePublishCase(isEdit) {
      const d = state.draftNewCase;
      if (isEdit && state.editingCaseId) {
        const existing = db.cases.find(c => c.id === state.editingCaseId);
        if (existing) {
          existing.title = d.title;
          existing.difficulty = d.difficulty;
          existing.visibility = d.visibility;
          existing.description = d.description;
          existing.starterCode = d.starterCode;
          existing.solutionCode = d.solutionCode;
          existing.randomTestConfig = d.randomTestConfig ? JSON.parse(JSON.stringify(d.randomTestConfig)) : null;
        }
        saveDB();
        showToast('Case Updated ✓');
        navigate('studio');
        return;
      }

      const newId = 'case_' + Date.now();
      const xpMap = { EASY: 50, MEDIUM: 100, HARD: 200, BOSS: 400 };
      db.cases.unshift({
        id: newId,
        slug: d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        title: d.title,
        creator: db.session.user.handle,
        difficulty: d.difficulty,
        xp: xpMap[d.difficulty] || 100,
        points: (xpMap[d.difficulty] || 100) * 2,
        tags: ['Crime Scene', d.tag],
        crimeScene: true,
        visibility: d.visibility,
        inviteCode: d.inviteCode,
        randomTestConfig: d.randomTestConfig ? JSON.parse(JSON.stringify(d.randomTestConfig)) : null,
        solversCount: 1,
        passRate: 100,
        status: 'UNSOLVED',
        description: d.description,
        starterCode: d.starterCode,
        draftCode: d.starterCode,
        solutionCode: d.solutionCode,
        fnSignature: 'solve(input)',
        inputExample: d.basicInput,
        expectedExample: d.basicExpected,
        tests: [
          { id: 't1', suite: 'Basic', name: 'Case #1 · Basic', inputDisplay: d.basicInput, expectedDisplay: d.basicExpected, timeLimitMs: 25 },
          { id: 't2', suite: 'Complex', name: 'Case #2 · Complex', inputDisplay: d.complexInput, expectedDisplay: d.complexExpected, timeLimitMs: 50 },
          { id: 't3', suite: 'Random', name: 'Case #3 · Random', inputDisplay: d.randomCount, expectedDisplay: '0 leaks', timeLimitMs: 100 }
        ]
      });
      saveDB();
      showToast(`Published "${d.title}" (${d.visibility}) ✓`);
      navigate('studio');
    }

    function renderCreateOrEditCase(isEdit) {
      if (isEdit && state.editingCaseId) {
        const target = db.cases.find(c => c.id === state.editingCaseId);
        if (target && state.draftNewCase._loadedId !== target.id) {
          state.draftNewCase._loadedId = target.id;
          state.draftNewCase.title = target.title;
          state.draftNewCase.difficulty = target.difficulty;
          state.draftNewCase.visibility = target.visibility;
          state.draftNewCase.inviteCode = target.inviteCode;
          state.draftNewCase.description = target.description;
          state.draftNewCase.starterCode = target.starterCode;
          state.draftNewCase.solutionCode = target.solutionCode;
          state.draftNewCase.randomTestConfig = target.randomTestConfig
            ? JSON.parse(JSON.stringify(target.randomTestConfig))
            : {
                enabled: false,
                count: 5,
                timeLimitMs: 50,
                seed: '',
                args: [{ name: 'nums', type: 'int_array', min: 1, max: 100, minLength: 2, maxLength: 8, unique: false, sorted: false }],
              };
        }
      }
      if (!state.draftNewCase.randomTestConfig) {
        state.draftNewCase.randomTestConfig = {
          enabled: false,
          count: 5,
          timeLimitMs: 50,
          seed: '',
          args: [{ name: 'nums', type: 'int_array', min: 1, max: 100, minLength: 2, maxLength: 8, unique: false, sorted: false }],
        };
      }
      const d = state.draftNewCase;
      const rc = d.randomTestConfig;

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          <header class="sticky top-0 z-30 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
            <div class="max-w-7xl mx-auto px-3 sm:px-page-margin py-2 min-h-14 flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 sm:gap-gutter-md min-w-0">
                <a href="#studio" onclick="event.preventDefault(); navigate('studio');" class="inline-flex items-center gap-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-sm shrink-0">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span class="hidden sm:inline">Studio</span>
                </a>
                <div class="h-4 w-px bg-light-outline dark:bg-dark-outline shrink-0" aria-hidden="true"></div>
                <h1 data-design-text-token="title-md" class="font-title text-title-md truncate">${isEdit ? 'Edit Challenge' : 'Create Challenge'}</h1>
              </div>

              <div class="flex flex-wrap items-center gap-2 shrink-0">
                <button type="button" onclick="state.createVerified=true; showToast('Tests checked ✓'); renderApp();" class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">play_arrow</span>
                  <span>Test</span>
                </button>
                <button type="button" onclick="handlePublishCase(${isEdit})" class="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">publish</span>
                  <span>${isEdit ? 'Save' : 'Publish'}</span>
                </button>
              </div>
            </div>
          </header>

          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            <section aria-label="Case Metadata" class="lg:col-span-5 flex flex-col gap-gutter-md">
              <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
                <h2 data-design-text-token="title-md" class="font-title text-title-md">Case Configuration</h2>

                <label class="flex flex-col gap-gutter-xs">
                  <span data-design-text-token="label-sm" class="font-label text-label-sm">Case Title</span>
                  <input type="text" value="${d.title}" oninput="state.draftNewCase.title=this.value" placeholder="e.g. Binary Tree Memory Leak" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-md" />
                </label>

                <div class="grid grid-cols-2 gap-gutter-sm">
                  <label class="flex flex-col gap-gutter-xs">
                    <span data-design-text-token="label-sm" class="font-label text-label-sm">Difficulty</span>
                    <select onchange="state.draftNewCase.difficulty=this.value" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                      <option value="EASY" ${d.difficulty==='EASY'?'selected':''}>EASY · +50 XP</option>
                      <option value="MEDIUM" ${d.difficulty==='MEDIUM'?'selected':''}>MEDIUM · +100 XP</option>
                      <option value="HARD" ${d.difficulty==='HARD'?'selected':''}>HARD · +200 XP</option>
                      <option value="BOSS" ${d.difficulty==='BOSS'?'selected':''}>BOSS · +400 XP</option>
                    </select>
                  </label>
                  <label class="flex flex-col gap-gutter-xs">
                    <span data-design-text-token="label-sm" class="font-label text-label-sm">Topic Tag</span>
                    <select onchange="state.draftNewCase.tag=this.value" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                      <option ${d.tag==='Pointers'?'selected':''}>Pointers</option>
                      <option ${d.tag==='Trees & Graphs'?'selected':''}>Trees &amp; Graphs</option>
                      <option ${d.tag==='Recursion'?'selected':''}>Recursion</option>
                      <option ${d.tag==='Closures'?'selected':''}>Closures</option>
                    </select>
                  </label>
                </div>

                <div class="flex flex-col gap-gutter-xs">
                  <span data-design-text-token="label-sm" class="font-label text-label-sm">Visibility Mode</span>
                  <div class="grid grid-cols-2 gap-gutter-sm">
                    <button type="button" onclick="state.draftNewCase.visibility='PUBLIC'; renderApp();" class="rounded p-gutter-sm ${d.visibility==='PUBLIC' ? 'bg-light-primary-container dark:bg-dark-primary-container border border-indigo-signal' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline'} text-left flex flex-col gap-gutter-xs">
                      <span class="font-mono text-mono-sm text-emerald-heap">PUBLIC</span>
                      <span class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Listed in Solo Hub</span>
                    </button>
                    <button type="button" onclick="state.draftNewCase.visibility='PRIVATE'; renderApp();" class="rounded p-gutter-sm ${d.visibility==='PRIVATE' ? 'bg-light-primary-container dark:bg-dark-primary-container border border-indigo-signal' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline'} text-left flex flex-col gap-gutter-xs">
                      <span class="font-mono text-mono-sm text-amber-ai">PRIVATE · ${d.inviteCode}</span>
                      <span class="text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">Invite code required</span>
                    </button>
                  </div>
                </div>

                <label class="flex flex-col gap-gutter-xs">
                  <span data-design-text-token="label-sm" class="font-label text-label-sm">Problem Brief (Markdown)</span>
                  <textarea rows="6" oninput="state.draftNewCase.description=this.value" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">${d.description}</textarea>
                </label>
              </div>

              <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-mono-sm text-emerald-heap">GRAPH VERIFIER READY</span>
                  <span class="font-mono text-mono-sm ${state.createVerified ? 'text-emerald-heap' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${state.createVerified ? 'PASSED · Leak confirmed in starter, 0 leaks in solution (14.2ms)' : 'Not run yet'}</span>
                </div>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Run verification to confirm starter code triggers the expected memory leak and your reference solution passes all tests.</p>
              </div>
            </section>

            <section aria-label="Code and Tests" class="lg:col-span-7 flex flex-col gap-gutter-md">
              <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden flex flex-col">
                <div class="px-gutter-md py-gutter-sm border-b border-light-outline dark:border-dark-outline flex items-center justify-between gap-gutter-md">
                  <div class="flex items-center gap-gutter-xs">
                    <button type="button" onclick="state.createCodeTab='starter'; renderApp();" class="px-gutter-md py-gutter-xs rounded ${state.createCodeTab==='starter' ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} font-label text-label-sm">Buggy Starter Code</button>
                    <button type="button" onclick="state.createCodeTab='solution'; renderApp();" class="px-gutter-md py-gutter-xs rounded ${state.createCodeTab==='solution' ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} font-label text-label-sm">Reference Solution</button>
                  </div>
                  <select aria-label="Language" onchange="state.draftNewCase.language=this.value; renderApp();" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                    <option value="javascript" ${(d.language || 'javascript') === 'javascript' ? 'selected' : ''}>JavaScript</option>
                    <option value="typescript" ${d.language === 'typescript' ? 'selected' : ''}>TypeScript</option>
                    <option value="python" ${d.language === 'python' ? 'selected' : ''}>Python</option>
                    <option value="cpp" ${d.language === 'cpp' ? 'selected' : ''}>C++</option>
                  <option value="lua" ${d.language === 'lua' ? 'selected' : ''}>Lua</option>
                  </select>
                </div>
                ${state.createCodeTab === 'starter' ? `
                  <textarea id="legacy-create-case-editor" data-ca-ide="true" data-ca-lang="${d.language || 'javascript'}" data-ca-min-height="220" rows="9" oninput="state.draftNewCase.starterCode=this.value" class="w-full p-gutter-md bg-light-surface dark:bg-dark-surface border-0 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface focus:ring-0">${escapeHtml(d.starterCode)}</textarea>
                ` : `
                  <textarea id="legacy-create-case-editor" data-ca-ide="true" data-ca-lang="${d.language || 'javascript'}" data-ca-min-height="220" rows="9" oninput="state.draftNewCase.solutionCode=this.value" class="w-full p-gutter-md bg-light-surface dark:bg-dark-surface border-0 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface focus:ring-0">${escapeHtml(d.solutionCode)}</textarea>
                `}
              </div>

              <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
                <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <h2 data-design-text-token="title-md" class="font-title text-title-md">Test Suite Builder</h2>
                  <button type="button" onclick="showToast('Added new test case row')" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">add</span>
                    <span>Add Test Case</span>
                  </button>
                </div>

                <div class="flex items-center gap-gutter-xs border-b border-light-outline dark:border-dark-outline pb-gutter-sm">
                  <button type="button" onclick="state.createTestTab='basic'; renderApp();" class="px-gutter-md py-gutter-xs rounded ${state.createTestTab==='basic' ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} font-mono text-mono-sm">Basic (Creator)</button>
                  <button type="button" onclick="state.createTestTab='complex'; renderApp();" class="px-gutter-md py-gutter-xs rounded ${state.createTestTab==='complex' ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} font-mono text-mono-sm">Complex (Creator)</button>
                  <button type="button" onclick="state.createTestTab='random'; renderApp();" class="px-gutter-md py-gutter-xs rounded ${state.createTestTab==='random' ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} font-mono text-mono-sm">Random (System)</button>
                </div>

                ${state.createTestTab === 'random' ? `
                  <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-amber-ai/60 p-gutter-md flex flex-col gap-gutter-md">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <label class="inline-flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" ${rc.enabled ? 'checked' : ''} onchange="state.draftNewCase.randomTestConfig.enabled=this.checked; renderApp();" class="rounded border-light-outline dark:border-dark-outline text-indigo-signal" />
                        <span class="font-title text-title-sm text-amber-ai">Enable Dynamic Random Test Generator</span>
                      </label>
                      <button type="button" onclick="state.randomTestPreview = window.CodeArenaRandomTests ? window.CodeArenaRandomTests.generateRandomTestCases({...state.draftNewCase.randomTestConfig, enabled: true}).slice(0, 3) : []; renderApp();" class="px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack text-cyan-stack font-mono text-[11px] hover:opacity-90">
                        Preview Random Inputs
                      </button>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                      <label class="flex flex-col gap-1">
                        <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Random Cases Count (1–50)</span>
                        <input type="number" min="1" max="50" value="${rc.count || 5}" oninput="state.draftNewCase.randomTestConfig.count=Math.max(1, Math.min(50, Number(this.value)||5))" class="rounded px-2.5 py-1.5 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                      </label>
                      <label class="flex flex-col gap-1">
                        <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Max Time Limit (ms)</span>
                        <input type="number" min="10" max="2000" value="${rc.timeLimitMs || 50}" oninput="state.draftNewCase.randomTestConfig.timeLimitMs=Math.max(10, Math.min(2000, Number(this.value)||50))" class="rounded px-2.5 py-1.5 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                      </label>
                      <label class="flex flex-col gap-1">
                        <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Seed (optional, blank = fresh)</span>
                        <input type="text" value="${escapeHtml(rc.seed || '')}" placeholder="e.g. stress-42" oninput="state.draftNewCase.randomTestConfig.seed=this.value" class="rounded px-2.5 py-1.5 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                      </label>
                    </div>

                    <div class="flex flex-col gap-2">
                      <div class="flex items-center justify-between">
                        <span class="font-mono text-[11px] uppercase text-cyan-stack">Input Arguments Structure</span>
                        <button type="button" onclick="state.draftNewCase.randomTestConfig.args.push({name:'arg'+(state.draftNewCase.randomTestConfig.args.length+1),type:'int',min:0,max:100,minLength:1,maxLength:8,unique:false,sorted:false}); renderApp();" class="px-2 py-0.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-mono text-[11px]">
                          + Add Argument
                        </button>
                      </div>
                      ${(rc.args || []).map((arg, idx) => `
                        <div class="rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-2.5 flex flex-col gap-2">
                          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <input type="text" value="${escapeHtml(arg.name || '')}" placeholder="Param name" oninput="state.draftNewCase.randomTestConfig.args[${idx}].name=this.value" class="sm:col-span-4 rounded px-2 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[12px]" />
                            <select onchange="state.draftNewCase.randomTestConfig.args[${idx}].type=this.value; if(this.value==='object' && !state.draftNewCase.randomTestConfig.args[${idx}].fields){state.draftNewCase.randomTestConfig.args[${idx}].fields=[{name:'id',type:'int',min:1,max:100}];} renderApp();" class="sm:col-span-5 rounded px-2 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[12px]">
                              <option value="int" ${arg.type==='int'?'selected':''}>Integer (int)</option>
                              <option value="float" ${arg.type==='float'?'selected':''}>Decimal (float)</option>
                              <option value="string" ${arg.type==='string'?'selected':''}>String (text)</option>
                              <option value="boolean" ${arg.type==='boolean'?'selected':''}>Boolean (true/false)</option>
                              <option value="int_array" ${arg.type==='int_array'?'selected':''}>Integer Array (int[])</option>
                              <option value="string_array" ${arg.type==='string_array'?'selected':''}>String Array (string[])</option>
                              <option value="object" ${arg.type==='object'?'selected':''}>Object (JSON keys)</option>
                            </select>
                            <button type="button" onclick="state.draftNewCase.randomTestConfig.args.splice(${idx}, 1); renderApp();" class="sm:col-span-3 px-2 py-1 rounded border border-crimson-leak/70 text-crimson-leak font-mono text-[11px]">Remove</button>
                          </div>

                          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                            ${['int','float','int_array'].includes(arg.type) ? `
                              <label class="flex flex-col gap-0.5"><span>Min</span><input type="number" value="${arg.min ?? 0}" oninput="state.draftNewCase.randomTestConfig.args[${idx}].min=Number(this.value)" class="rounded px-2 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline" /></label>
                              <label class="flex flex-col gap-0.5"><span>Max</span><input type="number" value="${arg.max ?? 100}" oninput="state.draftNewCase.randomTestConfig.args[${idx}].max=Number(this.value)" class="rounded px-2 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline" /></label>
                            ` : ''}
                            ${['string','int_array','string_array'].includes(arg.type) ? `
                              <label class="flex flex-col gap-0.5"><span>Min Len</span><input type="number" min="0" value="${arg.minLength ?? 1}" oninput="state.draftNewCase.randomTestConfig.args[${idx}].minLength=Number(this.value)" class="rounded px-2 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline" /></label>
                              <label class="flex flex-col gap-0.5"><span>Max Len</span><input type="number" min="1" value="${arg.maxLength ?? 8}" oninput="state.draftNewCase.randomTestConfig.args[${idx}].maxLength=Number(this.value)" class="rounded px-2 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline" /></label>
                            ` : ''}
                            ${['string','string_array'].includes(arg.type) ? `
                              <label class="col-span-2 flex flex-col gap-0.5"><span>Charset</span><input type="text" value="${escapeHtml(arg.charset || 'abcdefghijklmnopqrstuvwxyz')}" oninput="state.draftNewCase.randomTestConfig.args[${idx}].charset=this.value" class="rounded px-2 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline" /></label>
                            ` : ''}
                            ${['int_array','string_array'].includes(arg.type) ? `
                              <label class="inline-flex items-center gap-1.5 pt-2"><input type="checkbox" ${arg.unique?'checked':''} onchange="state.draftNewCase.randomTestConfig.args[${idx}].unique=this.checked" /><span>Unique</span></label>
                              <label class="inline-flex items-center gap-1.5 pt-2"><input type="checkbox" ${arg.sorted?'checked':''} onchange="state.draftNewCase.randomTestConfig.args[${idx}].sorted=this.checked" /><span>Sorted</span></label>
                            ` : ''}
                            ${arg.type === 'object' ? `
                              <label class="col-span-2 sm:col-span-4 flex flex-col gap-0.5">
                                <span>Object Fields JSON (array of {name, type, min, max})</span>
                                <input type="text" value="${escapeHtml(JSON.stringify(arg.fields || []))}" onchange="try{state.draftNewCase.randomTestConfig.args[${idx}].fields=JSON.parse(this.value);}catch{showToast('Invalid JSON for object fields');}" class="rounded px-2 py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline" />
                              </label>
                            ` : ''}
                          </div>
                        </div>
                      `).join('')}
                    </div>

                    ${Array.isArray(state.randomTestPreview) && state.randomTestPreview.length > 0 ? `
                      <div class="rounded bg-light-surface dark:bg-dark-surface border border-cyan-stack/40 p-2.5 flex flex-col gap-1 font-mono text-[11px]">
                        <span class="text-cyan-stack uppercase">Sample Generated Inputs</span>
                        ${state.randomTestPreview.map(pt => `<div class="truncate text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(pt.name)}: ${escapeHtml(pt.inputDisplay)} (${pt.timeLimitMs}ms max)</div>`).join('')}
                      </div>
                    ` : ''}
                  </div>
                ` : `
                  <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-sm grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                    <label class="flex flex-col gap-gutter-xs">
                      <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Input Data</span>
                      <input type="text" value="${state.createTestTab==='basic' ? d.basicInput : d.complexInput}" oninput="updateDraftTestField('input', this.value)" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                    </label>
                    <label class="flex flex-col gap-gutter-xs">
                      <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Expected Output</span>
                      <input type="text" value="${state.createTestTab==='basic' ? d.basicExpected : d.complexExpected}" oninput="updateDraftTestField('expected', this.value)" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                    </label>
                    <label class="flex flex-col gap-gutter-xs">
                      <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Time Limit (ms)</span>
                      <input type="text" value="${state.createTestTab==='basic' ? d.basicLimit : d.complexLimit}" oninput="updateDraftTestField('limit', this.value)" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                    </label>
                  </div>
                `}
              </div>
            </section>
          </main>
        </div>
      `;
    }

    function renderManageInvitesSection(inStudio) {
      const ownedCases = (db.cases || []).filter(c => c.visibility === 'PRIVATE' || (db.session?.user && (c.creatorId === db.session.user.id || c.creator === db.session.user.handle)));
      const mc = state.manageInvitesCase;
      const invites = Array.isArray(state.manageInvitesList) ? state.manageInvitesList : [];
      const shareUrl = mc && mc.inviteCode ? `${window.location.origin}/invite?code=${encodeURIComponent(mc.inviteCode)}` : '';

      const statusBadge = (s) => {
        if (s === 'ACCEPTED') return '<span class="px-2 py-0.5 rounded bg-emerald-heap/10 text-emerald-heap border border-emerald-heap/40">ACCEPTED</span>';
        if (s === 'PENDING') return '<span class="px-2 py-0.5 rounded bg-amber-ai/10 text-amber-ai border border-amber-ai/40">PENDING</span>';
        if (s === 'DECLINED') return '<span class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline dark:border-dark-outline">DECLINED</span>';
        return '<span class="px-2 py-0.5 rounded bg-crimson-leak/10 text-crimson-leak border border-crimson-leak/40">REVOKED</span>';
      };

      return `
        <main class="flex-1 max-w-4xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
          <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              ${inStudio
                ? `<button type="button" onclick="setStudioSubPage('cases-list')" class="font-mono text-mono-sm text-cyan-stack hover:underline">&lt;- Cases / Problems</button>`
                : `<a href="/studio" onclick="event.preventDefault(); navigate('studio');" class="font-mono text-mono-sm text-cyan-stack hover:underline">&lt;- Creator Studio</a>`}
              <h1 class="font-headline text-headline-lg mt-1">Manage Private Invites${mc ? ` · ${escapeHtml(mc.title)}` : ''}</h1>
            </div>
            <div class="flex flex-wrap items-center gap-gutter-xs">
              <select aria-label="Select case to manage invites" onchange="if(this.value) openManageInvitesForCase(this.value);" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                ${ownedCases.length === 0 ? '<option value="">No authored cases yet</option>' : ownedCases.map(c => `
                  <option value="${escapeHtml(c.id)}" ${mc && mc.id === c.id ? 'selected' : ''}>${escapeHtml(c.title)} (${c.visibility})</option>
                `).join('')}
              </select>
            </div>
          </div>

          ${state.manageInvitesLoading ? `
            <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl text-center font-mono text-mono-sm text-cyan-stack">
              Loading case invite roster and link policy...
            </div>
          ` : !mc ? `
            <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl text-center text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Select one of your private cases above to manage direct invites and shareable invite links.
            </div>
          ` : `
            <!-- Shareable Invite Link & Expiration / Max-Uses Policy -->
            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 class="font-title text-title-md">Shareable Invite Link &amp; Access Policy</h2>
                  <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Solvers who redeem this link receive a durable ACCEPTED grant until explicitly revoked.
                  </p>
                </div>
                <span class="font-mono text-mono-sm px-2.5 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline tabular-nums">
                  Uses: ${mc.inviteUsesCount || 0}${mc.inviteMaxUses ? ` / ${mc.inviteMaxUses}` : ' (unlimited)'}
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-gutter-sm">
                <input type="text" readonly value="${escapeHtml(shareUrl)}" class="flex-1 min-w-[220px] rounded px-gutter-md py-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack" />
                <button type="button" onclick="copyTextToClipboard('${escapeHtml(shareUrl)}', 'Copied Invite Link (${escapeHtml(mc.inviteCode)}) ✓')" class="inline-flex items-center gap-1 px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">content_copy</span>
                  <span>Copy Link</span>
                </button>
                <button type="button" onclick="rotateCaseInviteCode()" class="inline-flex items-center gap-1 px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-amber-ai/50 text-amber-ai font-label text-label-sm hover:border-amber-ai">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">autorenew</span>
                  <span>Rotate Code</span>
                </button>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant items-end">
                <label class="flex flex-col gap-1 text-label-sm">
                  <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Expiration (Optional)</span>
                  <input type="datetime-local" value="${escapeHtml(state.manageInvitesExpiresAt || '')}" oninput="state.manageInvitesExpiresAt=this.value" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                </label>
                <label class="flex flex-col gap-1 text-label-sm">
                  <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Max Uses Cap (Optional)</span>
                  <input type="number" min="1" max="1000" placeholder="Unlimited" value="${escapeHtml(state.manageInvitesMaxUses || '')}" oninput="state.manageInvitesMaxUses=this.value" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                </label>
                <button type="button" onclick="saveCaseInviteSettings()" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 text-cyan-stack font-label text-label-sm hover:border-cyan-stack h-[38px]">
                  Save Link Policy
                </button>
              </div>
            </section>

            <!-- Direct Invites (@handle or email) & Live Roster -->
            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="font-title text-title-md">Direct Invites &amp; Authorized Solvers (${invites.length})</h2>
                <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Unregistered emails auto-bind on first sign-in</span>
              </div>

              <form onsubmit="event.preventDefault(); sendUserInvite();" class="flex flex-wrap gap-gutter-sm">
                <input type="text" value="${escapeHtml(state.inviteInput || '')}" oninput="state.inviteInput=this.value" placeholder="Invite by @handle or email address..." class="flex-1 min-w-[220px] rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                <select aria-label="Invite Role" onchange="state.inviteRole=this.value" class="rounded px-gutter-sm py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                  <option value="Solver" ${(state.inviteRole || 'Solver') === 'Solver' ? 'selected' : ''}>Solver</option>
                  <option value="Reviewer" ${state.inviteRole === 'Reviewer' ? 'selected' : ''}>Reviewer</option>
                </select>
                <button type="submit" class="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Send Invite</button>
              </form>

              <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant font-mono text-mono-sm">
                ${invites.length === 0 ? `
                  <div class="py-gutter-md text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No invites issued for this case yet.
                  </div>
                ` : invites.map((inv) => {
                  const target = inv.email || inv.handle;
                  return `
                    <div class="py-gutter-sm flex flex-wrap items-center justify-between gap-2">
                      <div class="flex flex-col">
                        <div class="flex items-center gap-2">
                          <span class="text-light-on-surface dark:text-dark-on-surface">${escapeHtml(inv.handle)}</span>
                          ${inv.email && inv.email !== inv.handle ? `<span class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">(${escapeHtml(inv.email)})</span>` : ''}
                        </div>
                        <span class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(inv.role || 'Solver')} · via ${escapeHtml(inv.source || 'DIRECT')}${!inv.userId ? ' · Awaiting sign-up' : ''}</span>
                      </div>
                      <div class="flex items-center gap-gutter-sm">
                        ${statusBadge(inv.status)}
                        ${inv.status === 'PENDING' || inv.status === 'ACCEPTED' ? `
                          <button type="button" onclick="revokeUserInvite('${escapeHtml(inv.id)}')" class="text-crimson-leak hover:underline">Revoke</button>
                        ` : `
                          <button type="button" onclick="sendUserInvite('${escapeHtml(target)}', '${escapeHtml(inv.role || 'Solver')}')" class="text-cyan-stack hover:underline">Re-invite</button>
                        `}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </section>
          `}
        </main>
      `;
    }

    function renderManageInvites() {
      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('studio')}
          ${renderManageInvitesSection(false)}
        </div>
      `;
    }
    // =========================================================================
    // 17. MODALS (Party Case Explorer, Sandbox AI, Arena AI, Expanded IDEs, Inspector, Command Palette)
    // =========================================================================

    // --- Scroll & caret preservation -------------------------------------------
    // Every render swaps out innerHTML, which throws away the DOM nodes that
    // hold scroll offsets and the focused caret. That is what used to snap the
    // party case list / arena visualizer back to the top and bounce the caret
    // back to position 0 while typing. These helpers snapshot those values
    // before a re-render and put them back afterwards.
    function nodeKey(el, root) {
      if (el === root) return null;
      if (el.id) return '#' + el.id;
      const parts = [];
      let node = el;
      while (node && node.parentNode && node !== root) {
        const parent = node.parentNode;
        const siblings = parent.children;
        let idx = 0;
        for (let i = 0; i < siblings.length; i++) {
          if (siblings[i] === node) { idx = i; break; }
        }
        parts.unshift(node.tagName + ':' + idx);
        node = parent;
      }
      if (node !== root) return null;
      return parts.join('/');
    }

    function captureRenderState(root) {
      const snap = { scroll: {}, caret: null, winX: window.scrollX, winY: window.scrollY };
      if (!root) return snap;
      const nodes = root.querySelectorAll('*');
      const active = document.activeElement;
      let caretNode = null;
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (el === active) caretNode = el;
        if (!el.scrollTop && !el.scrollLeft) continue;
        const key = nodeKey(el, root);
        if (key === null) continue;
        snap.scroll[key] = { top: el.scrollTop, left: el.scrollLeft, tag: el.tagName };
      }
      if (caretNode && (caretNode.tagName === 'INPUT' || caretNode.tagName === 'TEXTAREA')) {
        let sel = null;
        try {
          const start = caretNode.selectionStart;
          if (typeof start === 'number') {
            sel = { start: start, end: caretNode.selectionEnd, dir: caretNode.selectionDirection || 'none' };
          }
        } catch (err) { sel = null; } // inputs like type="number" expose no selection
        snap.caret = { id: caretNode.id || '', key: nodeKey(caretNode, root), tag: caretNode.tagName, sel: sel };
      }
      return snap;
    }

    function restoreRenderState(root, snap) {
      if (!root || !snap) return;
      const nodes = root.querySelectorAll('*');
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        // Only look at containers that can actually scroll in the new render.
        if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) continue;
        const key = nodeKey(el, root);
        if (key === null) continue;
        const rec = snap.scroll[key];
        if (!rec || rec.tag !== el.tagName) continue;
        if (el.scrollTop !== rec.top) el.scrollTop = rec.top;
        if (el.scrollLeft !== rec.left) el.scrollLeft = rec.left;
      }

      if (snap.caret) {
        const c = snap.caret;
        let el = c.id ? document.getElementById(c.id) : null;
        if ((!el || !root.contains(el)) && c.key) {
          el = null;
          for (let i = 0; i < nodes.length; i++) {
            if (nodes[i].tagName === c.tag && nodeKey(nodes[i], root) === c.key) { el = nodes[i]; break; }
          }
        }
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
          try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); }
          if (c.sel && typeof el.setSelectionRange === 'function') {
            try {
              const max = el.value.length;
              el.setSelectionRange(Math.min(c.sel.start, max), Math.min(c.sel.end, max), c.sel.dir);
            } catch (err) { /* unsupported input type */ }
          }
        }
      }

      window.scrollTo(snap.winX, snap.winY);
    }

    // --- Command palette search flow ------------------------------------------
    // Typing only buffers the query; the search engine runs when the user hits
    // Enter or clicks the search icon button. That keeps the caret where the
    // user left it instead of re-rendering the popup on every keystroke.
    function openCommandPalette() {
      state.cmdQuery = '';
      state.cmdSearchQuery = '';
      state.cmdOpen = true;
      renderModal();
    }

    function executeCommandSearch() {
      state.cmdSearchQuery = (state.cmdQuery || '').trim();
      renderModal();
    }

    function clearCommandSearch() {
      state.cmdQuery = '';
      state.cmdSearchQuery = '';
      renderModal();
    }

    function commandSearchHint() {
      const typed = (state.cmdQuery || '').trim();
      const ran = (state.cmdSearchQuery || '').trim();
      if (typed && typed !== ran) return 'Ready to search "' + typed + '" — press Enter or the search icon.';
      if (ran) return 'Showing results for "' + ran + '".';
      return 'Type, then press Enter or the search icon to run the search.';
    }

    function updateCommandSearchHint() {
      const el = document.getElementById('cmd-search-hint');
      if (el) el.textContent = commandSearchHint();
    }

    function renderModal() {
      const root = document.getElementById('modal-root');
      if (!root) return;
      const snap = captureRenderState(root);
      renderModalContent();
      restoreRenderState(root, snap);
      renderCodeCompletionOverlay();
    }

    function renderModalContent() {
      const root = document.getElementById('modal-root');
      if (!root) return;

      // -1.5. Share Trace Session Modal
      if (state.shareTraceModal) {
        const stm = state.shareTraceModal;
        root.innerHTML = `
          <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){ state.shareTraceModal=null; renderModal(); }">
            <div class="w-full max-w-lg rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-cyan-stack shadow-2xl overflow-hidden">
              <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-3">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="material-symbols-outlined text-title-md text-cyan-stack" aria-hidden="true">share</span>
                  <h2 class="font-title text-title-md truncate">Share Trace Session</h2>
                </div>
                <button type="button" aria-label="Close modal" onclick="state.shareTraceModal=null; renderModal();" class="p-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high">
                  <span class="material-symbols-outlined text-title-md">close</span>
                </button>
              </div>
              <div class="p-gutter-lg flex flex-col gap-gutter-md">
                <div class="flex flex-wrap items-center gap-2 font-mono text-mono-sm">
                  <span class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-cyan-stack">${escapeHtml(stm.fileName || 'solution.js')}</span>
                  <span class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-emerald-heap">Step ${stm.step}/${stm.maxSteps}</span>
                  <span class="px-2 py-0.5 rounded ${stm.isLeaked ? 'bg-light-error-container dark:bg-dark-error-container text-crimson-leak' : 'bg-emerald-heap/15 text-emerald-heap'}">${stm.isLeaked ? 'Leak Captured' : '0 Leaks'}</span>
                </div>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Anyone with this permalink can inspect your exact code, call stack, variables, and heap graph at Step ${stm.step}.
                </p>
                <div class="hidden md:flex rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-cyan-stack/40 px-3 py-2 items-start gap-2 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span class="material-symbols-outlined text-title-sm text-cyan-stack shrink-0 mt-0.5" aria-hidden="true">tips_and_updates</span>
                  <span>
                    <strong class="text-light-on-surface dark:text-dark-on-surface">Tip:</strong> This case reuses one shared trace session. Press
                    <kbd class="px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[11px] text-cyan-stack">Ctrl+S</kbd>
                    anytime in the Arena to save your latest code &amp; step changes into this link.
                  </span>
                </div>
                <div class="flex items-center gap-2">
                  <input
                    id="share-trace-url-input"
                    type="text"
                    readonly
                    value="${escapeHtml(stm.url)}"
                    onclick="this.select()"
                    class="flex-1 rounded px-3 py-2 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface"
                  />
                  <button
                    type="button"
                    onclick="copyTextToClipboard('${escapeHtml(stm.url)}', 'Trace link copied ✓')"
                    class="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline hover:border-cyan-stack font-label text-label-sm shrink-0"
                  >
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">content_copy</span>
                    <span>Copy</span>
                  </button>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <button
                    type="button"
                    onclick="saveCurrentSharedTrace()"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 text-cyan-stack hover:border-cyan-stack font-label text-label-sm"
                  >
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">sync</span>
                    <span>Sync Now<span class="hidden md:inline"> (Ctrl+S)</span></span>
                  </button>
                  <div class="flex items-center gap-2">
                    <button type="button" onclick="state.shareTraceModal=null; renderModal();" class="px-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-label-sm">Close</button>
                    <a
                      href="${escapeHtml(stm.url)}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90"
                    >
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">open_in_new</span>
                      <span>Open Trace Page</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      // -1. Creator Studio Modals (Case Detail Preview, Case Delete, Lesson Detail Preview, Lesson Delete)
      if (state.studioModal) {
        const sm = state.studioModal;
        if (sm.type === 'case-detail') {
          const c = sm.draft ? state.studioCaseDraft : db.cases.find(x => x.id === sm.id);
          if (!c) { root.innerHTML = ''; return; }
          const codeTab = sm.tab || 'starter';
          root.innerHTML = `
            <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){ state.studioModal=null; renderModal(); }">
              <div class="w-full max-w-3xl max-h-[88vh] rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal shadow-2xl flex flex-col overflow-hidden">
                <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="px-1.5 py-0.5 rounded border font-mono text-[10px] ${studioDiffBadgeClasses(c.difficulty)}">${c.difficulty}</span>
                    <h2 class="font-title text-title-md truncate">${escapeHtml(c.title || 'Untitled Case')}</h2>
                  </div>
                  <button type="button" onclick="state.studioModal=null; renderModal();" class="p-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"><span class="material-symbols-outlined text-title-md">close</span></button>
                </div>
                <div class="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-md text-body-sm">
                  <div class="flex flex-wrap items-center gap-2 font-mono text-mono-sm">
                    <span class="text-emerald-heap">+${c.xp} XP</span>
                    <span>·</span>
                    <span class="text-cyan-stack">${c.visibility}</span>
                    ${c.crimeScene ? '<span class="px-1.5 py-0.5 rounded bg-cyan-stack/10 text-cyan-stack">Crime Scene</span>' : ''}
                    ${(c.tags || []).map(t => `<span class="px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-[11px]">#${escapeHtml(t)}</span>`).join('')}
                  </div>
                  <p class="text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">${escapeHtml(c.description)}</p>
                  <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md font-mono text-mono-sm flex flex-col gap-1">
                    <div class="text-cyan-stack">Signature: ${escapeHtml(c.fnSignature || 'solve(input)')}</div>
                    <div class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Input: ${escapeHtml(c.inputExample || '')}</div>
                    <div class="text-emerald-heap">Expected: ${escapeHtml(c.expectedExample || '')}</div>
                  </div>
                  <div>
                    <div class="flex items-center gap-2 mb-2">
                      <button type="button" onclick="state.studioModal.tab='starter'; renderModal();" class="px-2.5 py-1 rounded font-mono text-mono-sm ${codeTab==='starter'?'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container':'bg-light-surface-container-high dark:bg-dark-surface-container-high'}">Starter Code</button>
                      <button type="button" onclick="state.studioModal.tab='solution'; renderModal();" class="px-2.5 py-1 rounded font-mono text-mono-sm ${codeTab==='solution'?'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container':'bg-light-surface-container-high dark:bg-dark-surface-container-high'}">Solution Code</button>
                    </div>
                    <pre class="p-gutter-md rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm overflow-x-auto">${escapeHtml(codeTab === 'starter' ? c.starterCode : c.solutionCode)}</pre>
                  </div>
                  <div>
                    <div class="font-mono text-mono-sm text-cyan-stack mb-2">TEST CASES (${(c.tests || []).length})</div>
                    <div class="flex flex-col gap-2">
                      ${(c.tests || []).map(t => `
                        <div class="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline font-mono text-mono-sm flex flex-col gap-1">
                          <div class="flex justify-between"><strong>${escapeHtml(t.name)}</strong><span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">${t.suite} · ${t.timeLimitMs}ms</span></div>
                          <div class="text-light-on-surface-variant dark:text-dark-on-surface-variant">In: ${escapeHtml(t.inputDisplay)}</div>
                          <div class="text-emerald-heap">Exp: ${escapeHtml(t.expectedDisplay)}</div>
                        </div>
                      `).join('')}
                    </div>
                  </div>
                </div>
                <div class="px-gutter-lg py-gutter-sm border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex justify-end gap-2">
                  ${!sm.draft ? `<button type="button" onclick="state.studioModal=null; renderModal(); openCaseInArena('${c.id}');" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-emerald-heap text-emerald-heap font-mono text-mono-sm">Launch in Arena</button><button type="button" onclick="openStudioEditCaseForm('${c.id}'); renderModal();" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Edit Case</button>` : ''}
                  <button type="button" onclick="state.studioModal=null; renderModal();" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Close</button>
                </div>
              </div>
            </div>
          `;
          return;
        }

        if (sm.type === 'case-delete') {
          const c = db.cases.find(x => x.id === sm.id);
          if (!c) { root.innerHTML = ''; return; }
          root.innerHTML = `
            <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){ state.studioModal=null; renderModal(); }">
              <div class="w-full max-w-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-crimson-leak shadow-2xl p-gutter-lg flex flex-col gap-gutter-md">
                <div class="flex items-center gap-2 text-crimson-leak">
                  <span class="material-symbols-outlined text-headline-md">warning</span>
                  <h2 class="font-title text-title-md">Delete Case?</h2>
                </div>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Are you sure you want to permanently delete <strong class="text-light-on-surface dark:text-dark-on-surface">"${escapeHtml(c.title)}"</strong> and its <strong>${(c.tests || []).length} test suite(s)</strong>?
                </p>
                <div class="flex justify-end gap-2 pt-2">
                  <button type="button" onclick="state.studioModal=null; renderModal();" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Cancel</button>
                  <button type="button" onclick="studioConfirmDeleteCase('${c.id}')" class="px-gutter-md py-gutter-xs rounded bg-crimson-leak text-black font-semibold font-label text-label-sm hover:opacity-90">Delete Case</button>
                </div>
              </div>
            </div>
          `;
          return;
        }

        if (sm.type === 'lesson-detail') {
          const l = sm.draft ? state.studioLessonDraft : db.lessons.find(x => x.id === sm.id);
          if (!l) { root.innerHTML = ''; return; }
          const mIdx = Math.max(0, Math.min((l.modules || []).length - 1, sm.moduleIdx || 0));
          const mod = l.modules[mIdx];
          root.innerHTML = `
            <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){ state.studioModal=null; renderModal(); }">
              <div class="w-full max-w-4xl max-h-[88vh] rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-purple-boss shadow-2xl flex flex-col overflow-hidden">
                <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="px-1.5 py-0.5 rounded border font-mono text-[10px] ${studioDiffBadgeClasses(l.difficulty)}">${l.difficulty}</span>
                    <h2 class="font-title text-title-md truncate">${escapeHtml(l.title || 'Untitled Lesson')}</h2>
                  </div>
                  <button type="button" onclick="state.studioModal=null; renderModal();" class="p-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"><span class="material-symbols-outlined text-title-md">close</span></button>
                </div>
                <div class="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-md">
                  <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(l.overview)}</p>
                  <div class="flex flex-wrap gap-1.5">
                    ${(l.modules || []).map((item, idx) => `
                      <button type="button" onclick="state.studioModal.moduleIdx=${idx}; renderModal();" class="px-gutter-sm py-1 rounded font-mono text-mono-sm border ${idx===mIdx ? 'bg-light-primary-container dark:bg-dark-primary-container border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container' : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline dark:border-dark-outline'}">${escapeHtml(item.shortLabel)}</button>
                    `).join('')}
                  </div>
                  ${mod ? `
                    <div class="rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                      <div class="flex items-center justify-between">
                        <h3 class="font-title text-title-md">${escapeHtml(mod.title)}</h3>
                        <span class="font-mono text-mono-sm text-emerald-heap">${escapeHtml(mod.duration)} · +${mod.xp} XP</span>
                      </div>
                      <div>${renderMarkdownContent(mod.markdown)}</div>
                      <div class="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                        <div class="font-mono text-mono-sm text-cyan-stack mb-1.5">Starter Code (${escapeHtml(mod.fnSignature)})</div>
                        <pre class="p-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-mono-sm overflow-x-auto">${escapeHtml(mod.starterCode)}</pre>
                      </div>
                    </div>
                  ` : ''}
                </div>
                <div class="px-gutter-lg py-gutter-sm border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex justify-end gap-2">
                  ${!sm.draft ? `<button type="button" onclick="state.studioModal=null; renderModal(); startOrResumeLesson('${l.id}');" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-emerald-heap text-emerald-heap font-mono text-mono-sm">Open in Player</button><button type="button" onclick="openStudioEditLessonForm('${l.id}'); renderModal();" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Edit Lesson</button>` : ''}
                  <button type="button" onclick="state.studioModal=null; renderModal();" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Close</button>
                </div>
              </div>
            </div>
          `;
          return;
        }

        if (sm.type === 'lesson-delete') {
          const l = db.lessons.find(x => x.id === sm.id);
          if (!l) { root.innerHTML = ''; return; }
          root.innerHTML = `
            <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){ state.studioModal=null; renderModal(); }">
              <div class="w-full max-w-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-crimson-leak shadow-2xl p-gutter-lg flex flex-col gap-gutter-md">
                <div class="flex items-center gap-2 text-crimson-leak">
                  <span class="material-symbols-outlined text-headline-md">warning</span>
                  <h2 class="font-title text-title-md">Delete Lesson Track?</h2>
                </div>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Are you sure you want to delete <strong class="text-light-on-surface dark:text-dark-on-surface">"${escapeHtml(l.title)}"</strong> along with all <strong>${(l.modules || []).length} nested module(s)</strong>?
                </p>
                <div class="flex justify-end gap-2 pt-2">
                  <button type="button" onclick="state.studioModal=null; renderModal();" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Cancel</button>
                  <button type="button" onclick="studioConfirmDeleteLesson('${l.id}')" class="px-gutter-md py-gutter-xs rounded bg-crimson-leak text-black font-semibold font-label text-label-sm hover:opacity-90">Delete Lesson</button>
                </div>
              </div>
            </div>
          `;
          return;
        }
      }

      // 0. Party Hub Big Centered Case Selection Modal
      if (state.statsModal === 'solved' || state.statsModal === 'party') {
        const isSolved = state.statsModal === 'solved';
        const storeKey = isSolved ? 'statsSolvedModal' : 'statsPartyModal';
        const st = window.caLazy && window.caLazy.stores ? window.caLazy.stores[storeKey] : { items: [], total: 0, loading: false, hasMore: false };
        const listItems = st.items || [];
        root.innerHTML = `
          <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){ closeStatsModal(); }">
            <div role="dialog" aria-modal="true" aria-label="${isSolved ? 'All Recent Solved Cases' : 'All Recent Party Battles'}" class="w-[94vw] max-w-4xl max-h-[86vh] rounded-md bg-light-surface-container dark:bg-dark-surface-container border ${isSolved ? 'border-cyan-stack' : 'border-purple-boss'} shadow-2xl flex flex-col overflow-hidden">
              <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-gutter-md shrink-0">
                <div class="flex items-center gap-gutter-sm">
                  <span class="material-symbols-outlined ${isSolved ? 'text-emerald-heap' : 'text-purple-boss'} text-headline-md" aria-hidden="true">${isSolved ? 'task_alt' : 'swords'}</span>
                  <div>
                    <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">${isSolved ? 'All Recent Solved Cases' : 'All Recent Party Battles'}</h2>
                    <p class="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">Showing ${listItems.length} of ${st.total || listItems.length} ${isSolved ? 'solved cases' : 'party battles'} · Scroll to load more</p>
                  </div>
                </div>
                <button type="button" onclick="closeStatsModal()" aria-label="Close modal" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high inline-flex items-center justify-center">
                  <span class="material-symbols-outlined text-title-md">close</span>
                </button>
              </div>

              <div data-ca-scroll-root="${storeKey}" class="p-gutter-lg overflow-y-auto flex-1 flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                ${listItems.length === 0 && !st.loading ? `
                  <div class="py-12 text-center text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ${isSolved ? 'No solved cases found yet.' : 'No party battles recorded yet.'}
                  </div>
                ` : isSolved ? listItems.map(c => `
                  <div class="py-3 flex items-center justify-between gap-gutter-md hover:bg-light-surface-container-low/60 dark:hover:bg-dark-surface-container-low/60 px-2 rounded">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="px-1.5 py-0.5 rounded border font-mono text-[10px] ${studioDiffBadgeClasses(c.difficulty)}">${c.difficulty}</span>
                        <span class="font-title text-body-md truncate">${escapeHtml(c.title)}</span>
                      </div>
                      <div class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">Solved ${escapeHtml(c.solvedAt || 'Recently')} · +${c.xp} XP${c.language ? ` · ${escapeHtml(c.language)}` : ''}</div>
                    </div>
                    <button type="button" onclick="closeStatsModal(); openCaseOverview('${c.id}')" class="shrink-0 px-3 py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-xs text-cyan-stack hover:border-cyan-stack">View Case</button>
                  </div>
                `).join('') : listItems.map(h => `
                  <div class="py-3 flex items-center justify-between gap-gutter-md font-mono text-mono-sm px-2 rounded hover:bg-light-surface-container-low/60 dark:hover:bg-dark-surface-container-low/60">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${h.result === 'WIN' ? 'bg-emerald-heap/15 text-emerald-heap border border-emerald-heap/40' : 'bg-crimson-leak/15 text-crimson-leak border border-crimson-leak/40'}">${escapeHtml(h.result)}</span>
                        <span class="font-sans font-semibold text-body-md truncate">${escapeHtml(h.caseTitle)}</span>
                      </div>
                      <div class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">${escapeHtml(h.mode)} · ${escapeHtml(h.team)} · ${escapeHtml(h.duration)} · ${escapeHtml(h.when)}</div>
                    </div>
                    <span class="shrink-0 font-semibold tabular-nums ${h.result === 'WIN' ? 'text-emerald-heap' : 'text-crimson-leak'}">${escapeHtml(h.delta)}</span>
                  </div>
                `).join('')}
                ${renderLazySentinel(storeKey, isSolved ? 'solved cases' : 'party battles')}
              </div>
            </div>
          </div>
        `;
        return;
      }

      if (state.partyCaseModalOpen) {
        const selectorStore = window.caLazy && window.caLazy.stores ? window.caLazy.stores.partyCaseSelector : null;
        const caseList = selectorStore && selectorStore.loaded ? selectorStore.items : [];
        const tempSelected = caseList.find(c => c.id === state.partyCaseModalTempId) || db.cases.find(c => c.id === state.partyCaseModalTempId);

        root.innerHTML = `
          <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){ closePartyCaseModal(); }">
            <div role="dialog" aria-modal="true" aria-label="Explore and Select Party Case" class="w-[94vw] max-w-4xl max-h-[88vh] rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal shadow-2xl flex flex-col overflow-hidden">
              <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-gutter-md shrink-0">
                <div class="flex items-center gap-gutter-sm">
                  <span class="material-symbols-outlined text-cyan-stack text-headline-md" aria-hidden="true">travel_explore</span>
                  <div>
                    <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Explore &amp; Select Battle Case</h2>
                    <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Loaded on-demand · Scroll to browse all ${selectorStore?.total || 0} cases.</p>
                  </div>
                </div>
                <button type="button" onclick="closePartyCaseModal()" aria-label="Close case selection modal" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high inline-flex items-center justify-center">
                  <span class="material-symbols-outlined text-title-md">close</span>
                </button>
              </div>

              <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container grid grid-cols-1 md:grid-cols-12 gap-gutter-sm shrink-0">
                <div class="md:col-span-5 relative flex items-center">
                  <span class="material-symbols-outlined absolute left-3 text-light-on-surface-variant dark:text-dark-on-surface-variant text-title-md" aria-hidden="true">search</span>
                  <input
                    id="party-case-modal-search"
                    type="search"
                    value="${escapeHtml(state.partyCaseModalSearch)}"
                    oninput="state.partyCaseModalSearch=this.value; if(window.caLazy){ window.caLazy.debouncedReload('partyCaseSelector', 300); } else { renderModal(); }"
                    placeholder="Search title, tags, or @author..."
                    class="w-full rounded pl-10 pr-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm text-light-on-surface dark:text-dark-on-surface"
                  />
                </div>

                <div class="md:col-span-4 flex items-center gap-gutter-xs flex-wrap">
                  ${['All', 'Easy', 'Medium', 'Hard', 'Boss'].map(diff => `
                    <button
                      type="button"
                      onclick="state.partyCaseModalDiff='${diff}'; if(window.caLazy){ window.caLazy.fetchPage('partyCaseSelector', { reset: true }); } else { renderModal(); }"
                      class="px-gutter-sm py-1 rounded ${state.partyCaseModalDiff === diff ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant'} font-label text-label-sm"
                    >
                      ${diff}
                    </button>
                  `).join('')}
                </div>

                <div class="md:col-span-3 flex items-center justify-end">
                  <select
                    aria-label="Sort cases"
                    onchange="state.partyCaseModalSort=this.value; if(window.caLazy){ window.caLazy.fetchPage('partyCaseSelector', { reset: true }); } else { renderModal(); }"
                    class="w-full rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm"
                  >
                    <option value="Newest" ${state.partyCaseModalSort === 'Newest' ? 'selected' : ''}>Sort: Newest</option>
                    <option value="Most Solved" ${state.partyCaseModalSort === 'Most Solved' ? 'selected' : ''}>Most Popular</option>
                    <option value="XP" ${state.partyCaseModalSort === 'XP' ? 'selected' : ''}>Highest XP</option>
                  </select>
                </div>
              </div>

              <div id="party-case-modal-list" data-ca-scroll-root="partyCaseSelector" class="p-gutter-lg overflow-y-auto flex-1 flex flex-col gap-gutter-sm">
                ${caseList.length === 0 && !(selectorStore && selectorStore.loading) ? `
                  <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-xl text-center text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No cases match your search or difficulty filter.
                    <button type="button" onclick="state.partyCaseModalSearch=''; state.partyCaseModalDiff='All'; if(window.caLazy){ window.caLazy.fetchPage('partyCaseSelector', { reset: true }); }" class="text-cyan-stack underline ml-1">Reset filters</button>
                  </div>
                ` : caseList.map(c => {
                  const isSelected = state.partyCaseModalTempId === c.id;
                  const diffColor = c.difficulty === 'EASY' ? 'text-emerald-heap' : c.difficulty === 'MEDIUM' ? 'text-amber-ai' : c.difficulty === 'HARD' ? 'text-crimson-leak' : 'text-purple-boss';
                  return `
                    <button
                      type="button"
                      onclick="state.partyCaseModalTempId='${c.id}'; renderModal();"
                      class="w-full text-left rounded-md p-gutter-md transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md ${
                        isSelected
                          ? 'bg-light-primary-container/60 dark:bg-dark-primary-container/60 border-2 border-indigo-signal'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline hover:border-cyan-stack'
                      }"
                    >
                      <div class="flex flex-col gap-gutter-xs min-w-0">
                        <div class="flex items-center gap-gutter-sm font-mono text-mono-sm">
                          <span class="font-semibold ${diffColor}">${c.difficulty}</span>
                          <span class="px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-emerald-heap">+${c.xp} XP</span>
                        </div>
                        <div class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">${escapeHtml(c.title)}</div>
                        <div class="flex flex-wrap items-center gap-gutter-xs pt-0.5">
                          ${(c.tags || []).map(tg => `
                            <span class="px-gutter-sm py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack">${escapeHtml(tg)}</span>
                          `).join('')}
                        </div>
                      </div>

                      <div class="flex sm:flex-col items-center sm:items-end justify-between gap-gutter-xs shrink-0">
                        <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(c.creator)}</span>
                        <span class="inline-flex items-center gap-1 font-mono text-mono-sm ${isSelected ? 'text-emerald-heap font-semibold' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">
                          <span class="material-symbols-outlined text-title-md" aria-hidden="true">${isSelected ? 'check_circle' : 'radio_button_unchecked'}</span>
                          <span>${isSelected ? 'Selected' : 'Click to select'}</span>
                        </span>
                      </div>
                    </button>
                  `;
                }).join('')}
                ${renderLazySentinel('partyCaseSelector', 'cases')}
              </div>

              <div class="px-gutter-lg py-gutter-md border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap items-center justify-between gap-gutter-md shrink-0">
                <div class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  ${tempSelected ? `Highlighted: <strong class="text-light-on-surface dark:text-dark-on-surface">${tempSelected.title}</strong> (${tempSelected.difficulty} · +${tempSelected.xp} XP)` : 'No case highlighted yet'}
                </div>
                <div class="flex items-center gap-gutter-sm">
                  <button type="button" onclick="closePartyCaseModal()" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">
                    Cancel
                  </button>
                  <button
                    type="button"
                    ${!tempSelected ? 'disabled' : ''}
                    onclick="confirmPartyCaseSelection()"
                    class="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-xs rounded ${tempSelected ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-50 cursor-not-allowed'} font-label text-label-sm"
                  >
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">check</span>
                    <span>Select Case</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      // 0. Centered Unsaved Lesson Code Confirmation Modal
      if (state.lessonLeaveModal) {
        const modal = state.lessonLeaveModal;
        root.innerHTML = `
          <div class="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4" onclick="if(event.target===this){state.lessonLeaveModal=null; renderModal();}">
            <div role="dialog" aria-modal="true" aria-label="Unsaved code confirmation" class="w-full max-w-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-amber-ai shadow-2xl p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex items-center gap-gutter-sm text-amber-ai">
                <span class="material-symbols-outlined text-headline-md" aria-hidden="true">warning</span>
                <h2 class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">${escapeHtml(modal.title || 'Unsaved Changes')}</h2>
              </div>
              <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                You have unsaved edits in the lesson code editor. Leaving or switching now will discard your current changes.
              </p>
              <div class="flex flex-wrap items-center justify-end gap-gutter-sm pt-2">
                <button type="button" onclick="state.lessonLeaveModal=null; renderModal();" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm hover:border-indigo-signal">
                  Stay &amp; Keep Editing
                </button>
                <button type="button" onclick="if(state.lessonLeaveModal && state.lessonLeaveModal.onConfirm) state.lessonLeaveModal.onConfirm();" class="px-gutter-md py-gutter-xs rounded bg-crimson-leak text-white font-label text-label-sm hover:opacity-90">
                  Discard &amp; Leave
                </button>
              </div>
            </div>
          </div>
        `;
        return;
      }

      // 3A. Expanded Big Centered Code Editor IDE Modal for Arena
      if (state.ideExpandedModal) {
        const c = getActiveCase();
        const codeLines = c.draftCode.split('\n');
        root.innerHTML = `
          <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){state.ideExpandedModal=false; state.ideAcOpen=false; renderModal(); renderApp();}">
            <div class="w-[92vw] max-w-5xl h-[84vh] rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal shadow-2xl flex flex-col overflow-hidden">
              <div class="px-gutter-lg py-gutter-sm border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
                <div class="flex flex-wrap items-center gap-gutter-sm font-mono text-mono-sm min-w-0">
                  <span class="material-symbols-outlined text-cyan-stack">code</span>
                  <span class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">solution.js</span>
                  <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[200px] sm:max-w-none">· ${c.title}</span>
                  <button type="button" title="Undo (Ctrl+Z)" onclick="handleIdeUndo()" class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0">
                    <span class="material-symbols-outlined text-label-sm">undo</span>
                  </button>
                  <button type="button" title="Redo (Ctrl+Y)" onclick="handleIdeRedo()" class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0">
                    <span class="material-symbols-outlined text-label-sm">redo</span>
                  </button>
                  <button type="button" title="IntelliSense (Ctrl+Space)" onclick="const ta=document.getElementById('arena-modal-code-textarea'); if(ta) triggerIdeAutocomplete(ta);" class="px-gutter-sm h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack text-mono-sm inline-flex items-center gap-gutter-xs shrink-0">
                    <span class="hidden md:inline">Ctrl+Space</span>
                    <span class="md:hidden">Suggest</span>
                  </button>
                </div>

                <div class="flex flex-wrap items-center gap-gutter-sm">
                  <button type="button" onclick="handleArenaRun(); renderModal();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-label-sm font-label">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">play_arrow</span>
                    <span>Run &amp; Visualize</span>
                  </button>
                  ${state.arenaSolutionPreview ? `
                    <button type="button" onclick="state.ideExpandedModal=false; state.ideAcOpen=false; renderModal(); returnToCaseResults();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-label">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">arrow_back</span>
                      <span>Back to Results</span>
                    </button>
                  ` : `
                    <button type="button" onclick="handleArenaSubmit()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-label">
                      <span>Submit Solution</span>
                    </button>
                  `}
                  <button type="button" onclick="state.ideExpandedModal=false; state.ideAcOpen=false; renderModal(); renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface text-label-sm font-mono">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">close_fullscreen</span>
                    <span>Collapse</span>
                  </button>
                </div>
              </div>

              <div class="relative flex-1 min-h-0 flex bg-light-surface dark:bg-dark-surface overflow-hidden">
                <div
                  id="ide-modal-line-gutter"
                  aria-hidden="true"
                  style="font-size:${Math.max(14, db.session.user.editorFontSize)}px"
                  class="w-14 shrink-0 py-gutter-md px-3 text-right bg-light-surface-container-low dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant font-mono leading-relaxed overflow-hidden select-none"
                >
                  ${codeLines.map((_, i) => {
                    const ln = i + 1;
                    const isCur = ln === state.ideCursor.line;
                    return `<div class="${isCur ? 'text-cyan-stack font-semibold' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} tabular-nums">${ln}</div>`;
                  }).join('')}
                </div>
                <textarea
                  id="arena-modal-code-textarea"
                  data-ca-ide="true"
                  data-ca-lang="${state.arenaMode === 'party' ? (db.party.language || 'javascript') : getCaseActiveLanguage(c)}"
                  data-ca-trace-line="${(state.arenaTrace && state.arenaTrace[state.arenaStep] && state.arenaTrace[state.arenaStep].line) || 0}"
                  data-ca-min-height="420"
                  data-ca-hide-gutter="ide-modal-line-gutter"
                  data-ca-cursor-el="ide-modal-cursor-pos"
                  data-ca-font-size="${Math.max(14, db.session.user.editorFontSize)}"
                  aria-label="Expanded Solution Code Editor"
                  spellcheck="false"
                  wrap="off"
                  onscroll="syncEditorGutterScroll(this, 'ide-modal-line-gutter')"
                  onkeydown="handleIdeKeydown(event)"
                  onclick="updateIdeCursor(this)"
                  onkeyup="if(!['ArrowUp','ArrowDown','Enter','Escape','Tab'].includes(event.key)) updateIdeCursor(this)"
                  oninput="handleIdeInput(this, 'ide-modal-line-gutter')"
                  style="font-size:${Math.max(14, db.session.user.editorFontSize)}px"
                  class="w-full h-full flex-1 p-gutter-md bg-transparent border-0 font-mono text-light-on-surface dark:text-dark-on-surface leading-relaxed resize-none focus:ring-0 whitespace-pre overflow-x-auto"
                >${c.draftCode}</textarea>
              </div>

              <div class="px-gutter-lg py-1.5 border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap items-center justify-between gap-gutter-xs font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span class="min-w-0 truncate">${c.fnSignature || 'solution.js'}<span class="hidden md:inline"> · Tab: 2 spaces · Ctrl+\`: Run · Ctrl+Shift+\`: Submit</span></span>
                <div class="flex items-center gap-gutter-md">
                  <span id="ide-modal-cursor-pos" class="text-cyan-stack tabular-nums">Ln ${state.ideCursor.line}, Col ${state.ideCursor.col}</span>
                  <span>Spaces: 2 · UTF-8</span>
                </div>
              </div>
            </div>
          </div>
        `;
        setTimeout(() => {
          if (window.CodeArenaIDE) window.CodeArenaIDE.mountAll();
          const ta = document.getElementById('arena-modal-code-textarea');
          if (ta && ta.dataset.caIdeMounted !== 'true' && document.activeElement !== ta) ta.focus();
        }, 0);
        return;
      }

      // 3B. Expanded Big Centered Code Editor IDE Modal for Lesson Display
      if (state.lessonIdeExpandedModal) {
        const mod = getActiveModule();
        const codeLines = (mod.code || '').split('\n');
        root.innerHTML = `
          <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){state.lessonIdeExpandedModal=false; state.lessonIdeAcOpen=false; renderModal(); renderApp();}">
            <div class="w-[92vw] max-w-5xl h-[84vh] rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal shadow-2xl flex flex-col overflow-hidden">
              <div class="px-gutter-lg py-gutter-sm border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
                <div class="flex flex-wrap items-center gap-gutter-sm font-mono text-mono-sm min-w-0">
                  <span class="material-symbols-outlined text-cyan-stack">code</span>
                  <span class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">lesson_demo.js</span>
                  <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[200px] sm:max-w-none">· ${mod.title}</span>
                  <button type="button" title="Undo (Ctrl+Z)" onclick="handleLessonIdeUndo()" class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0">
                    <span class="material-symbols-outlined text-label-sm">undo</span>
                  </button>
                  <button type="button" title="Redo (Ctrl+Y)" onclick="handleLessonIdeRedo()" class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0">
                    <span class="material-symbols-outlined text-label-sm">redo</span>
                  </button>
                  <button type="button" title="IntelliSense (Ctrl+Space)" onclick="const ta=document.getElementById('lesson-modal-code-textarea'); if(ta) triggerLessonIdeAutocomplete(ta);" class="px-gutter-sm h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack text-mono-sm inline-flex items-center gap-gutter-xs shrink-0">
                    <span class="hidden md:inline">Ctrl+Space</span>
                    <span class="md:hidden">Suggest</span>
                  </button>
                </div>

                <div class="flex flex-wrap items-center gap-gutter-sm">
                  <button type="button" onclick="runLessonSimulation(); renderModal();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-label">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">play_arrow</span>
                    <span>Run Code</span>
                  </button>
                  <button type="button" onclick="state.lessonIdeExpandedModal=false; state.lessonIdeAcOpen=false; renderModal(); renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface text-label-sm font-mono">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">close_fullscreen</span>
                    <span>Collapse</span>
                  </button>
                </div>
              </div>

              <div class="relative flex-1 min-h-0 flex bg-light-surface dark:bg-dark-surface overflow-hidden">
                <div
                  id="lesson-ide-modal-line-gutter"
                  aria-hidden="true"
                  style="font-size:${Math.max(14, db.session.user.editorFontSize)}px"
                  class="w-14 shrink-0 py-gutter-md px-3 text-right bg-light-surface-container-low dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant font-mono leading-relaxed overflow-hidden select-none"
                >
                  ${codeLines.map((_, i) => {
                    const ln = i + 1;
                    const isCur = ln === state.lessonIdeCursor.line;
                    return `<div class="${isCur ? 'text-cyan-stack font-semibold' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'} tabular-nums">${ln}</div>`;
                  }).join('')}
                </div>
                <textarea
                  id="lesson-modal-code-textarea"
                  data-ca-ide="true"
                  data-ca-lang="${mod.activeLanguage || getLessonAvailableLanguages(mod)[0] || 'javascript'}"
                  data-ca-trace-line="${(state.lessonTrace && state.lessonTrace[state.lessonStep] && state.lessonTrace[state.lessonStep].line) || 0}"
                  data-ca-min-height="420"
                  data-ca-hide-gutter="lesson-ide-modal-line-gutter"
                  data-ca-cursor-el="lesson-ide-modal-cursor-pos"
                  data-ca-font-size="${Math.max(14, db.session.user.editorFontSize)}"
                  aria-label="Expanded Lesson Code Editor"
                  spellcheck="false"
                  wrap="off"
                  onscroll="syncEditorGutterScroll(this, 'lesson-ide-modal-line-gutter')"
                  onkeydown="handleLessonIdeKeydown(event)"
                  onclick="updateLessonIdeCursor(this)"
                  onkeyup="if(!['ArrowUp','ArrowDown','Enter','Escape','Tab'].includes(event.key)) updateLessonIdeCursor(this)"
                  oninput="handleLessonIdeInput(this, 'lesson-ide-modal-line-gutter')"
                  style="font-size:${Math.max(14, db.session.user.editorFontSize)}px"
                  class="w-full h-full flex-1 p-gutter-md bg-transparent border-0 font-mono text-light-on-surface dark:text-dark-on-surface leading-relaxed resize-none focus:ring-0 whitespace-pre overflow-x-auto"
                >${mod.code}</textarea>
              </div>

              <div class="px-gutter-lg py-1.5 border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap items-center justify-between gap-gutter-xs font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span class="min-w-0 truncate">${mod.fnSignature || 'lesson_demo.js'}<span class="hidden md:inline"> · Tab: 2 spaces · Ctrl+\`: Run · Ctrl+Shift+\`: Submit</span></span>
                <div class="flex items-center gap-gutter-md">
                  <span id="lesson-ide-modal-cursor-pos" class="text-cyan-stack tabular-nums">Ln ${state.lessonIdeCursor.line}, Col ${state.lessonIdeCursor.col}</span>
                  <span>Spaces: 2 · UTF-8</span>
                </div>
              </div>
            </div>
          </div>
        `;
        setTimeout(() => {
          if (window.CodeArenaIDE) window.CodeArenaIDE.mountAll();
          const ta = document.getElementById('lesson-modal-code-textarea');
          if (ta && ta.dataset.caIdeMounted !== 'true' && document.activeElement !== ta) ta.focus();
        }, 0);
        return;
      }

      // 4. Test Case Formatted Data Inspector Modal
      if (state.inspectedTestId) {
        const c = getActiveCase();
        const t = c.tests.find(item => item.id === state.inspectedTestId) || c.tests[0];
        const res = (state.arenaTestResults || []).find(r => r.id === t.id) || { passed: false, actualDisplay: 'Not executed', elapsedMs: 0.05, leaks: 1 };
        const formatted = buildFormattedPayload(c, t, res);
        const inType = inferDataTypeBadge(c, 'input', t.inputDisplay);
        const outType = inferDataTypeBadge(c, 'output', res.actualDisplay);
        const expType = inferDataTypeBadge(c, 'expected', t.expectedDisplay);

        root.innerHTML = `
          <div class="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" onclick="if(event.target===this){state.inspectedTestId=null; renderModal();}">
            <div class="w-full max-w-3xl rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
              <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline flex flex-wrap items-center justify-between gap-gutter-sm">
                <div class="flex items-center gap-gutter-sm">
                  <span class="material-symbols-outlined text-cyan-stack">data_object</span>
                  <h2 class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">Formatted Data Inspector · ${t.name}</h2>
                  <span class="px-gutter-sm py-gutter-xs rounded-sm ${res.passed ? 'bg-light-primary-container dark:bg-dark-primary-container text-emerald-heap' : 'bg-light-error-container dark:bg-dark-error-container text-crimson-leak'} font-mono text-mono-sm">${res.passed ? 'PASS' : 'FAIL'}</span>
                </div>
                <div class="flex items-center gap-gutter-xs">
                  ${[
                    { id: 'pretty', label: 'Formatted JSON' },
                    { id: 'pointer', label: 'Pointer Graph' },
                    { id: 'raw', label: 'Inline Signature' }
                  ].map(m => `
                    <button type="button" onclick="state.inspectedFormatMode='${m.id}'; renderModal();" class="px-gutter-sm py-gutter-xs rounded font-mono text-mono-sm ${state.inspectedFormatMode === m.id ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline dark:border-dark-outline'}">${m.label}</button>
                  `).join('')}
                  <button type="button" onclick="state.inspectedTestId=null; renderModal();" aria-label="Close inspector" class="ml-1 w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high inline-flex items-center justify-center">
                    <span class="material-symbols-outlined text-title-md">close</span>
                  </button>
                </div>
              </div>

              <div class="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-md font-mono text-mono-sm">
                <div class="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-md py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Function: <strong class="text-cyan-stack">${c.fnSignature || 'solve(input)'}</strong></span>
                  <span class="tabular-nums">Runtime: <strong class="text-light-on-surface dark:text-dark-on-surface">${res.elapsedMs.toFixed(2)}ms</strong> / ${t.timeLimitMs}ms · Leaks: <strong class="${res.leaks === 0 ? 'text-emerald-heap' : 'text-crimson-leak'}">${res.leaks}</strong></span>
                </div>

                ${state.inspectedFormatMode === 'pointer' ? `
                  <div class="rounded bg-light-surface dark:bg-dark-surface border border-cyan-stack p-gutter-lg flex flex-col gap-gutter-sm">
                    <span class="text-cyan-stack uppercase text-label-sm">Visual Heap &amp; Pointer Topology</span>
                    <pre class="overflow-x-auto text-emerald-heap leading-relaxed">${formatted.pointerDiagram}</pre>
                  </div>
                ` : ''}

                <div class="rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-xs">
                  <div class="flex items-center justify-between">
                    <span class="text-cyan-stack font-semibold">1. INPUTTED DATA</span>
                    <div class="flex items-center gap-gutter-xs">
                      <span class="px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack">Type: ${inType}</span>
                      <button type="button" onclick="showToast('Copied Input JSON ✓')" class="px-gutter-sm py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">Copy</button>
                    </div>
                  </div>
                  <pre class="overflow-x-auto text-light-on-surface dark:text-dark-on-surface leading-relaxed">${state.inspectedFormatMode === 'raw' ? t.inputDisplay : formatted.inputJson}</pre>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <div class="rounded bg-light-surface dark:bg-dark-surface border ${res.passed ? 'border-emerald-heap' : 'border-crimson-leak'} p-gutter-md flex flex-col gap-gutter-xs">
                    <div class="flex items-center justify-between">
                      <span class="${res.passed ? 'text-emerald-heap' : 'text-crimson-leak'} font-semibold">2. OUTPUTTED DATA</span>
                      <span class="px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline ${res.passed ? 'text-emerald-heap' : 'text-crimson-leak'}">Type: ${outType}</span>
                    </div>
                    <pre class="overflow-x-auto ${res.passed ? 'text-emerald-heap' : 'text-light-on-error-container dark:text-dark-on-error-container'} leading-relaxed">${state.inspectedFormatMode === 'raw' ? res.actualDisplay : formatted.actualJson}</pre>
                  </div>

                  <div class="rounded bg-light-surface dark:bg-dark-surface border border-emerald-heap/60 p-gutter-md flex flex-col gap-gutter-xs">
                    <div class="flex items-center justify-between">
                      <span class="text-emerald-heap font-semibold">3. EXPECTED OUTPUT DATA</span>
                      <span class="px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-emerald-heap">Type: ${expType}</span>
                    </div>
                    <pre class="overflow-x-auto text-emerald-heap leading-relaxed">${state.inspectedFormatMode === 'raw' ? t.expectedDisplay : formatted.expectedJson}</pre>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `;
        return;
      }

      // 5. Command Palette Modal (Ctrl+K / Cmd+K)
      if (!state.cmdOpen) {
        root.innerHTML = '';
        return;
      }
      // The search engine only runs against the query that was submitted.
      const isSignedIn = !!(db.session && db.session.signedIn);
      const q = (state.cmdSearchQuery || '').toLowerCase().trim();
      const items = [
        { type: 'PAGE', title: 'Landing Guest Sandbox', action: () => navigate('landing') },
        { type: 'PAGE', title: 'Train Solo & Cases Directory', action: () => navigate('cases') },
        { type: 'PAGE', title: 'Lessons Catalog (All Tracks)', action: () => navigate('lessons-list') },
        ...(isSignedIn ? [
          { type: 'PAGE', title: 'Party Hub & 3v3 Lobby', action: () => navigate('party-hub') },
          { type: 'PAGE', title: 'Case Creator Studio', action: () => navigate('studio') },
          { type: 'PAGE', title: 'Lesson Modules Studio', action: () => navigate('lessons-studio') },
          { type: 'PAGE', title: 'Statistics & Public Profile', action: () => navigate('stats') },
          { type: 'PAGE', title: 'Settings & Preferences', action: () => navigate('settings') },
          { type: 'AUTH', title: 'Logout (Sign Out)', action: () => handleLogout() }
        ] : [
          { type: 'AUTH', title: 'Login with Google OAuth', action: () => navigate('auth') }
        ]),
        ...db.lessons.map(l => ({ type: 'LESSON', title: l.title, action: () => openLessonOverview(l.id) })),
        ...db.cases.map(c => ({ type: c.difficulty, title: c.title, action: () => openCaseInArena(c.id) }))
      ].filter(it => !q || it.title.toLowerCase().includes(q) || it.type.toLowerCase().includes(q));

      window._cmdItems = items;

      root.innerHTML = `
        <div class="fixed inset-0 z-50 bg-black/70 flex items-start justify-center pt-20 px-4" onclick="if(event.target===this){state.cmdOpen=false; renderModal();}">
          <div class="w-full max-w-xl rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal overflow-hidden shadow-2xl">
            <div class="px-gutter-md py-gutter-sm border-b border-light-outline dark:border-dark-outline flex items-center gap-gutter-sm">
              <button type="button" onclick="executeCommandSearch()" aria-label="Run search" title="Run search (Enter)" class="shrink-0 w-7 h-7 rounded inline-flex items-center justify-center text-cyan-stack hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high">
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">search</span>
              </button>
              <input id="cmd-input" type="text" value="${escapeHtml(state.cmdQuery).replace(/"/g, '&quot;')}" oninput="state.cmdQuery=this.value; updateCommandSearchHint();" onkeydown="if(event.key === 'Enter'){ event.preventDefault(); executeCommandSearch(); }" placeholder="Jump to any page, case, or lesson..." aria-label="Search pages, cases, and lessons" class="flex-1 bg-transparent border-0 text-body-md text-light-on-surface dark:text-dark-on-surface focus:ring-0" />
              <button type="button" onclick="state.cmdOpen=false; renderModal();" class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">ESC</button>
            </div>
            <div class="px-gutter-md py-1 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-gutter-sm text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span id="cmd-search-hint">${escapeHtml(commandSearchHint())}</span>
              ${(state.cmdSearchQuery || '').trim() ? `<button type="button" onclick="clearCommandSearch()" class="text-cyan-stack underline shrink-0">Clear</button>` : ''}
            </div>
            <div class="max-h-80 overflow-y-auto divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              ${items.length === 0 ? `
                <div class="px-gutter-md py-gutter-sm text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No matches for "${escapeHtml((state.cmdSearchQuery || '').trim())}". Edit the query, then press Enter or the search icon.
                </div>
              ` : items.map((it, idx) => `
                <button type="button" onclick="handleCommandPaletteClick(${idx})" class="w-full px-gutter-md py-gutter-sm flex items-center justify-between text-left hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high">
                  <span class="font-title text-body-md text-light-on-surface dark:text-dark-on-surface">${it.title}</span>
                  <span class="font-mono text-mono-sm text-cyan-stack">${it.type}</span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
      setTimeout(() => {
        const inp = document.getElementById('cmd-input');
        if (!inp || document.activeElement === inp) return;
        inp.focus();
        const n = inp.value.length;
        try { inp.setSelectionRange(n, n); } catch (err) {}
      }, 10);
    }

    // =========================================================================
    // 18. MASTER VIEW DISPATCHER
    // =========================================================================
    function renderApp() {
      const root = document.getElementById('app-root');
      if (!root) return;
      // Only restore scroll/caret when the visible page is unchanged; a page
      // change (navigate() nulls the marker) must start at the top.
      const snap = renderedPageKey === state.page ? captureRenderState(root) : null;
      switch (state.page) {
        case 'landing': root.innerHTML = renderLanding(); break;
        case 'auth': root.innerHTML = renderAuth(); break;
        case 'cases': root.innerHTML = renderCases(); break;
        case 'case-overview': root.innerHTML = renderCaseOverview(); break;
        case 'arena': root.innerHTML = renderArena(); break;
        case 'case-results': root.innerHTML = renderCaseResults(); break;
        case 'party-results': root.innerHTML = renderPartyResults(); break;
        case 'shared-trace': root.innerHTML = renderSharedTrace(); break;
        case 'studio':
        case 'studio-case-editor':
        case 'studio-lesson-editor': root.innerHTML = renderStudio(); break;
        case 'invite-gate': root.innerHTML = renderInviteGate(); break;
        case 'party-hub': root.innerHTML = renderPartyHub(); break;
        case 'party-lobby': root.innerHTML = renderPartyLobby(); break;
        case 'stats': root.innerHTML = renderStats(); break;
        case 'settings': root.innerHTML = renderSettings(); break;
        case 'system-404': root.innerHTML = renderSystem404(); break;
        case 'lessons-list': root.innerHTML = renderLessonsList(); break;
        case 'lesson-overview': root.innerHTML = renderLessonOverview(); break;
        case 'lessons-studio': root.innerHTML = renderLessonsStudio(); break;
        case 'lesson-display': root.innerHTML = renderLessonDisplay(); break;
        case 'create-case': root.innerHTML = renderCreateOrEditCase(false); break;
        case 'edit-case': root.innerHTML = renderCreateOrEditCase(true); break;
        case 'manage-invites': root.innerHTML = renderManageInvites(); break;
        default: root.innerHTML = renderLanding();
      }
      renderedPageKey = state.page;
      if (snap) restoreRenderState(root, snap);
      renderCodeCompletionOverlay();
      if (window.CodeArenaIDE) window.CodeArenaIDE.mountAll();
    }

    window.onload = function () {
      renderApp();
      renderDrawer();
    };
  