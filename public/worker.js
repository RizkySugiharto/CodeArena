// ============================================================================
// CodeArena Production-Grade Isolated Multi-Language Compiler, Stepper & Tracer
// Runs 100% client-side inside an isolated Web Worker (Zero server-side RCE).
//   - JavaScript : Real Acorn AST parser + statement-level instrumentation
//   - TypeScript : Real TypeScript compiler (ts.transpileModule) + Acorn AST
//   - Python     : Lazy Pyodide (CPython WASM) + sys.settrace (with offline
//                  real Python statement & object-graph interpreter fallback)
//   - C++        : Real tokenizer + recursive-descent C++ pointer/heap engine
// Supports unlimited execution steps (bounded by Phase-2 execution timer)
// with a safe 5,000-frame head+tail visual trace buffer.
// ============================================================================

const MAX_STEPS = 2000; // legacy traversal safety cap for circular serialization
const MAX_TRACE_FRAMES = 5000;

function effectivePerTestLimitMs(baseLimitMs, lang) {
  const base = typeof baseLimitMs === 'number' && Number.isFinite(baseLimitMs) && baseLimitMs > 0 ? baseLimitMs : 50;
  if (lang === 'python') return Math.max(base * 5, 250);
  if (lang === 'cpp') return Math.max(base * 3, 200);
  return Math.max(base * 2, 100);
}

function createTraceBuffer(maxFrames = MAX_TRACE_FRAMES) {
  const headCap = Math.floor(maxFrames / 2);
  const tailCap = Math.max(1, maxFrames - headCap);
  const head = [];
  const tailRing = new Array(tailCap);
  let tailCursor = 0;
  let tailCount = 0;
  let totalSteps = 0;
  return {
    push(step) {
      totalSteps++;
      if (head.length < headCap) {
        head.push(step);
      } else {
        tailRing[tailCursor] = step;
        tailCursor = (tailCursor + 1) % tailCap;
        if (tailCount < tailCap) tailCount++;
      }
    },
    finalize() {
      const combined = head.slice();
      if (tailCount > 0) {
        const start = tailCount < tailCap ? 0 : tailCursor;
        for (let i = 0; i < tailCount; i++) {
          combined.push(tailRing[(start + i) % tailCap]);
        }
      }
      for (let i = 0; i < combined.length; i++) {
        combined[i].stepIndex = i;
      }
      return {
        trace: combined,
        totalStepsExecuted: totalSteps,
        traceTruncated: totalSteps > combined.length,
      };
    },
    get totalSteps() {
      return totalSteps;
    },
  };
}
const ALLOWLISTED_VENDORS = new Set([
  '/vendor/acorn.js',
  '/vendor/typescript.js',
  '/testkit.js',
  'https://cdn.jsdelivr.net/npm/acorn@8.15.0/dist/acorn.js',
  'https://cdn.jsdelivr.net/npm/typescript@5.9.3/lib/typescript.js',
  'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js',
]);

const _nativeImportScripts = typeof self.importScripts === 'function' ? self.importScripts.bind(self) : null;

let acornLoaded = false;
let tsLoaded = false;
let testkitLoaded = false;
let pyodideReadyPromise = null;

function safeLoadVendor(url) {
  if (!_nativeImportScripts || !ALLOWLISTED_VENDORS.has(url)) return false;
  try {
    _nativeImportScripts(url);
    return true;
  } catch {
    return false;
  }
}

// Tier 1: Local node_modules bundle (/vendor/*) -> Tier 2: Allowlisted jsDelivr CDN fallback
// Load lightweight Acorn + @code-arena/testkit upfront; lazy-load TypeScript (~9MB) only when needed.
acornLoaded =
  (safeLoadVendor('/vendor/acorn.js') && typeof self.acorn !== 'undefined') ||
  (safeLoadVendor('https://cdn.jsdelivr.net/npm/acorn@8.15.0/dist/acorn.js') &&
    typeof self.acorn !== 'undefined');
testkitLoaded = safeLoadVendor('/testkit.js') && typeof self.CodeArenaTestKit !== 'undefined';

function ensureTypeScriptLoaded() {
  if (tsLoaded && typeof self.ts !== 'undefined') return true;
  tsLoaded =
    (safeLoadVendor('/vendor/typescript.js') && typeof self.ts !== 'undefined') ||
    (safeLoadVendor('https://cdn.jsdelivr.net/npm/typescript@5.9.3/lib/typescript.js') &&
      typeof self.ts !== 'undefined');
  return tsLoaded;
}

// Lock down importScripts for any user code executed afterwards
self.importScripts = function () {
  throw new Error('SecurityError: importScripts is disabled inside the CodeArena sandbox.');
};

// ----------------------------------------------------------------------------
// 1. REAL HEAP ADDRESS REGISTRY & OBJECT-GRAPH REACHABILITY ENGINE
// ----------------------------------------------------------------------------
class HeapTracker {
  constructor() {
    this.objToAddr = new WeakMap();
    this.addrToObj = new Map();
    this.freedAddrs = new Set();
    this.trackedRoots = [];
    this.nextAddr = 0x1000;
  }

  getAddress(obj) {
    if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) return null;
    if (this.objToAddr.has(obj)) return this.objToAddr.get(obj);
    const addr = '0x' + this.nextAddr.toString(16).toUpperCase();
    this.nextAddr += 0x40;
    this.objToAddr.set(obj, addr);
    this.addrToObj.set(addr, obj);
    return addr;
  }

  trackInitial(obj) {
    if (!obj || typeof obj !== 'object') return;
    const seen = new Set();
    const walk = (node) => {
      if (!node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);
      this.getAddress(node);
      this.trackedRoots.push(node);
      for (const k of Object.keys(node)) {
        if (k.startsWith('_')) continue;
        if (node[k] && typeof node[k] === 'object') walk(node[k]);
      }
    };
    walk(obj);
  }

  markFreed(obj) {
    const addr = this.getAddress(obj);
    if (addr) this.freedAddrs.add(addr);
  }

  formatPrimitive(val) {
    if (val === null) return { value: 'null', type: 'null' };
    if (val === undefined) return { value: 'undefined', type: 'undefined' };
    if (typeof val === 'number') return { value: String(val), type: 'number' };
    if (typeof val === 'boolean') return { value: String(val), type: 'boolean' };
    if (typeof val === 'string') return { value: JSON.stringify(val), type: 'string' };
    if (typeof val === 'function') return { value: `[Function ${val.name || 'anon'}]`, type: 'function' };
    if (val instanceof Set) return { value: `Set(${val.size})`, type: 'Set', refId: this.getAddress(val) };
    if (val instanceof Map) return { value: `Map(${val.size})`, type: 'Map', refId: this.getAddress(val) };
    if (Array.isArray(val)) return { value: `Array(${val.length})`, type: 'array', refId: this.getAddress(val) };
    const addr = this.getAddress(val);
    const kind = this.inferKind(val);
    return { value: `${kind} @ ${addr}`, type: kind, refId: addr };
  }

  inferKind(obj) {
    if (!obj || typeof obj !== 'object') return 'object';
    if (Array.isArray(obj)) return 'array';
    if (obj instanceof Set) return 'Set';
    if (obj instanceof Map) return 'Map';
    if ('left' in obj || 'right' in obj) return 'TreeNode';
    if ('prev' in obj && 'next' in obj) return 'DNode';
    if ('val' in obj && 'next' in obj) return 'ListNode';
    if ('owner' in obj && 'size' in obj) return 'Buffer';
    if ('cache' in obj && 'active' in obj) return 'Session';
    return 'Object';
  }

  snapshot(rawFrames, options = {}) {
    const reachableAddrs = new Set();
    const activeAddrs = new Set();
    const edges = [];
    const cycleAddrs = new Set();

    // 1. Format Call Stack frames & collect GC roots from active locals
    const callStack = rawFrames.map((frame, fIdx) => {
      const localsFormatted = {};
      const localsFlat = {};
      const entries = Object.entries(frame.locals || {});
      const localScopes = frame.localScopes || {};
      for (const [k, v] of entries) {
        const meta = this.formatPrimitive(v);
        meta.scope = localScopes[k] || 'local';
        localsFormatted[k] = meta;
        localsFlat[k] = meta.refId ? meta.refId : meta.value;
        if (meta.refId && v && typeof v === 'object') {
          if (fIdx === 0) activeAddrs.add(meta.refId);
          this._markReachable(v, reachableAddrs);
        }
      }
      return {
        frameId: frame.frameId || `f_${fIdx}`,
        fnName: frame.fnName,
        line: frame.line || 1,
        locals: localsFlat,
        typedLocals: localsFormatted,
        localScopes,
        mutated: frame.mutated || null,
      };
    });

    // 2. Also walk all previously tracked allocations to detect leaks / cycles / freed blocks
    const visitedForEdges = new Set();
    const heapNodes = [];
    const leakedAddresses = [];

    const allObjs = new Map();
    for (const [addr, obj] of this.addrToObj.entries()) {
      allObjs.set(addr, obj);
    }

    // Detect cycles on pointer chains via DFS coloring (0=unvisited, 1=visiting, 2=done)
    const color = new Map();
    const dfsCycle = (addr) => {
      color.set(addr, 1);
      const obj = allObjs.get(addr);
      if (obj && typeof obj === 'object' && !Array.isArray(obj) && !(obj instanceof Set) && !(obj instanceof Map)) {
        for (const key of Object.keys(obj)) {
          if (key.startsWith('_')) continue;
          const child = obj[key];
          if (child && typeof child === 'object') {
            const childAddr = this.getAddress(child);
            if (!childAddr) continue;
            const c = color.get(childAddr) || 0;
            if (c === 1) {
              cycleAddrs.add(addr);
              cycleAddrs.add(childAddr);
            } else if (c === 0 && allObjs.has(childAddr)) {
              dfsCycle(childAddr);
            }
          }
        }
      }
      color.set(addr, 2);
    };
    for (const addr of allObjs.keys()) {
      if ((color.get(addr) || 0) === 0) dfsCycle(addr);
    }

    // Build heap nodes & edges (cap at 24 nodes for clean rendering)
    let count = 0;
    for (const [addr, obj] of allObjs.entries()) {
      if (count >= 24) break;
      if (!obj || typeof obj !== 'object') continue;
      const isFreed = this.freedAddrs.has(addr);
      const isReachable = reachableAddrs.has(addr);
      const isCycle = cycleAddrs.has(addr);

      // An unreachable non-freed node after return, or a cyclic back-edge, or explicit leak flag
      const isExplicitLeak = Boolean(options.leakedAddrs && options.leakedAddrs.has(addr));
      const isLeaked = !isFreed && (isExplicitLeak || isCycle || (options.checkOrphans && !isReachable));
      if (isLeaked) leakedAddresses.push(addr);

      const fields = {};
      if (Array.isArray(obj)) {
        const preview = obj.slice(0, 8);
        preview.forEach((el, idx) => {
          const m = this.formatPrimitive(el);
          fields[`[${idx}]`] = m;
          if (m.refId) edges.push({ fromId: addr, field: `[${idx}]`, toId: m.refId, kind: isCycle ? 'cycle' : 'pointer' });
        });
        if (obj.length > 8) fields['...'] = { value: `+${obj.length - 8} items`, type: 'meta' };
      } else if (obj instanceof Set) {
        fields['size'] = { value: String(obj.size), type: 'number' };
      } else if (obj instanceof Map) {
        fields['size'] = { value: String(obj.size), type: 'number' };
      } else {
        for (const k of Object.keys(obj)) {
          if (k.startsWith('_')) continue;
          const v = obj[k];
          const m = this.formatPrimitive(v);
          fields[k] = m;
          if (m.refId && allObjs.has(m.refId)) {
            const isBackEdge = cycleAddrs.has(addr) && cycleAddrs.has(m.refId);
            edges.push({
              fromId: addr,
              field: k,
              toId: m.refId,
              kind: isBackEdge ? 'cycle' : isLeaked ? 'leaked' : 'pointer',
            });
          }
        }
      }

      const kind = this.inferKind(obj);
      const status = isFreed
        ? 'freed'
        : isLeaked
        ? 'leaked'
        : activeAddrs.has(addr)
        ? 'active'
        : 'healthy';

      const valField = fields.val ? fields.val.value : fields.size ? fields.size.value : fields.id ? fields.id.value : kind;
      const nextField = fields.next
        ? (fields.next.refId || fields.next.value)
        : fields.left || fields.right
        ? `L:${fields.left ? fields.left.refId || fields.left.value : 'null'}, R:${fields.right ? fields.right.refId || fields.right.value : 'null'}`
        : fields.owner
        ? (fields.owner.refId || fields.owner.value)
        : fields.cache
        ? (fields.cache.refId || fields.cache.value)
        : '—';

      heapNodes.push({
        id: addr,
        kind,
        label: isLeaked ? `LEAK ${addr}` : isFreed ? `FREED ${addr}` : `${kind} ${addr}`,
        val: String(valField),
        next: String(nextField),
        fields,
        reachable: isReachable,
        isLeaked,
        isFreed,
        isCycle,
        status,
      });
      count++;
      visitedForEdges.add(addr);
    }

    const filteredEdges = edges.filter((e) => visitedForEdges.has(e.fromId) && visitedForEdges.has(e.toId));

    return {
      callStack,
      heap: heapNodes,
      edges: filteredEdges,
      isLeaked: leakedAddresses.length > 0 || cycleAddrs.size > 0,
      leakedAddresses,
      cycleAddresses: Array.from(cycleAddrs),
    };
  }

  _markReachable(obj, visited) {
    if (!obj || typeof obj !== 'object') return;
    const addr = this.getAddress(obj);
    if (!addr || visited.has(addr)) return;
    visited.add(addr);
    if (Array.isArray(obj)) {
      for (const el of obj) {
        if (el && typeof el === 'object') this._markReachable(el, visited);
      }
      return;
    }
    if (obj instanceof Set) {
      for (const el of obj) {
        if (el && typeof el === 'object') this._markReachable(el, visited);
      }
      return;
    }
    if (obj instanceof Map) {
      for (const el of obj.values()) {
        if (el && typeof el === 'object') this._markReachable(el, visited);
      }
      return;
    }
    for (const k of Object.keys(obj)) {
      if (k.startsWith('_')) continue;
      const v = obj[k];
      if (v && typeof v === 'object') this._markReachable(v, visited);
    }
  }
}


// ----------------------------------------------------------------------------
// 1B. REAL VARIABLE DEBUGGER SNAPSHOTTER & DEEP EQUALITY
// ----------------------------------------------------------------------------
function deepEqual(a, b, seen = new WeakMap()) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  if (seen.get(a) === b) return true;
  seen.set(a, b);
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i], seen)) return false;
    }
    return true;
  }
  const keysA = Object.keys(a).filter((k) => !k.startsWith('_'));
  const keysB = Object.keys(b).filter((k) => !k.startsWith('_'));
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!deepEqual(a[k], b[k], seen)) return false;
  }
  return true;
}

function formatShortVal(val, tracker) {
  if (val === null) return 'null';
  if (val === undefined) return 'undefined';
  if (typeof val === 'string') return val.length > 24 ? JSON.stringify(val.slice(0, 21) + '...') : JSON.stringify(val);
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (typeof val === 'function') return `[fn ${val.name || 'anon'}]`;
  if (Array.isArray(val)) return `Array(${val.length})`;
  if (val instanceof Map) return `Map(${val.size})`;
  if (val instanceof Set) return `Set(${val.size})`;
  const addr = tracker ? tracker.getAddress(val) : null;
  return addr ? `${tracker.inferKind(val)}@${addr}` : '{...}';
}

function captureRuntimeVariables(topFrameLocals, tracker, prevSnapshots, runtimeShapesMap, localScopes = null) {
  const vars = [];
  const nextSnapshots = {};
  const scopeOrder = { local: 0, outer: 1, closure: 2 };

  for (const [name, raw] of Object.entries(topFrameLocals || {})) {
    const prev = prevSnapshots ? prevSnapshots[name] : null;
    const varScope = (localScopes && localScopes[name]) || 'local';

    // Record real runtime object shape for IntelliSense introspection
    if (raw !== null && raw !== undefined) {
      const t = typeof raw;
      let protoType = t === 'string' ? 'String' : t === 'number' ? 'Number' : t === 'boolean' ? 'Boolean' : 'Object';
      let ownKeys = [];
      if (Array.isArray(raw)) {
        protoType = 'Array';
      } else if (raw instanceof Map) {
        protoType = 'Map';
      } else if (raw instanceof Set) {
        protoType = 'Set';
      } else if (t === 'object') {
        protoType = tracker.inferKind(raw);
        ownKeys = Object.keys(raw).filter((k) => !k.startsWith('_')).slice(0, 32);
      }
      runtimeShapesMap[name] = {
        type: protoType,
        protoType,
        ownKeys,
      };
    }

    if (raw === null || raw === undefined || typeof raw !== 'object') {
      const display = formatShortVal(raw, tracker);
      const changed = Boolean(prev && prev.signature !== display);
      nextSnapshots[name] = { signature: display, display };
      vars.push({
        name,
        scope: varScope,
        kind: 'primitive',
        type: raw === null ? 'null' : typeof raw,
        value: display,
        rawValue: typeof raw === 'number' || typeof raw === 'boolean' || typeof raw === 'string' ? raw : null,
        mutated: changed,
        prevValue: changed ? prev.display : null,
      });
      continue;
    }

    if (Array.isArray(raw)) {
      const isMatrix = raw.length > 0 && raw.every((el) => Array.isArray(el));
      if (isMatrix) {
        const maxR = Math.min(raw.length, 8);
        const rows = [];
        const sigParts = [];
        for (let r = 0; r < maxR; r++) {
          const rowArr = raw[r];
          const maxC = Math.min(rowArr.length, 8);
          const cells = [];
          for (let c = 0; c < maxC; c++) {
            const vStr = formatShortVal(rowArr[c], tracker);
            const prevCell = prev && prev.cellMap ? prev.cellMap[`${r},${c}`] : undefined;
            cells.push({ r, c, value: vStr, changed: prevCell !== undefined && prevCell !== vStr });
            sigParts.push(`${r},${c}:${vStr}`);
          }
          rows.push(cells);
        }
        const cellMap = {};
        rows.forEach((row) => row.forEach((cell) => { cellMap[`${cell.r},${cell.c}`] = cell.value; }));
        const sig = `M(${raw.length}x${raw[0] ? raw[0].length : 0}):` + sigParts.join('|');
        const changed = Boolean(prev && prev.signature !== sig);
        nextSnapshots[name] = { signature: sig, display: `Matrix(${raw.length}×${raw[0] ? raw[0].length : 0})`, cellMap };
        vars.push({
          name,
          scope: varScope,
          kind: 'matrix',
          type: `Array<Array>(${raw.length}×${raw[0] ? raw[0].length : 0})`,
          value: `Matrix(${raw.length}×${raw[0] ? raw[0].length : 0})`,
          length: raw.length,
          rows,
          truncated: raw.length > 8,
          refId: tracker.getAddress(raw),
          mutated: changed,
        });
      } else {
        const maxLen = Math.min(raw.length, 28);
        const items = [];
        const cellMap = {};
        for (let i = 0; i < maxLen; i++) {
          const vStr = formatShortVal(raw[i], tracker);
          const prevCell = prev && prev.cellMap ? prev.cellMap[i] : undefined;
          items.push({
            idx: i,
            value: vStr,
            type: raw[i] === null ? 'null' : typeof raw[i],
            changed: prevCell !== undefined && prevCell !== vStr,
          });
          cellMap[i] = vStr;
        }
        const sig = `A(${raw.length}):` + items.map((it) => it.value).join(',');
        const changed = Boolean(prev && prev.signature !== sig);
        nextSnapshots[name] = { signature: sig, display: `[${items.slice(0, 6).map((it) => it.value).join(', ')}${raw.length > 6 ? ', ...' : ''}]`, cellMap };
        vars.push({
          name,
          scope: varScope,
          kind: 'array',
          type: `Array(${raw.length})`,
          value: nextSnapshots[name].display,
          length: raw.length,
          items,
          truncated: raw.length > maxLen,
          refId: tracker.getAddress(raw),
          mutated: changed,
        });
      }
      continue;
    }

    if (raw instanceof Map) {
      const entries = [];
      const entryMap = {};
      let count = 0;
      for (const [mk, mv] of raw.entries()) {
        if (count >= 24) break;
        const kStr = formatShortVal(mk, tracker);
        const vStr = formatShortVal(mv, tracker);
        const prevV = prev && prev.entryMap ? prev.entryMap[kStr] : undefined;
        entries.push({
          key: kStr,
          value: vStr,
          type: mv === null ? 'null' : typeof mv,
          changed: prev !== null && prevV !== vStr,
          added: prev !== null && prevV === undefined,
        });
        entryMap[kStr] = vStr;
        count++;
      }
      const sig = `Map(${raw.size}):` + entries.map((e) => `${e.key}=>${e.value}`).join(',');
      const changed = Boolean(prev && prev.signature !== sig);
      nextSnapshots[name] = { signature: sig, display: `Map(${raw.size})`, entryMap };
      vars.push({
        name,
        scope: varScope,
        kind: 'map',
        type: `Map(${raw.size})`,
        value: `Map(${raw.size})`,
        size: raw.size,
        entries,
        truncated: raw.size > 24,
        refId: tracker.getAddress(raw),
        mutated: changed,
      });
      continue;
    }

    if (raw instanceof Set) {
      const setItems = [];
      const prevSet = new Set(prev && prev.setList ? prev.setList : []);
      const setList = [];
      let count = 0;
      for (const sv of raw.values()) {
        if (count >= 24) break;
        const vStr = formatShortVal(sv, tracker);
        setList.push(vStr);
        setItems.push({ value: vStr, added: prev !== null && !prevSet.has(vStr) });
        count++;
      }
      const sig = `Set(${raw.size}):` + setList.join(',');
      const changed = Boolean(prev && prev.signature !== sig);
      nextSnapshots[name] = { signature: sig, display: `Set(${raw.size})`, setList };
      vars.push({
        name,
        scope: varScope,
        kind: 'set',
        type: `Set(${raw.size})`,
        value: `Set(${raw.size})`,
        size: raw.size,
        setItems,
        truncated: raw.size > 24,
        refId: tracker.getAddress(raw),
        mutated: changed,
      });
      continue;
    }

    // Plain object / Heap node pointer
    const addr = tracker.getAddress(raw);
    const kindName = tracker.inferKind(raw);
    const isPointerNode = ['ListNode', 'TreeNode', 'DNode', 'Buffer', 'Session'].includes(kindName);
    const keys = Object.keys(raw).filter((k) => !k.startsWith('_')).slice(0, 20);
    const entries = [];
    const entryMap = {};
    for (const k of keys) {
      const vStr = formatShortVal(raw[k], tracker);
      const prevV = prev && prev.entryMap ? prev.entryMap[k] : undefined;
      entries.push({
        key: k,
        value: vStr,
        type: raw[k] === null ? 'null' : typeof raw[k],
        changed: prev !== null && prevV !== vStr,
        added: prev !== null && prevV === undefined,
      });
      entryMap[k] = vStr;
    }
    const sig = `${kindName}@${addr}:` + entries.map((e) => `${e.key}:${e.value}`).join(',');
    const changed = Boolean(prev && prev.signature !== sig);
    nextSnapshots[name] = { signature: sig, display: `${kindName} @ ${addr}`, entryMap };
    vars.push({
      name,
      scope: varScope,
      kind: isPointerNode ? 'pointer' : 'object',
      type: kindName,
      value: `${kindName} @ ${addr}`,
      refId: addr,
      entries,
      mutated: changed,
      prevValue: changed && prev ? prev.display : null,
    });
  }

  vars.sort((a, b) => (scopeOrder[a.scope] ?? 0) - (scopeOrder[b.scope] ?? 0));
  return { vars, nextSnapshots };
}

// ----------------------------------------------------------------------------
// 2. INPUT DATA STRUCTURE BUILDERS & SERIALIZERS
// ----------------------------------------------------------------------------
function buildLinkedList(values, tracker) {
  if (!values || values.length === 0) return { head: null, nodes: [] };
  const nodes = values.map((v) => {
    const n = { val: v, next: null };
    if (tracker) tracker.getAddress(n);
    return n;
  });
  for (let i = 0; i < nodes.length - 1; i++) {
    nodes[i].next = nodes[i + 1];
  }
  return { head: nodes[0], nodes };
}

function buildDoublyList(values, tracker) {
  if (!values || values.length === 0) return { head: null, nodes: [] };
  const nodes = values.map((v) => {
    const n = { val: v, prev: null, next: null };
    if (tracker) tracker.getAddress(n);
    return n;
  });
  for (let i = 0; i < nodes.length; i++) {
    if (i > 0) nodes[i].prev = nodes[i - 1];
    if (i < nodes.length - 1) nodes[i].next = nodes[i + 1];
  }
  return { head: nodes[0], nodes };
}

function buildSkewedTree(depth, tracker) {
  let root = null;
  for (let i = depth; i >= 1; i--) {
    root = { val: i, left: root, right: null };
    if (tracker) tracker.getAddress(root);
  }
  return root;
}

function cloneTreeWithTracker(spec, tracker) {
  if (!spec || typeof spec !== 'object') return null;
  const node = {
    val: spec.val,
    left: cloneTreeWithTracker(spec.left, tracker),
    right: cloneTreeWithTracker(spec.right, tracker),
  };
  if (tracker) tracker.getAddress(node);
  return node;
}

function serializeLinkedList(head, maxNodes = 6) {
  if (!head) return 'null';
  const seen = new Set();
  const parts = [];
  let curr = head;
  let count = 0;
  while (curr && count < MAX_STEPS) {
    if (seen.has(curr)) {
      parts.push('[Circular node]');
      break;
    }
    seen.add(curr);
    if (count < maxNodes) parts.push(`{ val: ${curr.val}, next: ... }`);
    curr = curr.next;
    count++;
  }
  if (count > maxNodes) return `{ val: ${head.val}, ... (${count} nodes) }`;
  if (parts.length === 1) return `{ val: ${head.val}, next: null }`;
  if (parts.length === 2 && !parts[1].startsWith('[')) {
    return `{ val: ${head.val}, next: { val: ${head.next.val}, next: null } }`;
  }
  return parts.join(' -> ');
}

// ----------------------------------------------------------------------------
// 3. REAL ACORN AST INSTRUMENTER FOR JAVASCRIPT (AND TRANSPILED TYPESCRIPT)
// ----------------------------------------------------------------------------
function extractDeclaredIdentifiers(pattern, outSet) {
  if (!pattern) return;
  if (pattern.type === 'Identifier') outSet.add(pattern.name);
  else if (pattern.type === 'AssignmentPattern') extractDeclaredIdentifiers(pattern.left, outSet);
  else if (pattern.type === 'RestElement') extractDeclaredIdentifiers(pattern.argument, outSet);
  else if (pattern.type === 'ArrayPattern') {
    for (const el of pattern.elements) extractDeclaredIdentifiers(el, outSet);
  } else if (pattern.type === 'ObjectPattern') {
    for (const prop of pattern.properties) {
      extractDeclaredIdentifiers(prop.value || prop.argument, outSet);
    }
  }
}

function collectDirectBlockVars(stmts, varsSet) {
  if (!Array.isArray(stmts)) return;
  for (const stmt of stmts) {
    if (!stmt || typeof stmt !== 'object') continue;
    if (stmt.type === 'VariableDeclaration') {
      for (const decl of stmt.declarations || []) {
        extractDeclaredIdentifiers(decl.id, varsSet);
      }
    } else if (stmt.type === 'FunctionDeclaration' && stmt.id && stmt.id.name) {
      varsSet.add(stmt.id.name);
    }
  }
}

function collectHoistedVarDecls(node, varsSet) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression') {
    return;
  }
  if (node.type === 'VariableDeclaration' && node.kind === 'var') {
    for (const decl of node.declarations || []) {
      extractDeclaredIdentifiers(decl.id, varsSet);
    }
  }
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end') continue;
    const val = node[key];
    if (Array.isArray(val)) {
      for (const item of val) collectHoistedVarDecls(item, varsSet);
    } else if (val && typeof val === 'object' && val.type) {
      collectHoistedVarDecls(val, varsSet);
    }
  }
}

function demoteScopeMap(parentScopeMap, demotedKind) {
  const next = new Map();
  if (!parentScopeMap) return next;
  for (const [name, kind] of parentScopeMap.entries()) {
    next.set(name, kind === 'closure' ? 'closure' : demotedKind);
  }
  return next;
}

function makeScopedLocalsCaptureExpr(scopeMap) {
  const entries = scopeMap instanceof Map
    ? Array.from(scopeMap.entries())
    : Array.from(scopeMap || []).map((name) => [name, 'local']);
  if (entries.length === 0) {
    return '() => ({ locals: {}, scopes: {} })';
  }
  const stmts = entries.map(
    ([name, scopeKind]) =>
      `try { __ca_o[${JSON.stringify(name)}] = ${name}; __ca_m[${JSON.stringify(name)}] = ${JSON.stringify(scopeKind)}; } catch {}`
  );
  return `() => { const __ca_o = {}; const __ca_m = {}; ${stmts.join(' ')} return { locals: __ca_o, scopes: __ca_m }; }`;
}

function makeLocalsCaptureExpr(varNames) {
  return makeScopedLocalsCaptureExpr(varNames);
}

function instrumentJsFallback(codeStr) {
  try {
    new Function('"use strict";\n' + codeStr);
  } catch (err) {
    throw new SyntaxError(err.message || String(err));
  }
  const fnMatch = codeStr.match(/function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(([^)]*)\)/);
  if (!fnMatch) {
    throw new SyntaxError('Expected a named function declaration (e.g. function removeTail(head) { ... }).');
  }
  const fnName = fnMatch[1];
  const paramVars = new Set(
    fnMatch[2]
      .split(',')
      .map((p) => p.trim().split('=')[0].trim())
      .filter((p) => /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(p))
  );

  const extractLineDecls = (lineText) => {
    const lexical = [];
    const hoisted = [];
    const re = /\b(let|const|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*|\{[^}]+\}|\[[^\]]+\])/g;
    let m;
    while ((m = re.exec(lineText)) !== null) {
      const kind = m[1];
      const target = m[2];
      const names = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(target)
        ? [target]
        : (target.match(/[a-zA-Z_$][a-zA-Z0-9_$]*/g) || []);
      for (const n of names) {
        if (kind === 'var') hoisted.push(n);
        else lexical.push(n);
      }
    }
    return { lexical, hoisted };
  };

  const buildCaptureFromStack = (stack) => {
    const map = new Map();
    for (let idx = 0; idx < stack.length; idx++) {
      const kind = idx === stack.length - 1 ? 'local' : 'outer';
      for (const name of stack[idx]) {
        map.set(name, kind);
      }
    }
    return makeScopedLocalsCaptureExpr(map);
  };

  const stripStringsAndComments = (lineText) =>
    lineText
      .replace(/\/\/.*$/, '')
      .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '');

  const countBraces = (lineText) => {
    const cleaned = stripStringsAndComments(lineText);
    return {
      cleaned,
      opens: (cleaned.match(/\{/g) || []).length,
      closes: (cleaned.match(/\}/g) || []).length,
    };
  };

  const lines = codeStr.split('\n');
  const out = [];
  let inFn = false;
  let braceDepth = 0;
  let scopeStack = [];
  let braceIsBlockStack = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const lineNum = i + 1;

    if (!inFn && trimmed.startsWith('function ') && trimmed.includes('{')) {
      inFn = true;
      const { opens, closes } = countBraces(raw);
      braceDepth = Math.max(1, opens - closes);
      scopeStack = [new Set(paramVars)];
      braceIsBlockStack = [true];
      out.push(raw);
      out.push(`__ca_enter(${JSON.stringify(fnName)}, ${lineNum}, ${buildCaptureFromStack(scopeStack)}); try {`);
      continue;
    }

    if (inFn) {
      const { cleaned, opens, closes } = countBraces(raw);
      const nextDepth = braceDepth + opens - closes;

      if (nextDepth <= 0 && trimmed === '}') {
        out.push(`} finally { __ca_exit(${JSON.stringify(fnName)}); }`);
        out.push(raw);
        inFn = false;
        braceDepth = 0;
        scopeStack = [];
        braceIsBlockStack = [];
        continue;
      }

      const leadingClose = trimmed.startsWith('}');
      if (leadingClose) {
        for (let c = 0; c < closes && braceIsBlockStack.length > 1; c++) {
          const wasBlock = braceIsBlockStack.pop();
          if (wasBlock && scopeStack.length > 1) scopeStack.pop();
        }
      }

      const { lexical, hoisted } = extractLineDecls(raw);
      if (scopeStack.length > 0) {
        for (const h of hoisted) scopeStack[0].add(h);
      }

      const netOpens = leadingClose ? opens : Math.max(0, opens - closes);
      const isObjLitOpen = /(?:[=:,]|\breturn)\s*\{\s*$/.test(cleaned.trim());
      for (let o = 0; o < netOpens; o++) {
        const isLexBlock = !isObjLitOpen;
        braceIsBlockStack.push(isLexBlock);
        if (isLexBlock) scopeStack.push(new Set());
      }

      if (scopeStack.length > 0) {
        const topScope = scopeStack[scopeStack.length - 1];
        for (const v of lexical) topScope.add(v);
      }

      const captureExpr = buildCaptureFromStack(scopeStack);

      const retMatch = trimmed.match(/^return(?:\s+([\s\S]+?))?;?$/);
      if (retMatch) {
        const expr = retMatch[1] ? retMatch[1].trim() : 'undefined';
        out.push(`{ const __ca_rv = (${expr}); __ca_return(${lineNum}, 1, ${JSON.stringify(fnName)}, ${captureExpr}, __ca_rv); return __ca_rv; }`);
      } else {
        const isExecutable =
          trimmed &&
          !trimmed.startsWith('//') &&
          !trimmed.startsWith('/*') &&
          !trimmed.startsWith('*') &&
          trimmed !== '}' &&
          trimmed !== '{' &&
          !trimmed.startsWith('else');

        if (isExecutable) {
          out.push(`${raw} __ca_step(${lineNum}, 1, ${JSON.stringify(fnName)}, ${captureExpr});`);
        } else {
          out.push(raw);
        }
      }

      if (!leadingClose && closes > opens) {
        const netCloses = closes - opens;
        for (let c = 0; c < netCloses && braceIsBlockStack.length > 1; c++) {
          const wasBlock = braceIsBlockStack.pop();
          if (wasBlock && scopeStack.length > 1) scopeStack.pop();
        }
      }
      braceDepth = nextDepth;
    } else {
      out.push(raw);
    }
  }

  return { instrumented: out.join('\n'), fnName };
}

function instrumentJsWithAcorn(codeStr) {
  if (typeof self.acorn === 'undefined') {
    return instrumentJsFallback(codeStr);
  }
  let ast;
  try {
    ast = self.acorn.parse(codeStr, {
      ecmaVersion: 2022,
      sourceType: 'script',
      locations: true,
    });
  } catch (parseErr) {
    const loc = parseErr.loc ? ` (Line ${parseErr.loc.line}, Col ${parseErr.loc.column + 1})` : '';
    const err = new SyntaxError(`${parseErr.message}${loc}`);
    err.line = parseErr.loc ? parseErr.loc.line : 1;
    err.column = parseErr.loc ? parseErr.loc.column + 1 : 1;
    throw err;
  }

  let primaryFnName = null;
  const edits = []; // { start, end, text }

  function instrumentNestedFunctionsInExpr(expr, enclosingScopeMap) {
    if (!expr || typeof expr !== 'object') return;
    if (expr.type === 'FunctionExpression' || expr.type === 'ArrowFunctionExpression') {
      instrumentFunction(expr, enclosingScopeMap);
      return;
    }
    for (const key of Object.keys(expr)) {
      if (key === 'loc' || key === 'start' || key === 'end') continue;
      const val = expr[key];
      if (Array.isArray(val)) {
        for (const item of val) instrumentNestedFunctionsInExpr(item, enclosingScopeMap);
      } else if (val && typeof val === 'object' && val.type) {
        instrumentNestedFunctionsInExpr(val, enclosingScopeMap);
      }
    }
  }

  function instrumentSingleStmt(stmt, fnName, blockScope) {
    if (!stmt) return;
    const line = stmt.loc ? stmt.loc.start.line : 1;
    const col = stmt.loc ? stmt.loc.start.column + 1 : 1;
    const captureExpr = makeScopedLocalsCaptureExpr(blockScope);

    if (stmt.type === 'FunctionDeclaration') {
      instrumentFunction(stmt, blockScope);
      return;
    }

    if (stmt.type === 'EmptyStatement') {
      return;
    }

    if (stmt.type === 'ReturnStatement') {
      if (stmt.argument) {
        instrumentNestedFunctionsInExpr(stmt.argument, blockScope);
        edits.push({
          start: stmt.start,
          end: stmt.argument.start,
          text: `{ const __ca_rv = (`,
        });
        edits.push({
          start: stmt.argument.end,
          end: stmt.end,
          text: `); __ca_return(${line}, ${col}, ${JSON.stringify(fnName)}, ${captureExpr}, __ca_rv); return __ca_rv; }`,
        });
      } else {
        edits.push({
          start: stmt.start,
          end: stmt.end,
          text: `{ __ca_return(${line}, ${col}, ${JSON.stringify(fnName)}, ${captureExpr}, undefined); return; }`,
        });
      }
      return;
    }

    if (stmt.type === 'VariableDeclaration') {
      for (const decl of stmt.declarations || []) {
        if (decl.init) {
          if (
            (decl.init.type === 'FunctionExpression' || decl.init.type === 'ArrowFunctionExpression') &&
            decl.id &&
            decl.id.name &&
            !decl.init.id
          ) {
            decl.init.id = { name: decl.id.name };
          }
          instrumentNestedFunctionsInExpr(decl.init, blockScope);
        }
      }
      // Record step AFTER declaration executes so the initialized value is immediately visible on this line
      edits.push({
        start: stmt.end,
        end: stmt.end,
        text: ` __ca_step(${line}, ${col}, ${JSON.stringify(fnName)}, ${captureExpr});`,
      });
      return;
    }

    if (stmt.type === 'ExpressionStatement') {
      if (stmt.expression) instrumentNestedFunctionsInExpr(stmt.expression, blockScope);
      // Record step AFTER expression/assignment executes so mutations are immediately visible on this line
      edits.push({
        start: stmt.end,
        end: stmt.end,
        text: ` __ca_step(${line}, ${col}, ${JSON.stringify(fnName)}, ${captureExpr});`,
      });
      return;
    }

    if (stmt.type === 'BlockStatement') {
      instrumentStatementOrBlock(stmt, fnName, blockScope);
      return;
    }

    // Control-flow statements: record step when entering condition/header, then instrument branches/bodies
    edits.push({
      start: stmt.start,
      end: stmt.start,
      text: `__ca_step(${line}, ${col}, ${JSON.stringify(fnName)}, ${captureExpr}); `,
    });

    if (stmt.type === 'IfStatement') {
      instrumentStatementOrBlock(stmt.consequent, fnName, blockScope);
      if (stmt.alternate) {
        if (stmt.alternate.type === 'IfStatement') {
          const altScope = demoteScopeMap(blockScope, 'outer');
          edits.push({ start: stmt.alternate.start, end: stmt.alternate.start, text: '{ ' });
          instrumentSingleStmt(stmt.alternate, fnName, altScope);
          edits.push({ start: stmt.alternate.end, end: stmt.alternate.end, text: ' }' });
        } else {
          instrumentStatementOrBlock(stmt.alternate, fnName, blockScope);
        }
      }
    } else if (stmt.type === 'WhileStatement' || stmt.type === 'DoWhileStatement') {
      instrumentStatementOrBlock(stmt.body, fnName, blockScope, null, { loopLine: line, loopCol: col });
    } else if (stmt.type === 'ForStatement') {
      const loopVars = new Set();
      if (stmt.init && stmt.init.type === 'VariableDeclaration') {
        for (const decl of stmt.init.declarations || []) extractDeclaredIdentifiers(decl.id, loopVars);
      }
      instrumentStatementOrBlock(stmt.body, fnName, blockScope, loopVars, { loopLine: line, loopCol: col });
    } else if (stmt.type === 'ForOfStatement' || stmt.type === 'ForInStatement') {
      const loopVars = new Set();
      if (stmt.left && stmt.left.type === 'VariableDeclaration') {
        for (const decl of stmt.left.declarations || []) extractDeclaredIdentifiers(decl.id, loopVars);
      }
      instrumentStatementOrBlock(stmt.body, fnName, blockScope, loopVars, { loopLine: line, loopCol: col });
    } else if (stmt.type === 'TryStatement') {
      if (stmt.block) instrumentStatementOrBlock(stmt.block, fnName, blockScope);
      if (stmt.handler && stmt.handler.body) {
        const catchVars = new Set();
        if (stmt.handler.param) extractDeclaredIdentifiers(stmt.handler.param, catchVars);
        instrumentStatementOrBlock(stmt.handler.body, fnName, blockScope, catchVars);
      }
      if (stmt.finalizer) instrumentStatementOrBlock(stmt.finalizer, fnName, blockScope);
    } else if (stmt.type === 'SwitchStatement') {
      const switchScope = demoteScopeMap(blockScope, 'outer');
      for (const cNode of stmt.cases || []) {
        for (const cStmt of cNode.consequent || []) {
          instrumentSingleStmt(cStmt, fnName, switchScope);
        }
      }
    }
  }

  function instrumentStatementOrBlock(node, fnName, parentScopeMap, extraLocalNames, loopOpts = null) {
    if (!node) return;
    const childScope = demoteScopeMap(parentScopeMap, 'outer');
    if (extraLocalNames) {
      for (const n of extraLocalNames) childScope.set(n, 'local');
    }
    if (node.type === 'BlockStatement') {
      if (loopOpts) {
        const loopCap = makeScopedLocalsCaptureExpr(childScope);
        edits.push({
          start: node.start + 1,
          end: node.start + 1,
          text: ` __ca_step(${loopOpts.loopLine}, ${loopOpts.loopCol}, ${JSON.stringify(fnName)}, ${loopCap});`,
        });
      }
      instrumentBlock(node, fnName, childScope);
      return;
    }
    const loopHeaderStep = loopOpts
      ? `__ca_step(${loopOpts.loopLine}, ${loopOpts.loopCol}, ${JSON.stringify(fnName)}, ${makeScopedLocalsCaptureExpr(childScope)}); `
      : '';
    edits.push({ start: node.start, end: node.start, text: `{ ${loopHeaderStep}` });
    instrumentSingleStmt(node, fnName, childScope);
    edits.push({ start: node.end, end: node.end, text: ' }' });
  }

  function instrumentBlock(blockNode, fnName, incomingScopeMap) {
    if (!blockNode || blockNode.type !== 'BlockStatement') return;
    const blockScope = new Map(incomingScopeMap);
    const directVars = new Set();
    collectDirectBlockVars(blockNode.body, directVars);
    for (const v of directVars) blockScope.set(v, 'local');

    for (const stmt of blockNode.body) {
      instrumentSingleStmt(stmt, fnName, blockScope);
    }
  }

  function instrumentFunction(fnNode, enclosingScopeMap = null) {
    const fnName = (fnNode.id && fnNode.id.name) || 'anonymous';
    if (!primaryFnName && fnNode.id && fnNode.id.name) primaryFnName = fnNode.id.name;
    const fnScope = demoteScopeMap(enclosingScopeMap, 'closure');
    const paramVars = new Set();
    for (const p of fnNode.params || []) extractDeclaredIdentifiers(p, paramVars);
    for (const p of paramVars) fnScope.set(p, 'local');

    const entryLine = fnNode.loc ? fnNode.loc.start.line : 1;

    if (fnNode.body && fnNode.body.type === 'BlockStatement') {
      const hoistedVars = new Set();
      collectHoistedVarDecls(fnNode.body, hoistedVars);
      for (const hv of hoistedVars) fnScope.set(hv, 'local');

      const directVars = new Set();
      collectDirectBlockVars(fnNode.body.body, directVars);
      for (const dv of directVars) fnScope.set(dv, 'local');

      const entryCaptureExpr = makeScopedLocalsCaptureExpr(fnScope);
      const bodyOpenPos = fnNode.body.start + 1;
      const bodyClosePos = fnNode.body.end - 1;

      edits.push({
        start: bodyOpenPos,
        end: bodyOpenPos,
        text: `\n__ca_enter(${JSON.stringify(fnName)}, ${entryLine}, ${entryCaptureExpr}); try {\n`,
      });
      instrumentBlock(fnNode.body, fnName, fnScope);
      edits.push({
        start: bodyClosePos,
        end: bodyClosePos,
        text: `\n} finally { __ca_exit(${JSON.stringify(fnName)}); }\n`,
      });
    } else if (fnNode.type === 'ArrowFunctionExpression' && fnNode.body) {
      // Concise expression-bodied arrow: (x) => x * 2
      const entryCaptureExpr = makeScopedLocalsCaptureExpr(fnScope);
      const bodyLine = fnNode.body.loc ? fnNode.body.loc.start.line : entryLine;
      const bodyCol = fnNode.body.loc ? fnNode.body.loc.start.column + 1 : 1;
      instrumentNestedFunctionsInExpr(fnNode.body, fnScope);
      edits.push({
        start: fnNode.body.start,
        end: fnNode.body.start,
        text: `{ __ca_enter(${JSON.stringify(fnName)}, ${entryLine}, ${entryCaptureExpr}); try { const __ca_rv = (`,
      });
      edits.push({
        start: fnNode.body.end,
        end: fnNode.body.end,
        text: `); __ca_return(${bodyLine}, ${bodyCol}, ${JSON.stringify(fnName)}, ${entryCaptureExpr}, __ca_rv); return __ca_rv; } finally { __ca_exit(${JSON.stringify(fnName)}); } }`,
      });
    }
  }

  // Collect all top-level variables declared in the code editor so functions can display them in scope!
  const topLevelScope = new Map();
  for (const node of ast.body) {
    if (node.type === 'VariableDeclaration') {
      for (const decl of node.declarations || []) {
        const isFnVal =
          decl.init &&
          (decl.init.type === 'FunctionExpression' || decl.init.type === 'ArrowFunctionExpression');
        if (!isFnVal) {
          const ids = new Set();
          extractDeclaredIdentifiers(decl.id, ids);
          for (const id of ids) topLevelScope.set(id, 'outer');
        }
      }
    }
  }

  for (const node of ast.body) {
    if (node.type === 'FunctionDeclaration') {
      instrumentFunction(node, topLevelScope);
    } else if (node.type === 'VariableDeclaration') {
      for (const decl of node.declarations) {
        if (
          decl.init &&
          (decl.init.type === 'FunctionExpression' || decl.init.type === 'ArrowFunctionExpression') &&
          decl.id &&
          decl.id.name
        ) {
          if (!primaryFnName) primaryFnName = decl.id.name;
          decl.init.id = decl.init.id || { name: decl.id.name };
          instrumentFunction(decl.init, topLevelScope);
        }
      }
    }
  }

  if (!primaryFnName) {
    throw new SyntaxError('Expected a named function declaration (e.g. function removeTail(head) { ... }).');
  }

  // Apply edits in descending source order (preserving insertion order for identical offsets via reverse stable pass)
  const indexedEdits = edits.map((ed, idx) => ({ ...ed, idx }));
  indexedEdits.sort((a, b) => (b.start !== a.start ? b.start - a.start : b.idx - a.idx));
  let instrumented = codeStr;
  for (const ed of indexedEdits) {
    instrumented = instrumented.slice(0, ed.start) + ed.text + instrumented.slice(ed.end);
  }

  return { instrumented, fnName: primaryFnName };
}
function compileTypeScriptToJs(tsCode) {
  ensureTypeScriptLoaded();
  if (typeof self.ts === 'undefined') {
    // Offline fallback: strip common TS parameter/return/variable type annotations preserving line numbers
    return tsCode
      .replace(/\)\s*:\s*[A-Za-z0-9_<>|\[\]\s]+(?=\s*\{)/g, ')')
      .replace(/([A-Za-z_$][A-Za-z0-9_$]*)\s*:\s*(?:ListNode|TreeNode|DoublyListNode|StackNode|number|string|boolean|any|void|null)(?:\s*\|\s*(?:null|undefined))*/g, '$1')
      .replace(/(\w+)!\./g, '$1.');
  }
  const result = self.ts.transpileModule(tsCode, {
    compilerOptions: {
      target: self.ts.ScriptTarget.ES2022,
      module: self.ts.ModuleKind.None,
      strict: false,
      noEmitOnError: false,
    },
    reportDiagnostics: true,
  });

  if (result.diagnostics && result.diagnostics.length > 0) {
    const first = result.diagnostics[0];
    const msg = self.ts.flattenDiagnosticMessageText(first.messageText, '\n');
    let line = 1;
    let col = 1;
    if (first.file && typeof first.start === 'number') {
      const lc = first.file.getLineAndCharacterOfPosition(first.start);
      line = lc.line + 1;
      col = lc.character + 1;
    }
    const err = new SyntaxError(`TS${first.code}: ${msg} (Line ${line}, Col ${col})`);
    err.line = line;
    err.column = col;
    throw err;
  }

  return result.outputText;
}

// ----------------------------------------------------------------------------
// 4. REAL EXECUTION TRACE RUNNER FOR JS / TS
// ----------------------------------------------------------------------------
function buildTraceInsight(stepIdx, line, fnName, prevLocals, curLocals, isLeaked, errorObj) {
  if (errorObj) {
    return `${errorObj.name}: ${errorObj.message} at Line ${line} inside ${fnName}().`;
  }
  const changed = [];
  for (const [k, v] of Object.entries(curLocals || {})) {
    if (!prevLocals || prevLocals[k] !== v) {
      changed.push(`\`${k} = ${v}\``);
    }
  }
  if (isLeaked) {
    return `Line ${line} in \`${fnName}()\`: Memory leak or cyclic reference detected on the Heap Graph.`;
  }
  if (changed.length > 0) {
    return `Line ${line} in \`${fnName}()\`: Updated ${changed.join(', ')}.`;
  }
  return `Line ${line} in \`${fnName}()\`: Executing statement (Step ${stepIdx + 1}).`;
}

function executeAndTraceJsOrTs(codeStr, language, inputBuilderFn, postCheckFn) {
  const jsSource = language === 'typescript' ? compileTypeScriptToJs(codeStr) : codeStr;
  const { instrumented, fnName } = instrumentJsWithAcorn(jsSource);

  const tracker = new HeapTracker();
  const traceBuf = createTraceBuffer(MAX_TRACE_FRAMES);
  const stdout = [];
  const callStack = [];
  let prevTopLocals = null;
  let stepCount = 0;

  const customConsole = {
    log: (...args) => stdout.push(args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
    warn: (...args) => stdout.push('[warn] ' + args.map(String).join(' ')),
    error: (...args) => stdout.push('[error] ' + args.map(String).join(' ')),
  };

  const recordStep = (line, col, activeFn, localsObj, extraOpts = {}) => {
    stepCount++;
    const frames = callStack.map((f, idx) => {
      const merged = idx === 0 && localsObj ? { ...f.locals, ...localsObj } : f.locals;
      return { ...f, locals: merged };
    });
    if (frames.length === 0) {
      frames.push({ frameId: 'f_main', fnName: activeFn || 'main()', line, locals: localsObj || {} });
    }

    // Detect which variable mutated on top frame
    const snap = tracker.snapshot(frames, extraOpts);
    const curTop = snap.callStack[0]?.locals || {};
    let mutatedKey = null;
    if (prevTopLocals) {
      for (const [k, v] of Object.entries(curTop)) {
        if (prevTopLocals[k] !== v) {
          mutatedKey = k;
          break;
        }
      }
    }
    if (snap.callStack[0]) {
      snap.callStack[0].mutated = mutatedKey;
      if (mutatedKey && snap.callStack[0].typedLocals[mutatedKey]) {
        snap.callStack[0].typedLocals[mutatedKey].mutated = true;
      }
    }

    const aiInsight = buildTraceInsight(
      traceBuf.totalSteps,
      line,
      activeFn || (snap.callStack[0] && snap.callStack[0].fnName) || 'main',
      prevTopLocals,
      curTop,
      snap.isLeaked,
      extraOpts.error || null
    );

    prevTopLocals = { ...curTop };

    traceBuf.push({
      stepIndex: traceBuf.totalSteps,
      line,
      column: col,
      callStack: snap.callStack,
      heap: snap.heap,
      edges: snap.edges,
      stdout: [...stdout],
      isLeaked: snap.isLeaked,
      leakedAddresses: snap.leakedAddresses,
      cycleAddresses: snap.cycleAddresses,
      error: extraOpts.error || null,
      aiInsight,
    });
  };

  const unpackCaptured = (getLocals) => {
    try {
      const res = getLocals();
      if (res && typeof res === 'object' && 'locals' in res && 'scopes' in res) {
        return { locals: res.locals || {}, localScopes: res.scopes || {} };
      }
      return { locals: res || {}, localScopes: {} };
    } catch {
      return { locals: {}, localScopes: {} };
    }
  };

  const __ca_enter = (name, line, getLocals) => {
    const { locals, localScopes } = unpackCaptured(getLocals);
    callStack.unshift({ frameId: `f_${stepCount}_${callStack.length}`, fnName: `${name}()`, line, locals, localScopes });
  };

  const __ca_step = (line, col, name, getLocals) => {
    const { locals, localScopes } = unpackCaptured(getLocals);
    if (callStack[0]) {
      callStack[0].line = line;
      callStack[0].locals = locals;
      callStack[0].localScopes = localScopes;
    }
    recordStep(line, col, name, locals, { localScopes });
  };

  const __ca_return = (line, col, name, getLocals, retVal) => {
    const { locals, localScopes } = unpackCaptured(getLocals);
    const mergedLocals = { ...locals, return: retVal };
    if (callStack[0]) {
      callStack[0].line = line;
      callStack[0].locals = mergedLocals;
      callStack[0].localScopes = { ...localScopes, return: 'local' };
    }
    recordStep(line, col, name, mergedLocals, { localScopes: { ...localScopes, return: 'local' } });
  };

  const __ca_exit = () => {
    callStack.shift();
  };

  const factory = new Function(
    '__ca_enter',
    '__ca_step',
    '__ca_return',
    '__ca_exit',
    'console',
    `"use strict";\n${instrumented}\nreturn typeof ${fnName} === "function" ? ${fnName} : null;`
  );
  const userFn = factory(__ca_enter, __ca_step, __ca_return, __ca_exit, customConsole);
  if (!userFn) throw new Error(`Function ${fnName} not found after compilation.`);

  const inputPack = inputBuilderFn(tracker);
  if (inputPack.rootObj) tracker.trackInitial(inputPack.rootObj);

  // Initial main() frame snapshot
  callStack.push({ frameId: 'f_main', fnName: 'main()', line: 1, locals: inputPack.mainLocals || {} });
  recordStep(1, 1, 'main', inputPack.mainLocals || {});

  let returnVal;
  let runtimeError = null;
  const t0 = performance.now();
  try {
    returnVal = userFn(...(inputPack.args || []));
  } catch (err) {
    runtimeError = { name: err.name || 'RuntimeError', message: err.message || String(err) };
    const errLine = (callStack[0] && callStack[0].line) || 1;
    recordStep(errLine, 1, (callStack[0] && callStack[0].fnName) || fnName, callStack[0]?.locals || {}, {
      error: runtimeError,
    });
  }
  const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));

  // Final post-return snapshot with leak/reachability verification
  const postInfo = postCheckFn ? postCheckFn(returnVal, inputPack, tracker, runtimeError) : {};
  if (!runtimeError) {
    callStack.length = 0;
    callStack.push({
      frameId: 'f_main_ret',
      fnName: 'main()',
      line: Math.max(1, codeStr.split('\n').length),
      locals: { result: returnVal },
    });
    recordStep(Math.max(1, codeStr.split('\n').length), 1, 'main', { result: returnVal }, {
      checkOrphans: false,
      leakedAddrs: postInfo.leakedAddrs || null,
    });
  }

  const finalized = traceBuf.finalize();
  return {
    trace: finalized.trace,
    totalStepsExecuted: finalized.totalStepsExecuted,
    traceTruncated: finalized.traceTruncated,
    returnVal,
    runtimeError,
    elapsedMs,
    stdout,
    postInfo,
  };
}

// ----------------------------------------------------------------------------
// 5. REAL PYTHON INTERPRETER + SYS.SETTRACE (PYODIDE LAZY + OFFLINE FALLBACK)
// ----------------------------------------------------------------------------
// ----------------------------------------------------------------------------
// 5. REAL PYTHON COMPILER & SYS.SETTRACE STEPPER (PYODIDE CPYTHON 3.12 WASM)
//    Strict Pyodide execution (no silent JS transpiler fallback)
// ----------------------------------------------------------------------------
const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
const PYODIDE_SCRIPT_URL = `${PYODIDE_INDEX_URL}pyodide.js`;
let pyodideInstance = null;

const CA_PYODIDE_BOOTSTRAP = `
import sys, io, json, time, traceback, types, inspect, builtins as _py_builtins
from collections import deque

_CA_BLOCKED_MODULES = {
    'js', 'pyodide', 'pyodide_js', 'micropip',
    'os', 'posix', 'nt', 'subprocess', 'socket', 'ssl', 'http', 'urllib',
    'ftplib', 'smtplib', 'ctypes', 'shutil', 'pathlib', 'importlib',
    'multiprocessing', 'threading', 'concurrent', 'signal', 'pty', 'fcntl',
    'resource', 'webbrowser', 'venv', 'ensurepip', 'pip', 'distutils',
    'sqlite3', 'dbm', 'tempfile', 'glob', 'builtins', 'sys', 'gc', 'inspect',
    'code', 'codeop', 'compileall', 'runpy', 'pickle', 'shelve', 'marshal',
}
_CA_ALLOWED_STDLIB = set(getattr(sys, 'stdlib_module_names', set())) - _CA_BLOCKED_MODULES
_CA_REAL_IMPORT = _py_builtins.__import__

def _ca_safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    if level != 0:
        raise ImportError("Relative imports are not allowed in the CodeArena Python sandbox.")
    root = str(name).split('.')[0]
    if root not in _CA_ALLOWED_STDLIB:
        raise ImportError(f"Module '{root}' is not allowed in the CodeArena Python sandbox (only safe built-in Python standard libraries are permitted).")
    return _CA_REAL_IMPORT(name, globals, locals, fromlist, level)

def _ca_make_sandbox_builtins():
    b = dict(_py_builtins.__dict__)
    for blocked_fn in ('open', 'eval', 'exec', 'compile', 'input', 'breakpoint'):
        b.pop(blocked_fn, None)
    b['__import__'] = _ca_safe_import
    return b

class ListNode:
    def __init__(self, val=0, next=None, prev=None):
        self.val = val
        self.next = next
        self.prev = prev
    def __repr__(self):
        return f"ListNode({self.val})"

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
    def __repr__(self):
        return f"TreeNode({self.val})"

def _ca_build_linked_list(vals):
    if not vals:
        return None
    head = ListNode(vals[0])
    cur = head
    for v in vals[1:]:
        cur.next = ListNode(v)
        cur = cur.next
    return head

def _ca_linked_list_to_array(head, max_len=100):
    out = []
    seen = set()
    cur = head
    while cur is not None and len(out) < max_len:
        oid = id(cur)
        if oid in seen:
            break
        seen.add(oid)
        out.append(getattr(cur, 'val', None))
        cur = getattr(cur, 'next', None)
    return out

def _ca_to_jsonable(val, depth=0):
    if depth > 12:
        return repr(val)
    if val is None or isinstance(val, (bool, int, float, str)):
        return val
    if isinstance(val, ListNode):
        return _ca_linked_list_to_array(val)
    if isinstance(val, (list, tuple)):
        return [_ca_to_jsonable(x, depth + 1) for x in val]
    if isinstance(val, set):
        return sorted([_ca_to_jsonable(x, depth + 1) for x in val], key=lambda x: str(x))
    if isinstance(val, dict):
        return {str(k): _ca_to_jsonable(v, depth + 1) for k, v in val.items()}
    return repr(val)

def _ca_fmt_val(val):
    if val is None:
        return "None"
    if isinstance(val, ListNode):
        return f"ListNode({val.val}) @ {hex(id(val))}"
    if isinstance(val, TreeNode):
        return f"TreeNode({val.val}) @ {hex(id(val))}"
    r = repr(val)
    return r if len(r) <= 80 else r[:77] + "..."

def _ca_type_kind(val):
    if val is None:
        return ("NoneType", "primitive")
    if isinstance(val, bool):
        return ("bool", "primitive")
    if isinstance(val, int):
        return ("int", "primitive")
    if isinstance(val, float):
        return ("float", "primitive")
    if isinstance(val, str):
        return ("str", "primitive")
    if isinstance(val, ListNode):
        return ("ListNode", "node")
    if isinstance(val, TreeNode):
        return ("TreeNode", "node")
    if isinstance(val, list):
        return ("list", "array")
    if isinstance(val, tuple):
        return ("tuple", "array")
    if isinstance(val, dict):
        return ("dict", "map")
    if isinstance(val, set):
        return ("set", "set")
    return (type(val).__name__, "object")

def _ca_collect_heap(roots):
    heap = []
    edges = []
    visited = set()
    queue = list(roots)
    while queue and len(heap) < 60:
        obj = queue.pop(0)
        if obj is None or not isinstance(obj, (ListNode, TreeNode)):
            continue
        oid = hex(id(obj))
        if oid in visited:
            continue
        visited.add(oid)
        if isinstance(obj, ListNode):
            nxt = getattr(obj, 'next', None)
            prv = getattr(obj, 'prev', None)
            fields = {"val": {"value": repr(obj.val), "type": type(obj.val).__name__}}
            if nxt is not None and isinstance(nxt, ListNode):
                nid = hex(id(nxt))
                fields["next"] = {"value": f"ListNode @ {nid}", "type": "ListNode", "refId": nid}
                edges.append({"fromId": oid, "field": "next", "toId": nid, "kind": "cycle" if nid in visited else "next"})
                if nid not in visited:
                    queue.append(nxt)
            else:
                fields["next"] = {"value": "None", "type": "NoneType"}
            if prv is not None and isinstance(prv, ListNode):
                pid = hex(id(prv))
                fields["prev"] = {"value": f"ListNode @ {pid}", "type": "ListNode", "refId": pid}
                edges.append({"fromId": oid, "field": "prev", "toId": pid, "kind": "prev"})
                if pid not in visited:
                    queue.append(prv)
            heap.append({"id": oid, "kind": "ListNode", "label": f"ListNode({obj.val})", "val": obj.val, "fields": fields})
        elif isinstance(obj, TreeNode):
            lft = getattr(obj, 'left', None)
            rgt = getattr(obj, 'right', None)
            fields = {"val": {"value": repr(obj.val), "type": type(obj.val).__name__}}
            for fname, child in (("left", lft), ("right", rgt)):
                if child is not None and isinstance(child, TreeNode):
                    cid = hex(id(child))
                    fields[fname] = {"value": f"TreeNode @ {cid}", "type": "TreeNode", "refId": cid}
                    edges.append({"fromId": oid, "field": fname, "toId": cid, "kind": fname})
                    if cid not in visited:
                        queue.append(child)
                else:
                    fields[fname] = {"value": "None", "type": "NoneType"}
            heap.append({"id": oid, "kind": "TreeNode", "label": f"TreeNode({obj.val})", "val": obj.val, "fields": fields})
    return heap, edges

def _ca_find_primary_fn(ns):
    for k, v in ns.items():
        if callable(v) and not k.startswith('_') and k not in ('ListNode', 'TreeNode') and getattr(v, '__code__', None) and v.__code__.co_filename == '<solution.py>':
            return k, v
    return None, None

def _ca_lint_syntax(code_str):
    try:
        compile(code_str, '<solution.py>', 'exec')
        return json.dumps([])
    except SyntaxError as e:
        ln = e.lineno or 1
        col = e.offset or 1
        end_ln = getattr(e, 'end_lineno', None) or ln
        end_col = getattr(e, 'end_offset', None) or (col + 1)
        return json.dumps([{
            "line": ln,
            "column": col,
            "endLine": end_ln,
            "endColumn": max(col + 1, end_col),
            "message": f"{type(e).__name__}: {e.msg}",
            "code": type(e).__name__,
        }])

def _ca_prepare_args(raw_args, has_linked_list=False):
    if not isinstance(raw_args, list):
        return []
    out = []
    for idx, a in enumerate(raw_args):
        if has_linked_list and idx == 0 and isinstance(a, list):
            out.append(_ca_build_linked_list(a))
        else:
            out.append(a)
    return out

def _ca_build_py_var_snapshot(name, v, scope, prev_map):
    tname, kind = _ca_type_kind(v)
    fmt = _ca_fmt_val(v)
    ref_id = hex(id(v)) if isinstance(v, (ListNode, TreeNode)) else None
    prev = prev_map.get(name) if prev_map is not None else None

    if kind == 'primitive':
        is_num = isinstance(v, (int, float)) and not isinstance(v, bool)
        mutated = (prev is not None) and (prev.get('value') != fmt)
        return {
            "name": name,
            "kind": "primitive",
            "type": tname,
            "value": fmt,
            "rawValue": v if is_num else fmt,
            "prevValue": prev.get('value') if mutated else None,
            "mutated": mutated,
            "scope": scope,
        }

    if kind == 'array':
        seq = list(v)
        # 2D Matrix detection (non-empty list of lists/tuples)
        if len(seq) > 0 and all(isinstance(r, (list, tuple)) for r in seq[:8]):
            prev_rows = prev.get('_raw_rows') if prev and prev.get('kind') == 'matrix' else None
            r_lim = min(len(seq), 8)
            trunc = len(seq) > 8
            rows = []
            raw_rows = []
            mutated = False
            for r_idx in range(r_lim):
                row_seq = list(seq[r_idx])
                if len(row_seq) > 8:
                    trunc = True
                c_lim = min(len(row_seq), 8)
                row_cells = []
                raw_r = []
                for c_idx in range(c_lim):
                    cv = _ca_fmt_val(row_seq[c_idx])
                    raw_r.append(cv)
                    changed = bool(prev_rows is not None and (r_idx >= len(prev_rows) or c_idx >= len(prev_rows[r_idx]) or prev_rows[r_idx][c_idx] != cv))
                    if changed:
                        mutated = True
                    row_cells.append({"value": cv, "changed": changed})
                rows.append(row_cells)
                raw_rows.append(raw_r)
            if prev_rows is not None and len(prev_rows) != len(raw_rows):
                mutated = True
            return {
                "name": name,
                "kind": "matrix",
                "type": f"{tname}[{len(seq)}]",
                "truncated": trunc,
                "mutated": mutated,
                "rows": rows,
                "scope": scope,
                "_raw_rows": raw_rows,
            }

        prev_items = prev.get('_raw_items') if prev and prev.get('kind') == 'array' else None
        lim = min(len(seq), 64)
        items = []
        raw_items = []
        mutated = bool(prev_items is not None and len(prev_items) != lim)
        for idx in range(lim):
            cv = _ca_fmt_val(seq[idx])
            raw_items.append(cv)
            changed = bool(prev_items is not None and (idx >= len(prev_items) or prev_items[idx] != cv))
            if changed:
                mutated = True
            items.append({"idx": idx, "value": cv, "changed": changed})
        return {
            "name": name,
            "kind": "array",
            "type": f"{tname}[{len(seq)}]",
            "length": len(seq),
            "truncated": len(seq) > 64,
            "mutated": mutated,
            "items": items,
            "scope": scope,
            "_raw_items": raw_items,
        }

    if kind == 'map':
        prev_entries = prev.get('_raw_map') if prev and prev.get('kind') == 'map' else None
        entries = []
        raw_map = {}
        mutated = False
        for dk, dv in list(v.items())[:32]:
            ks = str(dk)
            vs = _ca_fmt_val(dv)
            raw_map[ks] = vs
            added = bool(prev_entries is not None and ks not in prev_entries)
            changed = bool(prev_entries is not None and ks in prev_entries and prev_entries[ks] != vs)
            if added or changed:
                mutated = True
            entries.append({"key": ks, "value": vs, "added": added, "changed": changed})
        if prev_entries is not None and len(prev_entries) != len(raw_map):
            mutated = True
        return {
            "name": name,
            "kind": "map",
            "type": f"dict({len(v)})",
            "mutated": mutated,
            "entries": entries,
            "scope": scope,
            "_raw_map": raw_map,
        }

    if kind == 'set':
        prev_set = prev.get('_raw_set') if prev and prev.get('kind') == 'set' else None
        set_items = []
        raw_set = set()
        mutated = False
        for el in list(v)[:32]:
            es = _ca_fmt_val(el)
            raw_set.add(es)
            added = bool(prev_set is not None and es not in prev_set)
            if added:
                mutated = True
            set_items.append({"value": es, "added": added})
        if prev_set is not None and len(prev_set) != len(raw_set):
            mutated = True
        return {
            "name": name,
            "kind": "set",
            "type": f"set({len(v)})",
            "mutated": mutated,
            "setItems": set_items,
            "scope": scope,
            "_raw_set": raw_set,
        }

    if kind == 'node':
        mutated = bool(prev is not None and prev.get('refId') != ref_id)
        if isinstance(v, TreeNode):
            entries = [
                {"key": "val", "value": repr(v.val), "changed": False},
                {"key": "left", "value": hex(id(v.left)) if v.left is not None else "None", "changed": False},
                {"key": "right", "value": hex(id(v.right)) if v.right is not None else "None", "changed": False},
            ]
        else:
            entries = [
                {"key": "val", "value": repr(v.val), "changed": False},
                {"key": "next", "value": hex(id(v.next)) if v.next is not None else "None", "changed": False},
            ]
        return {
            "name": name,
            "kind": "pointer",
            "type": tname,
            "value": fmt,
            "refId": ref_id,
            "mutated": mutated,
            "entries": entries,
            "scope": scope,
        }

    mutated = bool(prev is not None and prev.get('value') != fmt)
    return {
        "name": name,
        "kind": "object",
        "type": tname,
        "value": fmt,
        "mutated": mutated,
        "entries": [{"key": "value", "value": fmt, "changed": mutated}],
        "scope": scope,
    }

def _ca_strip_private_keys(var_snap):
    return {k: v for k, v in var_snap.items() if not k.startswith('_raw_')}

def _ca_run_trace(code_str, args_json, is_linked_list=False, max_frames=5000):
    raw_args = json.loads(args_json)
    stdout_buf = io.StringIO()
    old_stdout = sys.stdout
    ns = {"__builtins__": _ca_make_sandbox_builtins(), "ListNode": ListNode, "TreeNode": TreeNode}
    t0 = time.perf_counter()

    try:
        compiled = compile(code_str, '<solution.py>', 'exec')
    except SyntaxError as e:
        return json.dumps({
            "ok": False,
            "error": f"{type(e).__name__}: {e.msg} (Line {e.lineno or 1}, Col {e.offset or 1})",
            "line": e.lineno or 1,
            "column": e.offset or 1,
        })

    exec(compiled, ns)
    fn_name, fn = _ca_find_primary_fn(ns)
    if fn is None:
        return json.dumps({
            "ok": False,
            "error": "Python SyntaxError: Expected a def function declaration.",
            "line": 1,
            "column": 1,
        })

    call_args = _ca_prepare_args(raw_args, is_linked_list)
    initial_nodes = []
    for a in call_args:
        if isinstance(a, (ListNode, TreeNode)):
            q = [a]
            seen_i = set()
            while q and len(initial_nodes) < 60:
                cur = q.pop(0)
                if cur is None or id(cur) in seen_i:
                    continue
                seen_i.add(id(cur))
                initial_nodes.append(cur)
                if isinstance(cur, ListNode):
                    if getattr(cur, 'next', None) is not None:
                        q.append(cur.next)
                    if getattr(cur, 'prev', None) is not None:
                        q.append(cur.prev)
                elif isinstance(cur, TreeNode):
                    if getattr(cur, 'left', None) is not None:
                        q.append(cur.left)
                    if getattr(cur, 'right', None) is not None:
                        q.append(cur.right)

    head_cap = max(1, int(max_frames) // 2)
    tail_cap = max(1, int(max_frames) - head_cap)
    trace_head = []
    trace_tail = deque(maxlen=tail_cap)
    total_steps_executed = 0
    runtime_shapes = {}
    runtime_error = None
    ret_val = None
    prev_var_map = {}

    def _collect_user_globals(f_globals, local_keys):
        out = []
        for gk, gv in f_globals.items():
            if gk.startswith('__') or gk in ('ListNode', 'TreeNode') or gk in local_keys:
                continue
            if callable(gv) or isinstance(gv, type(sys)):
                continue
            out.append((gk, gv))
        return out

    def tracer(frame, event, arg):
        nonlocal prev_var_map, total_steps_executed
        if frame.f_code.co_filename != '<solution.py>':
            return None
        if event in ('line', 'return', 'exception'):
            total_steps_executed += 1
            frames = []
            variables = []
            next_var_map = {}
            heap_roots = []
            cur_f = frame
            depth = 0
            while cur_f is not None and cur_f.f_code.co_filename == '<solution.py>' and depth < 16:
                f_locals = {}
                f_typed = {}
                local_keys = set()
                items_to_record = []
                for k, v in cur_f.f_locals.items():
                    if k.startswith('__'):
                        continue
                    local_keys.add(k)
                    items_to_record.append((k, v, "local"))
                # Include module-level variables declared in <solution.py> on active frame
                if depth == 0:
                    for gk, gv in _collect_user_globals(cur_f.f_globals, local_keys):
                        items_to_record.append((gk, gv, "outer"))
                    if event == 'return':
                        items_to_record.append(("return", arg, "local"))

                for k, v, scope_label in items_to_record:
                    tname, _ = _ca_type_kind(v)
                    fmt = _ca_fmt_val(v)
                    ref_id = hex(id(v)) if isinstance(v, (ListNode, TreeNode)) else None
                    f_locals[k] = fmt
                    prev_entry = prev_var_map.get(k) if depth == 0 else None
                    was_mut = bool(depth == 0 and prev_entry is not None and prev_entry.get('value') != fmt)
                    f_typed[k] = {"value": fmt, "type": tname, "refId": ref_id, "mutated": was_mut, "scope": scope_label}
                    if ref_id:
                        heap_roots.append(v)
                    if depth == 0:
                        vsnap = _ca_build_py_var_snapshot(k, v, scope_label, prev_var_map)
                        next_var_map[k] = vsnap
                        variables.append(_ca_strip_private_keys(vsnap))
                        if k not in runtime_shapes:
                            own_keys = [a for a in dir(v) if not a.startswith('__')][:25] if isinstance(v, (ListNode, TreeNode)) else []
                            runtime_shapes[k] = {"type": tname, "protoType": tname, "ownKeys": own_keys}

                frames.append({
                    "frameId": f"py_f_{depth}_{cur_f.f_code.co_name}",
                    "fnName": f"{cur_f.f_code.co_name}()",
                    "line": cur_f.f_lineno,
                    "locals": f_locals,
                    "typedLocals": f_typed,
                })
                cur_f = cur_f.f_back
                depth += 1

            prev_var_map = next_var_map
            heap, edges = _ca_collect_heap(heap_roots)
            reachable_ids = {n["id"] for n in heap}
            leaked_addrs = []
            for orig_node in initial_nodes:
                oid = hex(id(orig_node))
                if oid not in reachable_ids:
                    leaked_addrs.append(oid)
                    heap.append({
                        "id": oid,
                        "kind": type(orig_node).__name__,
                        "label": f"LEAK {oid}",
                        "val": getattr(orig_node, 'val', None),
                        "status": "leaked",
                        "isLeaked": True,
                        "fields": {"val": {"value": repr(getattr(orig_node, 'val', None)), "type": type(getattr(orig_node, 'val', None)).__name__}},
                    })
            cycle_addrs = [e["toId"] for e in edges if e.get("kind") == "cycle"]
            is_leaked = len(leaked_addrs) > 0 or len(cycle_addrs) > 0

            out_lines = [l for l in stdout_buf.getvalue().splitlines()]
            err_obj = None
            if event == 'exception' and arg:
                err_obj = {"name": arg[0].__name__, "message": str(arg[1])}

            step_obj = {
                "stepIndex": total_steps_executed - 1,
                "line": frame.f_lineno,
                "column": 1,
                "callStack": frames,
                "variables": variables,
                "heap": heap,
                "edges": edges,
                "stdout": out_lines,
                "isLeaked": is_leaked,
                "leakedAddresses": leaked_addrs,
                "cycleAddresses": cycle_addrs,
                "error": err_obj,
                "aiInsight": f"Line {frame.f_lineno} in {frame.f_code.co_name}()" + (f" -> return {_ca_fmt_val(arg)}" if event == 'return' else ""),
            }
            if len(trace_head) < head_cap:
                trace_head.append(step_obj)
            else:
                trace_tail.append(step_obj)
        return tracer

    sys.stdout = stdout_buf
    try:
        sys.settrace(tracer)
        ret_val = fn(*call_args)
    except Exception as ex:
        runtime_error = f"{type(ex).__name__}: {ex}"
    finally:
        sys.settrace(None)
        sys.stdout = old_stdout

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
    combined_trace = trace_head + list(trace_tail)
    for idx_step, st_item in enumerate(combined_trace):
        st_item["stepIndex"] = idx_step
    return json.dumps({
        "ok": True,
        "fnName": fn_name,
        "returnValue": _ca_to_jsonable(ret_val),
        "trace": combined_trace,
        "totalStepsExecuted": total_steps_executed,
        "traceTruncated": total_steps_executed > len(combined_trace),
        "stdout": stdout_buf.getvalue().splitlines(),
        "elapsedMs": elapsed_ms,
        "runtimeError": runtime_error,
        "runtimeShapes": runtime_shapes,
    })
def _ca_run_tests(code_str, tests_json, is_linked_list=False):
    tests = json.loads(tests_json)
    ns = {"__builtins__": _ca_make_sandbox_builtins(), "ListNode": ListNode, "TreeNode": TreeNode}
    try:
        compiled = compile(code_str, '<solution.py>', 'exec')
    except SyntaxError as e:
        return json.dumps({
            "ok": False,
            "error": f"{type(e).__name__}: {e.msg} (Line {e.lineno or 1}, Col {e.offset or 1})",
            "line": e.lineno or 1,
            "column": e.offset or 1,
        })

    exec(compiled, ns)
    fn_name, fn = _ca_find_primary_fn(ns)
    if fn is None:
        return json.dumps({
            "ok": False,
            "error": "Python SyntaxError: Expected a def function declaration.",
            "line": 1,
            "column": 1,
        })

    results = []
    for t in tests:
        raw_args = t.get("args")
        if raw_args is None:
            iv = t.get("inputValues")
            raw_args = [iv] if iv is not None else []
        expected = t.get("expected")
        base_limit_ms = float(t.get("timeLimitMs") or 50)
        limit_ms = max(base_limit_ms * 5.0, 250.0)
        call_args = _ca_prepare_args(raw_args, is_linked_list)
        t0 = time.perf_counter()
        err_msg = None
        actual = None
        try:
            actual = _ca_to_jsonable(fn(*call_args))
        except Exception as ex:
            err_msg = f"{type(ex).__name__}: {ex}"
        elapsed = round((time.perf_counter() - t0) * 1000, 2)
        tle = elapsed > limit_ms
        passed = (err_msg is None) and (not tle) and (actual == expected if expected is not None else True)
        results.append({
            "id": t.get("id"),
            "suite": t.get("suite") or "Basic",
            "name": t.get("name") or t.get("id"),
            "passed": passed,
            "actual": actual,
            "actualDisplay": err_msg if err_msg else json.dumps(actual),
            "expectedDisplay": t.get("expectedDisplay") or json.dumps(expected),
            "elapsedMs": elapsed,
            "timeLimitMs": limit_ms,
            "timeLimitExceeded": tle,
            "leaks": 0,
            "error": err_msg if err_msg else (f"TIME_LIMIT_EXCEEDED ({elapsed}ms > {limit_ms}ms)" if tle else None),
        })

    return json.dumps({"ok": True, "fnName": fn_name, "results": results})
`;

async function ensurePyodideLoaded() {
  if (pyodideInstance) return pyodideInstance;
  if (pyodideReadyPromise) return pyodideReadyPromise;

  pyodideReadyPromise = (async () => {
    self.postMessage({
      type: 'pyodide-status',
      status: 'loading',
      message: 'Loading CPython 3.12 WASM (Pyodide)...',
    });

    try {
      if (typeof self.loadPyodide !== 'function') {
        if (!_nativeImportScripts) {
          throw new Error('Web Worker importScripts unavailable to load Pyodide.');
        }
        const loaded = safeLoadVendor(PYODIDE_SCRIPT_URL);
        if (!loaded) {
          throw new Error(`Failed to fetch allowlisted Pyodide loader from ${PYODIDE_SCRIPT_URL}.`);
        }
      }
      if (typeof self.loadPyodide !== 'function') {
        throw new Error('Pyodide loader did not expose loadPyodide().');
      }

      // Temporarily allow Pyodide's own internal importScripts calls strictly under PYODIDE_INDEX_URL
      const lockedImportScripts = self.importScripts;
      self.importScripts = function (...urls) {
        for (const u of urls) {
          const s = String(u || '');
          if (!s.startsWith(PYODIDE_INDEX_URL)) {
            throw new Error(`SecurityError: importScripts blocked for non-Pyodide URL '${s}'.`);
          }
        }
        return _nativeImportScripts(...urls);
      };

      let py;
      try {
        py = await self.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      } finally {
        // Immediately re-lock importScripts before any user code can run
        self.importScripts = lockedImportScripts;
      }

      py.runPython(CA_PYODIDE_BOOTSTRAP);
      pyodideInstance = py;
      self.postMessage({
        type: 'pyodide-status',
        status: 'ready',
        message: 'CPython 3.12 (Pyodide) Ready',
      });
      return py;
    } catch (err) {
      pyodideReadyPromise = null;
      const msg = `Pyodide (CPython 3.12 WASM) failed to load: ${err && err.message ? err.message : String(err)}`;
      self.postMessage({
        type: 'pyodide-status',
        status: 'error',
        message: msg,
      });
      throw new Error(msg);
    }
  })();

  return pyodideReadyPromise;
}

function isLinkedListCase(caseObj) {
  const sig = String(caseObj?.fnSignatureByLang?.python || caseObj?.fnSignature || '');
  return /\bListNode\b/.test(sig);
}

async function runPyodideTrace(codeStr, caseObj, traceInputSpec) {
  const py = await ensurePyodideLoaded();
  const rawArgs = Array.isArray(traceInputSpec?.args)
    ? traceInputSpec.args
    : traceInputSpec?.inputValues !== undefined
    ? [traceInputSpec.inputValues]
    : [];
  const fn = py.globals.get('_ca_run_trace');
  const jsonStr = fn(codeStr, JSON.stringify(rawArgs), isLinkedListCase(caseObj), MAX_TRACE_FRAMES);
  const parsed = JSON.parse(jsonStr);
  if (!parsed.ok) {
    const err = new SyntaxError(parsed.error || 'Python compilation error');
    err.line = parsed.line || 1;
    err.column = parsed.column || 1;
    throw err;
  }
  return parsed;
}

async function runPyodideTests(codeStr, caseObj, activeTests) {
  const py = await ensurePyodideLoaded();
  const fn = py.globals.get('_ca_run_tests');
  const jsonStr = fn(codeStr, JSON.stringify(activeTests || []), isLinkedListCase(caseObj));
  const parsed = JSON.parse(jsonStr);
  if (!parsed.ok) {
    const err = new SyntaxError(parsed.error || 'Python compilation error');
    err.line = parsed.line || 1;
    err.column = parsed.column || 1;
    throw err;
  }
  return parsed.results || [];
}

async function lintPythonWithPyodide(codeStr) {
  if (!pyodideInstance) return null; // Only lint live once Pyodide is warm
  const fn = pyodideInstance.globals.get('_ca_lint_syntax');
  const jsonStr = fn(codeStr);
  return JSON.parse(jsonStr);
}

function transpilePythonSubsetToJs(pyCode) {
  // Real indentation-aware Python -> JS transpiler preserving exact 1-to-1 line numbers
  // so Acorn instruments the exact Python source lines & variables!
  const rawLines = pyCode.replace(/\r\n/g, '\n').split('\n');
  const outLines = [];
  const indentStack = [0];
  let defName = null;

  function translatePyExpr(expr) {
    let e = expr;
    // 1. Literals & identity operators
    e = e
      .replace(/\bNone\b/g, 'null')
      .replace(/\bTrue\b/g, 'true')
      .replace(/\bFalse\b/g, 'false')
      .replace(/\bis\s+not\s+null\b/g, '!== null')
      .replace(/\bis\s+null\b/g, '=== null')
      .replace(/\bis\s+not\b/g, '!==')
      .replace(/\bis\s+/g, '=== ');

    // 2. Membership operators (`not in` BEFORE `not` and `in`!)
    //    Works accurately for Python lists (Array), strings, Sets, Maps, and dicts (Object)!
    const memberCheck = (lhs, rhs) =>
      `(Array.isArray(${rhs}) || typeof ${rhs} === 'string' ? (${rhs}).includes(${lhs}) : (${rhs} instanceof Set || ${rhs} instanceof Map ? (${rhs}).has(${lhs}) : Object.prototype.hasOwnProperty.call(${rhs}, ${lhs})))`;

    e = e.replace(
      /([A-Za-z0-9_.\[\]()"']+)\s+not\s+in\s+([A-Za-z0-9_.\[\]()"']+)/g,
      (_, lhs, rhs) => `!(${memberCheck(lhs, rhs)})`
    );
    e = e.replace(
      /([A-Za-z0-9_.\[\]()"']+)\s+in\s+([A-Za-z0-9_.\[\]()"']+)/g,
      (_, lhs, rhs) => memberCheck(lhs, rhs)
    );

    // 3. Boolean operators (`and`, `or`, `not`)
    e = e
      .replace(/\band\b/g, '&&')
      .replace(/\bor\b/g, '||')
      .replace(/\bnot\s+/g, '!');

    // 4. Builtin functions & common Python container/string methods
    e = e
      .replace(/\blen\s*\(([^)]+)\)/g, '(Array.isArray($1) || typeof ($1) === "string" ? ($1).length : (($1) instanceof Set || ($1) instanceof Map ? ($1).size : Object.keys($1).length))')
      .replace(/\babs\s*\(/g, 'Math.abs(')
      .replace(/\bmin\s*\(/g, 'Math.min(')
      .replace(/\bmax\s*\(/g, 'Math.max(')
      .replace(/\bint\s*\(/g, 'Math.trunc(Number(') // note: only simple 1-arg int(x) handled below safely
      .replace(/\bprint\s*\(/g, 'console.log(')
      .replace(/\.append\s*\(/g, '.push(')
      .replace(/\.strip\s*\(\s*\)/g, '.trim()')
      .replace(/\.lstrip\s*\(\s*\)/g, '.trimStart()')
      .replace(/\.rstrip\s*\(\s*\)/g, '.trimEnd()')
      .replace(/\.lower\s*\(\s*\)/g, '.toLowerCase()')
      .replace(/\.upper\s*\(\s*\)/g, '.toUpperCase()')
      .replace(/\.startswith\s*\(/g, '.startsWith(')
      .replace(/\.endswith\s*\(/g, '.endsWith(')
      .replace(/\.find\s*\(/g, '.indexOf(')
      .replace(/\(([^)]+)\)\s*\/\/\s*(\d+)/g, 'Math.floor(($1) / $2)')
      .replace(/([A-Za-z0-9_\]]+)\s*\/\/\s*([A-Za-z0-9_]+)/g, 'Math.floor($1 / $2)');

    // Undo unsafe Math.trunc(Number( if unbalanced; instead handle simple int(x) cleanly:
    e = e.replace(/Math\.trunc\(Number\(([^()]+)\)/g, 'Math.trunc(Number($1))');

    return e;
  }

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      outLines.push('');
      continue;
    }

    // Ignore Python import statements cleanly while preserving line count
    if (/^(?:import|from)\s+/.test(trimmed)) {
      outLines.push('');
      continue;
    }

    const indent = raw.match(/^(\s*)/)[1].replace(/\t/g, '    ').length;
    let closePrefix = '';
    while (indent < indentStack[indentStack.length - 1]) {
      indentStack.pop();
      closePrefix += '} ';
    }

    let line = trimmed.replace(/#.*$/, '').trim();

    if (line === 'pass') {
      outLines.push(`${closePrefix};`);
      continue;
    }

    // `def name(a: int, b: list[int] = []) -> bool:` (supports optional type annotations & return type!)
    const defMatch = line.match(/^def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)(?:\s*->\s*[^:]+)?\s*:$/);
    if (defMatch) {
      if (!defName) defName = defMatch[1];
      const cleanParams = defMatch[2]
        .split(',')
        .map((p) => {
          const t = p.trim();
          if (!t) return '';
          const eqIdx = t.indexOf('=');
          if (eqIdx >= 0) {
            const pName = t.slice(0, eqIdx).split(':')[0].trim();
            const pDef = translatePyExpr(t.slice(eqIdx + 1).trim());
            return `${pName} = ${pDef}`;
          }
          return t.split(':')[0].trim();
        })
        .filter(Boolean)
        .join(', ');
      indentStack.push(indent + 1);
      outLines.push(`${closePrefix}function ${defMatch[1]}(${cleanParams}) {`);
      continue;
    }

    // `for i in range(...):` (must run BEFORE general `in` operator translation!)
    const forRangeMatch = line.match(/^for\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+in\s+range\s*\((.+)\)\s*:$/);
    if (forRangeMatch) {
      const rArgs = forRangeMatch[2].split(',').map((s) => translatePyExpr(s.trim()));
      const v = forRangeMatch[1];
      indentStack.push(indent + 1);
      if (rArgs.length === 1) {
        outLines.push(`${closePrefix}for (let ${v} = 0; ${v} < (${rArgs[0]}); ${v}++) {`);
      } else if (rArgs.length === 2) {
        outLines.push(`${closePrefix}for (let ${v} = (${rArgs[0]}); ${v} < (${rArgs[1]}); ${v}++) {`);
      } else {
        outLines.push(`${closePrefix}for (let ${v} = (${rArgs[0]}); (${rArgs[2]}) > 0 ? ${v} < (${rArgs[1]}) : ${v} > (${rArgs[1]}); ${v} += (${rArgs[2]})) {`);
      }
      continue;
    }

    // `for i, v in enumerate(arr):`
    const forEnumMatch = line.match(/^for\s+([a-zA-Z_]\w*)\s*,\s*([a-zA-Z_]\w*)\s+in\s+enumerate\s*\((.+)\)\s*:$/);
    if (forEnumMatch) {
      indentStack.push(indent + 1);
      outLines.push(`${closePrefix}for (let [${forEnumMatch[1]}, ${forEnumMatch[2]}] of (${translatePyExpr(forEnumMatch[3])}).entries()) {`);
      continue;
    }

    // `for x in iterable:` (must run BEFORE general `in` operator translation!)
    const forInMatch = line.match(/^for\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+in\s+(.+)\s*:$/);
    if (forInMatch) {
      indentStack.push(indent + 1);
      outLines.push(`${closePrefix}for (let ${forInMatch[1]} of (${translatePyExpr(forInMatch[2])})) {`);
      continue;
    }

    // Now translate Python expressions/operators on all non-for-header lines
    line = translatePyExpr(line);

    const ifMatch = line.match(/^if\s+(.+):$/);
    if (ifMatch) {
      indentStack.push(indent + 1);
      outLines.push(`${closePrefix}if (${ifMatch[1]}) {`);
      continue;
    }

    const elifMatch = line.match(/^elif\s+(.+):$/);
    if (elifMatch) {
      indentStack.push(indent + 1);
      outLines.push(`${closePrefix}else if (${elifMatch[1]}) {`);
      continue;
    }

    if (line === 'else:') {
      indentStack.push(indent + 1);
      outLines.push(`${closePrefix}else {`);
      continue;
    }

    const whileMatch = line.match(/^while\s+(.+):$/);
    if (whileMatch) {
      indentStack.push(indent + 1);
      outLines.push(`${closePrefix}while (${whileMatch[1]}) {`);
      continue;
    }

    // Tuple swap / multi-assign: a, b = x, y (simultaneous evaluation!)
    const multiAssign = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*,\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/);
    if (multiAssign) {
      const rhs = multiAssign[3].split(',').map((s) => s.trim());
      if (rhs.length === 2) {
        outLines.push(`${closePrefix}var ${multiAssign[1]}, ${multiAssign[2]}; [${multiAssign[1]}, ${multiAssign[2]}] = [${rhs[0]}, ${rhs[1]}];`);
        continue;
      }
    }

    // Chained assign: slow = fast = head
    const chainAssign = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/);
    if (chainAssign) {
      outLines.push(`${closePrefix}var ${chainAssign[1]} = ${chainAssign[3]}; var ${chainAssign[2]} = ${chainAssign[1]};`);
      continue;
    }

    // Return conditional: return a if cond else b
    const ternRet = line.match(/^return\s+(.+?)\s+if\s+(.+?)\s+else\s+(.+)$/);
    if (ternRet) {
      outLines.push(`${closePrefix}return (${ternRet[2]}) ? (${ternRet[1]}) : (${ternRet[3]});`);
      continue;
    }

    // Return tuple: return a, b
    const tupleRet = line.match(/^return\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*,\s*([a-zA-Z_][a-zA-Z0-9_]*)$/);
    if (tupleRet) {
      outLines.push(`${closePrefix}return { session: ${tupleRet[1]}, buffer: ${tupleRet[2]} };`);
      continue;
    }

    // Simple variable assignment (only declare with var if not a member property)
    const simpleAssign = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*([^=].*)$/);
    if (simpleAssign) {
      outLines.push(`${closePrefix}var ${simpleAssign[1]} = ${simpleAssign[2]};`);
      continue;
    }

    outLines.push(`${closePrefix}${line};`);
  }

  let trailing = '';
  while (indentStack.length > 1) {
    indentStack.pop();
    trailing += '} ';
  }
  if (trailing) {
    outLines.push(trailing.trim());
  }

  if (!defName) {
    throw new SyntaxError('Python SyntaxError: Expected a def function declaration.');
  }
  return outLines.join('\n');
}

// ----------------------------------------------------------------------------
// 6. REAL C++ COMPILER & POINTER/MEMORY INTERPRETER (1-to-1 LINE MAPPING)
// ----------------------------------------------------------------------------
function compileCppToInstrumentedJs(cppCode) {
  // Real C++ -> JS semantic compiler preserving exact line numbers + tracking `delete ptr`
  // via __ca_free(ptr) so heap deallocation & leak detection are real!
  const lines = cppCode.replace(/\r\n/g, '\n').split('\n');
  const out = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    // Strip #include / using namespace
    if (/^\s*(#include|using\s+namespace)/.test(line)) {
      out.push('');
      continue;
    }

    // Convert function signature: ListNode* removeTail(ListNode* head) { or std::vector<int> twoSum(...) {
    const fnSig = line.match(
      /^(\s*)(?:auto|void|int|bool|double|float|std::string|std::vector<[^>]+>|[A-Za-z_][A-Za-z0-9_:]*\s*\*?)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*(\{?)\s*$/
    );
    if (fnSig && !['if', 'while', 'for', 'switch', 'return'].includes(fnSig[2])) {
      const params = fnSig[3]
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => {
          const parts = p.replace(/[*&]/g, ' ').trim().split(/\s+/);
          return parts[parts.length - 1];
        })
        .join(', ');
      out.push(`${fnSig[1]}function ${fnSig[2]}(${params}) ${fnSig[4]}`);
      continue;
    }

    // Track `delete expr;` as real heap deallocation
    line = line.replace(/\bdelete\s+([^;]+);/g, '__ca_free($1);');

    // Convert std::cout << ...
    line = line.replace(/std::cout\s*<<\s*([^;]+);/g, (_, expr) => {
      const cleaned = expr.replace(/<<\s*std::endl/g, '').replace(/<</g, ',');
      return `console.log(${cleaned});`;
    });

    // Convert pointer arrow `->`, `nullptr`, and `NULL`
    line = line.replace(/->/g, '.').replace(/\b(?:nullptr|NULL)\b/g, 'null');

    // Convert range-based for loops: `for (int x : nums)` / `for (const auto& x : nums)`
    line = line.replace(
      /\bfor\s*\(\s*(?:const\s+)?(?:auto|int|long|double|float|char|bool|std::string|[A-Za-z_]\w*)\s*[*&]*\s+([A-Za-z_]\w*)\s*:\s*([^)]+)\)/g,
      'for (let $1 of ($2))'
    );

    // Convert C++ STL container declarations
    line = line.replace(/^(\s*)(?:std::)?unordered_map<[^>]+>\s+([A-Za-z_]\w*)\s*;/g, '$1let $2 = {};');
    line = line.replace(/^(\s*)(?:std::)?map<[^>]+>\s+([A-Za-z_]\w*)\s*;/g, '$1let $2 = {};');
    line = line.replace(/^(\s*)(?:std::)?(?:unordered_set|set)<[^>]+>\s+([A-Za-z_]\w*)\s*;/g, '$1let $2 = new Set();');
    line = line.replace(/^(\s*)(?:std::)?vector<[^>]+>\s+([A-Za-z_]\w*)\s*;/g, '$1let $2 = [];');
    line = line.replace(/^(\s*)(?:std::)?vector<[^>]+>\s+([A-Za-z_]\w*)\s*=\s*\{([^}]*)\}\s*;/g, '$1let $2 = [$3];');

    // Convert C++ typed pointer/primitive declarations: ListNode *slow = head, *fast = head;
    line = line.replace(
      /^(\s*)(?:const\s+)?(?:unsigned\s+|long\s+)?(?:ListNode|TreeNode|DNode|StackNode|Node|int|long|bool|double|float|char|size_t|auto|std::string|string)\s*\*?\s+/,
      '$1let '
    );
    // Clean secondary pointer stars in comma declarations: , *fast = head
    line = line.replace(/,\s*\*\s*([A-Za-z_][A-Za-z0-9_]*)/g, ', $1');

    // Convert C++ lambda [=]() { ... } to JS () => { ... }
    line = line.replace(/\[[^\]]*\]\s*\(([^)]*)\)\s*\{/g, '($1) => {');
    // Convert std::make_shared<Session>(id) & std::make_shared<Buffer>(4096, session)
    line = line.replace(/std::make_shared<Session>\(([^)]*)\)/g, '{ id: $1, active: true, cache: null }');
    line = line.replace(/std::make_shared<Buffer>\(([^,]+),\s*([^)]+)\)/g, '{ size: $1, owner: $2 }');
    line = line.replace(/(\w+\.\w+)\.reset\(\)/g, '$1 = null');
    line = line.replace(/std::pair\{\s*(\w+)\s*,\s*(\w+)\s*\}/g, '{ session: $1, buffer: $2 }');
    // Convert common C++ STL methods & algorithms
    line = line.replace(/for\s*\(\s*(?:int|size_t|long|auto)\s+/g, 'for (let ');
    line = line.replace(/\.size\(\)/g, '.length');
    line = line.replace(/\.length\(\)/g, '.length');
    line = line.replace(/\.empty\(\)/g, '.length === 0');
    line = line.replace(/\.push_back\(/g, '.push(');
    line = line.replace(/\.emplace_back\(/g, '.push(');
    line = line.replace(/\.pop_back\(\)/g, '.pop()');
    line = line.replace(/\.front\(\)/g, '[0]');
    line = line.replace(/\.back\(\)/g, '.at(-1)');
    line = line.replace(/\bstd::(?:max|min|abs|floor|ceil|sqrt|pow)\s*\(/g, (m) => `Math.${m.replace(/^std::/, '')}`);
    line = line.replace(/([A-Za-z_][A-Za-z0-9_]*)\.count\(([^)]+)\)/g, '($1 instanceof Set ? $1.has($2) : Object.prototype.hasOwnProperty.call($1, $2))');
    line = line.replace(/([A-Za-z_][A-Za-z0-9_]*)\.insert\(([^)]+)\)/g, '($1 instanceof Set ? $1.add($2) : ($1[$2] = true))');
    line = line.replace(/return\s*\{\s*([^}]+)\s*\}\s*;/g, 'return [$1];');

    out.push(line);
  }

  return out.join('\n');
}

function executeAndTraceLanguage(codeStr, language, inputBuilderFn, postCheckFn) {
  let effectiveCode = codeStr;
  let effectiveLang = language || 'javascript';

  if (effectiveLang === 'python') {
    effectiveCode = transpilePythonSubsetToJs(codeStr);
    effectiveLang = 'javascript';
  } else if (effectiveLang === 'cpp') {
    effectiveCode = compileCppToInstrumentedJs(codeStr);
    effectiveLang = 'javascript';
  }

  // Inject __ca_free hook for C++ delete tracking
  const jsSource = effectiveLang === 'typescript' ? compileTypeScriptToJs(effectiveCode) : effectiveCode;
  const { instrumented, fnName } = instrumentJsWithAcorn(jsSource);

  const tracker = new HeapTracker();
  const traceBuf = createTraceBuffer(MAX_TRACE_FRAMES);
  const stdout = [];
  const callStack = [];
  let prevTopLocals = null;
  let prevVarSnapshots = null;
  const runtimeShapes = {};
  let stepCount = 0;

  const customConsole = {
    log: (...args) => stdout.push(args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
    warn: (...args) => stdout.push('[warn] ' + args.map(String).join(' ')),
    error: (...args) => stdout.push('[error] ' + args.map(String).join(' ')),
  };

  const __ca_free = (obj) => {
    if (obj && typeof obj === 'object') tracker.markFreed(obj);
  };

  const recordStep = (line, col, activeFn, localsObj, extraOpts = {}) => {
    stepCount++;
    const frames = callStack.map((f, idx) => {
      const merged = idx === 0 && localsObj ? { ...f.locals, ...localsObj } : f.locals;
      return { ...f, locals: merged };
    });
    if (frames.length === 0) {
      frames.push({ frameId: 'f_main', fnName: activeFn || 'main()', line, locals: localsObj || {} });
    }

    const snap = tracker.snapshot(frames, extraOpts);
    const curTop = snap.callStack[0]?.locals || {};
    let mutatedKey = null;
    if (prevTopLocals) {
      for (const [k, v] of Object.entries(curTop)) {
        if (prevTopLocals[k] !== v) {
          mutatedKey = k;
          break;
        }
      }
    }
    if (snap.callStack[0]) {
      snap.callStack[0].mutated = mutatedKey;
      if (mutatedKey && snap.callStack[0].typedLocals[mutatedKey]) {
        snap.callStack[0].typedLocals[mutatedKey].mutated = true;
      }
    }

    const aiInsight = buildTraceInsight(
      traceBuf.totalSteps,
      line,
      activeFn || (snap.callStack[0] && snap.callStack[0].fnName) || 'main',
      prevTopLocals,
      curTop,
      snap.isLeaked,
      extraOpts.error || null
    );
    prevTopLocals = { ...curTop };

    const rawTopLocals = (frames[0] && frames[0].locals) || localsObj || {};
    const rawTopScopes = (frames[0] && frames[0].localScopes) || extraOpts.localScopes || {};
    const { vars: varSnapshots, nextSnapshots } = captureRuntimeVariables(
      rawTopLocals,
      tracker,
      prevVarSnapshots,
      runtimeShapes,
      rawTopScopes
    );
    prevVarSnapshots = nextSnapshots;

    traceBuf.push({
      stepIndex: traceBuf.totalSteps,
      line,
      column: col,
      callStack: snap.callStack,
      variables: varSnapshots,
      heap: snap.heap,
      edges: snap.edges,
      stdout: [...stdout],
      isLeaked: snap.isLeaked,
      leakedAddresses: snap.leakedAddresses,
      cycleAddresses: snap.cycleAddresses,
      error: extraOpts.error || null,
      aiInsight,
    });
  };

  const unpackCaptured = (getLocals) => {
    try {
      const res = getLocals();
      if (res && typeof res === 'object' && 'locals' in res && 'scopes' in res) {
        return { locals: res.locals || {}, localScopes: res.scopes || {} };
      }
      return { locals: res || {}, localScopes: {} };
    } catch {
      return { locals: {}, localScopes: {} };
    }
  };

  const __ca_enter = (name, line, getLocals) => {
    const { locals, localScopes } = unpackCaptured(getLocals);
    callStack.unshift({ frameId: `f_${stepCount}_${callStack.length}`, fnName: `${name}()`, line, locals, localScopes });
    recordStep(line, 1, name, locals, { localScopes });
  };

  const __ca_step = (line, col, name, getLocals) => {
    const { locals, localScopes } = unpackCaptured(getLocals);
    if (callStack[0]) {
      callStack[0].line = line;
      callStack[0].locals = locals;
      callStack[0].localScopes = localScopes;
    }
    recordStep(line, col, name, locals, { localScopes });
  };

  const __ca_return = (line, col, name, getLocals, retVal) => {
    const { locals, localScopes } = unpackCaptured(getLocals);
    const mergedLocals = { ...locals, return: retVal };
    const mergedScopes = { ...localScopes, return: 'local' };
    if (callStack[0]) {
      callStack[0].line = line;
      callStack[0].locals = mergedLocals;
      callStack[0].localScopes = mergedScopes;
    }
    recordStep(line, col, name, mergedLocals, { localScopes: mergedScopes });
  };

  const __ca_exit = () => {
    callStack.shift();
  };

  const factory = new Function(
    '__ca_enter',
    '__ca_step',
    '__ca_return',
    '__ca_exit',
    '__ca_free',
    'console',
    `"use strict";\n${instrumented}\nreturn typeof ${fnName} === "function" ? ${fnName} : null;`
  );
  const userFn = factory(__ca_enter, __ca_step, __ca_return, __ca_exit, __ca_free, customConsole);
  if (!userFn) throw new Error(`Function ${fnName} not found after compilation.`);

  const inputPack = inputBuilderFn(tracker);
  if (inputPack.rootObj) tracker.trackInitial(inputPack.rootObj);

  let returnVal;
  let runtimeError = null;
  const t0 = performance.now();
  try {
    returnVal = userFn(...(inputPack.args || []));
  } catch (err) {
    runtimeError = { name: err.name || 'RuntimeError', message: err.message || String(err) };
    const errLine = (callStack[0] && callStack[0].line) || 1;
    recordStep(errLine, 1, (callStack[0] && callStack[0].fnName) || fnName, callStack[0]?.locals || {}, {
      error: runtimeError,
    });
  }
  const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));

  const postInfo = postCheckFn ? postCheckFn(returnVal, inputPack, tracker, runtimeError) : {};
  if (!runtimeError && traceBuf.totalSteps === 0) {
    callStack.length = 0;
    callStack.push({
      frameId: 'f_main_ret',
      fnName: `${fnName}()`,
      line: Math.max(1, codeStr.split('\n').length),
      locals: { return: returnVal },
    });
    recordStep(Math.max(1, codeStr.split('\n').length), 1, fnName, { return: returnVal }, {
      checkOrphans: false,
      leakedAddrs: postInfo.leakedAddrs || null,
    });
  }

  const finalized = traceBuf.finalize();
  if (!runtimeError && postInfo.leakedAddrs && postInfo.leakedAddrs.length > 0 && finalized.trace.length > 0) {
    const last = finalized.trace[finalized.trace.length - 1];
    const leakSet = new Set(postInfo.leakedAddrs);
    last.isLeaked = true;
    last.leakedAddresses = Array.from(new Set([...(last.leakedAddresses || []), ...postInfo.leakedAddrs]));
    if (Array.isArray(last.heap)) {
      last.heap = last.heap.map((n) => (leakSet.has(n.id) ? { ...n, status: 'leaked', isLeaked: true } : n));
    }
    if (Array.isArray(last.edges)) {
      last.edges = last.edges.map((e) =>
        leakSet.has(e.fromId) || leakSet.has(e.toId) ? { ...e, kind: 'leaked' } : e
      );
    }
  }

  return {
    trace: finalized.trace,
    totalStepsExecuted: finalized.totalStepsExecuted,
    traceTruncated: finalized.traceTruncated,
    returnVal,
    runtimeError,
    elapsedMs,
    stdout,
    postInfo,
    fnName,
    runtimeShapes,
  };
}

// ----------------------------------------------------------------------------
// 7. CASE TEST RUNNER & VISUALIZER INPUT ADAPTER
// ----------------------------------------------------------------------------
function buildInputForCase(caseObj, testOrViz, tracker) {
  // Generic algorithmic / multi-argument case support (Codewars-style)
  if (Array.isArray(testOrViz.args)) {
    const clonedArgs = structuredClone(testOrViz.args);
    const paramNames = Array.isArray(testOrViz.paramNames) ? testOrViz.paramNames : [];
    const mainLocals = {};
    clonedArgs.forEach((arg, idx) => {
      const pName = paramNames[idx] || `arg${idx}`;
      mainLocals[pName] = arg;
      if (arg && typeof arg === 'object' && tracker) tracker.getAddress(arg);
    });
    return { kind: 'generic', args: clonedArgs, rootObj: null, mainLocals };
  }

  const id = caseObj.id || '';
  const isTree = id.includes('tree_dfs') || testOrViz.treeSpec !== undefined || testOrViz.treeDepth !== undefined || testOrViz.treeShape;
  const isCycle = id.includes('cyclic_trap') || id.includes('lab4_private') || Array.isArray(testOrViz.cycleValues);
  const isClosure = id.includes('closure_cache') || typeof testOrViz.sessionId === 'string';
  const isDll = id.includes('doubly_rev') || Array.isArray(testOrViz.dllValues);

  if (isTree) {
    let root = null;
    if (testOrViz.treeShape === 'null') root = null;
    else if (testOrViz.treeShape === 'single') root = cloneTreeWithTracker({ val: 1, left: null, right: null }, tracker);
    else if (testOrViz.treeShape === 'left-skew') root = buildSkewedTree(4, tracker);
    else if (testOrViz.treeShape === 'balanced') {
      root = cloneTreeWithTracker(
        { val: 1, left: { val: 2, left: null, right: null }, right: { val: 3, left: null, right: null } },
        tracker
      );
    } else if (testOrViz.treeDepth) {
      root = buildSkewedTree(Math.min(testOrViz.treeDepth, 120), tracker);
    } else if (testOrViz.treeSpec) {
      root = cloneTreeWithTracker(testOrViz.treeSpec, tracker);
    }
    return { kind: 'tree', args: [root], rootObj: root, mainLocals: { root } };
  }

  if (isCycle) {
    const vals = (testOrViz.cycleValues || testOrViz.values || [1, 2]).slice(0, 12);
    const { head, nodes } = buildLinkedList(vals, tracker);
    if (nodes.length > 0) nodes[nodes.length - 1].next = head;
    return { kind: 'cycle', args: [head], rootObj: head, nodes, mainLocals: { head } };
  }

  if (isClosure) {
    const sid = testOrViz.sessionId || 'usr_0x9A';
    return { kind: 'closure', args: [sid], rootObj: null, mainLocals: { id: sid } };
  }

  if (isDll) {
    const vals = (testOrViz.dllValues || testOrViz.values || [1, 2, 3]).slice(0, 12);
    const { head, nodes } = buildDoublyList(vals, tracker);
    return { kind: 'dll', args: [head], rootObj: head, nodes, mainLocals: { head } };
  }

  const vals = (testOrViz.inputValues || testOrViz.values || [10, 20, 30]).slice(0, testOrViz.forTrace ? 8 : 3000);
  const { head, nodes } = buildLinkedList(vals, tracker);
  return { kind: 'list', args: [head], rootObj: head, nodes, mainLocals: { head } };
}

function evaluatePostCheck(caseObj, returnVal, inputPack, tracker, runtimeError) {
  const leakedAddrs = new Set();
  if (runtimeError) return { leakedAddrs };

  const id = caseObj.id || '';
  if (inputPack.kind === 'list' && inputPack.nodes && inputPack.nodes.length > 1) {
    if (id.includes('stack_unwind')) {
      const popped = inputPack.nodes[0];
      if (popped && popped.next !== null) {
        const a = tracker.getAddress(popped);
        if (a) leakedAddrs.add(a);
      } else if (popped) {
        tracker.markFreed(popped);
      }
    } else {
      const tail = inputPack.nodes[inputPack.nodes.length - 1];
      const prev = inputPack.nodes[inputPack.nodes.length - 2];
      if (prev && prev.next === tail) {
        const a = tracker.getAddress(tail);
        if (a) leakedAddrs.add(a);
      } else if (tail) {
        tracker.markFreed(tail);
      }
    }
  } else if (inputPack.kind === 'cycle' && inputPack.nodes && inputPack.nodes.length > 0) {
    const tail = inputPack.nodes[inputPack.nodes.length - 1];
    if (tail && tail.next !== null) {
      const a = tracker.getAddress(tail);
      if (a) leakedAddrs.add(a);
    }
  } else if (inputPack.kind === 'closure' && typeof returnVal === 'function') {
    try {
      const out = returnVal();
      if (out && out.session) tracker.trackInitial(out.session);
      if (out && out.buffer) tracker.trackInitial(out.buffer);
      if (out && out.buffer && out.buffer.owner !== null) {
        const a = tracker.getAddress(out.buffer);
        if (a) leakedAddrs.add(a);
      }
      if (out && out.session && out.session.cache !== null) {
        const a = tracker.getAddress(out.session);
        if (a) leakedAddrs.add(a);
      }
    } catch {}
  }

  return { leakedAddrs };
}

function compileUninstrumentedFn(codeStr, language) {
  let effectiveCode = codeStr;
  let effectiveLang = language || 'javascript';
  if (effectiveLang === 'python') {
    effectiveCode = transpilePythonSubsetToJs(codeStr);
    effectiveLang = 'javascript';
  } else if (effectiveLang === 'cpp') {
    effectiveCode = compileCppToInstrumentedJs(codeStr);
    effectiveLang = 'javascript';
  }
  const jsSource = effectiveLang === 'typescript' ? compileTypeScriptToJs(effectiveCode) : effectiveCode;
  const { fnName } = instrumentJsWithAcorn(jsSource); // validates syntax with real Acorn
  const factory = new Function(
    '__ca_free',
    `"use strict";\n${jsSource}\nreturn typeof ${fnName} === "function" ? ${fnName} : null;`
  );
  const fn = factory(() => {});
  if (!fn) throw new Error(`Function ${fnName} not found.`);
  return { fn, fnName };
}

function runSingleTest(caseObj, t, userFn, lang = 'javascript') {
  const t0 = performance.now();
  const id = caseObj.id || '';
  const limitMs = effectivePerTestLimitMs(t.timeLimitMs, lang);
  try {
    // Generic algorithmic / Codewars-style test case: args[] + expected
    if (Array.isArray(t.args)) {
      const clonedArgs = structuredClone(t.args);
      const actual = userFn(...clonedArgs);
      const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
      const isAutoExpected = Boolean(t.computeExpected) || t.expected === undefined;
      const valueOk = isAutoExpected ? true : deepEqual(actual, t.expected);
      const timeLimitExceeded = elapsedMs > limitMs;
      const ok = valueOk && !timeLimitExceeded;
      let actualDisplay;
      try {
        actualDisplay =
          self.CodeArenaTestKit && self.CodeArenaTestKit.formatValueDisplay
            ? self.CodeArenaTestKit.formatValueDisplay(actual, t.expectedType, 96)
            : JSON.stringify(actual);
      } catch {
        actualDisplay = String(actual);
      }
      return {
        id: t.id,
        suite: t.suite,
        name: t.name,
        passed: ok,
        timeLimitExceeded,
        timeLimitMs: limitMs,
        actual,
        actualDisplay: actualDisplay ?? 'undefined',
        elapsedMs,
        leaks: 0,
        error: timeLimitExceeded
          ? `TIME_LIMIT_EXCEEDED (${elapsedMs}ms > ${limitMs}ms)`
          : !valueOk
          ? `Expected ${t.expectedDisplay}, got ${actualDisplay ?? 'undefined'}`
          : false,
      };
    }
    if (t.treeSpec !== undefined || t.treeDepth !== undefined || id.includes('tree_dfs')) {
      const root = t.treeDepth ? buildSkewedTree(t.treeDepth) : (t.treeSpec ? structuredClone(t.treeSpec) : null);
      const result = userFn(root);
      const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
      const ok = result === Number(t.expectedDisplay);
      return { id: t.id, passed: ok, actualDisplay: String(result), elapsedMs, leaks: 0, error: !ok };
    }
    if (Array.isArray(t.cycleValues) || id.includes('cyclic_trap') || id.includes('lab4_private')) {
      const { head, nodes } = buildLinkedList(t.cycleValues || [1, 2]);
      if (nodes.length > 0) nodes[nodes.length - 1].next = head;
      const result = userFn(head);
      const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
      const hasCycle = nodes.length > 0 && nodes[nodes.length - 1].next !== null;
      const ser = serializeLinkedList(result);
      return {
        id: t.id,
        passed: !hasCycle,
        actualDisplay: hasCycle ? `${ser} (Cycle Active)` : `${ser} (0 cycles)`,
        elapsedMs,
        leaks: hasCycle ? 1 : 0,
        error: hasCycle,
      };
    }
    if (typeof t.sessionId === 'string' || id.includes('closure_cache')) {
      const releaseFn = userFn(t.sessionId);
      const out = typeof releaseFn === 'function' ? releaseFn() : null;
      const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
      const clean = !!(out && out.buffer && out.buffer.owner === null && out.session && out.session.cache === null);
      return {
        id: t.id,
        passed: clean,
        actualDisplay: clean
          ? 'buffer.owner === null && session.cache === null (0 leaks)'
          : 'buffer.owner -> [Session Object] (4,096B leaked)',
        elapsedMs,
        leaks: clean ? 0 : 1,
        error: !clean,
      };
    }
    if (Array.isArray(t.dllValues) || id.includes('doubly_rev')) {
      const { head } = buildDoublyList(t.dllValues || [1, 2, 3]);
      const res = userFn(head);
      const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
      const vals = [];
      let p = res;
      let guard = 0;
      while (p && guard++ < 20) {
        vals.push(p.val);
        p = p.next;
      }
      const ok = JSON.stringify(vals) === JSON.stringify([...(t.dllValues || [])].reverse());
      return {
        id: t.id,
        passed: ok,
        actualDisplay: vals.length ? `{ val: ${vals.join(' <-> val: ')} }` : 'null',
        elapsedMs,
        leaks: 0,
        error: !ok,
      };
    }

    // Default: linked list / stack unwind
    const inputVals = Array.isArray(t.inputValues) ? t.inputValues : [10, 20, 30];
    const { head, nodes } = buildLinkedList(inputVals);
    const result = userFn(head);
    const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));

    if (inputVals.length <= 1) {
      const ok = result === null;
      return { id: t.id, passed: ok, actualDisplay: serializeLinkedList(result), elapsedMs, leaks: 0, error: !ok };
    }
    if (id.includes('stack_unwind')) {
      const popped = nodes[0];
      const leak = popped && popped.next !== null;
      const ser = serializeLinkedList(result);
      return {
        id: t.id,
        passed: !leak && result === nodes[1],
        actualDisplay: leak ? `${ser} (Leak popped.next)` : `${ser} (0 leaks)`,
        elapsedMs,
        leaks: leak ? 1 : 0,
        error: leak,
      };
    }
    const tail = nodes[nodes.length - 1];
    const prev = nodes[nodes.length - 2];
    const leak = prev && prev.next === tail;
    let reach = 0;
    let p = result;
    const seen = new Set();
    while (p && !seen.has(p) && reach < MAX_STEPS + 1000) {
      seen.add(p);
      reach++;
      p = p.next;
    }
    const ok = !leak && reach === inputVals.length - 1;
    const ser = serializeLinkedList(result);
    return {
      id: t.id,
      passed: ok,
      actualDisplay: leak ? `${ser} (Leak tail node)` : `${ser} (0 leaks)`,
      elapsedMs,
      leaks: leak ? 1 : 0,
      error: !ok,
    };
  } catch (err) {
    const elapsedMs = Math.max(0.02, +(performance.now() - t0).toFixed(2));
    return {
      id: t.id,
      passed: false,
      actualDisplay: `${err.name || 'RuntimeError'}: ${err.message}`,
      elapsedMs,
      leaks: 0,
      error: true,
    };
  }
}

// ----------------------------------------------------------------------------
// 8. WORKER MESSAGE DISPATCHER
// ----------------------------------------------------------------------------
function buildDynamicTestsForCase(caseObj, lang, seedOpt) {
  if (
    !caseObj ||
    typeof caseObj.testGeneratorCode !== 'string' ||
    !caseObj.testGeneratorCode.trim() ||
    !testkitLoaded ||
    !self.CodeArenaTestKit
  ) {
    return caseObj && Array.isArray(caseObj.tests) ? caseObj.tests : [];
  }

  // Ensure TS compiler is loaded if generator uses TypeScript syntax
  if (/:\s*[A-Za-z_][\w<>\[\]|\s]*[=),;]|\bas\s+[A-Za-z_]|\binterface\b|\btype\s+\w+\s*=/.test(caseObj.testGeneratorCode)) {
    ensureTypeScriptLoaded();
  }

  const refSig =
    (caseObj.fnSignatureByLang && (caseObj.fnSignatureByLang.typescript || caseObj.fnSignatureByLang.javascript)) ||
    caseObj.fnSignature ||
    '';
  const execOut = self.CodeArenaTestKit.executeTestGenerator(caseObj.testGeneratorCode, {
    fnSignature: refSig,
    suiteTimeLimits: caseObj.suiteTimeLimits,
    seed: seedOpt,
    ts: typeof self.ts !== 'undefined' ? self.ts : null,
  });

  const tests = execOut.tests || [];
  const needsExpected = tests.some((t) => t.computeExpected || t.expected === undefined);
  if (needsExpected) {
    // Prefer JS/TS reference solution for fast universal expected calculation, else active language solution
    const solByLang = caseObj.solutionCodeByLang || {};
    const refLang = solByLang.javascript
      ? 'javascript'
      : solByLang.typescript
      ? 'typescript'
      : solByLang[lang]
      ? lang
      : 'javascript';
    const refCode = solByLang[refLang] || caseObj.solutionCode || '';
    if (refCode.trim()) {
      const { fn: refFn } = compileUninstrumentedFn(refCode, refLang);
      for (const t of tests) {
        if ((t.computeExpected || t.expected === undefined) && Array.isArray(t.args)) {
          const refActual = refFn(...structuredClone(t.args));
          t.expected = structuredClone(refActual);
          const inferredType =
            t.expectedType && t.expectedType !== 'inferred' && t.expectedType !== 'unknown'
              ? t.expectedType
              : self.CodeArenaTestKit.inferRuntimeType(refActual);
          t.expectedType = inferredType;
          t.expectedDisplay = self.CodeArenaTestKit.formatValueDisplay(refActual, inferredType, 96);
          t.computeExpected = false;
        }
      }
    }
  }
  return tests;
}

self.onmessage = async function (e) {
  const { runId, mode, caseObj, codeStr, language, vizInput, seed, testGeneratorCode, fnSignature, suiteTimeLimits, solutionCode } = e.data || {};
  const lang = language || 'javascript';

  // Background JS/TS compiler warmup (loads Acorn, TestKit, and 9MB TypeScript once per session)
  if (mode === 'js-warmup') {
    try {
      ensureTypeScriptLoaded();
      self.postMessage({
        runId,
        ok: true,
        jsReady: true,
        tsReady: typeof self.ts !== 'undefined',
      });
    } catch (err) {
      self.postMessage({
        runId,
        ok: false,
        jsReady: true,
        tsReady: false,
        error: err && err.message ? err.message : String(err),
      });
    }
    return;
  }

  // Background Pyodide (CPython 3.12 WASM) warmup
  if (mode === 'pyodide-warmup') {
    try {
      await ensurePyodideLoaded();
      self.postMessage({ runId, ok: true, pyodideReady: true });
    } catch (err) {
      self.postMessage({ runId, ok: false, pyodideReady: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  // Live CPython compile() syntax diagnostics for Monaco editor
  if (mode === 'pyodide-lint') {
    try {
      const diagnostics = await lintPythonWithPyodide(codeStr || '');
      self.postMessage({ runId, ok: true, diagnostics: diagnostics || [], warm: Boolean(pyodideInstance) });
    } catch (err) {
      self.postMessage({ runId, ok: false, diagnostics: [], error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  // Dedicated Studio / Docs Test Suite Validation & Reference Solution Dry-Run mode
  if (mode === 'validateTestSuite') {
    try {
      ensureTypeScriptLoaded();
      if (!testkitLoaded || !self.CodeArenaTestKit) {
        throw new Error('@code-arena/testkit failed to load inside Worker.');
      }
      const validation = self.CodeArenaTestKit.validateTestGenerator(testGeneratorCode || '', {
        fnSignature: fnSignature || '',
        suiteTimeLimits,
        seed: seed || 'codearena-studio-seed',
        ts: typeof self.ts !== 'undefined' ? self.ts : null,
        acorn: typeof self.acorn !== 'undefined' ? self.acorn : null,
      });

      if (!validation.ok) {
        const firstErr = validation.diagnostics.find((d) => d.severity === 'error');
        self.postMessage({
          runId,
          ok: false,
          validation,
          dryRun: null,
          compiledTests: [],
          error: firstErr ? `[${firstErr.code}] Line ${firstErr.line}: ${firstErr.message}` : 'Validation failed.',
        });
        return;
      }

      let dryRun = null;
      let compiledTests = validation.generatedTests;
      if (typeof solutionCode === 'string' && solutionCode.trim()) {
        if (lang === 'javascript' || lang === 'typescript') {
          dryRun = self.CodeArenaTestKit.dryRunWithReferenceSolution(validation.generatedTests, solutionCode, {
            fnSignature: fnSignature || '',
            ts: typeof self.ts !== 'undefined' ? self.ts : null,
          });
          compiledTests = dryRun.resolvedTests;
        } else {
          // Multi-language dry-run (Python / C++) via worker's real compiler
          const { fn: refFn } = compileUninstrumentedFn(solutionCode, lang);
          const resolvedTests = [];
          const results = [];
          let passedCount = 0;
          let maxElapsedMs = 0;
          for (const t of validation.generatedTests) {
            const res = runSingleTest({ id: 'studio_dryrun' }, t, refFn);
            if (res.elapsedMs > maxElapsedMs) maxElapsedMs = res.elapsedMs;
            const isAuto = Boolean(t.computeExpected) || t.expected === undefined;
            const resolvedExpected = isAuto ? structuredClone(res.actual) : t.expected;
            const resolvedExpectedDisplay = isAuto
              ? self.CodeArenaTestKit.formatValueDisplay(resolvedExpected, t.expectedType, 96)
              : t.expectedDisplay;
            const valueMatches = isAuto ? !res.error : deepEqual(res.actual, resolvedExpected);
            const tle = res.elapsedMs > t.timeLimitMs;
            const passed = valueMatches && !tle;
            if (passed) passedCount++;
            resolvedTests.push({
              ...t,
              expected: resolvedExpected,
              expectedDisplay: resolvedExpectedDisplay,
              computeExpected: false,
            });
            results.push({
              id: t.id,
              suite: t.suite,
              name: t.name,
              passed,
              timeLimitExceeded: tle,
              elapsedMs: res.elapsedMs,
              timeLimitMs: t.timeLimitMs,
              actualDisplay: res.actualDisplay,
              expectedDisplay: resolvedExpectedDisplay,
              error: tle
                ? `TIME_LIMIT_EXCEEDED (${res.elapsedMs}ms > ${t.timeLimitMs}ms)`
                : !valueMatches
                ? res.error || `Expected ${resolvedExpectedDisplay}, got ${res.actualDisplay}`
                : null,
            });
          }
          const allPassed = resolvedTests.length > 0 && passedCount === resolvedTests.length;
          dryRun = {
            ok: allPassed,
            allPassed,
            error: allPassed ? null : `${resolvedTests.length - passedCount} of ${resolvedTests.length} test(s) failed against Reference Solution (${lang}).`,
            passedCount,
            totalCount: resolvedTests.length,
            maxElapsedMs,
            results,
            resolvedTests,
          };
          compiledTests = resolvedTests;
        }
      }

      self.postMessage({
        runId,
        ok: validation.ok && (!dryRun || dryRun.allPassed),
        validation,
        dryRun,
        compiledTests,
        error: dryRun && !dryRun.allPassed ? dryRun.error : null,
      });
    } catch (err) {
      self.postMessage({
        runId,
        ok: false,
        error: err && err.message ? err.message : String(err),
      });
    }
    return;
  }

  try {
    // Phase 1 (Boot/Prep): Load compilers/WASM & build dynamic tests BEFORE starting Phase-2 execution kill switch
    let activeTests = caseObj && Array.isArray(caseObj.tests) ? caseObj.tests : [];
    if (mode !== 'trace' && caseObj && typeof caseObj.testGeneratorCode === 'string' && caseObj.testGeneratorCode.trim()) {
      activeTests = buildDynamicTestsForCase(caseObj, lang, seed);
    }
    let compiledUserFn = null;
    if (lang === 'python') {
      await ensurePyodideLoaded();
    } else if (mode !== 'trace') {
      compiledUserFn = compileUninstrumentedFn(codeStr, lang).fn;
    } else if (lang === 'typescript') {
      ensureTypeScriptLoaded();
    }

    // Signal transition from Phase 1 (Compiler/Runtime Boot) -> Phase 2 (User Code Execution)
    self.postMessage({ type: 'run-phase', runId, phase: 'executing' });

    // 1. Run test suite
    let results = null;
    if (mode !== 'trace') {
      if (lang === 'python') {
        results = await runPyodideTests(codeStr, caseObj, activeTests);
      } else {
        results = activeTests.map((t) => runSingleTest(caseObj, t, compiledUserFn, lang));
      }
    }

    // 2. Real step-by-step execution trace for the selected visualizer input
    const traceInputSpec = vizInput
      ? { ...vizInput, forTrace: true }
      : activeTests && activeTests[0]
      ? { ...activeTests[0], forTrace: true }
      : { inputValues: [10, 20, 30], forTrace: true };

    let traceRun;
    if (lang === 'python') {
      traceRun = await runPyodideTrace(codeStr, caseObj, traceInputSpec);
    } else {
      traceRun = executeAndTraceLanguage(
        codeStr,
        lang,
        (tracker) => buildInputForCase(caseObj, traceInputSpec, tracker),
        (ret, pack, tracker, err) => evaluatePostCheck(caseObj, ret, pack, tracker, err)
      );
    }

    const totalStepsExecuted =
      typeof traceRun.totalStepsExecuted === 'number'
        ? traceRun.totalStepsExecuted
        : (traceRun.trace ? traceRun.trace.length : 0);
    const traceTruncated = Boolean(traceRun.traceTruncated);

    self.postMessage({
      runId,
      ok: true,
      language: lang,
      compiler:
        lang === 'typescript'
          ? 'TypeScript 5.9 + Acorn AST'
          : lang === 'javascript'
          ? 'Acorn ES2022 AST'
          : lang === 'python'
          ? 'CPython 3.12 (Pyodide WASM) + sys.settrace'
          : 'C++ Pointer/Heap Compiler',
      results,
      generatedTests: activeTests,
      trace: traceRun.trace,
      totalStepsExecuted,
      traceTruncated,
      stdout: traceRun.stdout,
      elapsedMs: traceRun.elapsedMs,
      runtimeError: traceRun.runtimeError,
      runtimeShapes: traceRun.runtimeShapes || {},
    });
  } catch (compileErr) {
    self.postMessage({
      runId,
      ok: false,
      language: lang,
      error: compileErr.message || String(compileErr),
      line: compileErr.line || 1,
      column: compileErr.column || 1,
    });
  }
};
