// ============================================================================
// CodeArena Crime Scene Debugger — Interactive Pointer Patcher Engine
// Translates visual SVG drag-to-unlink (NULL) and drag-to-rewire (Node -> Node)
// actions into surgical, undoable JS / TypeScript / Python / C++ / Lua code patches.
// ============================================================================
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CodeArenaPointerPatcher = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PREFERRED_PTR_ORDER = [
    'curr', 'fast', 'slow', 'prev', 'top', 'node', 'tail', 'p', 'q',
    'buffer', 'buf', 'session', 'sess', 'nextNode', 'head', 'root',
  ];

  function getLangSyntax(language, codeStr) {
    const lang = String(language || 'javascript').toLowerCase();
    const isPy = lang === 'python';
    const isCpp = lang === 'cpp';
    const isLua = lang === 'lua';
    const nullLiteral = isPy ? 'None' : isCpp ? 'nullptr' : isLua ? 'nil' : 'null';
    const arrow = isCpp ? '->' : '.';
    const semi = isPy || isLua ? '' : ';';
    const usesSharedPtrReset = isCpp && /\.reset\(\)|std::make_shared/.test(String(codeStr || ''));
    return { lang, isPy, isCpp, isLua, nullLiteral, arrow, semi, usesSharedPtrReset };
  }

  function collectStackPointers(snapshot) {
    const byAddr = new Map();
    const frames = snapshot && Array.isArray(snapshot.callStack) ? snapshot.callStack : [];
    for (let fIdx = 0; fIdx < frames.length; fIdx++) {
      const frame = frames[fIdx];
      if (!frame) continue;
      const typed = frame.typedLocals || {};
      const entries = Object.keys(typed).length > 0
        ? Object.entries(typed).map(([k, info]) => [k, info && info.refId ? info.refId : null])
        : Object.entries(frame.locals || {}).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('0x') ? v : null]);
      for (const [varName, refId] of entries) {
        if (!refId || varName === 'result') continue;
        const list = byAddr.get(refId) || [];
        if (!list.some((item) => item.name === varName)) {
          list.push({ name: varName, frameIdx: fIdx });
        }
        byAddr.set(refId, list);
      }
    }
    return byAddr;
  }

  function pickBestVarName(candidates, codeStr) {
    if (!candidates || candidates.length === 0) return null;
    const src = String(codeStr || '');
    const scored = candidates.map((c) => {
      const prefIdx = PREFERRED_PTR_ORDER.indexOf(c.name);
      const inCode = new RegExp(`\\b${c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(src);
      const score = (c.frameIdx === 0 ? 100 : 0) + (inCode ? 40 : 0) + (prefIdx >= 0 ? 30 - prefIdx : 5);
      return { name: c.name, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0].name;
  }

  function resolveNodeExpression(targetAddr, snapshot, language, codeStr, avoidExpr) {
    if (!targetAddr || targetAddr === 'NULL') return getLangSyntax(language, codeStr).nullLiteral;
    const { arrow } = getLangSyntax(language, codeStr);
    const ptrsByAddr = collectStackPointers(snapshot);

    // 1. Direct stack variable pointing to targetAddr
    const direct = ptrsByAddr.get(targetAddr);
    if (direct && direct.length > 0) {
      const filtered = avoidExpr ? direct.filter((d) => d.name !== avoidExpr) : direct;
      const picked = pickBestVarName(filtered.length > 0 ? filtered : direct, codeStr);
      if (picked) return picked;
    }

    // 2. Short BFS from stack pointer roots along heap edges (depth <= 4)
    const edges = snapshot && Array.isArray(snapshot.edges) ? snapshot.edges : [];
    const adj = new Map();
    for (const e of edges) {
      if (!e || !e.fromId || !e.toId || !e.field) continue;
      if (e.field.startsWith('[')) continue;
      const list = adj.get(e.fromId) || [];
      list.push({ field: e.field, toId: e.toId });
      adj.set(e.fromId, list);
    }

    const queue = [];
    const visited = new Set();
    for (const [addr, vars] of ptrsByAddr.entries()) {
      const best = pickBestVarName(vars, codeStr);
      if (best) {
        queue.push({ addr, expr: best, depth: 0 });
        visited.add(addr);
      }
    }

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.depth >= 4) continue;
      const nextEdges = adj.get(cur.addr) || [];
      for (const edge of nextEdges) {
        const nextExpr = `${cur.expr}${arrow}${edge.field}`;
        if (edge.toId === targetAddr) {
          if (!avoidExpr || nextExpr !== avoidExpr) return nextExpr;
        }
        if (!visited.has(edge.toId)) {
          visited.add(edge.toId);
          queue.push({ addr: edge.toId, expr: nextExpr, depth: cur.depth + 1 });
        }
      }
    }

    return null;
  }

  function formatMemberAccess(baseExpr, field, language, codeStr) {
    const { isPy, arrow } = getLangSyntax(language, codeStr);
    if (isPy) {
      const escapedBase = baseExpr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const bracketRe = new RegExp(`\\b${escapedBase}\\s*\\[\\s*["']${field}["']\\s*\\]`);
      if (bracketRe.test(String(codeStr || ''))) {
        return `${baseExpr}["${field}"]`;
      }
    }
    return `${baseExpr}${arrow}${field}`;
  }

  function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function getLineIndent(line) {
    const m = String(line || '').match(/^(\s*)/);
    return m ? m[1] : '';
  }

  function patchPointerAssignment(options) {
    const opts = options || {};
    const src = String(opts.code || '');
    const language = opts.language || 'javascript';
    const snapshot = opts.snapshot || {};
    const fromNodeId = opts.fromNodeId || '';
    const field = String(opts.field || '').trim();
    const toNodeId = opts.toNodeId || 'NULL';
    const isStackPtr = Boolean(opts.isStackPtr);
    const stackVarName = opts.stackVarName || '';
    const caseObj = opts.caseObj || {};

    if (!src.trim()) {
      return { patched: false, code: src, statement: '', lineInserted: 0, note: 'Code editor is empty.' };
    }

    const syn = getLangSyntax(language, src);
    const isUnlink = toNodeId === 'NULL' || toNodeId === 'null' || toNodeId === 'None' || toNodeId === 'nullptr' || toNodeId === 'nil';

    // Build LHS expression
    let lhsExpr = '';
    if (isStackPtr && stackVarName) {
      lhsExpr = stackVarName;
    } else {
      const baseExpr = resolveNodeExpression(fromNodeId, snapshot, language, src);
      if (!baseExpr) {
        return {
          patched: false,
          code: src,
          statement: '',
          lineInserted: 0,
          note: `No active pointer variable reaches ${fromNodeId} at Step ${(snapshot.stepIndex ?? 0) + 1}. Step closer to this node first.`,
        };
      }
      if (!field) {
        return { patched: false, code: src, statement: '', lineInserted: 0, note: 'Select a pointer field edge to drag.' };
      }
      lhsExpr = formatMemberAccess(baseExpr, field, language, src);
    }

    // Build RHS expression
    let rhsExpr = syn.nullLiteral;
    if (!isUnlink) {
      const resolvedTarget = resolveNodeExpression(toNodeId, snapshot, language, src, lhsExpr);
      if (!resolvedTarget) {
        return {
          patched: false,
          code: src,
          statement: '',
          lineInserted: 0,
          note: `Target node ${toNodeId} is not reachable by a variable at this step.`,
        };
      }
      if (resolvedTarget === lhsExpr) {
        return {
          patched: false,
          code: src,
          statement: '',
          lineInserted: 0,
          note: `Pointer \`${lhsExpr}\` already points to ${toNodeId}.`,
        };
      }
      rhsExpr = resolvedTarget;
    }

    // Build surgical statement
    let statement = '';
    if (isUnlink && syn.usesSharedPtrReset && !isStackPtr) {
      statement = `${lhsExpr}.reset()${syn.semi}`;
    } else {
      statement = `${lhsExpr} = ${rhsExpr}${syn.semi}`;
    }

    // Check idempotency (exact statement already exists)
    const stmtNorm = statement.replace(/\s+/g, ' ').trim();
    const lines = src.replace(/\r\n/g, '\n').split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].replace(/\s+/g, ' ').trim().includes(stmtNorm)) {
        return {
          patched: false,
          code: src,
          statement,
          lineInserted: i + 1,
          note: `Patch \`${statement}\` is already present on Line ${i + 1}.`,
        };
      }
    }

    // Determine active step line (1-indexed)
    const activeLine = Math.max(1, Math.min(lines.length, Number(snapshot.line) || 1));

    // 1. Check if an existing assignment to the same LHS exists near the active step -> replace in-place
    const lhsAssignRe = new RegExp(`^(\\s*)${escapeRegex(lhsExpr)}\\s*=\\s*[^=].*$`);
    let replaceIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < lines.length; i++) {
      if (lhsAssignRe.test(lines[i])) {
        const dist = Math.abs((i + 1) - activeLine);
        if (dist < bestDist && dist <= 6) {
          bestDist = dist;
          replaceIdx = i;
        }
      }
    }
    if (replaceIdx >= 0) {
      const indent = getLineIndent(lines[replaceIdx]);
      const updated = [...lines];
      updated[replaceIdx] = `${indent}${statement}`;
      return {
        patched: true,
        code: updated.join('\n'),
        statement,
        lineInserted: replaceIdx + 1,
        note: `Updated Line ${replaceIdx + 1}: \`${statement}\``,
      };
    }

    // 2. If unlinking a cycle edge and `break` exists in the function, insert right before `break`
    const draggedEdge = (snapshot.edges || []).find(
      (e) => e && e.fromId === fromNodeId && e.field === field
    );
    const isCycleCase = Boolean(
      (draggedEdge && draggedEdge.kind === 'cycle') ||
      (caseObj.id && (caseObj.id.includes('cyclic_trap') || caseObj.id.includes('lab4_private')))
    );
    if (isUnlink && isCycleCase) {
      const breakIdx = lines.findIndex((ln) => /^\s*break\b/.test(ln));
      if (breakIdx >= 0) {
        const indent = getLineIndent(lines[breakIdx]);
        const updated = [...lines];
        updated.splice(breakIdx, 0, `${indent}${statement}`);
        return {
          patched: true,
          code: updated.join('\n'),
          statement,
          lineInserted: breakIdx + 1,
          note: `Broke cycle on Line ${breakIdx + 1}: \`${statement}\``,
        };
      }
    }

    // 3. Otherwise insert right before the nearest `return` statement at or after activeLine
    let returnIdx = -1;
    for (let i = activeLine - 1; i < lines.length; i++) {
      if (/^\s*return\b/.test(lines[i])) {
        returnIdx = i;
        break;
      }
    }
    if (returnIdx < 0) {
      for (let i = lines.length - 1; i >= 0; i--) {
        if (/^\s*return\b/.test(lines[i])) {
          returnIdx = i;
          break;
        }
      }
    }

    if (returnIdx >= 0) {
      const indent = getLineIndent(lines[returnIdx]);
      const updated = [...lines];
      updated.splice(returnIdx, 0, `${indent}${statement}`);
      return {
        patched: true,
        code: updated.join('\n'),
        statement,
        lineInserted: returnIdx + 1,
        note: `Inserted on Line ${returnIdx + 1}: \`${statement}\``,
      };
    }

    // 4. Fallback: insert right after activeLine (before closing brace if on last line)
    const insertIdx = Math.min(lines.length - 1, activeLine);
    const indent = getLineIndent(lines[Math.max(0, insertIdx - 1)]) || (syn.isPy ? '    ' : '  ');
    const updated = [...lines];
    updated.splice(insertIdx, 0, `${indent}${statement}`);
    return {
      patched: true,
      code: updated.join('\n'),
      statement,
      lineInserted: insertIdx + 1,
      note: `Inserted on Line ${insertIdx + 1}: \`${statement}\``,
    };
  }

  return {
    patchPointerAssignment,
    resolveNodeExpression,
    collectStackPointers,
  };
});
