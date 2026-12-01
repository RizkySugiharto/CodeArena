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
          if (ts - lastTime >= interval) {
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
    };
    const ALL_SUPPORTED_LANGUAGES = ['javascript', 'python', 'typescript', 'cpp'];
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

    function selectLessonModule(moduleId) {
      if (!moduleId) return;
      state.activeModuleId = moduleId;
      state.lessonPatched = false;
      state.lessonHasRun = false;
      state.lessonTrace = [];
      state.lessonRuntimeShapes = null;
      state.lessonStep = 0;
      renderApp();
      if (typeof window.runLessonSimulation === 'function') {
        window.runLessonSimulation({ silent: true, startAtFirstStep: true });
      }
    }

    function selectLessonLanguage(lang) {
      const mod = getActiveModule();
      if (!mod) return;
      const avail = getLessonAvailableLanguages(mod);
      if (!avail.includes(lang)) return;
      mod.activeLanguage = lang;
      mod.starterCode = (mod.starterCodeByLang && mod.starterCodeByLang[lang]) || mod.starterCode;
      mod.solutionCode = (mod.solutionCodeByLang && mod.solutionCodeByLang[lang]) || mod.solutionCode;
      mod.fnSignature = (mod.fnSignatureByLang && mod.fnSignatureByLang[lang]) || mod.fnSignature;
      mod.code = mod.starterCode;
      state.lessonLangDropdownOpen = false;
      state.lessonPatched = evaluateLessonModuleCode(mod, mod.code);
      state.lessonHasRun = false;
      state.lessonTrace = [];
      state.lessonRuntimeShapes = null;
      state.lessonStep = 0;
      showToast('Switched Lesson IDE & Visualizer to ' + getLangMeta(lang).label);
      renderApp();
      if (typeof window.runLessonSimulation === 'function') {
        window.runLessonSimulation({ silent: true, startAtFirstStep: true });
      }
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
      landingStep: 4,
      landingPatched: false,
      landingAiModalOpen: false,

      casesTab: 'All Public Cases',
      casesSearch: '',
      casesDiffFilter: 'All',
      casesStatusFilter: 'All',
      casesSort: 'Recommended',
      recommendedIndex: 0,

      activeCaseId: 'case_tail_leak',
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

      // AI Step Explanation Modal State
      aiModalOpen: false,
      activeAiExplanationId: null,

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
      studioCaseTestSuiteFilter: 'All',
      studioCaseVerified: false,
      studioCaseVerifyReport: null,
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
      inviteGateCode: 'CA-8X2K'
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

    function evaluateLessonModuleCode(mod, codeStr) {
      if (!mod) return false;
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
          isLeaked: vals.length > 1 || mod.id === 'm4' || mod.id === 'm5'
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

    function handleLessonIdeUndo() {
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
      showToast('Undo (Ctrl+Z)');
    }

    function handleLessonIdeRedo() {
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
      showToast('Redo (Ctrl+Y)');
    }

    function triggerLessonIdeAutocomplete(ta) {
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
            <span>↑↓ · Tab/Enter · Esc</span>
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

      const mirror = document.createElement('div');
      mirror.style.cssText = 'position:absolute;top:0;left:-99999px;visibility:hidden;pointer-events:none;white-space:pre-wrap;overflow-wrap:break-word;';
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
        starterCode: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) curr = curr.next;\n  // BUG: missing curr.next = null;\n  return head;\n}`,
        draftCode: '',
        solutionCode: `function removeTail(head) {\n  if (!head || !head.next) return null;\n  let curr = head;\n  while (curr.next.next) curr = curr.next;\n  curr.next = null;\n  return head;\n}`,
        fnSignature: 'removeTail(head: ListNode | null)',
        inputExample: 'head = { val: 10, next: { val: 20, next: { val: 30, next: null } } }',
        expectedExample: '{ val: 10, next: { val: 20, next: null } } (0 leaks)',
        tests: [
          {
            id: 't_' + Date.now() + '_1',
            suite: 'Basic',
            name: 'Case #1 · Single Node',
            inputValues: [10],
            inputDisplay: 'head = { val: 10, next: null }',
            expectedDisplay: 'null (0 leaks)',
            timeLimitMs: 25
          },
          {
            id: 't_' + Date.now() + '_2',
            suite: 'Complex',
            name: 'Case #2 · Three Nodes Tail Unlink',
            inputValues: [10, 20, 30],
            inputDisplay: 'head = { val: 10, next: { val: 20, next: { val: 30, next: null } } }',
            expectedDisplay: '{ val: 10, next: { val: 20, next: null } } (0 leaks)',
            timeLimitMs: 50
          }
        ]
      };
      state.studioCaseCodeTab = 'starter';
      state.studioCaseTestSuiteFilter = 'All';
      state.studioCaseVerified = false;
      state.studioCaseVerifyReport = null;
      state.studioCaseTagInput = '';
      state.studioCaseFormError = '';
      state.page = 'studio';
      state.studioSubPage = 'case-form';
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
      state.studioCaseFormMode = 'edit';
      state.studioCaseDraft = clone;
      state.studioCaseCodeTab = 'starter';
      state.studioCaseTestSuiteFilter = 'All';
      state.studioCaseVerified = false;
      state.studioCaseVerifyReport = null;
      state.studioCaseTagInput = '';
      state.studioCaseFormError = '';
      state.page = 'studio';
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

    function openAiStepExplanationModal() {
      if (state.arenaMode === 'party') {
        showToast('AI & Crime Scene helpers are disabled in competitive Party matches');
        return;
      }
      const c = getActiveCase();
      if (!state.arenaTrace || state.arenaTrace.length === 0) {
        state.arenaTrace = generateExecutionTrace(c, c.draftCode);
      }
      const stepIdx = Math.max(0, Math.min(state.arenaTrace.length - 1, state.arenaStep));
      const snap = state.arenaTrace[stepIdx];
      const codeLines = c.draftCode.split('\n');
      const activeCodeLine = (codeLines[snap.line - 1] || '').trim();
      const stackSummary = snap.callStack
        .map((f, idx) => `- **Frame #${idx + 1} — \`${f.fnName}\`**: ${Object.entries(f.locals).map(([k, v]) => `\`${k} = ${v}\``).join(', ')}`)
        .join('\n');
      const heapSummary = snap.heap
        .map(n => `- **\`${n.id}\` (${n.label})**: \`val = ${n.val}\`, \`next -> ${n.next}\` — Status: **${n.status.toUpperCase()}**`)
        .join('\n');

      const mdReport = [
        `## Forensic Trace Analysis · Step ${stepIdx + 1} of ${state.arenaTrace.length}`,
        `> **Diagnostic Summary:** ${snap.aiInsight}`,
        `### 1. Active Instruction (Line ${snap.line})`,
        `\`\`\`javascript\n// Executing Line ${snap.line}\n${activeCodeLine || '// (empty line)'}\n\`\`\``,
        `### 2. Call Stack Frame Inspection`,
        stackSummary,
        `### 3. Heap Memory & Pointer Topology`,
        heapSummary,
        snap.isLeaked
          ? `### 4. Recommended Remediation\n- Sever the dangling strong reference before returning from \`${snap.callStack[0] ? snap.callStack[0].fnName : 'function'}\`.\n- Assign \`null\` to the trailing pointer (e.g. \`curr.next = null;\`) so Garbage Collection can reclaim the orphaned block.`
          : `### 4. Memory Integrity Verification\n- All reachable heap nodes have valid terminal pointers with **0 leaked allocations**.`
      ].join('\n\n');

      const entryId = 'ai_exp_' + Date.now();
      const record = {
        id: entryId,
        caseId: c.id,
        caseTitle: c.title,
        stepNumber: stepIdx + 1,
        totalSteps: state.arenaTrace.length,
        line: snap.line,
        isLeaked: snap.isLeaked,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        markdown: mdReport
      };

      if (!Array.isArray(db.aiStepExplanations)) db.aiStepExplanations = [];
      db.aiStepExplanations.unshift(record);
      if (db.aiStepExplanations.length > 20) db.aiStepExplanations.pop();
      saveDB();

      state.activeAiExplanationId = entryId;
      state.aiModalOpen = true;
      renderModal();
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
      state.arenaTrace = generateExecutionTrace(c, newCode);
      state.arenaStep = Math.min(state.arenaStep, state.arenaTrace.length - 1);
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
      showToast('Undo (Ctrl+Z)');
    }

    function handleIdeRedo() {
      const c = getActiveCase();
      const hist = ensureIdeHistory(c);
      if (hist.redo.length === 0) {
        showToast('Nothing to redo');
        return;
      }
      const next = hist.redo.pop();
      hist.undo.push(next);
      commitIdeCode(next, next.length, next.length, false);
      showToast('Redo (Ctrl+Y)');
    }

    function triggerIdeAutocomplete(ta) {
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
      state.arenaTrace = generateExecutionTrace(c, ta.value);
      state.arenaStep = Math.min(state.arenaStep, state.arenaTrace.length - 1);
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

    function toggleArenaPlayback() {
      if (state.arenaPlaying) {
        stopArenaPlayback();
        renderApp();
        return;
      }
      const c = getActiveCase();
      if (!state.arenaTrace || state.arenaTrace.length === 0) {
        state.arenaTrace = generateExecutionTrace(c, c.draftCode);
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
      'lesson-display',
      'invite-gate'
    ];

    function requireAuth(actionDescription = 'continue') {
      if (db.session && db.session.signedIn) return true;
      showToast(`Google OAuth sign-in required to ${actionDescription}`);
      navigate('auth');
      return false;
    }

    function handleLogout() {
      stopArenaPlayback();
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
      const unread = db.notifications.filter(n => n.unread).length;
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
          <div class="max-w-7xl mx-auto px-page-margin h-14 flex items-center justify-between gap-gutter-md">
            <div class="flex items-center gap-gutter-lg">
              <a href="#landing" onclick="event.preventDefault(); navigate('landing');" class="flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface">
                <span class="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">bug_report</span>
                </span>
                <span data-design-text-token="title-md" class="font-title text-title-md tracking-tight">CodeArena</span>
              </a>
              <nav aria-label="Primary" class="hidden md:flex items-center gap-gutter-xs">
                ${navItem('landing', 'Sandbox', false)}
                ${navItem('cases', 'Train Solo', false)}
                ${navItem('lessons-list', 'Lessons', false)}
                ${navItem('party-hub', 'Party', true)}
                ${isSignedIn ? navItem('studio', 'Studio', true) : ''}
              </nav>
            </div>

            <div class="flex items-center gap-gutter-sm">
              <button type="button" onclick="openCommandPalette()" class="hidden sm:inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant text-label-sm">
                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">search</span>
                <span data-design-text-token="label-sm">Search</span>
                <kbd class="font-mono text-mono-sm px-gutter-xs rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline">⌘K</kbd>
              </button>
              ${isSignedIn ? `
                <button type="button" onclick="state.drawerOpen = !state.drawerOpen; renderDrawer();" aria-label="Notifications (${unread} unread)" class="relative w-9 h-9 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center text-light-on-surface dark:text-dark-on-surface">
                  <span class="material-symbols-outlined text-title-md">notifications</span>
                  ${unread > 0 ? `<span class="absolute -top-1 -right-1 min-w-4 h-4 px-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-mono text-mono-sm tabular-nums inline-flex items-center justify-center" aria-hidden="true">${unread}</span>` : ''}
                </button>
                <a href="#stats" onclick="event.preventDefault(); navigate('stats');" class="inline-flex items-center gap-gutter-xs pl-gutter-xs pr-gutter-sm py-gutter-xs rounded-full ${activeNav === 'stats' ? 'bg-light-primary-container dark:bg-dark-primary-container border-indigo-signal' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border-light-outline dark:border-dark-outline'} border">
                  <span class="w-6 h-6 rounded-full bg-gradient-to-br from-emerald-heap to-sky-trace text-black font-bold font-mono text-mono-sm inline-flex items-center justify-center">${initial}</span>
                  <span data-design-text-token="label-sm" class="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">${user.handle}</span>
                </a>
              ` : `
                <button type="button" onclick="navigate('auth')" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">login</span>
                  <span>Login</span>
                </button>
              `}
            </div>
          </div>
        </header>
      `;
    }

    // =========================================================================
    // 12. PAGE 1: LANDING GUEST SANDBOX
    // =========================================================================
    const LANDING_PRESETS = [
      {
        label: '1. Linked List Leak (Crime Scene)',
        dot: true,
        hint: 'Click Drop -> NULL or step through the traversal',
        file: 'removeTail.js',
        lines: [
          'function removeTail(head) {',
          '  let curr = head;',
          '  while (curr.next && curr.next.next) {',
          '    curr = curr.next;',
          '  return head; // BUG: curr.next still linked',
          '}'
        ],
        patchedLine: '  curr.next = null; return head; // PATCHED ✓',
        steps: [
          {
            activeIdx: 0,
            inlineVar: 'head=0x12',
            stack: ['main() · head=0x12', 'removeTail(head) · entry'],
            activeNode: '0x12',
            leaked: false,
            badge: 'TRACING',
            aiText: 'Entry: `removeTail(0x12)` is pushed onto the Call Stack with `head` pointing to Node `0x12` (`val: 10`).',
            aiMarkdown: `## Forensic Step 1 / 5 · Function Entry\n\n> **Call Stack Frame Pushed:** \`removeTail(head = 0x12)\`\n\n### Current Execution State\n- **Active Line 10:** \`function removeTail(head) {\`\n- **Heap Allocation:** Three linked nodes exist on the heap: \`0x12 (10) -> 0x4A (20) -> 0x8F (30) -> null\`.\n\n### Why It Matters\n- The caller \`main()\` passes a reference \`0x12\` to the head of the singly linked list.`
          },
          {
            activeIdx: 1,
            inlineVar: 'curr=0x12',
            stack: ['main() · head=0x12', 'removeTail() · curr=0x12'],
            activeNode: '0x12',
            leaked: false,
            badge: 'TRACING',
            aiText: 'Local cursor `curr` is initialized to `0x12` so we can traverse without mutating `head`.',
            aiMarkdown: `## Forensic Step 2 / 5 · Cursor Initialization\n\n> **Variable Binding:** \`let curr = head;\` sets \`curr = 0x12\`.\n\n### Call Stack & Heap Impact\n- **\`head\`**: \`0x12\` (preserved for return)\n- **\`curr\`**: \`0x12\` (traversal cursor)\n\n### Next Operation\n- The \`while\` loop will inspect \`curr.next.next\` (\`0x8F\`) to check whether \`curr\` has reached the second-to-last node.`
          },
          {
            activeIdx: 2,
            inlineVar: 'curr.next.next=0x8F',
            stack: ['main() · head=0x12', 'removeTail() · curr=0x12'],
            activeNode: '0x12',
            leaked: false,
            badge: 'TRACING',
            aiText: 'Loop condition `curr.next && curr.next.next` evaluates to `0x8F` (truthy) — entering loop body.',
            aiMarkdown: `## Forensic Step 3 / 5 · Loop Condition Check\n\n> **Guard Evaluation:** \`curr.next.next\` resolves to \`0x8F\` (non-null).\n\n### Pointer Dereference Chain\n- \`curr\` -> \`0x12\`\n- \`curr.next\` -> \`0x4A\`\n- \`curr.next.next\` -> \`0x8F\` (truthy)\n\n### Execution Flow\n- Control enters the loop body on Line 13 to advance \`curr\` one node forward.`
          },
          {
            activeIdx: 3,
            inlineVar: 'curr=0x4A',
            stack: ['main() · head=0x12', 'removeTail() · curr=0x4A'],
            activeNode: '0x4A',
            leaked: false,
            badge: 'TRACING',
            aiText: '`curr` advances to Node `0x4A` (`val: 20`). Now `curr.next.next` is `null`, so the loop terminates.',
            aiMarkdown: `## Forensic Step 4 / 5 · Cursor Advances to \`0x4A\`\n\n> **Pointer Update:** \`curr = curr.next;\` moves \`curr\` from \`0x12\` to \`0x4A\`.\n\n### Loop Termination\n- At \`curr = 0x4A\`, \`curr.next\` is \`0x8F\`, and \`curr.next.next\` is \`null\`.\n- The \`while\` loop exits cleanly with \`curr\` positioned right before the tail node \`0x8F\`.`
          },
          {
            activeIdx: 4,
            inlineVar: 'curr.next=0x8F (!)',
            stack: ['main() · head=0x12', 'removeTail() · curr=0x4A (RET)'],
            activeNode: '0x4A',
            leaked: true,
            badge: 'LEAK DETECTED',
            aiText: 'BUG: `curr` stopped at Node `0x4A`, but `curr.next` still points to `0x8F` instead of `null`, leaking the tail node!',
            aiMarkdown: `## Forensic Step 5 / 5 · Memory Leak Detected!\n\n> **Root Cause:** Returning \`head\` without severing \`curr.next\` keeps Node \`0x8F\` strongly reachable.\n\n### Broken Heap Topology\n- **\`0x12 (val: 10)\`** -> \`0x4A\`\n- **\`0x4A (val: 20)\`** -> \`0x8F\` *(dangling tail link)*\n- **\`0x8F (val: 30)\`** -> \`null\` *(should have been unlinked)*\n\n### How to Patch\n\`\`\`javascript\ncurr.next = null; // Unlink tail node 0x8F before returning\nreturn head;\n\`\`\``
          }
        ]
      },
      {
        label: '2. Recursion Stack Overflow',
        dot: false,
        hint: 'Click Drop -> NULL to insert base-case guard',
        file: 'countTree.js',
        lines: [
          'function countTree(node) {',
          '  // Missing: if (!node) return 0;',
          '  const L = countTree(node.left);',
          '  const R = countTree(node.right);',
          '  return 1 + L + R; // Crash on null leaf',
          '}'
        ],
        patchedLine: '  if (!node) return 0; // GUARD PATCHED ✓',
        steps: [
          {
            activeIdx: 0,
            inlineVar: 'node=0x12',
            stack: ['main() · depth=0', 'countTree(0x12) · depth=1'],
            activeNode: '0x12',
            leaked: false,
            badge: 'TRACING',
            aiText: 'Frame 1: `countTree(0x12)` starts at root node `0x12`.',
            aiMarkdown: `## Forensic Step 1 / 4 · Root Frame Pushed\n\n> **Call Stack Depth:** \`1\` (\`countTree(0x12)\`)\n\n- Root node \`0x12\` has child \`0x4A\` and leaf pointer \`null\`.`
          },
          {
            activeIdx: 2,
            inlineVar: 'node=0x4A',
            stack: ['countTree(0x12) · depth=1', 'countTree(0x4A) · depth=2'],
            activeNode: '0x4A',
            leaked: false,
            badge: 'TRACING',
            aiText: 'Frame 2: Recursively descends into `node.left` (`0x4A`).',
            aiMarkdown: `## Forensic Step 2 / 4 · Recursive Left Descent\n\n> **Call Stack Depth:** \`2\` (\`countTree(0x4A)\`)\n\n- \`countTree(0x12)\` pauses at Line 12 waiting for \`L = countTree(0x4A)\` to return.`
          },
          {
            activeIdx: 2,
            inlineVar: 'node=null',
            stack: ['countTree(0x4A) · depth=2', 'countTree(null) · depth=3'],
            activeNode: '0x8F',
            leaked: false,
            badge: 'TRACING',
            aiText: 'Frame 3: Leaf child `0x4A.left` is `null`, pushing `countTree(null)` onto the Call Stack.',
            aiMarkdown: `## Forensic Step 3 / 4 · Null Child Frame\n\n> **Call Stack Depth:** \`3\` (\`countTree(null)\`)\n\n- Because there is no base case check at the top of \`countTree\`, execution proceeds directly to \`node.left\`.`
          },
          {
            activeIdx: 4,
            inlineVar: 'TypeError: null.left',
            stack: ['countTree(0x4A) · depth=2', 'countTree(null) · CRASH'],
            activeNode: '0x8F',
            leaked: true,
            badge: 'STACK CRASH',
            aiText: 'Without `if (!node) return 0;`, `node.left` dereferences `null` and crashes the Call Stack.',
            aiMarkdown: `## Forensic Step 4 / 4 · Null Pointer Dereference\n\n> **Crash:** \`TypeError: Cannot read properties of null (reading 'left')\`\n\n### Fix\n\`\`\`javascript\nif (!node) return 0;\n\`\`\``
          }
        ]
      },
      {
        label: '3. Dangling Pointer',
        dot: false,
        hint: 'Click Drop -> NULL to clear freed slot reference',
        file: 'ringBuffer.js',
        lines: [
          'function releaseSlot(slot) {',
          '  freeHeap(slot.ptr);',
          '  auditLog(slot.id);',
          '  // slot.ptr still points to 0x8F',
          '  return slot; // Use-after-free hazard',
          '}'
        ],
        patchedLine: '  slot.ptr = null; return slot; // SAFE ✓',
        steps: [
          {
            activeIdx: 0,
            inlineVar: 'slot=0x4A',
            stack: ['main() · buf=0x12', 'releaseSlot(0x4A)'],
            activeNode: '0x4A',
            leaked: false,
            badge: 'TRACING',
            aiText: '`releaseSlot(0x4A)` receives ring buffer slot `0x4A` holding payload pointer `0x8F`.',
            aiMarkdown: `## Forensic Step 1 / 3 · Slot Ownership\n\n- \`slot (0x4A)\` holds \`ptr -> 0x8F\`.`
          },
          {
            activeIdx: 1,
            inlineVar: 'freeHeap(0x8F)',
            stack: ['main() · buf=0x12', 'freeHeap(0x8F)'],
            activeNode: '0x8F',
            leaked: false,
            badge: 'TRACING',
            aiText: '`freeHeap(0x8F)` deallocates heap block `0x8F`, leaving `slot.ptr` pointing to freed memory.',
            aiMarkdown: `## Forensic Step 2 / 3 · Heap Deallocation\n\n- Memory block \`0x8F\` is returned to the allocator, but \`slot.ptr\` was never cleared.`
          },
          {
            activeIdx: 4,
            inlineVar: 'slot.ptr=0x8F (FREED)',
            stack: ['main() · buf=0x12', 'releaseSlot() · DANGLING'],
            activeNode: '0x8F',
            leaked: true,
            badge: 'DANGLING REF',
            aiText: '`freeHeap(slot.ptr)` deallocated `0x8F`, leaving `slot.ptr` dangling until explicitly set to `null`.',
            aiMarkdown: `## Forensic Step 3 / 3 · Use-After-Free Hazard\n\n> **Vulnerability:** \`slot.ptr\` still holds stale address \`0x8F\`.\n\n### Fix\n\`\`\`javascript\nslot.ptr = null;\n\`\`\``
          }
        ]
      }
    ];

    function renderLanding() {
      const isSignedIn = !!(db.session && db.session.signedIn);
      const p = LANDING_PRESETS[state.landingPreset] || LANDING_PRESETS[0];
      const maxStepIdx = p.steps.length - 1;
      const curIdx = Math.max(0, Math.min(maxStepIdx, state.landingStep));
      const stepData = p.steps[curIdx];
      const patched = state.landingPatched;
      const featuredCases = db.cases.filter(c => c.visibility === 'PUBLIC').slice(0, 4);

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          <header class="sticky top-0 z-30 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
            <div class="max-w-7xl mx-auto px-page-margin h-14 flex items-center justify-between gap-gutter-md">
              <div class="flex items-center gap-gutter-lg">
                <a href="#" onclick="event.preventDefault(); navigate('landing');" class="flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface">
                  <span class="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">bug_report</span>
                  </span>
                  <span data-design-text-token="title-md" class="font-title text-title-md tracking-tight">CodeArena</span>
                </a>
                <nav aria-label="Primary" class="hidden md:flex items-center gap-gutter-xs">
                  <a href="#sandbox" onclick="event.preventDefault(); navigate('landing');" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-lg">
                    <span data-design-text-token="label-lg">Sandbox</span>
                  </a>
                  <a href="#cases" onclick="event.preventDefault(); navigate('cases');" class="px-gutter-md py-gutter-xs rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-lg">
                    <span data-design-text-token="label-lg">Train Solo</span>
                  </a>
                  <a href="#lessons-list" onclick="event.preventDefault(); navigate('lessons-list');" class="px-gutter-md py-gutter-xs rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-lg">
                    <span data-design-text-token="label-lg">Lessons</span>
                  </a>
                  <a href="#party" onclick="event.preventDefault(); if(!requireAuth('enter Party Battles')) return; navigate('party-hub');" class="px-gutter-md py-gutter-xs rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-lg">
                    <span data-design-text-token="label-lg">Party</span>
                  </a>
                  ${isSignedIn ? `
                    <a href="#studio" onclick="event.preventDefault(); navigate('studio');" class="px-gutter-md py-gutter-xs rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-lg">
                      <span data-design-text-token="label-lg">Studio</span>
                    </a>
                  ` : ''}
                </nav>
              </div>

              <div class="flex items-center gap-gutter-sm">
                <a href="#cases" onclick="event.preventDefault(); navigate('cases');" class="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-label-sm">
                  <span data-design-text-token="label-sm">Browse Cases</span>
                </a>
                ${isSignedIn ? `
                  <button type="button" onclick="navigate('stats')" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90">
                    <span class="font-mono text-mono-sm">${db.session.user.handle} · ${db.session.user.xp.toLocaleString()} XP</span>
                  </button>
                ` : `
                  <button type="button" onclick="navigate('auth')" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">login</span>
                    <span data-design-text-token="label-lg">Login</span>
                  </button>
                `}
              </div>
            </div>
          </header>

          <main class="flex-1">
            <!-- Hero & Instant Guest Sandbox -->
            <section id="sandbox" class="max-w-7xl mx-auto px-page-margin pt-gutter-xl pb-section">
              <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg mb-gutter-lg">
                <div class="max-w-2xl flex flex-col gap-gutter-sm">
                  <div class="inline-flex items-center gap-gutter-xs self-start px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">search</span>
                    <span data-design-text-token="label-sm" class="font-mono text-mono-sm">CRIME SCENE DEBUGGER · ZERO LOGIN SANDBOX</span>
                  </div>
                  <h1 data-design-text-token="display-lg" class="font-display text-display-lg-mobile lg:text-display-lg text-balance text-light-on-surface dark:text-dark-on-surface">
                    See Inside Your Code. Crack Every Bug.
                  </h1>
                  <p data-design-text-token="body-md" class="text-body-md text-pretty text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose">
                    Step through live Call Stack frames, spot orphaned Heap leaks in Forensic Crimson, and drag broken pointers to patch runtime bugs in under 10 seconds.
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-gutter-sm">
                  <a href="#cases" onclick="event.preventDefault(); navigate('cases');" class="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">play_arrow</span>
                    <span data-design-text-token="label-lg">Start Solo Training</span>
                  </a>
                </div>
              </div>

              <!-- Preset Switcher Pill Bar -->
              <div class="flex flex-wrap items-center justify-between gap-gutter-sm mb-gutter-md">
                <div class="flex flex-wrap items-center gap-gutter-xs" role="tablist" aria-label="Sandbox presets">
                  ${LANDING_PRESETS.map((pr, idx) => `
                    <button type="button" role="tab" aria-selected="${state.landingPreset === idx}" onclick="state.landingPreset=${idx}; state.landingStep=${pr.steps.length - 1}; state.landingPatched=false; showToast(LANDING_PRESETS[${idx}].label); renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full ${
                      state.landingPreset === idx
                        ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal'
                        : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline dark:border-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    } font-label text-label-sm">
                      ${pr.dot ? '<span class="w-2 h-2 rounded-full bg-crimson-leak" aria-hidden="true"></span>' : ''}
                      <span data-design-text-token="label-sm">${pr.label}</span>
                    </button>
                  `).join('')}
                </div>
                <div class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container dark:bg-dark-surface-container border border-amber-ai text-amber-ai">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">touch_app</span>
                  <span data-design-text-token="label-sm" class="text-label-sm">${p.hint}</span>
                </div>
              </div>

              <!-- Embedded Interactive Mini-Workbench -->
              <div class="rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                <div class="px-gutter-md py-gutter-sm border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div class="flex items-center gap-gutter-sm">
                    <span class="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface" data-design-text-token="mono-sm">${p.file}</span>
                    <span class="px-gutter-sm py-gutter-xs rounded-sm ${patched ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-emerald-heap' : stepData.leaked ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-crimson-leak' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-cyan-stack border border-cyan-stack'} font-mono text-mono-sm inline-flex items-center gap-gutter-xs">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">${patched ? 'check_circle' : stepData.leaked ? 'warning' : 'play_circle'}</span>
                      <span data-design-text-token="mono-sm">${patched ? 'PATCHED · 0 LEAKS' : stepData.badge}</span>
                    </span>
                  </div>
                  <div class="flex items-center gap-gutter-xs">
                    <button type="button" aria-label="Reset" onclick="state.landingStep=0; state.landingPatched=false; showToast('Sandbox reset to Step 1'); renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                      <span class="material-symbols-outlined text-title-md">replay</span>
                    </button>
                    <button type="button" aria-label="Step Back" ${curIdx === 0 ? 'disabled' : ''} onclick="state.landingStep=Math.max(0, state.landingStep-1); renderApp();" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center ${curIdx === 0 ? 'opacity-40 cursor-not-allowed' : 'text-light-on-surface dark:text-dark-on-surface hover:border-indigo-signal'}">
                      <span class="material-symbols-outlined text-title-md">chevron_left</span>
                    </button>
                    <button type="button" ${curIdx >= maxStepIdx ? 'disabled' : ''} onclick="state.landingStep=Math.min(${maxStepIdx}, state.landingStep+1); renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded ${curIdx >= maxStepIdx ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-50 cursor-not-allowed' : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'} font-label text-label-sm">
                      <span class="material-symbols-outlined text-title-md" aria-hidden="true">skip_next</span>
                      <span data-design-text-token="label-sm">Step Forward</span>
                    </button>
                    <span data-design-text-token="mono-sm" class="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant px-gutter-sm">Step ${curIdx + 1} / ${p.steps.length}</span>
                    <button type="button" onclick="state.landingAiModalOpen=true; renderModal();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-amber-ai text-amber-ai font-label text-label-sm hover:opacity-90">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">auto_awesome</span>
                      <span data-design-text-token="label-sm">Explain Step (AI)</span>
                    </button>
                  </div>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-12">
                  <!-- Code Snippet -->
                  <div class="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-light-outline dark:border-dark-outline p-gutter-md font-mono text-mono-md bg-light-surface-container-low dark:bg-dark-surface-container-low">
                    <div class="flex flex-col gap-gutter-xs">
                      ${p.lines.map((line, idx) => {
                        const lineNum = 10 + idx;
                        const isActive = idx === stepData.activeIdx;
                        const displayLine = (idx === 4 && patched) ? p.patchedLine : line;
                        if (isActive) {
                          return `
                            <div class="flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm bg-light-primary-container dark:bg-dark-primary-container border-l-2 border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container">
                              <div class="flex items-center gap-gutter-md min-w-0">
                                <span class="w-5 text-right tabular-nums shrink-0">${lineNum}</span>
                                <span class="truncate">${displayLine}</span>
                              </div>
                              <span class="text-mono-sm text-cyan-stack shrink-0">${patched ? 'CLEAN' : stepData.inlineVar}</span>
                            </div>
                          `;
                        }
                        return `
                          <div class="flex items-center gap-gutter-md px-gutter-sm py-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <span class="w-5 text-right tabular-nums shrink-0">${lineNum}</span>
                            <span class="truncate">${displayLine}</span>
                          </div>
                        `;
                      }).join('')}
                    </div>

                    <div class="mt-gutter-md p-gutter-md rounded bg-light-surface-container dark:bg-dark-surface-container border border-amber-ai">
                      <div class="flex items-center justify-between text-amber-ai mb-gutter-xs">
                        <div class="flex items-center gap-gutter-xs">
                          <span class="material-symbols-outlined text-label-sm" aria-hidden="true">auto_awesome</span>
                          <span data-design-text-token="label-sm" class="font-label text-label-sm">AI Flow Insight · Step ${curIdx + 1}</span>
                        </div>
                        <button type="button" onclick="state.landingAiModalOpen=true; renderModal();" class="text-mono-sm underline hover:opacity-80">Full Breakdown</button>
                      </div>
                      <p data-design-text-token="body-sm" class="text-body-sm text-light-on-surface dark:text-dark-on-surface">
                        ${patched ? 'Patched! Pointer reference unlinked cleanly, freeing `0x8F` from heap retention.' : stepData.aiText}
                      </p>
                    </div>
                  </div>

                  <!-- Live Call Stack & Heap Graph -->
                  <div class="lg:col-span-7 p-gutter-md flex flex-col gap-gutter-md bg-light-surface dark:bg-dark-surface">
                    <div class="flex flex-wrap items-center gap-gutter-sm">
                      <span data-design-text-token="label-sm" class="font-mono text-mono-sm text-cyan-stack uppercase">Call Stack:</span>
                      <div class="px-gutter-sm py-gutter-xs rounded bg-light-surface-container dark:bg-dark-surface-container border border-cyan-stack font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        ${stepData.stack[0]}
                      </div>
                      <span class="material-symbols-outlined text-light-on-surface-variant dark:text-dark-on-surface-variant text-label-sm" aria-hidden="true">arrow_forward</span>
                      <div class="px-gutter-sm py-gutter-xs rounded bg-light-secondary-container dark:bg-dark-secondary-container border border-cyan-stack font-mono text-mono-sm text-light-on-secondary-container dark:text-dark-on-secondary-container">
                        ${stepData.stack[1]}
                      </div>
                    </div>

                    <div class="rounded border border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-lg flex flex-col gap-gutter-md">
                      <div class="flex items-center justify-between">
                        <span data-design-text-token="label-sm" class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">HEAP MEMORY GRAPH · STEP ${curIdx + 1}/${p.steps.length}</span>
                        <span data-design-text-token="label-sm" class="font-mono text-mono-sm ${patched || !stepData.leaked ? 'text-emerald-heap' : 'text-crimson-leak'}">${patched ? '2 Healthy · 0 Leaked' : stepData.leaked ? '2 Healthy · 1 Leaked' : '3 Healthy · Active: ' + stepData.activeNode}</span>
                      </div>
                      <div class="flex flex-wrap items-center justify-center gap-gutter-md py-gutter-md">
                        <div class="rounded bg-light-surface-container dark:bg-dark-surface-container ${stepData.activeNode === '0x12' ? 'border-2 border-indigo-signal' : 'border border-emerald-heap'} px-gutter-md py-gutter-sm font-mono text-mono-sm">
                          <div class="text-emerald-heap">Node 0x12 ${stepData.activeNode === '0x12' ? '← ptr' : ''}</div>
                          <div class="text-light-on-surface dark:text-dark-on-surface">val: 10</div>
                        </div>
                        <span class="material-symbols-outlined text-emerald-heap" aria-hidden="true">east</span>
                        <div class="rounded bg-light-surface-container dark:bg-dark-surface-container ${stepData.activeNode === '0x4A' ? 'border-2 border-indigo-signal' : 'border border-emerald-heap'} px-gutter-md py-gutter-sm font-mono text-mono-sm">
                          <div class="text-emerald-heap">Node 0x4A ${stepData.activeNode === '0x4A' ? '← ptr' : ''}</div>
                          <div class="text-light-on-surface dark:text-dark-on-surface">val: 20</div>
                        </div>
                        <div class="flex flex-col items-center gap-gutter-xs">
                          <span class="font-mono text-mono-sm ${patched ? 'text-emerald-heap' : stepData.leaked ? 'text-crimson-leak' : 'text-cyan-stack'}">${patched ? 'next -> NULL' : stepData.leaked ? 'next (dangling)' : 'next -> 0x8F'}</span>
                          <div class="w-16 border-t-2 ${patched ? 'border-emerald-heap' : stepData.leaked ? 'border-dashed border-crimson-leak' : 'border-cyan-stack'}"></div>
                        </div>
                        <div class="rounded ${patched ? 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline opacity-50' : stepData.leaked ? 'bg-light-error-container dark:bg-dark-error-container border border-crimson-leak text-light-on-error-container dark:text-dark-on-error-container' : stepData.activeNode === '0x8F' ? 'bg-light-surface-container dark:bg-dark-surface-container border-2 border-indigo-signal' : 'bg-light-surface-container dark:bg-dark-surface-container border border-emerald-heap'} px-gutter-md py-gutter-sm font-mono text-mono-sm">
                          <div class="flex items-center gap-gutter-xs">
                            ${stepData.leaked && !patched ? '<span class="material-symbols-outlined text-label-sm" aria-hidden="true">warning</span>' : ''}
                            <span>${patched ? 'FREED 0x8F' : stepData.leaked ? 'LEAK 0x8F' : 'Node 0x8F' + (stepData.activeNode === '0x8F' ? ' ← ptr' : '')}</span>
                          </div>
                          <div>val: 30</div>
                        </div>
                        <div onclick="state.landingPatched=true; showToast('CASE CRACKED! Patched pointer -> NULL'); renderApp();" style="cursor:pointer;" class="rounded-full border-2 ${patched ? 'border-emerald-heap text-emerald-heap' : 'border-dashed border-amber-ai text-amber-ai'} px-gutter-md py-gutter-sm font-mono text-mono-sm">
                          ${patched ? 'Patched: NULL ✓' : 'Drop -&gt; NULL'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- Value Pillars Strip -->
            <section class="max-w-7xl mx-auto px-page-margin pb-section">
              <div class="grid grid-cols-1 sm:grid-cols-2 ${isSignedIn ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-gutter-md items-stretch">
                <article onclick="openCaseInArena('case_tail_leak')" class="cursor-pointer h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-xs">
                  <span class="material-symbols-outlined text-cyan-stack text-headline-md" aria-hidden="true">account_tree</span>
                  <h2 data-design-text-token="title-md" class="font-title text-title-md">Visual Memory &amp; Drag-to-Fix</h2>
                  <p data-design-text-token="body-sm" class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Watch Call Stack frames and Heap pointers mutate step-by-step and patch leaks directly on canvas.</p>
                </article>
                <article onclick="navigate('cases')" class="cursor-pointer h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-xs">
                  <span class="material-symbols-outlined text-emerald-heap text-headline-md" aria-hidden="true">fitness_center</span>
                  <h2 data-design-text-token="title-md" class="font-title text-title-md">Codewars-Style Solo Training</h2>
                  <p data-design-text-token="body-sm" class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Practice at your own pace with cloud auto-save, streaks, XP ranks, and unlocked community solutions.</p>
                </article>
                ${isSignedIn ? `
                  <article onclick="navigate('studio')" class="cursor-pointer h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-xs">
                    <span class="material-symbols-outlined text-amber-ai text-headline-md" aria-hidden="true">edit_note</span>
                    <h2 data-design-text-token="title-md" class="font-title text-title-md">Unified Creator Studio</h2>
                    <p data-design-text-token="body-sm" class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Author public or private debugging cases, verify memory graphs, and invite friends with one link.</p>
                  </article>
                ` : ''}
                <article onclick="if(!requireAuth('join 1v1–5v5 Squad Battles')) return; navigate('party-hub');" class="cursor-pointer h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-xs">
                  <span class="material-symbols-outlined text-purple-boss text-headline-md" aria-hidden="true">groups</span>
                  <h2 data-design-text-token="title-md" class="font-title text-title-md">1v1–5v5 Squad Battles</h2>
                  <p data-design-text-token="body-sm" class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Squad up in Team Alpha vs Team Bravo debugging battles and race to patch live memory leaks.</p>
                </article>
              </div>
            </section>

            <!-- Featured Public Cases -->
            <section class="max-w-7xl mx-auto px-page-margin pb-section">
              <div class="flex items-center justify-between mb-gutter-md">
                <h2 data-design-text-token="headline-md" class="font-headline text-headline-md">Featured Crime Scene Cases</h2>
                <div class="flex items-center gap-gutter-md">
                  <a href="#lessons-list" onclick="event.preventDefault(); navigate('lessons-list');" class="text-label-lg font-label text-amber-ai hover:underline">Interactive Lessons</a>
                  <a href="#cases" onclick="event.preventDefault(); navigate('cases');" class="text-label-lg font-label text-cyan-stack hover:underline">View all cases</a>
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
                ${featuredCases.map(c => {
                  const diffColor = c.difficulty === 'EASY' ? 'text-emerald-heap' : c.difficulty === 'MEDIUM' ? 'text-amber-ai' : c.difficulty === 'HARD' ? 'text-crimson-leak' : 'px-gutter-xs rounded-sm border border-purple-boss text-purple-boss';
                  return `
                    <article class="h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col justify-between gap-gutter-md">
                      <div class="flex flex-col gap-gutter-xs">
                        <div class="flex items-center justify-between">
                          <span class="font-mono text-mono-sm ${diffColor}">${c.difficulty} · +${c.xp} XP</span>
                          <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${c.solversCount.toLocaleString()} solved</span>
                        </div>
                        <h3 data-design-text-token="title-md" class="font-title text-title-md">${c.title}</h3>
                        <p data-design-text-token="body-sm" class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${c.tags.join(' · ')}</p>
                      </div>
                      <a href="#arena" onclick="event.preventDefault(); openCaseInArena('${c.id}');" class="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Train Solo</a>
                    </article>
                  `;
                }).join('')}
              </div>
            </section>
          </main>

          <footer class="border-t border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
            <div class="max-w-7xl mx-auto px-page-margin py-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
              <div class="flex items-center gap-gutter-sm text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span class="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-emerald-heap">SDG 4 · Quality Education</span>
                <span>Horizon 2026 · CodeArena</span>
              </div>
              <div class="flex flex-wrap items-center gap-gutter-lg text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <a href="#lessons-list" onclick="event.preventDefault(); navigate('lessons-list');" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">Lesson Tracks</a>
                <a href="#trace" onclick="event.preventDefault(); navigate('shared-trace');" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">Shared Trace</a>
                <a href="#stats" onclick="event.preventDefault(); navigate('stats');" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">Profile</a>
                <a href="#settings" onclick="event.preventDefault(); navigate('settings');" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">Settings</a>
                <a href="#404" onclick="event.preventDefault(); navigate('system-404');" class="hover:text-light-on-surface dark:hover:text-dark-on-surface">404 / 403</a>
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
    function renderCases() {
      const isSignedIn = !!(db.session && db.session.signedIn);
      const user = db.session.user;
      const inProgressCount = db.cases.filter(c => c.status === 'DRAFT').length;
      const recommendedPool = db.cases.filter(c => c.status !== 'SOLVED');
      const recCase = recommendedPool[state.recommendedIndex % Math.max(1, recommendedPool.length)] || db.cases[0];

      let filtered = db.cases.filter(c => {
        if (state.casesTab === 'All Public Cases' && c.visibility !== 'PUBLIC') return false;
        if (state.casesTab === 'Crime Scene Specials' && !c.crimeScene) return false;
        if (state.casesTab.startsWith('In Progress') && c.status !== 'DRAFT') return false;
        if (state.casesTab === 'Invited to Me' && c.visibility !== 'PRIVATE') return false;
        if (state.casesTab === 'My Created' && c.creator !== user.handle) return false;

        if (state.casesDiffFilter !== 'All' && c.difficulty !== state.casesDiffFilter.toUpperCase()) return false;
        if (state.casesStatusFilter === 'Unsolved' && c.status !== 'UNSOLVED') return false;
        if (state.casesStatusFilter === 'Draft Saved' && c.status !== 'DRAFT') return false;
        if (state.casesStatusFilter === 'Solved' && c.status !== 'SOLVED') return false;

        if (state.casesSearch) {
          const q = state.casesSearch.toLowerCase();
          const hay = `${c.title} ${c.creator} ${c.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (state.casesSort === 'Most Popular') {
        filtered = [...filtered].sort((a, b) => b.solversCount - a.solversCount);
      } else if (state.casesSort === 'Newest') {
        filtered = [...filtered].reverse();
      }

      const nextTierXp = Math.ceil((user.xp + 1) / 1000) * 1000;
      const xpPct = Math.min(100, Math.round(((user.xp % 1000) / 1000) * 100));

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('cases')}
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <section aria-label="Solo Training Station" class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
              <div class="flex flex-col gap-gutter-sm">
                <div class="flex flex-wrap items-center gap-gutter-sm">
                  <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm">RECOMMENDED NEXT CASE</span>
                  <span class="font-mono text-mono-sm text-amber-ai">${recCase.difficulty} · +${recCase.xp} XP</span>
                  ${recCase.crimeScene ? `
                    <span class="font-mono text-mono-sm text-cyan-stack inline-flex items-center gap-gutter-xs">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">search</span>
                      Crime Scene
                    </span>
                  ` : ''}
                </div>
                <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                  ${recCase.title}
                </h1>
                <p data-design-text-token="body-md" class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose">
                  ${recCase.description}
                </p>
                <div class="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
                  <button type="button" onclick="openCaseOverview('${recCase.id}')" class="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">visibility</span>
                    <span data-design-text-token="label-lg">Case Overview</span>
                  </button>

                  <button type="button" onclick="state.recommendedIndex++; showToast('Shuffled next recommended case'); renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-label-lg">
                    <span class="material-symbols-outlined text-title-md" aria-hidden="true">shuffle</span>
                    <span data-design-text-token="label-lg">Skip / Shuffle</span>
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
                    <span data-design-text-token="label-lg" class="tabular-nums">${user.streak}-Day Streak</span>
                  </span>
                  <span data-design-text-token="mono-sm" class="font-mono text-mono-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">${user.xp.toLocaleString()} / ${nextTierXp.toLocaleString()} XP</span>
                </div>
                <div class="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                  <div class="h-full rounded-full bg-indigo-signal" style="width:${xpPct}%"></div>
                </div>
                <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>Senior Detective</span>
                  <span class="font-mono tabular-nums">${nextTierXp - user.xp} XP to Chief</span>
                </div>
              </div>
            </section>

            <section class="flex flex-col gap-gutter-md">
              <div class="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline dark:border-dark-outline pb-gutter-sm">
                <div role="tablist" aria-label="Case collections" class="flex flex-wrap items-center gap-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container p-gutter-xs border border-light-outline dark:border-dark-outline">
                  ${['All Public Cases', 'Crime Scene Specials', `In Progress (${inProgressCount})`, 'Invited to Me', 'My Created'].map(t => {
                    const isSel = state.casesTab === t || (t.startsWith('In Progress') && state.casesTab.startsWith('In Progress'));
                    return `
                      <button role="tab" aria-selected="${isSel}" onclick="state.casesTab='${t}'; renderApp();" class="${t === 'Invited to Me' ? 'inline-flex items-center gap-gutter-xs ' : ''}px-gutter-md py-gutter-xs rounded ${isSel ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'} font-label text-label-lg">
                        <span>${t}</span>
                        ${t === 'Invited to Me' ? '<span class="px-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-mono text-mono-sm tabular-nums">1</span>' : ''}
                      </button>
                    `;
                  }).join('')}
                </div>
                <div class="flex items-center gap-gutter-sm">
                  <button type="button" onclick="if(!requireAuth('join a private case via invite code')) return; navigate('invite-gate');" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-label-sm">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">vpn_key</span>
                    <span data-design-text-token="label-sm">Join via Invite Code</span>
                  </button>
                  ${isSignedIn ? `
                    <button type="button" onclick="openStudioNewCaseForm()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">add</span>
                      <span data-design-text-token="label-sm">Create Case</span>
                    </button>
                  ` : `
                    <button type="button" onclick="navigate('auth')" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">login</span>
                      <span data-design-text-token="label-sm">Login to Solve</span>
                    </button>
                  `}
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm">
                <div class="md:col-span-5 relative flex items-center">
                  <span class="material-symbols-outlined absolute left-3 text-light-on-surface-variant dark:text-dark-on-surface-variant text-title-md" aria-hidden="true">search</span>
                  <input type="search" value="${state.casesSearch}" oninput="state.casesSearch=this.value; renderApp();" placeholder="Search by title, tag, or @handle" class="w-full rounded pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface text-body-md placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant" />
                </div>
                <div class="md:col-span-7 flex flex-wrap items-center gap-gutter-sm">
                  <select aria-label="Difficulty" onchange="state.casesDiffFilter=this.value; renderApp();" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm">
                    <option value="All" ${state.casesDiffFilter==='All'?'selected':''}>Difficulty: All</option>
                    <option value="Easy" ${state.casesDiffFilter==='Easy'?'selected':''}>Easy</option>
                    <option value="Medium" ${state.casesDiffFilter==='Medium'?'selected':''}>Medium</option>
                    <option value="Hard" ${state.casesDiffFilter==='Hard'?'selected':''}>Hard</option>
                    <option value="Boss" ${state.casesDiffFilter==='Boss'?'selected':''}>Boss</option>
                  </select>
                  <select aria-label="Status" onchange="state.casesStatusFilter=this.value; renderApp();" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm">
                    <option value="All" ${state.casesStatusFilter==='All'?'selected':''}>Status: All</option>
                    <option value="Unsolved" ${state.casesStatusFilter==='Unsolved'?'selected':''}>Unsolved</option>
                    <option value="Draft Saved" ${state.casesStatusFilter==='Draft Saved'?'selected':''}>Draft Saved</option>
                    <option value="Solved" ${state.casesStatusFilter==='Solved'?'selected':''}>Solved</option>
                  </select>
                  <select aria-label="Sort" onchange="state.casesSort=this.value; renderApp();" class="rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm">
                    <option value="Recommended" ${state.casesSort==='Recommended'?'selected':''}>Sort: Recommended</option>
                    <option value="Most Popular" ${state.casesSort==='Most Popular'?'selected':''}>Most Popular</option>
                    <option value="Newest" ${state.casesSort==='Newest'?'selected':''}>Newest</option>
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md items-stretch">
                ${filtered.length === 0 ? `
                  <div class="col-span-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl text-center text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No cases match your active filter. <button type="button" onclick="state.casesSearch=''; state.casesDiffFilter='All'; state.casesStatusFilter='All'; renderApp();" class="text-cyan-stack underline">Reset filters</button>
                  </div>
                ` : filtered.map(c => {
                  const diffColor = c.difficulty === 'EASY' ? 'text-emerald-heap' : c.difficulty === 'MEDIUM' ? 'text-amber-ai' : c.difficulty === 'HARD' ? 'text-crimson-leak' : 'text-purple-boss';
                  const statusBadge = c.status === 'SOLVED'
                    ? '<span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-emerald-heap font-mono text-mono-sm">Solved ✓</span>'
                    : c.status === 'DRAFT'
                    ? '<span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-amber-ai font-mono text-mono-sm">Draft Saved ◐</span>'
                    : '<span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-mono-sm">Unsolved</span>';
                  const ctaLabel = c.status === 'SOLVED' ? 'Train Again' : c.status === 'DRAFT' ? 'Resume Draft' : 'Train Solo';
                  const isPrimaryCta = c.status !== 'SOLVED';

                  return `
                    <article class="h-full rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline hover:border-indigo-signal/60 transition-colors p-gutter-lg flex flex-col justify-between gap-gutter-md">
                      <div class="flex flex-col gap-gutter-sm">
                        <div class="flex items-center justify-between gap-gutter-sm">
                          <span class="font-mono text-mono-sm ${diffColor}">${c.difficulty} · +${c.xp} XP</span>
                          ${statusBadge}
                        </div>
                        <button type="button" onclick="openCaseOverview('${c.id}')" class="text-left hover:text-cyan-stack transition-colors">
                          <h2 data-design-text-token="title-md" class="font-title text-title-md">${c.title}</h2>
                        </button>
                        <div class="flex flex-wrap items-center gap-gutter-xs">
                          ${c.tags.map((tg, i) => `<span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline font-mono text-mono-sm ${i === 0 ? 'text-cyan-stack' : ''}">${tg}</span>`).join('')}
                        </div>
                        <div class="flex flex-wrap items-center gap-1 pt-0.5">
                          ${getCaseAvailableLanguages(c).map(l => {
                            const m = getLangMeta(l);
                            return `<span class="px-1.5 py-0.5 rounded-sm border font-mono text-[10px] ${m.color}">${m.short}</span>`;
                          }).join('')}
                        </div>
                      </div>
                      <footer class="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                        <span class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${c.creator} · ${c.passRate}% pass</span>
                        <div class="flex items-center gap-gutter-xs">
                          <button type="button" onclick="openCaseOverview('${c.id}')" class="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-sm">
                            <span class="material-symbols-outlined text-label-sm" aria-hidden="true">visibility</span>
                            <span>Case Overview</span>
                          </button>
                        </div>
                      </footer>
                    </article>
                  `;
                }).join('')}
              </div>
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

    function shareCurrentArenaTrace() {
      const c = getActiveCase();
      if (!c) return;
      const trId = 'tr_' + Math.random().toString(36).slice(2, 6);
      const snap = state.arenaTrace[state.arenaStep] || { isLeaked: false };
      db.sharedTraces[trId] = {
        id: trId,
        author: db.session.user.handle,
        language: 'JavaScript',
        when: 'Just now',
        fileName: `${c.slug || 'solution'}.js`,
        caseId: c.id,
        step: state.arenaStep,
        maxSteps: Math.max(1, state.arenaTrace.length),
        code: c.draftCode,
        isLeaked: !!snap.isLeaked
      };
      state.activeTraceId = trId;
      state.traceStep = state.arenaStep;
      saveDB();
      showToast(`Shared trace snapshot /trace/${trId} ✓`);
      navigate('shared-trace');
    }

    function returnToCaseResults() {
      state.arenaSolutionPreview = null;
      navigate('case-results');
    }

    function renderArena() {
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
          <header class="shrink-0 z-30 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-gutter-md h-14 flex items-center justify-between gap-gutter-md">
            <div class="flex items-center gap-gutter-md min-w-0">
              ${isSolutionPreview ? `
                <a href="#case-results" onclick="event.preventDefault(); returnToCaseResults();" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack text-cyan-stack hover:opacity-90 text-label-sm font-label shrink-0">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span data-design-text-token="label-sm">Back to Results</span>
                </a>
              ` : isPartyMode ? `
                <a href="#party-lobby" onclick="event.preventDefault(); navigate('party-lobby');" class="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface text-label-sm shrink-0">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span data-design-text-token="label-sm">Party Room</span>
                </a>
              ` : `
                <a href="#case-overview" onclick="event.preventDefault(); openCaseOverview('${c.id}');" class="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface text-label-sm shrink-0">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span data-design-text-token="label-sm">Case Overview</span>
                </a>
              `}
              <div class="h-4 w-px bg-light-outline dark:bg-dark-outline shrink-0" aria-hidden="true"></div>
              <h1 data-design-text-token="title-md" class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">${c.title}</h1>
              <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-mono-sm text-emerald-heap shrink-0">${c.difficulty}</span>
              ${isSolutionPreview ? `
                <span class="px-gutter-sm py-gutter-xs rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-cyan-stack text-cyan-stack font-mono text-mono-sm shrink-0">Solution by ${escapeHtml(state.arenaSolutionPreview.author)}</span>
              ` : isPartyMode ? `
                <span class="px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-team-bravo text-team-bravo font-mono text-mono-sm shrink-0">${db.party.mode} Party Match · ${db.party.code}</span>
                <div id="party-match-countdown" role="timer" aria-live="off" aria-label="Match countdown timer" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border ${countdownTone} font-mono text-mono-sm tabular-nums shrink-0">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">timer</span>
                  <span class="hidden sm:inline opacity-80">Time Left:</span>
                  <strong id="party-match-countdown-value" class="font-semibold tracking-wider">${formatCountdownSeconds(remainingSec)}</strong>
                </div>
                <span class="hidden xl:inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-mono-sm shrink-0" title="Crime Scene interactive patch & AI helpers are disabled in Party Mode">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">gavel</span>
                  Competitive · Helpers Off
                </span>
              ` : `
                <span class="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm shrink-0">Solo Mode</span>
                ${c.crimeScene ? `
                  <span class="hidden xl:inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-sm border border-cyan-stack text-cyan-stack font-mono text-mono-sm shrink-0">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">search</span>
                    Crime Scene Active
                  </span>
                ` : ''}
              `}
            </div>

            <div class="flex items-center gap-gutter-sm">
              <button type="button" title="Reset split pane proportions" onclick="state.arenaLeftWidthPct=28; state.arenaCodeRowPct=58; showToast('Reset pane layout'); renderApp();" class="hidden lg:inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface text-label-sm">
                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">view_agenda</span>
                <span>Reset Layout</span>
              </button>
              <span data-design-text-token="label-sm" class="hidden sm:inline-flex items-center gap-gutter-xs text-label-sm text-emerald-heap">
                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">cloud_done</span>
                Draft Saved ✓
              </span>
              <span class="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border font-mono text-mono-sm ${getLangMeta(isPartyMode ? (db.party.language || 'javascript') : getCaseActiveLanguage(c)).color}">
                <span>${getLangMeta(isPartyMode ? (db.party.language || 'javascript') : getCaseActiveLanguage(c)).label}</span>
              </span>
              <button type="button" onclick="shareCurrentArenaTrace()" class="hidden md:inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-label-sm">
                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">share</span>
                <span data-design-text-token="label-sm">Share Trace</span>
              </button>
              <button type="button" onclick="handleArenaRun()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-label-sm font-label">
                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">play_arrow</span>
                <span data-design-text-token="label-sm">Run &amp; Visualize</span>
              </button>
              ${isSolutionPreview ? `
                <button type="button" onclick="returnToCaseResults()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-label">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">arrow_back</span>
                  <span data-design-text-token="label-sm">Back to Results</span>
                </button>
              ` : `
                <button type="button" onclick="handleArenaSubmit()" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-label">
                  <span data-design-text-token="label-sm">Submit Solution</span>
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
                      return `<button type="button" onclick="state.arenaSuiteFilter='${suite}'; renderApp();" class="px-gutter-sm py-gutter-xs rounded-full ${active ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'} font-mono text-mono-sm">${suite} (${cnt})</button>`;
                    }).join('')}
                  </div>

                  ${visibleTests.map(t => {
                    const res = testResultsMap[t.id] || { passed: false, actualDisplay: 'Not executed', elapsedMs: 0.05, leaks: 1, error: true };
                    const testPassed = res.passed;
                    const isTimeout = !testPassed && res.elapsedMs > t.timeLimitMs;
                    const isVizTarget = state.vizSelectedTestId === t.id;
                    const isExpanded = !!state.expandedTestIds[t.id];
                    const inType = inferDataTypeBadge(c, 'input', t.inputDisplay);
                    const outType = inferDataTypeBadge(c, 'output', res.actualDisplay);
                    const expType = inferDataTypeBadge(c, 'expected', t.expectedDisplay);

                    return `
                      <article class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border ${isVizTarget ? 'border-indigo-signal' : testPassed ? 'border-emerald-heap/60' : isTimeout ? 'border-amber-ai' : 'border-crimson-leak/70'} p-gutter-sm flex flex-col gap-gutter-xs font-mono text-mono-sm">
                        <div class="flex items-center justify-between gap-gutter-xs">
                          <div class="flex items-center gap-gutter-xs min-w-0">
                            <span class="font-title text-body-sm text-light-on-surface dark:text-dark-on-surface truncate" title="${t.name}">${t.name}</span>
                            ${testPassed ? `
                              <span class="inline-flex items-center gap-0.5 text-emerald-heap shrink-0 text-[11px]">
                                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">check_circle</span>
                                SUCCESS
                              </span>
                            ` : isTimeout ? `
                              <span class="inline-flex items-center gap-0.5 text-amber-ai shrink-0 text-[11px]">
                                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">schedule</span>
                                TIMEOUT
                              </span>
                            ` : `
                              <span class="inline-flex items-center gap-0.5 px-1 rounded-sm bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container shrink-0 text-[11px]">
                                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">error</span>
                                ERROR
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
                              <span>Time: ${res.elapsedMs.toFixed(2)}ms / ${t.timeLimitMs}ms</span>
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
                    <div class="flex items-center gap-gutter-xs">
                      <span class="text-light-on-surface dark:text-dark-on-surface font-semibold">solution.${getLangMeta(isPartyMode ? (db.party.language || 'javascript') : getCaseActiveLanguage(c)).ext}</span>
                      <button type="button" title="Undo (Ctrl+Z)" onclick="handleIdeUndo()" class="w-6 h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface">
                        <span class="material-symbols-outlined text-label-sm">undo</span>
                      </button>
                      <button type="button" title="Redo (Ctrl+Y)" onclick="handleIdeRedo()" class="w-6 h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface">
                        <span class="material-symbols-outlined text-label-sm">redo</span>
                      </button>
                      <button type="button" title="Code Completions (Ctrl+Space)" onclick="const ta=document.getElementById('arena-code-textarea'); if(ta) triggerIdeAutocomplete(ta);" class="px-gutter-xs h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack text-mono-sm inline-flex items-center gap-gutter-xs">
                        <span>Ctrl+Space</span>
                      </button>
                    </div>
                    <div class="flex items-center gap-gutter-sm">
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
                              ${db.session.user.inlineVars ? `<span class="text-mono-sm text-cyan-stack shrink-0">${topLocals}</span>` : ''}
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
                          aria-label="Solution Code Editor"
                          spellcheck="false"
                          onscroll="syncEditorGutterScroll(this, 'ide-line-gutter')"
                          onkeydown="handleIdeKeydown(event)"
                          onclick="updateIdeCursor(this)"
                          onkeyup="if(!['ArrowUp','ArrowDown','Enter','Escape','Tab'].includes(event.key)) updateIdeCursor(this)"
                          oninput="handleIdeInput(this, 'ide-line-gutter')"
                          style="font-size:${db.session.user.editorFontSize}px"
                          class="w-full h-full flex-1 p-gutter-md bg-transparent border-0 font-mono text-light-on-surface dark:text-dark-on-surface leading-relaxed resize-none focus:ring-0"
                        >${c.draftCode}</textarea>
                      </div>

                      <div class="flex flex-wrap items-center justify-between gap-gutter-xs text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                        <span>Tab: 2 spaces · Ctrl+Z/Y: Undo/Redo · Ctrl+Space or '.' : IntelliSense</span>
                        <span class="text-cyan-stack">UTF-8 · JS</span>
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
                    <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(state.arenaCompilerLabel || 'Real AST Stepper')}</span>
                    ${isPartyMode ? `
                      <span class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-[11px]">
                        <span class="material-symbols-outlined text-label-sm" aria-hidden="true">lock</span>
                        <span>AI Helper Disabled</span>
                      </span>
                    ` : `
                      <button type="button" onclick="openAiStepExplanationModal()" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-amber-ai text-amber-ai font-label text-label-sm hover:opacity-90">
                        <span class="material-symbols-outlined text-label-sm" aria-hidden="true">auto_awesome</span>
                        <span>Explain This Step</span>
                      </button>
                    `}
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
                      <span>${isPartyMode ? 'Crime Scene helper disabled in Party Mode · Patch via code editor' : c.crimeScene ? 'Click NULL to apply surgical pointer patch' : 'Live Heap Reachability & Pointer Topology'}</span>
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
              <span data-design-text-token="mono-sm" class="font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface">Step ${stepIdx + 1} / ${totalSteps}</span>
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
      const user = db.session.user;
      const xpAwarded = res ? res.xpAwarded : 0;

      const communitySolutions = [
        {
          id: 'sol_ref',
          author: c.creator || '@budi_dev',
          rank: 'Author Reference',
          approach: 'O(n) in-place pointer unlink · 0 leaks',
          runtime: '0.09ms',
          steps: 6,
          votes: 142,
          code: c.solutionCode
        },
        {
          id: 'sol_comm_1',
          author: '@kaito_sys',
          rank: 'Chief Detective',
          approach: 'Guard clause + clean null termination',
          runtime: '0.11ms',
          steps: 6,
          votes: 89,
          code: c.solutionCode
        }
      ];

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
                  <button type="button" onclick="openCaseInArena('${c.id}')" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Re-open Arena</button>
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
              <pre class="p-gutter-md rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-emerald-heap overflow-x-auto">${escapeHtml(res ? res.submittedCode : c.draftCode)}</pre>
            </section>

            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <h2 class="font-headline text-headline-md">Unlocked Community &amp; Reference Solutions</h2>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                ${communitySolutions.map(s => `
                  <article class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                    <div class="flex items-center justify-between font-mono text-xs">
                      <span class="text-cyan-stack font-semibold">${escapeHtml(s.author)} · ${escapeHtml(s.rank)}</span>
                      <span class="text-emerald-heap">${s.runtime} · ${s.steps} steps</span>
                    </div>
                    <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(s.approach)}</p>
                    <pre class="p-3 rounded bg-light-surface dark:bg-dark-surface font-mono text-[11px] overflow-x-auto">${escapeHtml(s.code)}</pre>
                    <div class="flex justify-end">
                      <button type="button" onclick="openCaseInArena('${c.id}', { mode: 'solo' }, { author: '${escapeHtml(s.author)}' });" class="px-gutter-sm py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack text-cyan-stack font-mono text-xs">Visualize Solution</button>
                    </div>
                  </article>
                `).join('')}
              </div>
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
    function renderPartyResults() {
      const c = getActiveCase();
      const res = state.lastPartyMatchResult || buildPartyMatchResult('WIN', c, state.arenaTestResults || runCaseTestSuite(c, c.draftCode), 0.14);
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
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${res.totalPlayers} Competitors · Ranked by Score &amp; Speed</span>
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
                    ${(res.leaderboard || []).map(row => `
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
                          <span class="px-2 py-0.5 rounded-sm text-[11px] ${row.status === 'SOLVED' ? 'bg-emerald-heap/15 text-emerald-heap border border-emerald-heap/40' : row.status === 'TIMED OUT' ? 'bg-crimson-leak/15 text-crimson-leak border border-crimson-leak/40' : 'bg-amber-ai/15 text-amber-ai border border-amber-ai/40'}">${escapeHtml(row.status)}</span>
                        </td>
                        <td class="px-gutter-md py-gutter-sm">${row.testsPassed}/${row.totalTests}</td>
                        <td class="px-gutter-md py-gutter-sm">${formatCountdownSeconds(row.solveTimeSec)}</td>
                        <td class="px-gutter-md py-gutter-sm text-cyan-stack">${row.score.toLocaleString()}</td>
                        <td class="px-gutter-md py-gutter-sm text-right ${row.eloDelta >= 0 ? 'text-emerald-heap' : 'text-crimson-leak'}">${row.eloDelta >= 0 ? '+' + row.eloDelta : row.eloDelta} ELO</td>
                      </tr>
                    `).join('')}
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
                <button type="button" onclick="openCaseInArena('${res.caseId}', { mode: 'solo' })" class="px-gutter-md py-gutter-sm rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack text-cyan-stack font-label text-label-sm">
                  Practice Case Solo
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
          <header class="sticky top-0 z-30 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container px-gutter-md h-14 flex items-center justify-between gap-gutter-md">
            <div class="flex items-center gap-gutter-md">
              <a href="#landing" onclick="event.preventDefault(); navigate('landing');" class="flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface">
                <span class="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">bug_report</span>
                </span>
                <span data-design-text-token="title-md" class="font-title text-title-md">CodeArena</span>
              </a>
              <div class="h-4 w-px bg-light-outline dark:bg-dark-outline" aria-hidden="true"></div>
              <div class="flex items-center gap-gutter-sm">
                <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-mono-sm text-cyan-stack">READ-ONLY TRACE</span>
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">by ${tr.author} · ${tr.language} · ${tr.when}</span>
              </div>
            </div>

            <div class="flex items-center gap-gutter-sm">
              <button type="button" onclick="copyTextToClipboard('https://codearena.app/trace/${tr.id}', 'Copied Permalink: codearena.app/trace/${tr.id} ✓')" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-label-sm">
                <span class="material-symbols-outlined text-label-sm" aria-hidden="true">link</span>
                <span>Copy Permalink</span>
              </button>
              <a href="#arena" onclick="event.preventDefault(); openCaseInArena('${tr.caseId}');" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-label">
                <span>Train This Case Solo</span>
              </a>
            </div>
          </header>

          <main class="flex-1 grid grid-cols-1 lg:grid-cols-12">
            <section aria-label="Shared Code Snapshot" class="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-lg flex flex-col justify-between gap-gutter-md">
              <div class="font-mono text-mono-md flex flex-col gap-gutter-xs">
                <div class="flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>${tr.fileName} (Locked Snapshot #${tr.id})</span>
                  <span>Active Step: ${stepIdx + 1} / ${totalSteps}</span>
                </div>
                ${lines.map((ln, idx) => {
                  const lineNum = idx + 1;
                  const isHighlight = lineNum === snap.line;
                  const topLocals = snap.callStack[0] ? Object.entries(snap.callStack[0].locals).map(([k, v]) => `${k}:${v}`).join(' ') : '';
                  if (isHighlight) {
                    return `
                      <div class="flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm bg-light-primary-container dark:bg-dark-primary-container border-l-2 border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container">
                        <div class="flex items-center gap-gutter-md"><span class="w-5 text-right tabular-nums">${lineNum}</span><span class="whitespace-pre">${escapeHtml(ln) || ' '}</span></div>
                        <span class="text-mono-sm text-cyan-stack shrink-0">${topLocals}</span>
                      </div>
                    `;
                  }
                  return `<div class="flex items-center gap-gutter-md px-gutter-sm py-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"><span class="w-5 text-right tabular-nums">${lineNum}</span><span class="whitespace-pre">${escapeHtml(ln) || ' '}</span></div>`;
                }).join('')}
              </div>

              <div class="rounded bg-light-surface-container dark:bg-dark-surface-container border border-amber-ai p-gutter-md flex flex-col gap-gutter-xs">
                <div class="flex items-center justify-between">
                  <span class="inline-flex items-center gap-gutter-xs text-amber-ai font-label text-label-sm">
                    <span class="material-symbols-outlined text-label-sm" aria-hidden="true">auto_awesome</span>
                    AI Step Explanation · Step ${stepIdx + 1}
                  </span>
                  <button type="button" onclick="navigate('landing')" class="text-label-sm text-cyan-stack hover:underline">Fork in Sandbox</button>
                </div>
                <p class="text-body-sm text-light-on-surface dark:text-dark-on-surface">${snap.aiInsight}</p>
              </div>
            </section>

            <section aria-label="Shared Memory State" class="lg:col-span-7 bg-light-surface dark:bg-dark-surface p-gutter-lg flex flex-col gap-gutter-md">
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
        const totalCases = myStudioCases.length;
        const pubCases = myStudioCases.filter(c => c.visibility === 'PUBLIC').length;
        const privCases = totalCases - pubCases;
        const totalTests = myStudioCases.reduce((acc, c) => acc + (c.tests ? c.tests.length : 0), 0);
        const totalLessons = myStudioLessons.length;
        const totalModules = myStudioLessons.reduce((acc, l) => acc + (l.modules ? l.modules.length : 0), 0);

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
                  ${myStudioCases.length === 0 ? `
                    <div class="px-gutter-lg py-gutter-xl text-center flex flex-col items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span class="font-mono text-mono-sm">You haven't created any cases yet.</span>
                      <button type="button" onclick="openStudioNewCaseForm()" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Create Your First Case</button>
                    </div>
                  ` : myStudioCases.slice(0, 5).map(c => `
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
                  ${myStudioLessons.length === 0 ? `
                    <div class="px-gutter-lg py-gutter-xl text-center flex flex-col items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span class="font-mono text-mono-sm">You haven't created any lessons yet.</span>
                      <button type="button" onclick="openStudioNewLessonForm()" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Create Your First Lesson</button>
                    </div>
                  ` : myStudioLessons.slice(0, 5).map(l => `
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
                  <button type="button" onclick="state.studioCaseVisFilter='${t.id}'; renderApp();" class="px-gutter-md py-gutter-xs rounded font-mono text-mono-sm transition-colors ${
                    state.studioCaseVisFilter === t.id
                      ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal/50'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }">${t.label}</button>
                `).join('')}
              </div>

              <div class="flex flex-wrap items-center gap-gutter-xs">
                <div class="relative flex-1 sm:flex-initial">
                  <span class="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant">search</span>
                  <input type="search" value="${escapeHtml(state.studioSearch)}" oninput="state.studioSearch=this.value; renderApp();" placeholder="Search title, slug, tag..." class="w-full sm:w-56 pl-8 pr-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm" />
                </div>
                <select onchange="state.studioCaseDiffFilter=this.value; renderApp();" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                  <option value="All" ${state.studioCaseDiffFilter==='All'?'selected':''}>Diff: All</option>
                  <option value="EASY" ${state.studioCaseDiffFilter==='EASY'?'selected':''}>EASY</option>
                  <option value="MEDIUM" ${state.studioCaseDiffFilter==='MEDIUM'?'selected':''}>MEDIUM</option>
                  <option value="HARD" ${state.studioCaseDiffFilter==='HARD'?'selected':''}>HARD</option>
                  <option value="BOSS" ${state.studioCaseDiffFilter==='BOSS'?'selected':''}>BOSS</option>
                </select>
                <select onchange="state.studioCaseSort=this.value; renderApp();" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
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
                            : `<div class="flex items-center gap-1"><button type="button" onclick="copyTextToClipboard('${escapeHtml(c.inviteCode)}', 'Copied invite code ${escapeHtml(c.inviteCode)} ✓')" title="Copy invite code" class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-ai/10 text-amber-ai border border-amber-ai/40 hover:opacity-80"><span>PRIVATE · ${escapeHtml(c.inviteCode)}</span><span class="material-symbols-outlined text-label-sm">content_copy</span></button><button type="button" onclick="setStudioSubPage('invites')" title="Manage Invites" class="px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-[11px] text-cyan-stack">Invites</button></div>`}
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
          </main>
        `;
      } else if (sub === 'case-form') {
        const d = state.studioCaseDraft;
        if (!d) {
          openStudioNewCaseForm();
          return '';
        }
        const isEdit = state.studioCaseFormMode === 'edit';
        const visibleTests = (d.tests || []).filter(t => state.studioCaseTestSuiteFilter === 'All' || t.suite === state.studioCaseTestSuiteFilter);

        bodyHtml = `
          <main class="flex-1 max-w-6xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <div class="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-md border-b border-light-outline dark:border-dark-outline">
              <div class="flex items-center gap-gutter-sm">
                <button type="button" onclick="setStudioSubPage('cases-list')" class="inline-flex items-center gap-1 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-cyan-stack">
                  <span class="material-symbols-outlined text-title-md">arrow_back</span>
                  <span>Cases / Problems</span>
                </button>
                <span class="text-light-outline dark:text-dark-outline">/</span>
                <span class="px-2 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container font-mono text-[11px] text-light-on-primary-container dark:text-dark-on-primary-container">${isEdit ? 'EDITING CASE' : 'NEW CASE'}</span>
              </div>
              <div class="flex items-center gap-gutter-xs">
                <button type="button" onclick="setStudioSubPage('cases-list')" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Cancel</button>
                <button type="button" onclick="state.studioModal={ type: 'case-detail', draft: true, tab: 'starter' }; renderModal();" class="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 text-cyan-stack font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm">visibility</span>
                  <span>Preview</span>
                </button>
                <button type="button" onclick="studioSaveCaseForm()" class="inline-flex items-center gap-1 px-gutter-lg py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                  <span class="material-symbols-outlined text-label-sm">save</span>
                  <span>Save Case</span>
                </button>
              </div>
            </div>

            ${state.studioCaseFormError ? `
              <div class="px-gutter-md py-gutter-sm rounded bg-light-error-container dark:bg-dark-error-container border border-crimson-leak text-light-on-error-container dark:text-dark-on-error-container font-mono text-mono-sm flex items-center gap-2">
                <span class="material-symbols-outlined text-title-md">error</span>
                <span>${escapeHtml(state.studioCaseFormError)}</span>
              </div>
            ` : ''}

            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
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

            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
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

            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden flex flex-col">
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
                      <textarea rows="8" spellcheck="false" oninput="if(!state.studioCaseDraft.starterCodeByLang) state.studioCaseDraft.starterCodeByLang={}; state.studioCaseDraft.starterCodeByLang['${curL}']=this.value; if('${curL}'===getCaseAvailableLanguages(state.studioCaseDraft)[0]) state.studioCaseDraft.starterCode=this.value; state.studioCaseVerified=false;" class="w-full rounded p-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline font-mono text-mono-sm leading-relaxed text-light-on-surface dark:text-dark-on-surface">${escapeHtml(curStarter)}</textarea>
                    ` : `
                      <textarea rows="8" spellcheck="false" oninput="if(!state.studioCaseDraft.solutionCodeByLang) state.studioCaseDraft.solutionCodeByLang={}; state.studioCaseDraft.solutionCodeByLang['${curL}']=this.value; if('${curL}'===getCaseAvailableLanguages(state.studioCaseDraft)[0]) state.studioCaseDraft.solutionCode=this.value; state.studioCaseVerified=false;" class="w-full rounded p-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-emerald-heap/40 font-mono text-mono-sm leading-relaxed text-emerald-heap">${escapeHtml(curSolution)}</textarea>
                    `}
                  </div>
                `;
              })()}
            </section>

            <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-mono-sm text-cyan-stack">04</span>
                  <h2 class="font-title text-title-md">Test Cases Suite (${(d.tests || []).length})</h2>
                </div>
                <div class="flex flex-wrap items-center gap-gutter-xs">
                  <div class="flex items-center gap-1">
                    ${['All', 'Basic', 'Complex', 'Random'].map(s => `
                      <button type="button" onclick="state.studioCaseTestSuiteFilter='${s}'; renderApp();" class="px-gutter-sm py-1 rounded font-mono text-mono-sm ${state.studioCaseTestSuiteFilter===s ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${s}</button>
                    `).join('')}
                  </div>
                  <button type="button" onclick="studioAddCaseTestRow()" class="inline-flex items-center gap-1 px-gutter-md py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                    <span class="material-symbols-outlined text-label-sm">add</span>
                    <span>Add Test Case</span>
                  </button>
                </div>
              </div>

              <div class="flex flex-col gap-gutter-sm">
                ${visibleTests.length === 0 ? `
                  <div class="p-gutter-lg text-center rounded border border-dashed border-light-outline dark:border-dark-outline text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No test cases in this suite filter. Click "+ Add Test Case" above.</div>
                ` : visibleTests.map(t => {
                  const realIdx = d.tests.findIndex(x => x.id === t.id);
                  const nodeArrStr = Array.isArray(t.inputValues) ? JSON.stringify(t.inputValues) : '';
                  return `
                    <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                      <div class="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-center">
                        <input type="text" value="${escapeHtml(t.name)}" oninput="state.studioCaseDraft.tests[${realIdx}].name=this.value;" placeholder="Case #1 · Basic Input" class="sm:col-span-5 rounded px-gutter-sm py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm font-medium" />
                        <select onchange="state.studioCaseDraft.tests[${realIdx}].suite=this.value;" class="sm:col-span-3 rounded px-gutter-sm py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                          <option value="Basic" ${t.suite==='Basic'?'selected':''}>Suite: Basic</option>
                          <option value="Complex" ${t.suite==='Complex'?'selected':''}>Suite: Complex</option>
                          <option value="Random" ${t.suite==='Random'?'selected':''}>Suite: Random</option>
                        </select>
                        <div class="sm:col-span-3 flex items-center gap-1.5">
                          <input type="number" min="5" value="${t.timeLimitMs}" oninput="state.studioCaseDraft.tests[${realIdx}].timeLimitMs=Number(this.value)||25;" class="w-full rounded px-gutter-sm py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm tabular-nums" />
                          <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">ms</span>
                        </div>
                        <div class="sm:col-span-1 flex justify-end">
                          <button type="button" onclick="studioRemoveCaseTestRow('${t.id}')" title="Delete Test Case" class="p-1 rounded bg-light-error-container/50 dark:bg-dark-error-container/50 text-crimson-leak hover:opacity-80">
                            <span class="material-symbols-outlined text-title-md">delete</span>
                          </button>
                        </div>
                      </div>

                      <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                        <label class="flex flex-col gap-0.5">
                          <span class="font-mono text-[10px] text-cyan-stack uppercase">Heap/List Node Array (Optional JSON)</span>
                          <input type="text" value="${escapeHtml(nodeArrStr)}" onchange="studioSyncTestInputValues(${realIdx}, this.value)" placeholder="[10, 20, 30]" class="rounded px-gutter-sm py-1 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                        </label>
                        <label class="flex flex-col gap-0.5">
                          <span class="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">Arena Input Display</span>
                          <input type="text" value="${escapeHtml(t.inputDisplay)}" oninput="state.studioCaseDraft.tests[${realIdx}].inputDisplay=this.value;" placeholder="head = { val: 10, next: null }" class="rounded px-gutter-sm py-1 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                        </label>
                        <label class="flex flex-col gap-0.5">
                          <span class="font-mono text-[10px] text-emerald-heap uppercase">Arena Expected Display</span>
                          <input type="text" value="${escapeHtml(t.expectedDisplay)}" oninput="state.studioCaseDraft.tests[${realIdx}].expectedDisplay=this.value;" placeholder="null (0 leaks)" class="rounded px-gutter-sm py-1 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-emerald-heap" />
                        </label>
                      </div>
                    </div>
                  `;
                }).join('')}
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
          <main class="flex-1 max-w-7xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <div class="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-md border-b border-light-outline dark:border-dark-outline">
              <div class="flex items-center gap-gutter-sm">
                <button type="button" onclick="setStudioSubPage('lessons-list')" class="inline-flex items-center gap-1 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-cyan-stack">
                  <span class="material-symbols-outlined text-title-md">arrow_back</span>
                  <span>Lessons &amp; Modules</span>
                </button>
                <span class="text-light-outline dark:text-dark-outline">/</span>
                <span class="px-2 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container font-mono text-[11px] text-light-on-primary-container dark:text-dark-on-primary-container">${isEdit ? 'EDITING LESSON' : 'NEW LESSON'}</span>
              </div>
              <div class="flex items-center gap-gutter-xs">
                <button type="button" onclick="setStudioSubPage('lessons-list')" class="px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">Cancel</button>
                <button type="button" onclick="state.studioModal={ type: 'lesson-detail', draft: true, moduleIdx: ${modIdx} }; renderModal();" class="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-cyan-stack/60 text-cyan-stack font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm">visibility</span>
                  <span>Preview Track</span>
                </button>
                <button type="button" onclick="studioSaveLessonForm()" class="inline-flex items-center gap-1 px-gutter-lg py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90">
                  <span class="material-symbols-outlined text-label-sm">save</span>
                  <span>Save Lesson</span>
                </button>
              </div>
            </div>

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
                  <div class="grid grid-cols-3 gap-gutter-xs">
                    ${['EASY', 'MEDIUM', 'HARD'].map(diff => `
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
                          <textarea rows="6" spellcheck="false" oninput="const m=state.studioLessonDraft.modules[${modIdx}]; if(!m.starterCodeByLang) m.starterCodeByLang={}; m.starterCodeByLang['${curL}']=this.value; if('${curL}'===getLessonAvailableLanguages(state.studioLessonDraft)[0]) m.starterCode=this.value;" class="w-full rounded p-gutter-sm bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-mono-sm leading-relaxed">${escapeHtml(curStart)}</textarea>
                        ` : `
                          <textarea rows="6" spellcheck="false" oninput="const m=state.studioLessonDraft.modules[${modIdx}]; if(!m.solutionCodeByLang) m.solutionCodeByLang={}; m.solutionCodeByLang['${curL}']=this.value; if('${curL}'===getLessonAvailableLanguages(state.studioLessonDraft)[0]) m.solutionCode=this.value;" class="w-full rounded p-gutter-sm bg-light-surface dark:bg-dark-surface border border-emerald-heap/40 font-mono text-mono-sm leading-relaxed text-emerald-heap">${escapeHtml(curSol)}</textarea>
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
        bodyHtml = `
          <main class="flex-1 max-w-4xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <button type="button" onclick="setStudioSubPage('cases-list')" class="font-mono text-mono-sm text-cyan-stack hover:underline">&lt;- Cases / Problems</button>
                <h1 class="font-headline text-headline-lg mt-1">Manage Private Case Invites</h1>
              </div>
              <button type="button" onclick="copyTextToClipboard('https://codearena.app/cases/join/CA-8X2K', 'Copied Invite Link: CA-8X2K ✓')" class="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Copy Invite Link (CA-8X2K)</button>
            </div>

            <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex gap-gutter-sm">
                <input type="text" value="${escapeHtml(state.inviteInput)}" oninput="state.inviteInput=this.value" placeholder="Invite by @handle or email..." class="flex-1 rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                <button type="button" onclick="sendUserInvite()" class="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Send Invite</button>
              </div>
              <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant font-mono text-mono-sm">
                ${db.invites.map((inv, idx) => `
                  <div class="py-gutter-sm flex items-center justify-between">
                    <div>
                      <span class="text-light-on-surface dark:text-dark-on-surface">${escapeHtml(inv.handle)}</span>
                      <span class="ml-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">· ${escapeHtml(inv.role)}</span>
                    </div>
                    <div class="flex items-center gap-gutter-sm">
                      <span class="${inv.status==='ACCEPTED' ? 'text-emerald-heap' : 'text-amber-ai'}">${inv.status}</span>
                      <button type="button" onclick="revokeUserInvite(${idx})" class="text-crimson-leak hover:underline">Revoke</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          </main>
        `;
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
      const code = (state.inviteGateCode || 'CA-8X2K').toUpperCase();
      const matchedCase = db.cases.find(c => c.inviteCode === code) || db.cases.find(c => c.id === 'case_lab4_private') || db.cases[0];
      return `
        <div class="min-h-[1024px] relative flex flex-col items-center justify-center px-page-margin py-section z-10">
          <div class="w-full max-w-lg rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-xl flex flex-col gap-gutter-lg">
            <div class="flex items-center justify-between">
              <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-mono-sm">PRIVATE CASE INVITE</span>
              <span onclick="copyTextToClipboard('${matchedCase.inviteCode}', 'Copied: ${matchedCase.inviteCode} ✓')" style="cursor:pointer;" class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Code: ${matchedCase.inviteCode}</span>
            </div>

            <div class="flex flex-col gap-gutter-xs">
              <h1 data-design-text-token="headline-lg" class="font-headline text-headline-lg text-balance">${matchedCase.title}</h1>
              <p data-design-text-token="body-md" class="text-body-md text-pretty text-light-on-surface-variant dark:text-dark-on-surface-variant">
                ${matchedCase.description}
              </p>
            </div>

            <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex items-center justify-between">
              <div class="flex items-center gap-gutter-sm">
                <span class="w-9 h-9 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-mono-sm inline-flex items-center justify-center">B</span>
                <div>
                  <div class="font-mono text-mono-sm">${matchedCase.creator}</div>
                  <div class="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Invited you to Train Solo</div>
                </div>
              </div>
              <span class="font-mono text-mono-sm text-emerald-heap tabular-nums">${matchedCase.solversCount} Solvers</span>
            </div>

            <div class="flex flex-col gap-gutter-sm">
              <a href="#arena" onclick="event.preventDefault(); showToast('Private Invite Accepted!'); openCaseInArena('${matchedCase.id}');" class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">
                <span>Accept &amp; Enter Arena</span>
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_forward</span>
              </a>
              <a href="#landing" onclick="event.preventDefault(); navigate('landing');" class="text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">
                Decline and return to Sandbox
              </a>
            </div>
          </div>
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
                        <span>by ${selectedCase.creator}</span>
                        <span>·</span>
                        <span>${selectedCase.tags.join(', ')}</span>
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
                <h2 data-design-text-token="title-md" class="font-title text-title-md">Recent Party Matches</h2>
                <div class="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-body-sm">
                  ${db.party.history.map(h => `
                    <div class="py-gutter-sm flex items-center justify-between">
                      <div>
                        <div class="font-mono text-mono-sm ${h.result==='WIN' ? 'text-emerald-heap' : 'text-crimson-leak'}">${h.result} · ${h.mode}</div>
                        <div class="text-light-on-surface-variant dark:text-dark-on-surface-variant">${h.when}</div>
                      </div>
                      <span class="font-mono text-mono-sm tabular-nums ${h.result==='WIN' ? 'text-emerald-heap' : 'text-crimson-leak'}">${h.delta}</span>
                    </div>
                  `).join('')}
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
                <button type="button" onclick="state.partyCopied=true; showToast('Copied invite link: ${db.party.code}'); renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-label-sm">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">content_copy</span>
                  <span>${state.partyCopied ? 'Copied ✓' : 'Copy Invite Link'}</span>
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
                  <span class="text-amber-ai">Competitive Mode (Helpers Off)</span>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col justify-between gap-gutter-xs">
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">Selected Case</span>
                  <div class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">${partyCase.title}</div>
                  <div class="flex flex-wrap items-center gap-1 pt-0.5">
                    <span class="font-mono text-[11px] text-cyan-stack">${partyCase.creator}</span>
                    <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">·</span>
                    <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${partyCase.tags.join(', ')}</span>
                  </div>
                </div>

                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col justify-between gap-gutter-xs">
                  <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">Case Difficulty &amp; XP</span>
                  <div class="flex items-center gap-gutter-sm">
                    <span class="px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border font-mono text-mono-sm font-semibold ${diffColor}">${partyCase.difficulty}</span>
                    <span class="font-mono text-title-md text-emerald-heap tabular-nums">+${partyCase.xp} XP</span>
                  </div>
                  <span class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">Pass Rate: ${partyCase.passRate}% · ${partyCase.tests.length} Test Suites</span>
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
      const solvedCases = db.cases.filter(c => c.status === 'SOLVED');
      const authoredCases = db.cases.filter(c => c.creator === user.handle);
      const totalAuthoredSolvers = authoredCases.reduce((sum, c) => sum + (Number(c.solversCount) || 0), 0);
      const avgAuthoredPass = authoredCases.length
        ? Math.round(authoredCases.reduce((sum, c) => sum + (Number(c.passRate) || 0), 0) / authoredCases.length)
        : 0;

      const totalParty = (Number(user.partyWins) || 0) + (Number(user.partyLosses) || 0);
      const winRate = totalParty > 0 ? Math.round(((Number(user.partyWins) || 0) / totalParty) * 100) : 0;
      const nextTierXp = Math.ceil((user.xp + 1) / 1000) * 1000;
      const xpPct = Math.min(100, Math.round(((user.xp % 1000) / 1000) * 100));

      const diffStats = ['EASY', 'MEDIUM', 'HARD', 'BOSS'].map(diff => {
        const allInDiff = db.cases.filter(c => c.difficulty === diff);
        const solvedInDiff = allInDiff.filter(c => c.status === 'SOLVED');
        const pct = allInDiff.length ? Math.round((solvedInDiff.length / allInDiff.length) * 100) : 0;
        const barColor = diff === 'EASY' ? 'bg-emerald-heap' : diff === 'MEDIUM' ? 'bg-amber-ai' : diff === 'HARD' ? 'bg-crimson-leak' : 'bg-purple-boss';
        const textColor = diff === 'EASY' ? 'text-emerald-heap' : diff === 'MEDIUM' ? 'text-amber-ai' : diff === 'HARD' ? 'text-crimson-leak' : 'text-purple-boss';
        return { diff, solved: solvedInDiff.length, total: allInDiff.length, pct, barColor, textColor };
      });

      const categories = ['Pointers', 'Recursion', 'Graphs', 'Closures', 'MemoryLeak'];
      const catStats = categories.map(cat => {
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
                <div class="font-mono text-headline-lg text-amber-ai tabular-nums">${solvedCases.length} / ${db.cases.length}</div>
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
                      <div class="text-title-md text-emerald-heap tabular-nums">${authoredCases.length}</div>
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
                <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden">
                  <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between">
                    <h2 class="font-headline text-headline-md">Recent Solved Cases</h2>
                    <button type="button" onclick="navigate('cases')" class="font-mono text-mono-sm text-cyan-stack hover:underline">Browse Cases</button>
                  </div>
                  <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    ${solvedCases.length === 0 ? `
                      <div class="p-gutter-lg text-center text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No cases solved yet. Jump into Train Solo to crack your first case!</div>
                    ` : solvedCases.map(c => `
                      <div class="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low">
                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            <span class="px-1.5 py-0.5 rounded border font-mono text-[10px] ${studioDiffBadgeClasses(c.difficulty)}">${c.difficulty}</span>
                            <span class="font-title text-body-md truncate">${escapeHtml(c.title)}</span>
                          </div>
                          <div class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">Solved ${escapeHtml(c.solvedAt || 'Recently')} · +${c.xp} XP · ${(c.tags || []).join(' · ')}</div>
                        </div>
                        <button type="button" onclick="openCaseOverview('${c.id}')" class="shrink-0 px-gutter-sm py-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-xs text-cyan-stack hover:border-cyan-stack">View</button>
                      </div>
                    `).join('')}
                  </div>
                </section>

                <section class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline overflow-hidden">
                  <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between">
                    <h2 class="font-headline text-headline-md">Recent Party Battles</h2>
                    <button type="button" onclick="navigate('party-hub')" class="font-mono text-mono-sm text-purple-boss hover:underline">Party Hub →</button>
                  </div>
                  <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    ${(db.party.history || []).map(h => `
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
      root.innerHTML = `
        <div class="fixed inset-0 z-40 bg-black/60 flex justify-end" onclick="if(event.target===this){ state.drawerOpen=false; renderDrawer(); }">
          <aside class="w-full max-w-sm h-full bg-light-surface-container dark:bg-dark-surface-container border-l border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md shadow-2xl">
            <div class="flex items-center justify-between border-b border-light-outline dark:border-dark-outline pb-3">
              <h2 class="font-title text-title-md">Notifications &amp; Invites</h2>
              <button type="button" onclick="state.drawerOpen=false; renderDrawer();" class="p-1 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high"><span class="material-symbols-outlined text-title-md">close</span></button>
            </div>
            <div class="flex-1 overflow-y-auto flex flex-col gap-3">
              ${(db.notifications || []).map((n, idx) => `
                <div class="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border ${n.border} flex flex-col gap-2">
                  <div class="flex items-center justify-between font-mono text-[11px]">
                    <span class="${n.color}">${escapeHtml(n.type)}</span>
                    <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(n.time)}</span>
                  </div>
                  <p class="text-body-sm">${escapeHtml(n.text)}</p>
                  <button type="button" onclick="db.notifications[${idx}].unread=false; saveDB(); ${n.targetCaseId ? `openCaseInArena('${n.targetCaseId}')` : `navigate('${n.targetPage}')`};" class="self-start px-3 py-1 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">${escapeHtml(n.actionLabel)}</button>
                </div>
              `).join('')}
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
                  <input type="search" value="${escapeHtml(state.lessonListSearchDraft)}" oninput="state.lessonListSearchDraft=this.value;" onkeydown="if(event.key==='Enter'){ event.preventDefault(); executeLessonListSearch(); }" placeholder="Search lessons..." class="pl-9 pr-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm" />
                </div>
                <button type="button" onclick="executeLessonListSearch()" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Search</button>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div class="flex items-center gap-gutter-xs">
                ${['All', 'EASY', 'MEDIUM', 'HARD'].map(diff => `
                  <button type="button" onclick="state.lessonListDiffFilter='${diff}'; renderApp();" class="px-gutter-md py-gutter-xs rounded font-mono text-mono-sm ${state.lessonListDiffFilter === diff ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal/50' : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${diff}</button>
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
    function renderCaseOverview() {
      const c = getActiveCase();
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

      const trace = (state.lessonTrace && state.lessonTrace.length > 0) ? state.lessonTrace : generateLessonTrace(mod);
      const stepIdx = Math.max(0, Math.min(trace.length - 1, state.lessonStep));
      const snap = trace[stepIdx];
      const isClean = evaluateLessonModuleCode(mod, mod.code);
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
              <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm font-mono text-mono-md">
                <div class="flex flex-wrap items-center justify-between gap-gutter-xs pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <div class="flex items-center gap-gutter-xs">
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
                    <button type="button" title="Code Completions (Ctrl+Space)" onclick="const ta=document.getElementById('lesson-code-textarea'); if(ta) triggerLessonIdeAutocomplete(ta);" class="px-gutter-xs h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack text-mono-sm inline-flex items-center gap-gutter-xs">
                      <span>Ctrl+Space</span>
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

                  <div class="lg:col-span-7 relative flex flex-col gap-gutter-xs">
                    <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span>${mod.fnSignature || 'lesson_demo.js'}</span>
                      <span id="lesson-ide-cursor-pos" class="text-cyan-stack tabular-nums">Ln ${state.lessonIdeCursor.line}, Col ${state.lessonIdeCursor.col}</span>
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
                        aria-label="Lesson code editor"
                        spellcheck="false"
                        onscroll="syncEditorGutterScroll(this, 'lesson-ide-line-gutter')"
                        onkeydown="handleLessonIdeKeydown(event)"
                        onclick="updateLessonIdeCursor(this)"
                        onkeyup="if(!['ArrowUp','ArrowDown','Enter','Escape','Tab'].includes(event.key)) updateLessonIdeCursor(this)"
                        oninput="handleLessonIdeInput(this, 'lesson-ide-line-gutter')"
                        style="font-size:${db.session.user.editorFontSize}px"
                        class="w-full h-full min-h-[220px] flex-1 p-gutter-md bg-transparent border-0 font-mono text-light-on-surface dark:text-dark-on-surface leading-relaxed resize-none focus:ring-0"
                      >${mod.code}</textarea>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-gutter-xs text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span>Tab: 2 spaces · Ctrl+Z/Y: Undo/Redo · Ctrl+Space or '.' : IntelliSense</span>
                      <span class="text-cyan-stack">UTF-8 · JS</span>
                    </div>
                  </div>
                </div>

                <!-- User-Friendly Node-Style Input Data Builder -->
                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-indigo-signal/50 p-gutter-sm flex flex-col gap-gutter-xs font-mono text-mono-sm">
                  <div class="flex items-center justify-between">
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

              <!-- Simulation Row 2: Call Stack & Heap Memory Graph Section -->
              <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
                <div class="lg:col-span-4 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col gap-gutter-sm">
                  <span class="font-mono text-mono-sm text-cyan-stack">CALL STACK (${snap.callStack.length} ${snap.callStack.length === 1 ? 'FRAME' : 'FRAMES'})</span>
                  ${window.CodeArenaVisualizer ? window.CodeArenaVisualizer.renderStackAndVars(snap) : ''}
                </div>

                <div class="lg:col-span-8 rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md flex flex-col justify-between gap-gutter-md">
                  <div class="flex items-center justify-between">
                    <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">HEAP &amp; POINTER GRAPH · STEP ${stepIdx + 1}/${trace.length}</span>
                    <span class="px-gutter-sm py-gutter-xs rounded-sm ${isClean ? 'bg-light-primary-container dark:bg-dark-primary-container text-emerald-heap border border-emerald-heap' : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-crimson-leak'} font-mono text-mono-sm inline-flex items-center gap-gutter-xs">
                      <span class="material-symbols-outlined text-label-sm" aria-hidden="true">${isClean ? 'check_circle' : 'warning'}</span>
                      <span>${isClean ? '0 LEAKS' : 'MEMORY LEAK'}</span>
                    </span>
                  </div>

                  <div class="flex flex-wrap items-center justify-center gap-gutter-sm py-gutter-md font-mono text-mono-sm">
                    ${snap.heap.length === 0 ? `
                      <div class="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Empty Heap (0 active nodes)
                      </div>
                    ` : snap.heap.map((node, nIdx) => {
                      const isLeakedNode = node.status === 'leaked';
                      const isFreedNode = node.status === 'freed';
                      const isActiveNode = node.status === 'active';
                      return `
                        ${nIdx > 0 ? (isLeakedNode
                          ? '<div class="w-6 border-t-2 border-dashed border-crimson-leak"></div>'
                          : '<span class="material-symbols-outlined text-emerald-heap">east</span>') : ''}
                        <div class="rounded ${
                          isLeakedNode
                            ? 'bg-light-error-container dark:bg-dark-error-container border border-crimson-leak text-light-on-error-container dark:text-dark-on-error-container'
                            : isFreedNode
                            ? 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline opacity-50'
                            : isActiveNode
                            ? 'bg-light-primary-container dark:bg-dark-primary-container border-2 border-indigo-signal'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-emerald-heap'
                        } px-gutter-sm py-gutter-xs">
                          <div class="${isLeakedNode ? '' : isActiveNode ? 'text-cyan-stack' : 'text-emerald-heap'}">${node.label}</div>
                          <div>val: ${node.val}</div>
                          <div class="text-[11px] opacity-80">next: ${node.next}</div>
                        </div>
                      `;
                    }).join('')}
                  </div>

                  <div class="flex items-center justify-between">
                    <span class="text-label-sm ${isClean ? 'text-emerald-heap' : 'text-crimson-leak'}">
                      ${isClean ? 'Verified: 0 leaks detected' : 'Bug active: pointer still unsevered'}
                    </span>
                    <button type="button" onclick="simulateLessonFix()" class="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-amber-ai text-amber-ai font-mono text-mono-sm hover:opacity-90">Simulate Fix</button>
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
        }
      }
      const d = state.draftNewCase;

      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          <header class="sticky top-0 z-30 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
            <div class="max-w-7xl mx-auto px-page-margin h-14 flex items-center justify-between gap-gutter-md">
              <div class="flex items-center gap-gutter-md">
                <a href="#studio" onclick="event.preventDefault(); navigate('studio');" class="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-sm">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_back</span>
                  <span data-design-text-token="label-sm">Creator Studio</span>
                </a>
                <div class="h-4 w-px bg-light-outline dark:bg-dark-outline" aria-hidden="true"></div>
                <h1 data-design-text-token="title-md" class="font-title text-title-md">${isEdit ? 'Edit Case' : 'Create New Case'}</h1>
                <span class="px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-mono-sm text-cyan-stack">${isEdit ? 'PUBLISHED' : 'DRAFT'}</span>
              </div>

              <div class="flex items-center gap-gutter-sm">
                <button type="button" onclick="state.createVerified=true; showToast('Verified Graph & Tests (14.2ms)'); renderApp();" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">play_arrow</span>
                  <span data-design-text-token="label-sm">Verify Graph &amp; Tests</span>
                </button>
                <button type="button" onclick="handlePublishCase(${isEdit})" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-sm" aria-hidden="true">publish</span>
                  <span data-design-text-token="label-sm">${isEdit ? 'Save Changes' : 'Publish Case'}</span>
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
                  <select aria-label="Language" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm">
                    <option>JavaScript</option><option>Python WASM</option>
                  </select>
                </div>
                ${state.createCodeTab === 'starter' ? `
                  <textarea rows="9" oninput="state.draftNewCase.starterCode=this.value" class="w-full p-gutter-md bg-light-surface dark:bg-dark-surface border-0 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface focus:ring-0">${d.starterCode}</textarea>
                ` : `
                  <textarea rows="9" oninput="state.draftNewCase.solutionCode=this.value" class="w-full p-gutter-md bg-light-surface dark:bg-dark-surface border-0 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface focus:ring-0">${d.solutionCode}</textarea>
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

                <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border ${state.createTestTab==='random' ? 'border-amber-ai' : 'border-light-outline dark:border-dark-outline'} p-gutter-sm grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                  <label class="flex flex-col gap-gutter-xs">
                    <span class="font-mono text-mono-sm ${state.createTestTab==='random' ? 'text-amber-ai' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${state.createTestTab==='random' ? 'System Cases Count' : 'Input Data'}</span>
                    <input type="text" value="${state.createTestTab==='basic' ? d.basicInput : state.createTestTab==='complex' ? d.complexInput : d.randomCount}" oninput="updateDraftTestField('input', this.value)" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                  </label>
                  <label class="flex flex-col gap-gutter-xs">
                    <span class="font-mono text-mono-sm ${state.createTestTab==='random' ? 'text-amber-ai' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${state.createTestTab==='random' ? 'Max Node Count' : 'Expected Output'}</span>
                    <input type="text" value="${state.createTestTab==='basic' ? d.basicExpected : state.createTestTab==='complex' ? d.complexExpected : d.randomNodes}" oninput="updateDraftTestField('expected', this.value)" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                  </label>
                  <label class="flex flex-col gap-gutter-xs">
                    <span class="font-mono text-mono-sm ${state.createTestTab==='random' ? 'text-amber-ai' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">${state.createTestTab==='random' ? 'Expected Runtime' : 'Time Limit (ms)'}</span>
                    <input type="text" value="${state.createTestTab==='basic' ? d.basicLimit : state.createTestTab==='complex' ? d.complexLimit : d.randomLimit}" oninput="updateDraftTestField('limit', this.value)" class="rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                  </label>
                </div>
              </div>
            </section>
          </main>
        </div>
      `;
    }

    function renderManageInvites() {
      return `
        <div class="min-h-[1024px] relative flex flex-col z-10">
          ${renderAuthHeader('studio')}
          <main class="flex-1 max-w-4xl w-full mx-auto px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
            <div class="flex items-center justify-between">
              <div>
                <a href="#studio" onclick="event.preventDefault(); navigate('studio');" class="font-mono text-mono-sm text-cyan-stack hover:underline">&lt;- Creator Studio</a>
                <h1 class="font-headline text-headline-lg mt-1">Manage Invites · Lab 4: Cyclic Pointer Trap</h1>
              </div>
              <button onclick="showToast('Copied Invite Link: https://codearena.app/cases/join/CA-8X2K ✓')" class="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Copy Invite Link (CA-8X2K)</button>
            </div>

            <div class="rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col gap-gutter-md">
              <div class="flex gap-gutter-sm">
                <input type="text" value="${state.inviteInput}" oninput="state.inviteInput=this.value" placeholder="Invite by @handle or email..." class="flex-1 rounded px-gutter-md py-gutter-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm" />
                <button onclick="sendUserInvite()" class="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Send Invite</button>
              </div>
              <div class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant font-mono text-mono-sm">
                ${db.invites.map((inv, idx) => `
                  <div class="py-gutter-sm flex items-center justify-between">
                    <div>
                      <span class="text-light-on-surface dark:text-dark-on-surface">${inv.handle}</span>
                      <span class="ml-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">· ${inv.role}</span>
                    </div>
                    <div class="flex items-center gap-gutter-sm">
                      <span class="${inv.status==='ACCEPTED' ? 'text-emerald-heap' : 'text-amber-ai'}">${inv.status}</span>
                      <button onclick="revokeUserInvite(${idx})" class="text-crimson-leak hover:underline">Revoke</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          </main>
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
      if (state.partyCaseModalOpen) {
        const searchQ = (state.partyCaseModalSearch || '').toLowerCase().trim();
        let caseList = db.cases.filter(c => {
          if (state.partyCaseModalDiff !== 'All' && c.difficulty !== state.partyCaseModalDiff.toUpperCase()) return false;
          if (searchQ) {
            const hay = `${c.title} ${c.creator} ${c.tags.join(' ')} ${c.difficulty}`.toLowerCase();
            if (!hay.includes(searchQ)) return false;
          }
          return true;
        });

        if (state.partyCaseModalSort === 'Most Popular') {
          caseList = [...caseList].sort((a, b) => b.solversCount - a.solversCount);
        } else if (state.partyCaseModalSort === 'Newest') {
          caseList = [...caseList].reverse();
        }

        const tempSelected = db.cases.find(c => c.id === state.partyCaseModalTempId);

        root.innerHTML = `
          <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){ closePartyCaseModal(); }">
            <div role="dialog" aria-modal="true" aria-label="Explore and Select Party Case" class="w-[94vw] max-w-4xl max-h-[88vh] rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-indigo-signal shadow-2xl flex flex-col overflow-hidden">
              <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-gutter-md shrink-0">
                <div class="flex items-center gap-gutter-sm">
                  <span class="material-symbols-outlined text-cyan-stack text-headline-md" aria-hidden="true">travel_explore</span>
                  <div>
                    <h2 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Explore &amp; Select Battle Case</h2>
                    <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Click a case item below to select it for your party match.</p>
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
                    value="${state.partyCaseModalSearch}"
                    oninput="state.partyCaseModalSearch=this.value; renderModal(); setTimeout(()=>{ const el=document.getElementById('party-case-modal-search'); if(el && document.activeElement!==el){ el.focus(); try{ el.setSelectionRange(el.value.length, el.value.length); }catch(e){} } }, 0);"
                    placeholder="Search title, tags, or @author..."
                    class="w-full rounded pl-10 pr-gutter-md py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm text-light-on-surface dark:text-dark-on-surface"
                  />
                </div>

                <div class="md:col-span-4 flex items-center gap-gutter-xs flex-wrap">
                  ${['All', 'Easy', 'Medium', 'Hard', 'Boss'].map(diff => `
                    <button
                      type="button"
                      onclick="state.partyCaseModalDiff='${diff}'; renderModal();"
                      class="px-gutter-sm py-1 rounded ${state.partyCaseModalDiff === diff ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-indigo-signal' : 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant'} font-label text-label-sm"
                    >
                      ${diff}
                    </button>
                  `).join('')}
                </div>

                <div class="md:col-span-3 flex items-center justify-end">
                  <select
                    aria-label="Sort cases"
                    onchange="state.partyCaseModalSort=this.value; renderModal();"
                    class="w-full rounded px-gutter-sm py-gutter-xs bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-body-sm"
                  >
                    <option value="Recommended" ${state.partyCaseModalSort === 'Recommended' ? 'selected' : ''}>Sort: Recommended</option>
                    <option value="Most Popular" ${state.partyCaseModalSort === 'Most Popular' ? 'selected' : ''}>Most Popular</option>
                    <option value="Newest" ${state.partyCaseModalSort === 'Newest' ? 'selected' : ''}>Newest</option>
                  </select>
                </div>
              </div>

              <div id="party-case-modal-list" class="p-gutter-lg overflow-y-auto flex-1 flex flex-col gap-gutter-sm">
                ${caseList.length === 0 ? `
                  <div class="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline p-gutter-xl text-center text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No cases match your search or difficulty filter.
                    <button type="button" onclick="state.partyCaseModalSearch=''; state.partyCaseModalDiff='All'; renderModal();" class="text-cyan-stack underline ml-1">Reset filters</button>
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
                        <div class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">${c.title}</div>
                        <div class="flex flex-wrap items-center gap-gutter-xs pt-0.5">
                          ${c.tags.map(tg => `
                            <span class="px-gutter-sm py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-cyan-stack">${tg}</span>
                          `).join('')}
                        </div>
                      </div>

                      <div class="flex sm:flex-col items-center sm:items-end justify-between gap-gutter-xs shrink-0">
                        <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${c.creator}</span>
                        <span class="inline-flex items-center gap-1 font-mono text-mono-sm ${isSelected ? 'text-emerald-heap font-semibold' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}">
                          <span class="material-symbols-outlined text-title-md" aria-hidden="true">${isSelected ? 'check_circle' : 'radio_button_unchecked'}</span>
                          <span>${isSelected ? 'Selected' : 'Click to select'}</span>
                        </span>
                      </div>
                    </button>
                  `;
                }).join('')}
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

      // 1. Sandbox AI Step Explanation Modal
      if (state.landingAiModalOpen) {
        const p = LANDING_PRESETS[state.landingPreset] || LANDING_PRESETS[0];
        const curIdx = Math.max(0, Math.min(p.steps.length - 1, state.landingStep));
        const stepData = p.steps[curIdx];

        root.innerHTML = `
          <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){state.landingAiModalOpen=false; renderModal();}">
            <div class="w-[90vw] max-w-3xl max-h-[85vh] rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-amber-ai shadow-2xl flex flex-col overflow-hidden">
              <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-gutter-sm shrink-0">
                <div class="flex items-center gap-gutter-sm">
                  <span class="material-symbols-outlined text-amber-ai">auto_awesome</span>
                  <h2 class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">AI Step Explanation · ${p.file} (Step ${curIdx + 1}/${p.steps.length})</h2>
                </div>
                <button type="button" onclick="state.landingAiModalOpen=false; renderModal();" aria-label="Close AI explanation modal" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high inline-flex items-center justify-center">
                  <span class="material-symbols-outlined text-title-md">close</span>
                </button>
              </div>
              <div class="p-gutter-lg overflow-y-auto flex-1">
                ${renderMarkdownContent(stepData.aiMarkdown)}
              </div>
              <div class="px-gutter-lg py-gutter-sm border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between shrink-0">
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Interactive Sandbox · Step ${curIdx + 1} / ${p.steps.length}</span>
                <button type="button" onclick="state.landingAiModalOpen=false; renderModal();" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Close</button>
              </div>
            </div>
          </div>
        `;
        return;
      }

      // 2. Arena "Explain This Step" AI Modal
      if (state.aiModalOpen) {
        const list = Array.isArray(db.aiStepExplanations) ? db.aiStepExplanations : [];
        const activeRecord = list.find(item => item.id === state.activeAiExplanationId) || list[0];

        root.innerHTML = `
          <div class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onclick="if(event.target===this){state.aiModalOpen=false; renderModal();}">
            <div class="w-[92vw] max-w-4xl max-h-[86vh] rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-amber-ai shadow-2xl flex flex-col overflow-hidden">
              <div class="px-gutter-lg py-gutter-md border-b border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
                <div class="flex items-center gap-gutter-sm">
                  <span class="material-symbols-outlined text-amber-ai">auto_awesome</span>
                  <h2 class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">AI Forensic Step Explanation</h2>
                  <span class="px-gutter-sm py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-emerald-heap font-mono text-[11px]">Saved in Session ✓</span>
                </div>

                <div class="flex items-center gap-gutter-sm">
                  ${list.length > 1 ? `
                    <select aria-label="Saved session AI explanations" onchange="state.activeAiExplanationId=this.value; renderModal();" class="rounded px-gutter-sm py-1 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-mono-sm max-w-[260px]">
                      ${list.map(item => `
                        <option value="${item.id}" ${activeRecord && activeRecord.id === item.id ? 'selected' : ''}>${item.caseTitle} · Step ${item.stepNumber} (${item.timestamp})</option>
                      `).join('')}
                    </select>
                  ` : ''}
                  <button type="button" onclick="state.aiModalOpen=false; renderModal();" aria-label="Close AI popup" class="w-8 h-8 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high inline-flex items-center justify-center">
                    <span class="material-symbols-outlined text-title-md">close</span>
                  </button>
                </div>
              </div>

              <div class="p-gutter-lg overflow-y-auto flex-1">
                ${activeRecord ? renderMarkdownContent(activeRecord.markdown) : '<p class="text-body-md">No explanation generated yet.</p>'}
              </div>

              <div class="px-gutter-lg py-gutter-sm border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between shrink-0">
                <span class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Stored in session history (${list.length} saved)</span>
                <button type="button" onclick="state.aiModalOpen=false; renderModal();" class="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm">Done</button>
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
                <div class="flex items-center gap-gutter-sm font-mono text-mono-sm">
                  <span class="material-symbols-outlined text-cyan-stack">code</span>
                  <span class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">solution.js</span>
                  <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">· ${c.title}</span>
                  <button type="button" title="Undo (Ctrl+Z)" onclick="handleIdeUndo()" class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface">
                    <span class="material-symbols-outlined text-label-sm">undo</span>
                  </button>
                  <button type="button" title="Redo (Ctrl+Y)" onclick="handleIdeRedo()" class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface">
                    <span class="material-symbols-outlined text-label-sm">redo</span>
                  </button>
                  <button type="button" title="IntelliSense (Ctrl+Space)" onclick="const ta=document.getElementById('arena-modal-code-textarea'); if(ta) triggerIdeAutocomplete(ta);" class="px-gutter-sm h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack text-mono-sm inline-flex items-center gap-gutter-xs">
                    <span>Ctrl+Space</span>
                  </button>
                </div>

                <div class="flex items-center gap-gutter-sm">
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
                  aria-label="Expanded Solution Code Editor"
                  spellcheck="false"
                  onscroll="syncEditorGutterScroll(this, 'ide-modal-line-gutter')"
                  onkeydown="handleIdeKeydown(event)"
                  onclick="updateIdeCursor(this)"
                  onkeyup="if(!['ArrowUp','ArrowDown','Enter','Escape','Tab'].includes(event.key)) updateIdeCursor(this)"
                  oninput="handleIdeInput(this, 'ide-modal-line-gutter')"
                  style="font-size:${Math.max(14, db.session.user.editorFontSize)}px"
                  class="w-full h-full flex-1 p-gutter-md bg-transparent border-0 font-mono text-light-on-surface dark:text-dark-on-surface leading-relaxed resize-none focus:ring-0"
                >${c.draftCode}</textarea>
              </div>

              <div class="px-gutter-lg py-1.5 border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span>${c.fnSignature || 'solution.js'} · Type '.' or press Ctrl+Space for member &amp; symbol completions</span>
                <div class="flex items-center gap-gutter-md">
                  <span id="ide-modal-cursor-pos" class="text-cyan-stack tabular-nums">Ln ${state.ideCursor.line}, Col ${state.ideCursor.col}</span>
                  <span>Spaces: 2 · UTF-8</span>
                </div>
              </div>
            </div>
          </div>
        `;
        setTimeout(() => {
          const ta = document.getElementById('arena-modal-code-textarea');
          if (ta && document.activeElement !== ta) ta.focus();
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
                <div class="flex items-center gap-gutter-sm font-mono text-mono-sm">
                  <span class="material-symbols-outlined text-cyan-stack">code</span>
                  <span class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">lesson_demo.js</span>
                  <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">· ${mod.title}</span>
                  <button type="button" title="Undo (Ctrl+Z)" onclick="handleLessonIdeUndo()" class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface">
                    <span class="material-symbols-outlined text-label-sm">undo</span>
                  </button>
                  <button type="button" title="Redo (Ctrl+Y)" onclick="handleLessonIdeRedo()" class="w-7 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center hover:text-light-on-surface dark:hover:text-dark-on-surface">
                    <span class="material-symbols-outlined text-label-sm">redo</span>
                  </button>
                  <button type="button" title="IntelliSense (Ctrl+Space)" onclick="const ta=document.getElementById('lesson-modal-code-textarea'); if(ta) triggerLessonIdeAutocomplete(ta);" class="px-gutter-sm h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline text-cyan-stack text-mono-sm inline-flex items-center gap-gutter-xs">
                    <span>Ctrl+Space</span>
                  </button>
                </div>

                <div class="flex items-center gap-gutter-sm">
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
                  aria-label="Expanded Lesson Code Editor"
                  spellcheck="false"
                  onscroll="syncEditorGutterScroll(this, 'lesson-ide-modal-line-gutter')"
                  onkeydown="handleLessonIdeKeydown(event)"
                  onclick="updateLessonIdeCursor(this)"
                  onkeyup="if(!['ArrowUp','ArrowDown','Enter','Escape','Tab'].includes(event.key)) updateLessonIdeCursor(this)"
                  oninput="handleLessonIdeInput(this, 'lesson-ide-modal-line-gutter')"
                  style="font-size:${Math.max(14, db.session.user.editorFontSize)}px"
                  class="w-full h-full flex-1 p-gutter-md bg-transparent border-0 font-mono text-light-on-surface dark:text-dark-on-surface leading-relaxed resize-none focus:ring-0"
                >${mod.code}</textarea>
              </div>

              <div class="px-gutter-lg py-1.5 border-t border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                <span>${mod.fnSignature || 'lesson_demo.js'} · Type '.' or press Ctrl+Space for member &amp; symbol completions</span>
                <div class="flex items-center gap-gutter-md">
                  <span id="lesson-ide-modal-cursor-pos" class="text-cyan-stack tabular-nums">Ln ${state.lessonIdeCursor.line}, Col ${state.lessonIdeCursor.col}</span>
                  <span>Spaces: 2 · UTF-8</span>
                </div>
              </div>
            </div>
          </div>
        `;
        setTimeout(() => {
          const ta = document.getElementById('lesson-modal-code-textarea');
          if (ta && document.activeElement !== ta) ta.focus();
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
        case 'studio': root.innerHTML = renderStudio(); break;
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
    }

    window.onload = function () {
      renderApp();
      renderDrawer();
    };
  