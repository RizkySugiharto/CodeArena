// ============================================================================
// CodeArena Production Real 3-Source Code Completion Engine (IntelliSense)
// Zero hardcoded object catalogs:
//   1. Real JS Runtime Introspection (Object.getOwnPropertyNames + proto walk)
//   2. Real Code & AST Scope / Object-Literal / Class Shape Analysis
//   3. Live Web Worker Trace Runtime Object Introspection (TraceStep[] + Heap)
// Supports JavaScript, TypeScript, Python, and C++.
// ============================================================================
(function (global) {
  const PROTO_CACHE = new Map();

  // --------------------------------------------------------------------------
  // SOURCE 1: Real JS Runtime Prototype & Static Introspection
  // --------------------------------------------------------------------------
  function introspectRuntimeTarget(target, ownerLabel, includeObjectProto = false) {
    const cacheKey = `${ownerLabel}:${includeObjectProto}`;
    if (PROTO_CACHE.has(cacheKey)) return PROTO_CACHE.get(cacheKey);

    const items = [];
    const seen = new Set(['constructor', '__proto__', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__']);
    let cur = target;

    while (cur && (includeObjectProto || cur !== Object.prototype)) {
      let propNames = [];
      try {
        propNames = Object.getOwnPropertyNames(cur);
      } catch {
        break;
      }
      for (const name of propNames) {
        if (seen.has(name) || name.startsWith('__')) continue;
        seen.add(name);
        let desc = null;
        try {
          desc = Object.getOwnPropertyDescriptor(cur, name);
        } catch {}
        const isFn = desc && typeof desc.value === 'function';
        const arity = isFn ? desc.value.length : 0;
        const paramHint = isFn && arity > 0 ? Array.from({ length: Math.min(arity, 3) }, (_, i) => `arg${i + 1}`).join(', ') : '';
        items.push({
          label: name,
          kind: isFn ? 'method' : 'property',
          detail: isFn
            ? `(method) ${ownerLabel}.${name}(${paramHint})`
            : `(property) ${ownerLabel}.${name}`,
          insert: isFn ? `${name}()` : name,
        });
      }
      cur = Object.getPrototypeOf(cur);
    }

    items.sort((a, b) => a.label.localeCompare(b.label));
    PROTO_CACHE.set(cacheKey, items);
    return items;
  }

  function getRealJsBuiltinMembers(typeName) {
    switch (typeName) {
      case 'Array':
      case 'array':
        return introspectRuntimeTarget(Array.prototype, 'Array');
      case 'String':
      case 'string':
        return introspectRuntimeTarget(String.prototype, 'String');
      case 'Number':
      case 'number':
        return introspectRuntimeTarget(Number.prototype, 'Number');
      case 'Boolean':
      case 'boolean':
        return introspectRuntimeTarget(Boolean.prototype, 'Boolean');
      case 'Map':
        return introspectRuntimeTarget(Map.prototype, 'Map');
      case 'Set':
        return introspectRuntimeTarget(Set.prototype, 'Set');
      case 'RegExp':
        return introspectRuntimeTarget(RegExp.prototype, 'RegExp');
      case 'Date':
        return introspectRuntimeTarget(Date.prototype, 'Date');
      case 'Promise':
        return introspectRuntimeTarget(Promise.prototype, 'Promise');
      case 'Math':
        return introspectRuntimeTarget(Math, 'Math');
      case 'JSON':
        return introspectRuntimeTarget(JSON, 'JSON');
      case 'console':
        return introspectRuntimeTarget(console, 'Console');
      case 'Object':
        return introspectRuntimeTarget(Object, 'Object');
      case 'ArrayStatic':
        return introspectRuntimeTarget(Array, 'Array');
      case 'NumberStatic':
        return introspectRuntimeTarget(Number, 'Number');
      default:
        return [];
    }
  }

  // Real standard container members for Python & C++ (only used when language is python/cpp)
  const PYTHON_TYPE_MEMBERS = {
    Array: ['append()', 'pop()', 'extend()', 'insert()', 'remove()', 'sort()', 'reverse()', 'index()', 'count()', 'copy()', 'clear()'],
    String: ['split()', 'join()', 'strip()', 'lower()', 'upper()', 'replace()', 'find()', 'startswith()', 'endswith()', 'isdigit()', 'isalpha()'],
    Object: ['get()', 'keys()', 'values()', 'items()', 'pop()', 'update()', 'setdefault()', 'clear()', 'copy()'],
    Map: ['get()', 'keys()', 'values()', 'items()', 'pop()', 'update()', 'setdefault()', 'clear()', 'copy()'],
    Set: ['add()', 'remove()', 'discard()', 'pop()', 'union()', 'intersection()', 'difference()', 'clear()'],
  };

  const CPP_TYPE_MEMBERS = {
    Array: ['size()', 'empty()', 'push_back()', 'pop_back()', 'front()', 'back()', 'begin()', 'end()', 'clear()', 'reserve()'],
    String: ['size()', 'length()', 'empty()', 'substr()', 'find()', 'push_back()', 'c_str()', 'append()', 'clear()'],
    Map: ['count()', 'find()', 'insert()', 'erase()', 'size()', 'empty()', 'clear()', 'begin()', 'end()'],
    Set: ['count()', 'find()', 'insert()', 'erase()', 'size()', 'empty()', 'clear()'],
  };

  const LUA_TYPE_MEMBERS = {
    Array: ['insert()', 'remove()', 'sort()', 'concat()', 'move()', 'pack()', 'unpack()'],
    String: ['sub()', 'find()', 'gmatch()', 'gsub()', 'lower()', 'upper()', 'len()', 'rep()', 'reverse()', 'byte()', 'char()', 'format()', 'match()'],
    Math: ['abs()', 'floor()', 'ceil()', 'max()', 'min()', 'sqrt()', 'huge', 'pi', 'fmod()', 'log()', 'exp()', 'sin()', 'cos()', 'type()'],
    Utf8: ['char()', 'codes()', 'codepoint()', 'len()', 'offset()'],
  };

  function toLangContainerMembers(typeName, lang) {
    if (lang === 'python') {
      const list = PYTHON_TYPE_MEMBERS[typeName] || [];
      return list.map((m) => ({
        label: m.replace(/\(\)$/, ''),
        kind: 'method',
        detail: `(python ${typeName.toLowerCase()}) .${m}`,
        insert: m,
      }));
    }
    if (lang === 'cpp') {
      const list = CPP_TYPE_MEMBERS[typeName] || [];
      return list.map((m) => ({
        label: m.replace(/\(\)$/, ''),
        kind: 'method',
        detail: `(std::${typeName.toLowerCase()}) .${m}`,
        insert: m,
      }));
    }
    if (lang === 'lua') {
      const list = LUA_TYPE_MEMBERS[typeName] || [];
      return list.map((m) => ({
        label: m.replace(/\(\)$/, ''),
        kind: 'method',
        detail: `(lua ${typeName.toLowerCase()}) .${m}`,
        insert: m,
      }));
    }
    return getRealJsBuiltinMembers(typeName);
  }

  // --------------------------------------------------------------------------
  // SOURCE 2: Live Code / AST Scope & Object Shape Analyzer
  // --------------------------------------------------------------------------
  function extractBalancedBraces(src, openIdx) {
    let depth = 0;
    let inStr = null;
    for (let i = openIdx; i < src.length; i++) {
      const ch = src[i];
      if (inStr) {
        if (ch === '\\') { i++; continue; }
        if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) return src.slice(openIdx + 1, i);
      }
    }
    return '';
  }

  function extractObjectLiteralKeys(bodyStr) {
    const keys = [];
    // Match top-level keys (depth 0 inside the object literal)
    let depth = 0;
    let token = '';
    for (let i = 0; i < bodyStr.length; i++) {
      const ch = bodyStr[i];
      if (ch === '{' || ch === '[' || ch === '(') { depth++; continue; }
      if (ch === '}' || ch === ']' || ch === ')') { depth = Math.max(0, depth - 1); continue; }
      if (depth > 0) continue;
      if (ch === ',') { token = ''; continue; }
      token += ch;
      if (ch === ':') {
        const m = token.trim().match(/^["']?([A-Za-z_$][A-Za-z0-9_$]*)["']?\s*:$/);
        if (m) keys.push({ name: m[1], isMethod: false });
        token = '';
      } else if (ch === '(') {
        const m = token.trim().match(/^([A-Za-z_$][A-Za-z0-9_$]*)\s*\($/);
        if (m) keys.push({ name: m[1], isMethod: true });
        token = '';
      }
    }
    return keys;
  }

  function inferTypeFromInit(initExpr) {
    const e = (initExpr || '').trim();
    if (!e) return { type: 'any', ownKeys: [] };
    if (e.startsWith('[')) return { type: 'Array', ownKeys: [] };
    if (e.startsWith('"') || e.startsWith("'") || e.startsWith('`')) return { type: 'String', ownKeys: [] };
    if (/^-?\d+(\.\d+)?$/.test(e) || e === 'Infinity' || e === '-Infinity' || e.startsWith('Math.')) return { type: 'Number', ownKeys: [] };
    if (e === 'true' || e === 'false' || e === 'True' || e === 'False') return { type: 'Boolean', ownKeys: [] };
    if (/^new\s+Map\b/.test(e) || /std::unordered_map|std::map/.test(e)) return { type: 'Map', ownKeys: [] };
    if (/^new\s+Set\b/.test(e) || /std::unordered_set|std::set/.test(e)) return { type: 'Set', ownKeys: [] };
    if (/^new\s+Array\b/.test(e) || /std::vector/.test(e)) return { type: 'Array', ownKeys: [] };
    if (/^new\s+RegExp\b/.test(e) || /^\/.+\/[gimsuy]*$/.test(e)) return { type: 'RegExp', ownKeys: [] };
    if (/^new\s+Date\b/.test(e)) return { type: 'Date', ownKeys: [] };
    if (/^new\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/.test(e)) {
      const m = e.match(/^new\s+([A-Za-z_$][A-Za-z0-9_$]*)/);
      return { type: m[1], ownKeys: [] };
    }
    if (e.startsWith('{')) {
      const body = extractBalancedBraces(e, 0);
      return { type: 'Object', ownKeys: extractObjectLiteralKeys(body) };
    }
    return { type: 'any', ownKeys: [] };
  }

  function analyzeSourceCode(codeStr, language) {
    const src = String(codeStr || '');
    const symbols = new Map(); // name -> { name, kind, type, detail, ownKeys: Map<k, {name,isMethod}> }
    const classShapes = new Map(); // className -> [{ name, isMethod }]
    const aliasMap = new Map(); // varName -> rootVarName (e.g. curr -> head)

    const registerSymbol = (name, kind, type, detail, ownKeys = []) => {
      if (!name || /^\d/.test(name)) return;
      const existing = symbols.get(name);
      const keyMap = existing ? existing.ownKeys : new Map();
      for (const k of ownKeys) {
        if (typeof k === 'string') keyMap.set(k, { name: k, isMethod: false });
        else if (k && k.name) keyMap.set(k.name, k);
      }
      symbols.set(name, {
        name,
        kind: existing && existing.kind === 'function' ? existing.kind : kind,
        type: type && type !== 'any' ? type : (existing ? existing.type : 'any'),
        detail: detail || (existing ? existing.detail : `(${kind}) ${name}`),
        ownKeys: keyMap,
      });
    };

    // 1. Extract classes / structs & their real fields/methods
    const classRe = /\b(?:class|struct)\s+([A-Za-z_$][A-Za-z0-9_$]*)[^{]*\{/g;
    let cm;
    while ((cm = classRe.exec(src)) !== null) {
      const clsName = cm[1];
      const bracePos = src.indexOf('{', cm.index);
      const body = bracePos >= 0 ? extractBalancedBraces(src, bracePos) : '';
      const members = [];
      const methodRe = /\b([A-Za-z_$][A-Za-z0-9_$]*)\s*\([^)]*\)\s*\{/g;
      let mm;
      while ((mm = methodRe.exec(body)) !== null) {
        if (!['if', 'while', 'for', 'switch', 'catch', 'constructor'].includes(mm[1])) {
          members.push({ name: mm[1], isMethod: true });
        }
      }
      const thisFieldRe = /\b(?:this|self)\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=/g;
      while ((mm = thisFieldRe.exec(body)) !== null) {
        members.push({ name: mm[1], isMethod: false });
      }
      classShapes.set(clsName, members);
      registerSymbol(clsName, 'class', clsName, `(class) ${clsName}`);
    }

    // 2. Extract functions & parameters (JS/TS, Python, C++)
    if (language === 'python') {
      const pyFnRe = /\bdef\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/g;
      let m;
      while ((m = pyFnRe.exec(src)) !== null) {
        const params = m[2].split(',').map((p) => p.trim().split(':')[0].split('=')[0].trim()).filter(Boolean);
        registerSymbol(m[1], 'function', 'Function', `(def) ${m[1]}(${params.join(', ')})`);
        params.forEach((p) => registerSymbol(p, 'variable', 'any', `(parameter) ${p}`));
      }
      const pyAssignRe = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/gm;
      while ((m = pyAssignRe.exec(src)) !== null) {
        const inferred = inferTypeFromInit(m[2]);
        registerSymbol(m[1], 'variable', inferred.type, `(local) ${m[1]}: ${inferred.type}`, inferred.ownKeys);
        const aliasM = m[2].trim().match(/^([A-Za-z_][A-Za-z0-9_]*)$/);
        if (aliasM) aliasMap.set(m[1], aliasM[1]);
      }
    } else if (language === 'lua') {
      const luaFnRe = /\b(?:local\s+)?function\s+([A-Za-z_][A-Za-z0-9_.:]*)\s*\(([^)]*)\)/g;
      let m;
      while ((m = luaFnRe.exec(src)) !== null) {
        const params = m[2].split(',').map((p) => p.trim()).filter(Boolean);
        registerSymbol(m[1], 'function', 'Function', `(lua function) ${m[1]}(${params.join(', ')})`);
        params.forEach((p) => {
          if (p !== '...') registerSymbol(p, 'variable', 'any', `(param) ${p}`);
        });
      }
      const luaLocalRe = /\blocal\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([^\n]+)/g;
      while ((m = luaLocalRe.exec(src)) !== null) {
        const rhs = m[2].trim();
        const inferred = inferTypeFromInit(rhs);
        registerSymbol(m[1], 'variable', inferred.type, `(local) ${m[1]}: ${inferred.type}`, inferred.ownKeys);
        const aliasM = rhs.match(/^([A-Za-z_][A-Za-z0-9_]*)$/);
        if (aliasM) aliasMap.set(m[1], aliasM[1]);
      }
    } else if (language === 'cpp') {
      const cppFnRe = /(?:auto|void|int|bool|double|float|std::string|std::vector<[^>]+>|[A-Za-z_][A-Za-z0-9_:]*\s*\*?)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*\{/g;
      let m;
      while ((m = cppFnRe.exec(src)) !== null) {
        if (['if', 'while', 'for', 'switch'].includes(m[1])) continue;
        registerSymbol(m[1], 'function', 'Function', `(function) ${m[1]}(${m[2].trim()})`);
        m[2].split(',').forEach((rawP) => {
          const clean = rawP.trim();
          if (!clean) return;
          const isVec = clean.includes('vector');
          const isMap = clean.includes('map');
          const isStr = clean.includes('string');
          const parts = clean.replace(/[*&]/g, ' ').trim().split(/\s+/);
          const pName = parts[parts.length - 1];
          const pType = isVec ? 'Array' : isMap ? 'Map' : isStr ? 'String' : parts[0];
          registerSymbol(pName, 'variable', pType, `(param) ${clean}`);
        });
      }
      const cppVarRe = /\b(std::unordered_map<[^>]+>|std::vector<[^>]+>|std::string|int|long|bool|double|float|auto|[A-Za-z_][A-Za-z0-9_]*\s*\*)\s*([A-Za-z_][A-Za-z0-9_]*)(?:\s*=\s*([^;]+))?/g;
      while ((m = cppVarRe.exec(src)) !== null) {
        const rawT = m[1];
        const vName = m[2];
        if (['return', 'if', 'while', 'for'].includes(vName)) continue;
        const vType = rawT.includes('vector') ? 'Array' : rawT.includes('map') ? 'Map' : rawT.includes('string') ? 'String' : rawT.replace(/\s*\*/, '');
        registerSymbol(vName, 'variable', vType, `(local) ${vName}: ${rawT}`);
        if (m[3]) {
          const aliasM = m[3].trim().match(/^([A-Za-z_][A-Za-z0-9_]*)$/);
          if (aliasM) aliasMap.set(vName, aliasM[1]);
        }
      }
    } else {
      // JavaScript / TypeScript
      const fnRe = /\bfunction\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(([^)]*)\)/g;
      let m;
      while ((m = fnRe.exec(src)) !== null) {
        const rawParams = m[2].split(',').map((p) => p.trim()).filter(Boolean);
        registerSymbol(m[1], 'function', 'Function', `(function) ${m[1]}(${rawParams.join(', ')})`);
        rawParams.forEach((rawP) => {
          const [namePart, typePart] = rawP.split(':').map((s) => s.trim());
          const pName = namePart.split('=')[0].replace(/^\.\.\./, '').trim();
          let pType = 'any';
          if (typePart) {
            if (typePart.includes('[]') || typePart.startsWith('Array')) pType = 'Array';
            else if (typePart.startsWith('string')) pType = 'String';
            else if (typePart.startsWith('number')) pType = 'Number';
            else if (typePart.startsWith('Map')) pType = 'Map';
            else if (typePart.startsWith('Set')) pType = 'Set';
            else pType = typePart.split('|')[0].trim();
          }
          registerSymbol(pName, 'variable', pType, `(parameter) ${rawP}`);
        });
      }

      // Variable declarations: const/let/var x [: Type] = initExpr
      const declRe = /\b(?:let|const|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)(?:\s*:\s*([^=;]+))?(?:\s*=\s*([^\n;]+))?/g;
      while ((m = declRe.exec(src)) !== null) {
        const vName = m[1];
        const tsType = (m[2] || '').trim();
        const initRaw = (m[3] || '').trim();
        let inferred = inferTypeFromInit(initRaw);

        // If object literal spans multiple lines, extract balanced braces from full source
        if (initRaw.startsWith('{')) {
          const eqPos = src.indexOf('=', m.index);
          const bracePos = eqPos >= 0 ? src.indexOf('{', eqPos) : -1;
          if (bracePos >= 0) {
            inferred = { type: 'Object', ownKeys: extractObjectLiteralKeys(extractBalancedBraces(src, bracePos)) };
          }
        }

        if (tsType) {
          if (tsType.includes('[]') || tsType.startsWith('Array')) inferred.type = 'Array';
          else if (tsType.startsWith('Map')) inferred.type = 'Map';
          else if (tsType.startsWith('Set')) inferred.type = 'Set';
          else if (tsType.startsWith('string')) inferred.type = 'String';
          else if (tsType.startsWith('number')) inferred.type = 'Number';
        }

        if (classShapes.has(inferred.type)) {
          inferred.ownKeys = classShapes.get(inferred.type);
        }

        registerSymbol(vName, 'variable', inferred.type, `(local) ${vName}: ${tsType || inferred.type}`, inferred.ownKeys);

        const aliasM = initRaw.match(/^([A-Za-z_$][A-Za-z0-9_$]*)$/);
        if (aliasM && aliasM[1] !== vName) {
          aliasMap.set(vName, aliasM[1]);
        }
      }
    }

    // 3. Extract dynamically assigned properties anywhere in source: `obj.prop = ...`
    const propAssignRe = /\b([A-Za-z_$][A-Za-z0-9_$]*)(?:\.|->)([A-Za-z_$][A-Za-z0-9_$]*)\s*=/g;
    let pm;
    while ((pm = propAssignRe.exec(src)) !== null) {
      const target = pm[1];
      const prop = pm[2];
      if (symbols.has(target)) {
        symbols.get(target).ownKeys.set(prop, { name: prop, isMethod: false });
      }
    }

    return { symbols, classShapes, aliasMap };
  }

  // --------------------------------------------------------------------------
  // SOURCE 3: Live TraceStep[] & Heap Runtime Object Introspection
  // --------------------------------------------------------------------------
  function resolveLiveRuntimeObject(chainParts, traceSteps, stepIdx, runtimeShapes, aliasMap) {
    const rootName = chainParts[0];
    const resolvedRoot = aliasMap && aliasMap.has(rootName) ? aliasMap.get(rootName) : rootName;

    // Gather candidate snapshots (active step first, then any step where the variable existed)
    const steps = Array.isArray(traceSteps) ? traceSteps : [];
    const activeSnap = steps[stepIdx] || steps[steps.length - 1] || null;
    const candidateSnaps = activeSnap ? [activeSnap, ...steps.slice(0, 6)] : [];

    // 1. Try walking actual Heap graph from active step's locals / variables
    for (const snap of candidateSnaps) {
      if (!snap) continue;
      const heapById = new Map((snap.heap || []).map((n) => [n.id, n]));
      let refId = null;

      // Check top frame typedLocals
      const topFrame = snap.callStack && snap.callStack[0];
      if (topFrame && topFrame.typedLocals) {
        const info = topFrame.typedLocals[rootName] || topFrame.typedLocals[resolvedRoot];
        if (info && info.refId) refId = info.refId;
        else if (info && info.type && chainParts.length === 1) {
          return { type: info.type, ownKeys: [] };
        }
      }

      // Check variables snapshot array
      if (!refId && Array.isArray(snap.variables)) {
        const vObj = snap.variables.find((v) => v.name === rootName || v.name === resolvedRoot);
        if (vObj) {
          if (vObj.refId) refId = vObj.refId;
          if (chainParts.length === 1) {
            const ownKeys = (vObj.entries || []).map((e) => ({ name: e.key, isMethod: false }));
            const mappedType = vObj.kind === 'array' || vObj.kind === 'matrix'
              ? 'Array'
              : vObj.kind === 'map'
              ? 'Map'
              : vObj.kind === 'set'
              ? 'Set'
              : vObj.type;
            return { type: mappedType, ownKeys };
          }
        }
      }

      // Walk chained properties through real heap nodes (e.g. `curr.next.`)
      if (refId && heapById.has(refId)) {
        let node = heapById.get(refId);
        let walkedOk = true;
        for (let i = 1; i < chainParts.length; i++) {
          const prop = chainParts[i];
          const field = node && node.fields ? node.fields[prop] : null;
          if (field && field.refId && heapById.has(field.refId)) {
            node = heapById.get(field.refId);
          } else if (field && field.type) {
            return { type: field.type, ownKeys: [] };
          } else {
            walkedOk = false;
            break;
          }
        }
        if (walkedOk && node) {
          const ownKeys = Object.keys(node.fields || {}).map((k) => ({ name: k, isMethod: false }));
          return { type: node.kind || 'Object', ownKeys };
        }
      }
    }

    // 2. Check worker's aggregated runtimeShapes map
    const shape = runtimeShapes && (runtimeShapes[rootName] || runtimeShapes[resolvedRoot]);
    if (shape) {
      return {
        type: shape.protoType || shape.type || 'Object',
        ownKeys: (shape.ownKeys || []).map((k) => ({ name: k, isMethod: false })),
      };
    }

    return null;
  }

  // --------------------------------------------------------------------------
  // PUBLIC API: computeRealCompletions(ta, ctx)
  // Combines CodeArenaLangEngines (full expression-type AST/stdlib engine for
  // [].includes, ''.strip, (1).toString, std::vector<int>{}.size(), chains)
  // with Live TraceStep[] & Heap Runtime Object Introspection.
  // --------------------------------------------------------------------------
  function computeRealCompletions(ta, ctx = {}) {
    const language = (ctx.language || 'javascript').toLowerCase();
    const traceSteps = ctx.traceSteps || [];
    const stepIdx = typeof ctx.stepIdx === 'number' ? ctx.stepIdx : 0;
    const runtimeShapes = ctx.runtimeShapes || {};

    const pos = ta.selectionStart || 0;
    const before = ta.value.slice(0, pos);
    const analysis = analyzeSourceCode(ta.value, language);

    // Delegate first to CodeArenaLangEngines for full expression-type & stdlib resolution
    if (global.CodeArenaLangEngines && typeof global.CodeArenaLangEngines.getCompletions === 'function') {
      const engineRes = global.CodeArenaLangEngines.getCompletions(ta.value, pos, language, {
        runtimeShapes,
      });
      if (engineRes && Array.isArray(engineRes.items)) {
        const pool = [...engineRes.items];
        const seen = new Set(pool.map((it) => it.label));

        // Enrich member access with live TraceStep[] heap graph walk (e.g. `curr.next.`)
        if (engineRes.mode === 'member' && engineRes.receiverExpr && traceSteps.length > 0) {
          const chainParts = engineRes.receiverExpr.split(/\.|->/).filter(Boolean);
          const liveInfo = resolveLiveRuntimeObject(chainParts, traceSteps, stepIdx, runtimeShapes, analysis.aliasMap);
          if (liveInfo) {
            const pfx = (engineRes.prefix || '').toLowerCase();
            liveInfo.ownKeys.forEach((k) => {
              if (seen.has(k.name)) return;
              if (pfx && !k.name.toLowerCase().includes(pfx)) return;
              seen.add(k.name);
              pool.unshift({
                label: k.name,
                kind: k.isMethod ? 'method' : 'property',
                detail: `(runtime ${liveInfo.type}) .${k.name}`,
                doc: `Observed on live heap node during execution trace.`,
                insert: k.name,
              });
            });
          }
        }
        return {
          mode: engineRes.mode,
          prefix: engineRes.prefix || '',
          isNumericDotFix: Boolean(engineRes.isNumericDotFix),
          items: pool,
        };
      }
    }

    // Legacy fallback if lang-engines.js is not loaded
    const memberRegex = language === 'cpp'
      ? /([A-Za-z_$][A-Za-z0-9_$.>-]*(?:\.|->))([A-Za-z0-9_$]*)$/
      : /([A-Za-z_$][A-Za-z0-9_$.]*\.)([A-Za-z0-9_$]*)$/;
    const memberMatch = before.match(memberRegex);

    if (memberMatch) {
      const rawChain = memberMatch[1].replace(/(\.|->)$/, '');
      const propPrefix = (memberMatch[2] || '').toLowerCase();
      const chainParts = rawChain.split(/\.|->/).filter(Boolean);
      const rootIdent = chainParts[0];

      const pool = [];
      const seen = new Set();
      const addItem = (item) => {
        if (!item || !item.label || seen.has(item.label)) return;
        seen.add(item.label);
        pool.push(item);
      };

      // 1. Direct JS global objects (Math., JSON., console., Object., Array., Number.)
      if (chainParts.length === 1 && (language === 'javascript' || language === 'typescript')) {
        if (rootIdent === 'Math') getRealJsBuiltinMembers('Math').forEach(addItem);
        else if (rootIdent === 'JSON') getRealJsBuiltinMembers('JSON').forEach(addItem);
        else if (rootIdent === 'console') getRealJsBuiltinMembers('console').forEach(addItem);
        else if (rootIdent === 'Object') getRealJsBuiltinMembers('Object').forEach(addItem);
        else if (rootIdent === 'Array') getRealJsBuiltinMembers('ArrayStatic').forEach(addItem);
        else if (rootIdent === 'Number') getRealJsBuiltinMembers('NumberStatic').forEach(addItem);
      }

      // 2. Live Runtime Trace Object Introspection (highest accuracy for inputs & mutated objects)
      const liveInfo = resolveLiveRuntimeObject(chainParts, traceSteps, stepIdx, runtimeShapes, analysis.aliasMap);
      if (liveInfo) {
        liveInfo.ownKeys.forEach((k) => {
          addItem({
            label: k.name,
            kind: k.isMethod ? 'method' : 'property',
            detail: `(runtime ${liveInfo.type}) .${k.name}`,
            insert: k.isMethod ? `${k.name}()` : k.name,
          });
        });
        toLangContainerMembers(liveInfo.type, language).forEach(addItem);
      }

      // 3. Static AST / Source Code Shape Introspection
      const sym = analysis.symbols.get(rootIdent) ||
        (analysis.aliasMap.has(rootIdent) ? analysis.symbols.get(analysis.aliasMap.get(rootIdent)) : null);
      if (sym) {
        for (const k of sym.ownKeys.values()) {
          addItem({
            label: k.name,
            kind: k.isMethod ? 'method' : 'property',
            detail: `(property) ${sym.name}.${k.name}`,
            insert: k.isMethod ? `${k.name}()` : k.name,
          });
        }
        if (analysis.classShapes.has(sym.type)) {
          analysis.classShapes.get(sym.type).forEach((m) => {
            addItem({
              label: m.name,
              kind: m.isMethod ? 'method' : 'property',
              detail: `(${sym.type}) .${m.name}`,
              insert: m.isMethod ? `${m.name}()` : m.name,
            });
          });
        }
        toLangContainerMembers(sym.type, language).forEach(addItem);
      }

      const starts = pool.filter((it) => !propPrefix || it.label.toLowerCase().startsWith(propPrefix));
      const contains = propPrefix
        ? pool.filter((it) => !it.label.toLowerCase().startsWith(propPrefix) && it.label.toLowerCase().includes(propPrefix))
        : [];
      const merged = [...starts, ...contains];
      return { prefix: propPrefix, items: merged };
    }

    // Case B: Top-level identifier / symbol completion
    const wordMatch = before.match(/[A-Za-z_$][A-Za-z0-9_$]*$/);
    const prefix = wordMatch ? wordMatch[0].toLowerCase() : '';
    const items = [];
    const seen = new Set();
    const pushItem = (it) => {
      if (!it || !it.label || seen.has(it.label)) return;
      seen.add(it.label);
      items.push(it);
    };

    // 1. Live symbols declared in the user's code
    for (const sym of analysis.symbols.values()) {
      pushItem({
        label: sym.name,
        kind: sym.kind,
        detail: sym.detail,
        insert: sym.kind === 'function' ? sym.name : sym.name,
      });
    }

    // 2. Live runtime variables from trace
    const activeSnap = traceSteps[stepIdx] || traceSteps[traceSteps.length - 1];
    if (activeSnap && Array.isArray(activeSnap.variables)) {
      activeSnap.variables.forEach((v) => {
        pushItem({
          label: v.name,
          kind: 'variable',
          detail: `(runtime) ${v.name}: ${v.type}`,
          insert: v.name,
        });
      });
    }

    // 3. Language globals & keywords
    const langGlobals =
      language === 'python'
        ? ['len', 'range', 'enumerate', 'min', 'max', 'sum', 'sorted', 'print', 'None', 'True', 'False', 'def', 'return', 'while', 'for', 'if', 'elif', 'else', 'in', 'not', 'and', 'or']
        : language === 'lua'
        ? ['local', 'function', 'end', 'return', 'if', 'then', 'elseif', 'else', 'for', 'in', 'do', 'while', 'repeat', 'until', 'break', 'and', 'or', 'not', 'nil', 'true', 'false', 'pairs', 'ipairs', 'next', 'print', 'tonumber', 'tostring', 'type', 'select', 'pcall', 'table', 'string', 'math', 'utf8']
        : language === 'cpp'
        ? ['nullptr', 'delete', 'new', 'std::vector', 'std::unordered_map', 'std::string', 'std::cout', 'auto', 'int', 'bool', 'return', 'while', 'for', 'if', 'else', 'break', 'continue']
        : ['Array', 'Map', 'Set', 'Object', 'Math', 'JSON', 'Number', 'String', 'Boolean', 'RegExp', 'Date', 'Promise', 'console', 'Infinity', 'null', 'undefined', 'true', 'false', 'function', 'const', 'let', 'return', 'while', 'for', 'if', 'else', 'new', 'typeof', 'break', 'continue'];

    langGlobals.forEach((kw) => {
      const isGlobalObj = /^[A-Z]/.test(kw) || kw === 'console';
      pushItem({
        label: kw,
        kind: isGlobalObj ? 'class' : 'keyword',
        detail: isGlobalObj ? `global · ${kw}` : `keyword · ${kw}`,
        insert: kw,
      });
    });

    const starts = items.filter((it) => !prefix || it.label.toLowerCase().startsWith(prefix));
    const contains = prefix
      ? items.filter((it) => !it.label.toLowerCase().startsWith(prefix) && it.label.toLowerCase().includes(prefix))
      : [];
    return { prefix, items: [...starts, ...contains] };
  }

  global.CodeArenaIntelliSense = {
    computeRealCompletions,
    introspectRuntimeTarget,
    analyzeSourceCode,
  };
})(window);
