// ============================================================================
// CodeArena Production-Grade Visual Memory Inspector
// Renders real runtime Call Stack frames, typed local variables (with mutation
// diffs), stdout/error diagnostics, and an interactive SVG Heap & Pointer Graph
// driven strictly by Web Worker TraceStep[] snapshots.
// ============================================================================
(function (global) {
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderStackAndVars(snap) {
    const frames = (snap && Array.isArray(snap.callStack)) ? snap.callStack : [];
    const stdout = (snap && Array.isArray(snap.stdout)) ? snap.stdout : [];
    const err = snap && snap.error ? snap.error : null;

    const framesHtml = frames.length === 0
      ? '<div class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Call Stack Empty</div>'
      : frames.map((frame, fIdx) => {
          const isTop = fIdx === 0;
          const typed = frame.typedLocals || null;
          const entries = typed
            ? Object.entries(typed)
            : Object.entries(frame.locals || {}).map(([k, v]) => [k, { value: String(v), type: 'any', mutated: frame.mutated === k }]);

          return `
            <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border ${isTop ? 'border-cyan-stack' : 'border-light-outline dark:border-dark-outline'} p-gutter-sm flex flex-col gap-1.5">
              <div class="flex items-center justify-between gap-2 font-mono text-mono-sm">
                <span class="${isTop ? 'text-cyan-stack font-semibold' : 'text-light-on-surface dark:text-dark-on-surface'}">${esc(frame.fnName)}</span>
                <span class="px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  ${isTop ? 'ACTIVE · ' : ''}Ln ${frame.line || 1}
                </span>
              </div>
              ${entries.length === 0
                ? '<div class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">No local variables</div>'
                : `<div class="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 font-mono text-[11px]">
                    ${entries.map(([k, info]) => {
                      const isMut = Boolean(info.mutated || frame.mutated === k);
                      const refBadge = info.refId
                        ? `<span class="px-1.5 py-0.5 rounded-sm bg-emerald-heap/15 border border-emerald-heap/40 text-emerald-heap">${esc(info.refId)}</span>`
                        : `<span class="${isMut ? 'text-amber-ai font-semibold' : 'text-light-on-surface dark:text-dark-on-surface'}">${esc(info.value)}</span>`;
                      return `
                        <div class="py-1 flex items-center justify-between gap-2 ${isMut ? 'bg-amber-ai/10 px-1 rounded-sm' : ''}">
                          <div class="flex items-center gap-1.5 min-w-0">
                            <span class="${isMut ? 'text-amber-ai font-semibold' : 'text-cyan-stack'} truncate">${esc(k)}</span>
                            <span class="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${esc(info.type || '')}</span>
                          </div>
                          <div class="flex items-center gap-1 shrink-0">
                            ${refBadge}
                            ${isMut ? '<span class="text-[9px] px-1 rounded bg-amber-ai/20 text-amber-ai uppercase">Δ</span>' : ''}
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>`
              }
            </div>
          `;
        }).join('');

    const errorHtml = err
      ? `
        <div class="mt-2 rounded bg-light-error-container dark:bg-dark-error-container border border-crimson-leak p-gutter-sm font-mono text-mono-sm text-light-on-error-container dark:text-dark-on-error-container flex items-start gap-2">
          <span class="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">error</span>
          <div class="min-w-0">
            <div class="font-semibold">${esc(err.name || 'RuntimeError')}</div>
            <div class="text-xs break-words">${esc(err.message)}</div>
          </div>
        </div>
      `
      : '';

    const stdoutHtml = stdout.length > 0
      ? `
        <div class="mt-2 rounded bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline p-gutter-sm font-mono text-[11px]">
          <div class="text-cyan-stack uppercase text-[10px] mb-1">STDOUT (${stdout.length})</div>
          <pre class="text-emerald-heap whitespace-pre-wrap break-words max-h-24 overflow-y-auto">${esc(stdout.join('\n'))}</pre>
        </div>
      `
      : '';

    return `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
        ${framesHtml}
      </div>
      ${errorHtml}
      ${stdoutHtml}
    `;
  }

  function renderHeapSvg(snap, options = {}) {
    const nodes = (snap && Array.isArray(snap.heap)) ? snap.heap : [];
    const edges = (snap && Array.isArray(snap.edges)) ? snap.edges : [];
    const zoom = Number(options.zoom) || 100;
    const isPartyMode = Boolean(options.isPartyMode);
    const fixed = Boolean(options.fixed);
    const allowPatch = Boolean(options.allowPatch) && !isPartyMode;

    if (nodes.length === 0) {
      return `
        <div class="flex flex-col items-center justify-center py-gutter-lg gap-2 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span class="material-symbols-outlined text-headline-md opacity-60">memory</span>
          <span>Heap Empty (0 live allocations)</span>
        </div>
      `;
    }

    // Collect active stack pointer labels pointing to each heap address
    const ptrLabelsByAddr = new Map();
    const topFrame = snap.callStack && snap.callStack[0];
    if (topFrame) {
      const typed = topFrame.typedLocals || {};
      for (const [varName, info] of Object.entries(typed)) {
        if (info && info.refId) {
          const arr = ptrLabelsByAddr.get(info.refId) || [];
          arr.push(varName);
          ptrLabelsByAddr.set(info.refId, arr);
        }
      }
      if (Object.keys(typed).length === 0 && topFrame.locals) {
        for (const [varName, val] of Object.entries(topFrame.locals)) {
          if (typeof val === 'string' && val.startsWith('0x')) {
            const arr = ptrLabelsByAddr.get(val) || [];
            arr.push(varName);
            ptrLabelsByAddr.set(val, arr);
          }
        }
      }
    }

    // Compute clean grid layout for SVG nodes
    const NODE_W = 166;
    const NODE_H = 88;
    const GAP_X = 64;
    const GAP_Y = 72;
    const PAD_X = 28;
    const PAD_Y = 38;
    const COLS = Math.min(4, Math.max(1, nodes.length));

    const posMap = new Map();
    nodes.forEach((n, idx) => {
      const col = idx % COLS;
      const row = Math.floor(idx / COLS);
      const x = PAD_X + col * (NODE_W + GAP_X);
      const y = PAD_Y + row * (NODE_H + GAP_Y);
      posMap.set(n.id, { x, y, node: n, idx });
    });

    const totalRows = Math.ceil(nodes.length / COLS);
    const svgW = PAD_X * 2 + COLS * NODE_W + (COLS - 1) * GAP_X + (allowPatch ? 110 : 16);
    const svgH = PAD_Y * 2 + totalRows * NODE_H + (totalRows - 1) * GAP_Y + 18;

    // Build SVG edges
    const edgesSvg = edges.map((e) => {
      const from = posMap.get(e.fromId);
      const to = posMap.get(e.toId);
      if (!from || !to) return '';

      const isCycle = e.kind === 'cycle';
      const isLeak = e.kind === 'leaked';
      const stroke = isCycle || isLeak ? '#FF6B4A' : '#00FF1A';
      const marker = isCycle || isLeak ? 'url(#ca-arrow-leak)' : 'url(#ca-arrow-ok)';
      const dash = isCycle || isLeak ? 'stroke-dasharray="6 4"' : '';

      let pathD = '';
      let labelX = 0;
      let labelY = 0;

      if (from.idx === to.idx) {
        // Self-loop arc
        const sx = from.x + NODE_W - 18;
        const sy = from.y;
        pathD = `M ${sx} ${sy} C ${sx + 34} ${sy - 38}, ${from.x + 18} ${sy - 38}, ${from.x + 24} ${sy - 2}`;
        labelX = from.x + NODE_W / 2;
        labelY = sy - 30;
      } else if (to.x > from.x && Math.abs(to.y - from.y) < 10) {
        // Straight right arrow
        const x1 = from.x + NODE_W;
        const y1 = from.y + NODE_H / 2;
        const x2 = to.x - 4;
        const y2 = to.y + NODE_H / 2;
        pathD = `M ${x1} ${y1} L ${x2} ${y2}`;
        labelX = (x1 + x2) / 2;
        labelY = y1 - 8;
      } else if (to.x < from.x && Math.abs(to.y - from.y) < 10) {
        // Back-edge curve underneath
        const x1 = from.x + NODE_W / 2;
        const y1 = from.y + NODE_H;
        const x2 = to.x + NODE_W / 2;
        const y2 = to.y + NODE_H + 4;
        const ctrlY = Math.max(y1, y2) + 42;
        pathD = `M ${x1} ${y1} C ${x1} ${ctrlY}, ${x2} ${ctrlY}, ${x2} ${y2}`;
        labelX = (x1 + x2) / 2;
        labelY = ctrlY - 4;
      } else {
        // Cross-row curved connector
        const x1 = from.x + NODE_W / 2;
        const y1 = from.y + NODE_H;
        const x2 = to.x + NODE_W / 2;
        const y2 = to.y - 4;
        const midY = (y1 + y2) / 2;
        pathD = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
        labelX = (x1 + x2) / 2 + 8;
        labelY = midY - 4;
      }

      return `
        <g>
          <path d="${pathD}" fill="none" stroke="${stroke}" stroke-width="2" ${dash} marker-end="${marker}" />
          <text x="${labelX}" y="${labelY}" text-anchor="middle" fill="${stroke}" font-family="JetBrains Mono, monospace" font-size="10">${esc(e.field)}</text>
        </g>
      `;
    }).join('');

    // Build SVG nodes
    const nodesSvg = nodes.map((n) => {
      const p = posMap.get(n.id);
      const isLeaked = n.status === 'leaked' || n.isLeaked;
      const isFreed = n.status === 'freed' || n.isFreed;
      const isActive = n.status === 'active';

      const stroke = isLeaked ? '#FF6B4A' : isFreed ? '#64748B' : isActive ? '#22E58A' : '#00FF1A';
      const fill = isLeaked ? 'rgba(74, 29, 8, 0.85)' : isFreed ? 'rgba(15, 23, 42, 0.5)' : isActive ? 'rgba(0, 59, 6, 0.85)' : 'rgba(11, 18, 12, 0.95)';
      const headerColor = isLeaked ? '#FFD8C2' : isFreed ? '#94A3B8' : isActive ? '#22E58A' : '#00FF1A';
      const dash = isFreed ? 'stroke-dasharray="5 3"' : '';
      const ptrs = ptrLabelsByAddr.get(n.id) || [];

      // Display up to 3 fields inside the node box
      const fieldEntries = n.fields
        ? Object.entries(n.fields).slice(0, 3)
        : [
            ['val', { value: n.val }],
            ['next', { value: n.next }],
          ];

      return `
        <g transform="translate(${p.x}, ${p.y})">
          ${ptrs.length > 0 ? `
            <rect x="0" y="-22" width="${Math.min(NODE_W, 18 + ptrs.join(', ').length * 7)}" height="18" rx="4" fill="#003B06" stroke="#22E58A" stroke-width="1" />
            <text x="6" y="-10" fill="#22E58A" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">↓ ${esc(ptrs.join(', '))}</text>
          ` : ''}
          <rect width="${NODE_W}" height="${NODE_H}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${isActive || isLeaked ? 2 : 1.25}" ${dash} />
          <line x1="0" y1="24" x2="${NODE_W}" y2="24" stroke="${stroke}" stroke-opacity="0.35" />
          <text x="10" y="16" fill="${headerColor}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">${esc(n.id)} · ${esc(n.kind || 'Node')}</text>
          ${isLeaked ? `<text x="${NODE_W - 8}" y="16" text-anchor="end" fill="#FF6B4A" font-family="JetBrains Mono, monospace" font-size="9" font-weight="700">LEAK</text>` : ''}
          ${isFreed ? `<text x="${NODE_W - 8}" y="16" text-anchor="end" fill="#94A3B8" font-family="JetBrains Mono, monospace" font-size="9">FREED</text>` : ''}
          ${fieldEntries.map(([fk, fv], fi) => {
            const displayVal = fv && fv.refId ? fv.refId : (fv && fv.value !== undefined ? fv.value : String(fv));
            return `<text x="10" y="${41 + fi * 16}" fill="#E8F5E9" font-family="JetBrains Mono, monospace" font-size="11">${esc(fk)}: <tspan fill="${fv && fv.refId ? '#22E58A' : '#E68236'}">${esc(String(displayVal).slice(0, 18))}</tspan></text>`;
          }).join('')}
        </g>
      `;
    }).join('');

    const nullTargetSvg = allowPatch
      ? `
        <g transform="translate(${svgW - 96}, ${PAD_Y + 22})" onclick="handleArenaCanvasPatch()" style="cursor:pointer;">
          <rect width="78" height="40" rx="20" fill="rgba(230, 130, 54, 0.12)" stroke="${fixed ? '#00FF1A' : '#E68236'}" stroke-width="2" stroke-dasharray="${fixed ? '' : '5 3'}" />
          <text x="39" y="24" text-anchor="middle" fill="${fixed ? '#00FF1A' : '#E68236'}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">${fixed ? 'NULL ✓' : 'NULL'}</text>
        </g>
      `
      : '';

    return `
      <div class="w-full overflow-x-auto py-2">
        <div style="transform: scale(${zoom / 100}); transform-origin: top left; width: ${svgW}px;">
          <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" class="block mx-auto">
            <defs>
              <marker id="ca-arrow-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#00FF1A" />
              </marker>
              <marker id="ca-arrow-leak" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#FF6B4A" />
              </marker>
            </defs>
            ${edgesSvg}
            ${nodesSvg}
            ${nullTargetSvg}
          </svg>
        </div>
      </div>
    `;
  }

  // Surgical Crime Scene pointer patcher (modifies user's actual code instead of blind solution paste)
  function applySurgicalNullPatch(caseObj, codeStr, language) {
    const lang = language || 'javascript';
    const src = String(codeStr || '');
    const id = (caseObj && caseObj.id) || '';

    const nullLiteral = lang === 'python' ? 'None' : lang === 'cpp' ? 'nullptr' : 'null';
    const arrow = lang === 'cpp' ? '->' : '.';
    const semi = lang === 'python' ? '' : ';';

    if (id.includes('tree_dfs')) {
      if (/if\s*\(\s*!root\s*\)|if\s+root\s+is\s+None/.test(src)) return { patched: false, code: src, note: 'Null base case already present.' };
      const guard = lang === 'python'
        ? '    if root is None:\n        return 0\n'
        : `  if (!root) return 0${semi}\n`;
      const patched = src.replace(/(\{\s*\n|:\s*\n)/, `$1${guard}`);
      return { patched: patched !== src, code: patched, note: 'Inserted surgical null base-case guard.' };
    }

    if (id.includes('cyclic_trap') || id.includes('lab4_private')) {
      if (src.includes(`fast${arrow}next = ${nullLiteral}`)) return { patched: false, code: src, note: 'Cycle unlink already present.' };
      const patched = src.replace(/break;?/m, `fast${arrow}next = ${nullLiteral}${semi} break${semi}`);
      return { patched: patched !== src, code: patched, note: `Inserted surgical \`fast${arrow}next = ${nullLiteral}\` before break.` };
    }

    if (id.includes('stack_unwind')) {
      if (src.includes(`top${arrow}next = ${nullLiteral}`)) return { patched: false, code: src, note: 'Popped frame already unlinked.' };
      const patched = src.replace(/(return\s+next[A-Za-z_]*)/, `top${arrow}next = ${nullLiteral}${semi}\n  $1`);
      return { patched: patched !== src, code: patched, note: `Inserted surgical \`top${arrow}next = ${nullLiteral}\` before return.` };
    }

    if (id.includes('closure_cache')) {
      const patchLine = lang === 'python'
        ? '        buf["owner"] = None\n        session["cache"] = None\n        '
        : lang === 'cpp'
        ? 'buffer->owner.reset(); session->cache.reset(); '
        : 'buffer.owner = null; session.cache = null; ';
      const patched = src.replace(/(return\s+)/, `${patchLine}$1`);
      return { patched: patched !== src, code: patched, note: 'Inserted surgical strong-reference release.' };
    }

    // Default: linked list tail unlink before `return head`
    if (src.includes(`curr${arrow}next = ${nullLiteral}`)) {
      return { patched: false, code: src, note: 'Tail pointer is already unlinked.' };
    }
    const patchStmt = lang === 'cpp'
      ? `delete curr->next;\n  curr->next = nullptr;\n  `
      : lang === 'python'
      ? `curr.next = None\n    `
      : `curr.next = null;\n  `;
    const patched = src.replace(/(\breturn\s+head\b)/, `${patchStmt}$1`);
    return {
      patched: patched !== src,
      code: patched,
      note: `Inserted surgical \`curr${arrow}next = ${nullLiteral}\` before returning head.`,
    };
  }


  const INDEX_POINTER_NAMES = new Set([
    'i', 'j', 'k', 'l', 'r', 'left', 'right', 'mid', 'low', 'high',
    'start', 'end', 'idx', 'index', 'p', 'q', 'slow', 'fast', 'pos', 'ptr', 'winStart', 'winEnd'
  ]);

  function renderVariableDebugger(snap) {
    const vars = (snap && Array.isArray(snap.variables)) ? snap.variables : [];
    if (vars.length === 0) {
      return `
        <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          No active local variables at Step ${(snap && typeof snap.stepIndex === 'number') ? snap.stepIndex + 1 : 1}. Click <strong>Run &amp; Visualize</strong> to inspect live runtime state.
        </div>
      `;
    }

    // Collect active integer index pointers (e.g. i=2, left=0, mid=3, right=5) to pin above 1D array cells
    const activeIndexPointers = [];
    for (const v of vars) {
      if (
        v.kind === 'primitive' &&
        typeof v.rawValue === 'number' &&
        Number.isInteger(v.rawValue) &&
        v.rawValue >= 0 &&
        INDEX_POINTER_NAMES.has(v.name)
      ) {
        activeIndexPointers.push({ name: v.name, idx: v.rawValue, mutated: Boolean(v.mutated) });
      }
    }

    const primitives = vars.filter((v) => v.kind === 'primitive');
    const collections = vars.filter((v) => v.kind !== 'primitive');

    const primitivesHtml = primitives.length > 0
      ? `
        <div class="flex flex-wrap gap-2">
          ${primitives.map((v) => `
            <div class="rounded px-2.5 py-1.5 border font-mono text-mono-sm flex items-center gap-2 ${
              v.mutated
                ? 'bg-amber-ai/15 border-amber-ai text-light-on-surface dark:text-dark-on-surface'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface'
            }">
              <span class="text-cyan-stack font-semibold">${esc(v.name)}</span>
              <span class="px-1 py-0.2 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${esc(v.type)}</span>
              ${v.mutated && v.prevValue !== null
                ? `<span class="text-light-on-surface-variant dark:text-dark-on-surface-variant line-through text-[11px]">${esc(v.prevValue)}</span><span class="text-amber-ai">→</span><span class="text-amber-ai font-semibold">${esc(v.value)}</span>`
                : `<span class="text-emerald-heap font-semibold">${esc(v.value)}</span>`
              }
              ${v.mutated ? '<span class="px-1 rounded bg-amber-ai/25 text-amber-ai text-[9px] font-bold">Δ</span>' : ''}
            </div>
          `).join('')}
        </div>
      `
      : '';

    const collectionsHtml = collections.map((v) => {
      // 1D Array Visualizer with auto-pinned index pointers
      if (v.kind === 'array') {
        const items = Array.isArray(v.items) ? v.items : [];
        return `
          <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border ${v.mutated ? 'border-amber-ai' : 'border-light-outline dark:border-dark-outline'} p-gutter-sm flex flex-col gap-2 font-mono">
            <div class="flex items-center justify-between gap-2 text-mono-sm">
              <div class="flex items-center gap-2">
                <span class="text-cyan-stack font-semibold">${esc(v.name)}</span>
                <span class="px-1.5 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-[10px] text-emerald-heap">${esc(v.type)}</span>
                ${v.refId ? `<span class="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">@ ${esc(v.refId)}</span>` : ''}
              </div>
              ${v.truncated ? `<span class="text-[10px] text-amber-ai">Showing first ${items.length} of ${v.length}</span>` : ''}
            </div>
            ${items.length === 0
              ? '<div class="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">[ ] (empty array)</div>'
              : `<div class="flex flex-wrap items-end gap-1.5 pt-1">
                  ${items.map((cell) => {
                    const pinned = activeIndexPointers.filter((p) => p.idx === cell.idx);
                    const hasPtr = pinned.length > 0;
                    return `
                      <div class="flex flex-col items-center gap-0.5">
                        <div class="min-h-[18px] flex items-center gap-1">
                          ${pinned.map((p) => `
                            <span class="px-1.5 py-0.2 rounded-sm text-[10px] font-semibold ${p.mutated ? 'bg-amber-ai text-black' : 'bg-cyan-stack/20 border border-cyan-stack text-cyan-stack'}">↓${esc(p.name)}</span>
                          `).join('')}
                        </div>
                        <div class="min-w-[44px] px-2 py-1.5 rounded text-center border transition-colors ${
                          cell.changed
                            ? 'bg-amber-ai/20 border-amber-ai text-amber-ai font-bold'
                            : hasPtr
                            ? 'bg-light-primary-container dark:bg-dark-primary-container border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container font-semibold'
                            : 'bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface'
                        }">
                          <div class="text-xs tabular-nums">${esc(cell.value)}</div>
                        </div>
                        <span class="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">[${cell.idx}]</span>
                      </div>
                    `;
                  }).join('')}
                </div>`
            }
          </div>
        `;
      }

      // 2D Matrix Visualizer
      if (v.kind === 'matrix') {
        const rows = Array.isArray(v.rows) ? v.rows : [];
        return `
          <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border ${v.mutated ? 'border-amber-ai' : 'border-light-outline dark:border-dark-outline'} p-gutter-sm flex flex-col gap-2 font-mono">
            <div class="flex items-center justify-between text-mono-sm">
              <div class="flex items-center gap-2">
                <span class="text-cyan-stack font-semibold">${esc(v.name)}</span>
                <span class="px-1.5 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-[10px] text-emerald-heap">${esc(v.type)}</span>
              </div>
              ${v.truncated ? '<span class="text-[10px] text-amber-ai">Truncated to 8×8</span>' : ''}
            </div>
            <div class="overflow-x-auto">
              <table class="border-collapse text-xs tabular-nums">
                <tbody>
                  ${rows.map((rCells, rIdx) => `
                    <tr>
                      <td class="pr-2 text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">[${rIdx}]</td>
                      ${rCells.map((cell) => `
                        <td class="px-2 py-1 border ${cell.changed ? 'bg-amber-ai/20 border-amber-ai text-amber-ai font-bold' : 'bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline'} text-center">${esc(cell.value)}</td>
                      `).join('')}
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `;
      }

      // Map / Hash Table / Plain Object Visualizer
      if (v.kind === 'map' || v.kind === 'object' || v.kind === 'pointer') {
        const entries = Array.isArray(v.entries) ? v.entries : [];
        return `
          <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border ${v.mutated ? 'border-amber-ai' : 'border-light-outline dark:border-dark-outline'} p-gutter-sm flex flex-col gap-1.5 font-mono">
            <div class="flex items-center justify-between text-mono-sm">
              <div class="flex items-center gap-2">
                <span class="text-cyan-stack font-semibold">${esc(v.name)}</span>
                <span class="px-1.5 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-[10px] text-purple-boss">${esc(v.type)}</span>
                ${v.refId ? `<span class="px-1.5 py-0.5 rounded-sm bg-emerald-heap/10 border border-emerald-heap/40 text-[10px] text-emerald-heap">${esc(v.refId)}</span>` : ''}
              </div>
              ${v.mutated ? '<span class="px-1.5 py-0.5 rounded bg-amber-ai/20 text-amber-ai text-[10px]">UPDATED</span>' : ''}
            </div>
            ${entries.length === 0
              ? '<div class="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">{ } (empty)</div>'
              : `<div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                  ${entries.map((ent) => `
                    <div class="inline-flex items-center gap-1.5 w-fit max-w-full px-2 py-1 rounded border ${
                      ent.added
                        ? 'bg-emerald-heap/15 border-emerald-heap text-emerald-heap'
                        : ent.changed
                        ? 'bg-amber-ai/15 border-amber-ai text-amber-ai'
                        : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant'
                    }">
                      <span class="text-cyan-stack shrink-0">${esc(ent.key)}</span>
                      <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">→</span>
                      <span class="font-semibold truncate max-w-[220px]">${esc(ent.value)}</span>
                    </div>
                  `).join('')}
                </div>`
            }
          </div>
        `;
      }

      // Set Visualizer
      if (v.kind === 'set') {
        const setItems = Array.isArray(v.setItems) ? v.setItems : [];
        return `
          <div class="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border ${v.mutated ? 'border-amber-ai' : 'border-light-outline dark:border-dark-outline'} p-gutter-sm flex flex-col gap-1.5 font-mono">
            <div class="flex items-center gap-2 text-mono-sm">
              <span class="text-cyan-stack font-semibold">${esc(v.name)}</span>
              <span class="px-1.5 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-[10px] text-sky-trace">${esc(v.type)}</span>
            </div>
            <div class="flex flex-wrap gap-1.5 text-xs">
              ${setItems.length === 0
                ? '<span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">Set(0) { }</span>'
                : setItems.map((si) => `
                    <span class="px-2 py-0.5 rounded-full border ${si.added ? 'bg-emerald-heap/15 border-emerald-heap text-emerald-heap font-semibold' : 'bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline'}">${esc(si.value)}</span>
                  `).join('')
              }
            </div>
          </div>
        `;
      }

      return '';
    }).join('');

    return `
      <div class="flex flex-col gap-gutter-sm">
        ${primitivesHtml}
        ${collectionsHtml}
      </div>
    `;
  }

  global.CodeArenaVisualizer = {
    renderStackAndVars,
    renderVariableDebugger,
    renderHeapSvg,
    applySurgicalNullPatch,
  };
})(window);
