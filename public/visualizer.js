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

  function renderScopeBadge(scope) {
    if (scope === 'outer') {
      return '<span title="Accessible from enclosing block scope" class="px-1 py-0.2 rounded-sm bg-indigo-signal/15 border border-indigo-signal/40 text-indigo-signal text-[9px] uppercase tracking-wider shrink-0">outer</span>';
    }
    if (scope === 'closure') {
      return '<span title="Captured from enclosing function closure" class="px-1 py-0.2 rounded-sm bg-amber-ai/15 border border-amber-ai/40 text-amber-ai text-[9px] uppercase tracking-wider shrink-0">closure</span>';
    }
    return '';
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
                            ${renderScopeBadge(info.scope)}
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
      let startX = from.x + NODE_W;
      let startY = from.y + NODE_H / 2;
      let tipX = to.x - 4;
      let tipY = to.y + NODE_H / 2;

      if (from.idx === to.idx) {
        // Self-loop arc
        startX = from.x + NODE_W - 18;
        startY = from.y;
        tipX = from.x + 24;
        tipY = startY - 2;
        pathD = `M ${startX} ${startY} C ${startX + 34} ${startY - 38}, ${from.x + 18} ${startY - 38}, ${tipX} ${tipY}`;
        labelX = from.x + NODE_W / 2;
        labelY = startY - 30;
      } else if (to.x > from.x && Math.abs(to.y - from.y) < 10) {
        // Straight right arrow
        startX = from.x + NODE_W;
        startY = from.y + NODE_H / 2;
        tipX = to.x - 4;
        tipY = to.y + NODE_H / 2;
        pathD = `M ${startX} ${startY} L ${tipX} ${tipY}`;
        labelX = (startX + tipX) / 2;
        labelY = startY - 8;
      } else if (to.x < from.x && Math.abs(to.y - from.y) < 10) {
        // Back-edge curve underneath
        startX = from.x + NODE_W / 2;
        startY = from.y + NODE_H;
        tipX = to.x + NODE_W / 2;
        tipY = to.y + NODE_H + 4;
        const ctrlY = Math.max(startY, tipY) + 42;
        pathD = `M ${startX} ${startY} C ${startX} ${ctrlY}, ${tipX} ${ctrlY}, ${tipX} ${tipY}`;
        labelX = (startX + tipX) / 2;
        labelY = ctrlY - 4;
      } else {
        // Cross-row curved connector
        startX = from.x + NODE_W / 2;
        startY = from.y + NODE_H;
        tipX = to.x + NODE_W / 2;
        tipY = to.y - 4;
        const midY = (startY + tipY) / 2;
        pathD = `M ${startX} ${startY} C ${startX} ${midY}, ${tipX} ${midY}, ${tipX} ${tipY}`;
        labelX = (startX + tipX) / 2 + 8;
        labelY = midY - 4;
      }

      const handleX = Math.round(tipX + (startX - tipX) * 0.2);
      const handleY = Math.round(tipY + (startY - tipY) * 0.2);
      const dragHandleSvg = allowPatch
        ? `
          <g
            data-ca-drag-handle="edge"
            data-from-id="${esc(e.fromId)}"
            data-field="${esc(e.field)}"
            data-to-id="${esc(e.toId)}"
            data-orig-x="${Math.round(startX)}"
            data-orig-y="${Math.round(startY)}"
            style="cursor: grab; touch-action: none;"
          >
            <title>Drag ${esc(e.field)} pointer to NULL to unlink or onto another node to rewire</title>
            ${isCycle || isLeak ? `<circle cx="${handleX}" cy="${handleY}" r="11" fill="none" stroke="${stroke}" stroke-width="1.5" stroke-opacity="0.45" class="animate-ping" style="transform-box: fill-box; transform-origin: center;" />` : ''}
            <circle cx="${handleX}" cy="${handleY}" r="9" fill="rgba(11, 18, 12, 0.92)" stroke="${stroke}" stroke-width="2" />
            <circle cx="${handleX}" cy="${handleY}" r="3.5" fill="${stroke}" />
          </g>
        `
        : '';

      return `
        <g>
          <path d="${pathD}" fill="none" stroke="${stroke}" stroke-width="2" ${dash} marker-end="${marker}" />
          <text x="${labelX}" y="${labelY}" text-anchor="middle" fill="${stroke}" font-family="JetBrains Mono, monospace" font-size="10" style="pointer-events:none;">${esc(e.field)}</text>
          ${dragHandleSvg}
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
        <g transform="translate(${p.x}, ${p.y})" ${allowPatch ? `data-ca-drop-target="${esc(n.id)}"` : ''}>
          ${allowPatch ? `<rect class="ca-drop-ring" x="-5" y="-5" width="${NODE_W + 10}" height="${NODE_H + 10}" rx="12" fill="none" stroke="#22E58A" stroke-width="2.5" stroke-dasharray="5 3" opacity="0" style="pointer-events:none; transition: opacity 120ms ease;" />` : ''}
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
        <g transform="translate(${svgW - 100}, ${PAD_Y + 14})" data-ca-drop-target="NULL" onclick="if(typeof showToast==='function'){ showToast('Drag any pointer arrow handle and drop it on NULL to unlink it.'); }" style="cursor:pointer;">
          <rect class="ca-drop-ring" x="-6" y="-6" width="96" height="68" rx="16" fill="none" stroke="#E68236" stroke-width="2.5" stroke-dasharray="5 3" opacity="0" style="pointer-events:none; transition: opacity 120ms ease;" />
          <rect width="84" height="56" rx="12" fill="rgba(230, 130, 54, 0.14)" stroke="${fixed ? '#00FF1A' : '#E68236'}" stroke-width="2" stroke-dasharray="${fixed ? '' : '5 3'}" />
          <text x="42" y="26" text-anchor="middle" fill="${fixed ? '#00FF1A' : '#E68236'}" font-family="JetBrains Mono, monospace" font-size="12" font-weight="700">${fixed ? 'NULL ✓' : 'NULL'}</text>
          <text x="42" y="42" text-anchor="middle" fill="#94A3B8" font-family="JetBrains Mono, monospace" font-size="8.5">DROP TO UNLINK</text>
        </g>
      `
      : '';

    const dragOverlaySvg = allowPatch
      ? `
        <g class="ca-drag-rubberband" style="display:none; pointer-events:none;">
          <path class="ca-drag-path" d="" fill="none" stroke="#22E58A" stroke-width="2.5" stroke-dasharray="6 4" marker-end="url(#ca-arrow-drag)" />
          <rect class="ca-drag-label-bg" x="0" y="0" width="120" height="20" rx="5" fill="#0B120C" stroke="#22E58A" stroke-width="1" />
          <text class="ca-drag-label" x="0" y="0" text-anchor="middle" fill="#22E58A" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600"></text>
        </g>
      `
      : '';

    return `
      <div class="w-full overflow-x-auto py-2">
        <div style="transform: scale(${zoom / 100}); transform-origin: top left; width: ${svgW}px;">
          <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" class="block mx-auto select-none" ${allowPatch ? 'data-ca-crime-scene="true"' : ''}>
            <defs>
              <marker id="ca-arrow-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#00FF1A" />
              </marker>
              <marker id="ca-arrow-leak" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#FF6B4A" />
              </marker>
              <marker id="ca-arrow-drag" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#22E58A" />
              </marker>
            </defs>
            ${edgesSvg}
            ${nodesSvg}
            ${nullTargetSvg}
            ${dragOverlaySvg}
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
              ${renderScopeBadge(v.scope)}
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
                ${renderScopeBadge(v.scope)}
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
                ${renderScopeBadge(v.scope)}
                <span class="px-1.5 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-[10px] text-emerald-heap">${esc(v.type)}</span>
              </div>
              ${v.truncated ? '<span class="text-[10px] text-amber-ai">Truncated to 8×8</span>' : ''}
            </div>
            <div class="overflow-x-auto">
              <table class="border-collapse text-xs tabular-nums">
                <tbody>
                  ${rows.map((rCells, rIdx) => `
                    <tr>
                      <td class="pr-2 text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">[${rIdx + (Number(v.indexBase) || 0)}]</td>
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
                ${renderScopeBadge(v.scope)}
                <span class="px-1.5 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-[10px] text-purple-boss">${esc(v.type)}</span>
                ${v.refId ? `<span class="px-1.5 py-0.5 rounded-sm bg-emerald-heap/10 border border-emerald-heap/40 text-[10px] text-emerald-heap">${esc(v.refId)}</span>` : ''}
              </div>
              ${v.mutated ? '<span class="px-1.5 py-0.5 rounded bg-amber-ai/20 text-amber-ai text-[10px]">UPDATED</span>' : ''}
            </div>
            ${entries.length === 0
              ? `<div class="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">${v.type === 'table (empty)' ? '{ } (empty table)' : '{ } (empty)'}</div>`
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
              ${renderScopeBadge(v.scope)}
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

  // Interactive Crime Scene Pointer Drag-and-Drop Controller (Mouse + Touch via Pointer Events)
  (function initCrimeSceneDragController() {
    if (typeof document === 'undefined' || global.__caCrimeSceneDragInit) return;
    global.__caCrimeSceneDragInit = true;

    let activeDrag = null;

    function clientToSvgPoint(svg, clientX, clientY) {
      const ctm = svg.getScreenCTM();
      if (!ctm) return { x: 0, y: 0 };
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const transformed = pt.matrixTransform(ctm.inverse());
      return { x: transformed.x, y: transformed.y };
    }

    function clearDropHighlights(svg) {
      if (!svg) return;
      svg.querySelectorAll('.ca-drop-ring').forEach((ring) => {
        ring.setAttribute('opacity', '0');
      });
    }

    function findDropTargetAt(svg, clientX, clientY) {
      const targets = svg.querySelectorAll('[data-ca-drop-target]');
      const pad = 10;
      for (const el of targets) {
        const rect = el.getBoundingClientRect();
        if (
          clientX >= rect.left - pad &&
          clientX <= rect.right + pad &&
          clientY >= rect.top - pad &&
          clientY <= rect.bottom + pad
        ) {
          return { el, targetId: el.getAttribute('data-ca-drop-target') };
        }
      }
      return null;
    }

    document.addEventListener('pointerdown', (e) => {
      const handle = e.target && e.target.closest ? e.target.closest('[data-ca-drag-handle]') : null;
      if (!handle) return;
      const svg = handle.closest('svg[data-ca-crime-scene="true"]');
      if (!svg) return;

      e.preventDefault();
      if (handle.setPointerCapture && e.pointerId != null) {
        try { handle.setPointerCapture(e.pointerId); } catch {}
      }

      activeDrag = {
        svg,
        handle,
        pointerId: e.pointerId,
        fromNodeId: handle.getAttribute('data-from-id') || '',
        field: handle.getAttribute('data-field') || '',
        origToId: handle.getAttribute('data-to-id') || '',
        origX: Number(handle.getAttribute('data-orig-x')) || 0,
        origY: Number(handle.getAttribute('data-orig-y')) || 0,
        hoveredTargetId: null,
      };
      handle.style.cursor = 'grabbing';

      const overlay = svg.querySelector('.ca-drag-rubberband');
      if (overlay) overlay.style.display = 'block';
    });

    document.addEventListener('pointermove', (e) => {
      if (!activeDrag) return;
      e.preventDefault();
      const { svg, origX, origY, field } = activeDrag;
      const pt = clientToSvgPoint(svg, e.clientX, e.clientY);

      const overlay = svg.querySelector('.ca-drag-rubberband');
      const pathEl = overlay && overlay.querySelector('.ca-drag-path');
      const labelEl = overlay && overlay.querySelector('.ca-drag-label');
      const labelBg = overlay && overlay.querySelector('.ca-drag-label-bg');

      const hit = findDropTargetAt(svg, e.clientX, e.clientY);
      clearDropHighlights(svg);
      activeDrag.hoveredTargetId = null;

      let labelText = `.${field} → ...`;
      let strokeColor = '#22E58A';
      if (hit && hit.targetId) {
        activeDrag.hoveredTargetId = hit.targetId;
        const ring = hit.el.querySelector('.ca-drop-ring');
        if (ring) ring.setAttribute('opacity', '1');
        if (hit.targetId === 'NULL') {
          labelText = `.${field} = NULL`;
          strokeColor = '#E68236';
        } else {
          labelText = `.${field} → ${hit.targetId}`;
          strokeColor = '#22E58A';
        }
      }

      if (pathEl) {
        const ctrlX = (origX + pt.x) / 2;
        const ctrlY = Math.min(origY, pt.y) - 28;
        pathEl.setAttribute('d', `M ${origX} ${origY} Q ${ctrlX} ${ctrlY} ${pt.x} ${pt.y}`);
        pathEl.setAttribute('stroke', strokeColor);
      }
      if (labelEl && labelBg) {
        const midX = (origX + pt.x) / 2;
        const midY = Math.min(origY, pt.y) - 22;
        const bgW = Math.max(86, labelText.length * 7 + 16);
        labelBg.setAttribute('x', String(midX - bgW / 2));
        labelBg.setAttribute('y', String(midY - 14));
        labelBg.setAttribute('width', String(bgW));
        labelBg.setAttribute('stroke', strokeColor);
        labelEl.setAttribute('x', String(midX));
        labelEl.setAttribute('y', String(midY - 1));
        labelEl.setAttribute('fill', strokeColor);
        labelEl.textContent = labelText;
      }
    });

    function finishDrag(e) {
      if (!activeDrag) return;
      const drag = activeDrag;
      activeDrag = null;
      drag.handle.style.cursor = 'grab';
      clearDropHighlights(drag.svg);
      const overlay = drag.svg.querySelector('.ca-drag-rubberband');
      if (overlay) overlay.style.display = 'none';

      const hit = e ? findDropTargetAt(drag.svg, e.clientX, e.clientY) : null;
      const targetId = (hit && hit.targetId) || drag.hoveredTargetId;
      if (!targetId) return;
      if (targetId === drag.origToId) return;

      if (typeof global.handleCrimeScenePointerDrop === 'function') {
        global.handleCrimeScenePointerDrop({
          fromNodeId: drag.fromNodeId,
          field: drag.field,
          toNodeId: targetId,
        });
      }
    }

    document.addEventListener('pointerup', finishDrag);
    document.addEventListener('pointercancel', () => finishDrag(null));
  })();

  global.CodeArenaVisualizer = {
    renderStackAndVars,
    renderVariableDebugger,
    renderHeapSvg,
    applySurgicalNullPatch,
  };
})(window);
