// ============================================================================
// CodeArena Real Clang + LLD WebAssembly C++17 Compiler, Stepper & Visualizer
// Runs 100% client-side in a persistent isolated Web Worker (Zero server RCE):
//   - Real LLVM Clang (-cc1) & LLD (wasm-ld) + libc++/musl WASI sysroot
//   - Persistent Browser Cache API ('codearena-clang-v1') + streaming progress
//   - Precompiled C++17 STL + Runtime Prelude (prelude.pch) for fast compiles
//   - Token- & Scope-Aware C++ Source Instrumenter:
//       * Multi-frame RAII Call Stack (_CaFrame) for helpers & recursion
//       * Auto-bracing for single-line if / else / for / while bodies
//       * Live typed local variables (primitives, pointers, STL containers)
//       * Return-expression capture & host-side performance.now() per-test timings
//       * Real ListNode (next/prev) & TreeNode (left/right) heap + leak/cycle BFS
//       * Unlimited execution steps (Phase-2 watchdog) + 5,000-frame head+tail ring buffer
// ============================================================================

const CLANG_BASE_URL = 'https://binji.github.io/wasm-clang/';
const CLANG_SHARED_JS = `${CLANG_BASE_URL}shared.js`;
const CLANG_CACHE_NAME = 'codearena-clang-v1';
const MAX_CPP_TRACE_FRAMES = 5000;
const MAX_CPP_TRACE_STEPS = MAX_CPP_TRACE_FRAMES;

const _nativeImportScripts =
  typeof self !== 'undefined' && typeof self.importScripts === 'function'
    ? self.importScripts.bind(self)
    : null;

// Lock down importScripts immediately for sandbox safety
if (typeof self !== 'undefined') {
  self.importScripts = function () {
    throw new Error('SecurityError: importScripts is disabled inside the CodeArena C++ sandbox.');
  };
}

let clangApi = null;
let clangReadyPromise = null;
let preludePchReady = false;
let lastCompiledSrc = '';
let lastCompiledMod = null;
let lastOutputBuffer = '';
let hostLineCarry = '';
let hostTestStarts = new Map();
let hostTestElapsed = new Map();

function postCppStatus(status, message, progress) {
  if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
    self.postMessage({
      type: 'cpp-status',
      status,
      message,
      progress: typeof progress === 'number' ? progress : undefined,
    });
  }
}

// ----------------------------------------------------------------------------
// 1. BROWSER CACHE API + STREAMING PROGRESS FETCHER
// ----------------------------------------------------------------------------
async function fetchWithCacheAndProgress(url, label) {
  const fullUrl = url.startsWith('http') ? url : `${CLANG_BASE_URL}${url}`;
  let cache = null;
  try {
    if (typeof caches !== 'undefined') {
      cache = await caches.open(CLANG_CACHE_NAME);
      const cached = await cache.match(fullUrl);
      if (cached && cached.ok) {
        return await cached.arrayBuffer();
      }
    }
  } catch {
    // Cache API unavailable in private browsing or test environments
  }

  postCppStatus('loading', `Downloading ${label}...`, 0);
  const res = await fetch(fullUrl, { mode: 'cors' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${fullUrl}`);
  }

  const total = Number(res.headers.get('content-length') || 0);
  let arrayBuf;

  if (res.body && typeof res.body.getReader === 'function' && total > 0) {
    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;
    let lastPct = -1;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      const pct = Math.min(99, Math.floor((loaded / total) * 100));
      if (pct >= lastPct + 5) {
        lastPct = pct;
        postCppStatus('loading', `Downloading ${label} (${pct}%)...`, pct);
      }
    }
    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    arrayBuf = merged.buffer;
  } else {
    arrayBuf = await res.arrayBuffer();
  }

  if (cache) {
    try {
      const contentType = url.endsWith('.tar') ? 'application/x-tar' : 'application/wasm';
      await cache.put(
        fullUrl,
        new Response(arrayBuf.slice(0), {
          status: 200,
          headers: { 'Content-Type': contentType },
        })
      );
    } catch {
      // Ignore quota errors
    }
  }

  return arrayBuf;
}

async function ensureClangLoaded() {
  if (clangApi) return clangApi;
  if (clangReadyPromise) return clangReadyPromise;

  clangReadyPromise = (async () => {
    postCppStatus('loading', 'Loading Clang + LLD WebAssembly toolchain...', 0);
    try {
      let ApiCtor = typeof API === 'function' ? API : self.API;
      if (typeof ApiCtor !== 'function') {
        if (!_nativeImportScripts) {
          throw new Error('Web Worker importScripts unavailable to load Clang/LLD runtime.');
        }
        _nativeImportScripts(CLANG_SHARED_JS);
        ApiCtor = typeof API === 'function' ? API : self.API;
      }
      if (typeof ApiCtor !== 'function') {
        throw new Error('wasm-clang shared.js did not expose API constructor.');
      }

      // Polyfill missing WASI clock syscalls in wasm-clang/shared.js so C++ <ctime>/<chrono>/clock() never crash
      const AppCtor = typeof App === 'function' ? App : self.App;
      if (typeof AppCtor === 'function' && AppCtor.prototype) {
        const writeU64 = (memObj, addr, bigVal) => {
          if (!memObj) return;
          if (typeof memObj.write64 === 'function') {
            const low = Number(bigVal & 0xffffffffn);
            const high = Number((bigVal >> 32n) & 0xffffffffn);
            memObj.write64(addr, low, high);
            return;
          }
          const buf = (memObj.mem && memObj.mem.buffer) || memObj.buffer;
          if (buf) {
            new DataView(buf).setBigUint64(addr, bigVal, true);
          }
        };
        AppCtor.prototype.clock_res_get = function (_clockId, resOut) {
          writeU64(this.mem, resOut, 1000n);
          return 0;
        };
        AppCtor.prototype.clock_time_get = function (clockId, _precision, timeOut) {
          const ms = clockId === 0 ? Date.now() : performance.now();
          const ns = BigInt(Math.max(0, Math.floor(ms * 1e6)));
          writeU64(this.mem, timeOut, ns);
          return 0;
        };
      }

      const api = new ApiCtor({
        clang: 'clang',
        lld: 'lld',
        memfs: 'memfs',
        sysroot: 'sysroot.tar',
        showTiming: false,
        readBuffer: async (filename) => {
          return await fetchWithCacheAndProgress(filename, filename);
        },
        compileStreaming: async (filename) => {
          const buf = await fetchWithCacheAndProgress(filename, filename);
          return await WebAssembly.compile(buf);
        },
        hostWrite: (str) => {
          const chunk = String(str || '');
          lastOutputBuffer += chunk;
          hostLineCarry += chunk;
          let nl;
          while ((nl = hostLineCarry.indexOf('\n')) !== -1) {
            const line = hostLineCarry.slice(0, nl).trim();
            hostLineCarry = hostLineCarry.slice(nl + 1);
            if (line.startsWith('__CA_TSTART__')) {
              const idx = Number(line.slice('__CA_TSTART__'.length));
              if (Number.isFinite(idx)) hostTestStarts.set(idx, performance.now());
            } else if (line.startsWith('__CA_TEST__')) {
              const m = /^__CA_TEST__(\d+)__/.exec(line);
              if (m) {
                const idx = Number(m[1]);
                const t0 = hostTestStarts.get(idx);
                if (typeof t0 === 'number') {
                  hostTestElapsed.set(idx, Math.max(0.01, performance.now() - t0));
                }
              }
            }
          }
        },
      });

      api.clangCommonArgs = [
        '-disable-free',
        '-isysroot', '/',
        '-internal-isystem', '/include/c++/v1',
        '-internal-isystem', '/include',
        '-internal-isystem', '/lib/clang/8.0.1/include',
        '-std=c++17',
        '-ferror-limit', '19',
        '-fmessage-length', '0',
        '-fno-color-diagnostics',
      ];

      await api.ready;
      await api.getModule('clang');
      await api.getModule('lld');

      // Precompile CA_CPP_PRELUDE into prelude.pch ONCE for ~5-10x faster compiles
      try {
        postCppStatus('loading', 'Precompiling C++17 STL + Visualizer Prelude (PCH)...', 95);
        api.memfs.addFile('prelude.hpp', CA_CPP_PRELUDE);
        const clangMod = await api.getModule('clang');
        lastOutputBuffer = '';
        await api.run(
          clangMod,
          'clang',
          '-cc1',
          '-emit-pch',
          ...api.clangCommonArgs,
          '-O0',
          '-x',
          'c++-header',
          '-o',
          'prelude.pch',
          'prelude.hpp'
        );
        preludePchReady = true;
      } catch {
        preludePchReady = false;
      }

      clangApi = api;
      postCppStatus('ready', 'Clang + LLD (C++17 WASM) Ready', 100);
      return api;
    } catch (err) {
      clangReadyPromise = null;
      const msg = `Clang/LLD WASM failed to load: ${err && err.message ? err.message : String(err)}`;
      postCppStatus('error', msg);
      throw new Error(msg);
    }
  })();

  return clangReadyPromise;
}

// ----------------------------------------------------------------------------
// 2. STRIP ANSI & PARSE CLANG DIAGNOSTICS / CODE COMPLETIONS
// ----------------------------------------------------------------------------
function stripAnsi(s) {
  return String(s || '').replace(/\x1b\[[0-9;]*m/g, '');
}

function parseClangDiagnostics(rawOutput, lineOffset = 0) {
  const clean = stripAnsi(rawOutput);
  const diags = [];
  const re = /solution\.cc:(\d+):(\d+):\s*(fatal error|error|warning|note):\s*(.+)$/gm;
  let m;
  while ((m = re.exec(clean)) !== null) {
    const rawLine = Number(m[1]) || 1;
    const adjLine = Math.max(1, rawLine - lineOffset);
    const col = Number(m[2]) || 1;
    const sev = m[3];
    const msg = m[4].trim();
    if (sev === 'note') continue;
    diags.push({
      line: adjLine,
      column: col,
      endLine: adjLine,
      endColumn: col + 2,
      severity: sev === 'warning' ? 'warning' : 'error',
      code: sev === 'warning' ? 'clang-warning' : 'clang-error',
      message: msg,
    });
  }
  return diags;
}

function parseClangCompletions(rawOutput) {
  const clean = stripAnsi(rawOutput);
  const items = [];
  const seen = new Set();
  const re = /^COMPLETION:\s+([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.+)$/gm;
  let m;
  while ((m = re.exec(clean)) !== null) {
    const label = m[1];
    if (seen.has(label) || label.startsWith('__') || label.startsWith('_ca_') || label.startsWith('_Ca')) continue;
    seen.add(label);
    const rawDetail = m[2]
      .replace(/\[#([^#]*)#\]/g, '$1 ')
      .replace(/<#([^#]*)#>/g, '$1')
      .replace(/\{#([^#]*)#\}/g, '$1')
      .trim();
    const isFn = /\(/.test(rawDetail);
    items.push({
      label,
      kind: isFn ? 'method' : 'property',
      detail: rawDetail,
      insert: label,
      source: 'clang',
    });
    if (items.length >= 60) break;
  }
  return items;
}

// ----------------------------------------------------------------------------
// 3. C++17 RUNTIME PRELUDE (STL + HEAP TRACKING + RAII CALL STACK + SERIALIZERS)
// ----------------------------------------------------------------------------
const CA_CPP_PRELUDE = `#include <iostream>
#include <vector>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <map>
#include <set>
#include <stack>
#include <queue>
#include <deque>
#include <utility>
#include <algorithm>
#include <numeric>
#include <sstream>
#include <cmath>
#include <climits>
#include <cstdint>
#include <ctime>
#include <cstdlib>
#include <initializer_list>

struct ListNode;
struct TreeNode;

static bool _ca_trace_on = false;
static bool _ca_track_alloc = false;
static int _ca_step_count = 0;
static const int _CA_HEAD_CAP = 2500;
static const int _CA_TAIL_CAP = 2500;
static std::vector<std::string> _ca_tail_ring;
static int _ca_tail_cursor = 0;
static int _ca_tail_count = 0;

struct _CaFreedMeta {
  std::string kind;
  int val;
};

static std::vector<ListNode*> _ca_list_order;
static std::unordered_map<uintptr_t, ListNode*> _ca_list_map;
static std::vector<TreeNode*> _ca_tree_order;
static std::unordered_map<uintptr_t, TreeNode*> _ca_tree_map;
static std::vector<std::pair<uintptr_t, _CaFreedMeta>> _ca_freed_list;

#ifndef CA_LISTNODE_DEFINED
#define CA_LISTNODE_DEFINED
struct ListNode {
  int val;
  ListNode* next;
  ListNode* prev;
  ListNode(int x = 0, ListNode* n = nullptr, ListNode* p = nullptr) : val(x), next(n), prev(p) {
    if (_ca_track_alloc) {
      uintptr_t a = reinterpret_cast<uintptr_t>(this);
      if (_ca_list_map.find(a) == _ca_list_map.end()) {
        _ca_list_map[a] = this;
        _ca_list_order.push_back(this);
      }
    }
  }
  ~ListNode() {
    uintptr_t a = reinterpret_cast<uintptr_t>(this);
    _ca_list_map.erase(a);
  }
};
#endif

#ifndef CA_TREENODE_DEFINED
#define CA_TREENODE_DEFINED
struct TreeNode {
  int val;
  TreeNode* left;
  TreeNode* right;
  TreeNode(int x = 0, TreeNode* l = nullptr, TreeNode* r = nullptr) : val(x), left(l), right(r) {
    if (_ca_track_alloc) {
      uintptr_t a = reinterpret_cast<uintptr_t>(this);
      if (_ca_tree_map.find(a) == _ca_tree_map.end()) {
        _ca_tree_map[a] = this;
        _ca_tree_order.push_back(this);
      }
    }
  }
  ~TreeNode() {
    uintptr_t a = reinterpret_cast<uintptr_t>(this);
    _ca_tree_map.erase(a);
  }
};
#endif

static void _ca_reset_heap_tracking() {
  _ca_list_order.clear();
  _ca_list_map.clear();
  _ca_tree_order.clear();
  _ca_tree_map.clear();
  _ca_freed_list.clear();
  _ca_tail_ring.clear();
  _ca_tail_cursor = 0;
  _ca_tail_count = 0;
}

static void _ca_free(ListNode* p) {
  if (!p) return;
  uintptr_t a = reinterpret_cast<uintptr_t>(p);
  if (_ca_track_alloc) {
    _ca_freed_list.push_back({ a, { "ListNode", p->val } });
  }
  _ca_list_map.erase(a);
  delete p;
}

static void _ca_free(TreeNode* p) {
  if (!p) return;
  uintptr_t a = reinterpret_cast<uintptr_t>(p);
  if (_ca_track_alloc) {
    _ca_freed_list.push_back({ a, { "TreeNode", p->val } });
  }
  _ca_tree_map.erase(a);
  delete p;
}

template<typename T>
static void _ca_free(T* p) {
  delete p;
}

static std::string _ca_hex(uintptr_t a) {
  std::ostringstream os;
  os << "0x" << std::hex << a;
  return os.str();
}

static std::string _ca_escape(const std::string& s) {
  std::string out;
  out.reserve(s.size() + 4);
  for (unsigned char c : s) {
    if (c == '"' || c == '\\\\') { out += '\\\\'; out += static_cast<char>(c); }
    else if (c == '\\n') out += "\\\\n";
    else if (c == '\\r') out += "\\\\r";
    else if (c == '\\t') out += "\\\\t";
    else if (c < 0x20) out += ' ';
    else out += static_cast<char>(c);
  }
  return out;
}

// --- Test Output JSON Serializers (_ca_json) ---
static std::string _ca_json(int v) { return std::to_string(v); }
static std::string _ca_json(long v) { return std::to_string(v); }
static std::string _ca_json(long long v) { return std::to_string(v); }
static std::string _ca_json(unsigned int v) { return std::to_string(v); }
static std::string _ca_json(unsigned long v) { return std::to_string(v); }
static std::string _ca_json(unsigned long long v) { return std::to_string(v); }
static std::string _ca_json(double v) {
  if (std::isnan(v) || std::isinf(v)) return "null";
  std::ostringstream o;
  o << v;
  return o.str();
}
static std::string _ca_json(float v) { return _ca_json(static_cast<double>(v)); }
static std::string _ca_json(bool v) { return v ? "true" : "false"; }
static std::string _ca_json(char c) {
  std::string s(1, c);
  return "\\"" + _ca_escape(s) + "\\"";
}
static std::string _ca_json(const std::string& s) {
  return "\\"" + _ca_escape(s) + "\\"";
}
static std::string _ca_json(const char* s) {
  return s ? _ca_json(std::string(s)) : "null";
}
static std::string _ca_json(const std::vector<bool>& vec) {
  std::string out = "[";
  for (size_t i = 0; i < vec.size(); ++i) {
    if (i) out += ",";
    out += vec[i] ? "true" : "false";
  }
  out += "]";
  return out;
}
template<typename T>
static std::string _ca_json(const std::vector<T>& vec) {
  std::string out = "[";
  for (size_t i = 0; i < vec.size(); ++i) {
    if (i) out += ",";
    out += _ca_json(vec[i]);
  }
  out += "]";
  return out;
}
static std::string _ca_json(ListNode* head) {
  std::string out = "[";
  std::unordered_set<uintptr_t> seen;
  ListNode* cur = head;
  int n = 0;
  while (cur && n < 200) {
    uintptr_t addr = reinterpret_cast<uintptr_t>(cur);
    if (seen.count(addr)) break;
    seen.insert(addr);
    if (n++) out += ",";
    out += std::to_string(cur->val);
    cur = cur->next;
  }
  out += "]";
  return out;
}
static std::string _ca_json(TreeNode* root) {
  if (!root) return "null";
  return "{\\"val\\":" + std::to_string(root->val) + ",\\"left\\":" + _ca_json(root->left) + ",\\"right\\":" + _ca_json(root->right) + "}";
}

// --- Compact Cell Formatter for Container Elements ---
static std::string _ca_cell(int v) { return std::to_string(v); }
static std::string _ca_cell(long v) { return std::to_string(v); }
static std::string _ca_cell(long long v) { return std::to_string(v); }
static std::string _ca_cell(unsigned int v) { return std::to_string(v); }
static std::string _ca_cell(unsigned long v) { return std::to_string(v); }
static std::string _ca_cell(unsigned long long v) { return std::to_string(v); }
static std::string _ca_cell(double v) { std::ostringstream o; o << v; return o.str(); }
static std::string _ca_cell(float v) { std::ostringstream o; o << v; return o.str(); }
static std::string _ca_cell(bool v) { return v ? "true" : "false"; }
static std::string _ca_cell(char c) { std::string s(1, c); return "'" + s + "'"; }
static std::string _ca_cell(const std::string& s) { return "\\"" + s + "\\""; }
static std::string _ca_cell(ListNode* p) { return p ? _ca_hex(reinterpret_cast<uintptr_t>(p)) : "nullptr"; }
static std::string _ca_cell(TreeNode* p) { return p ? _ca_hex(reinterpret_cast<uintptr_t>(p)) : "nullptr"; }
template<typename A, typename B>
static std::string _ca_cell(const std::pair<A, B>& p) {
  return "(" + _ca_cell(p.first) + ", " + _ca_cell(p.second) + ")";
}
struct _CaLowPrio {};
struct _CaHighPrio : _CaLowPrio {};
template<typename T>
static std::string _ca_cell_dispatch(const T& x, _CaHighPrio) { return _ca_cell(x); }
template<typename T>
static std::string _ca_cell_dispatch(const T&, _CaLowPrio) { return "<obj>"; }

// --- Rich Typed Variable Serializers (_ca_val) using Tag Dispatch ---
static std::string _ca_val_impl(int v, _CaHighPrio) {
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"int\\",\\"v\\":" + std::to_string(v) + ",\\"s\\":\\"" + std::to_string(v) + "\\"}";
}
static std::string _ca_val_impl(long v, _CaHighPrio) {
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"long\\",\\"v\\":" + std::to_string(v) + ",\\"s\\":\\"" + std::to_string(v) + "\\"}";
}
static std::string _ca_val_impl(long long v, _CaHighPrio) {
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"long long\\",\\"v\\":" + std::to_string(v) + ",\\"s\\":\\"" + std::to_string(v) + "\\"}";
}
static std::string _ca_val_impl(unsigned int v, _CaHighPrio) {
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"unsigned int\\",\\"v\\":" + std::to_string(v) + ",\\"s\\":\\"" + std::to_string(v) + "\\"}";
}
static std::string _ca_val_impl(unsigned long v, _CaHighPrio) {
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"size_t\\",\\"v\\":" + std::to_string(v) + ",\\"s\\":\\"" + std::to_string(v) + "\\"}";
}
static std::string _ca_val_impl(unsigned long long v, _CaHighPrio) {
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"size_t\\",\\"v\\":" + std::to_string(v) + ",\\"s\\":\\"" + std::to_string(v) + "\\"}";
}
static std::string _ca_val_impl(double v, _CaHighPrio) {
  std::string js = _ca_json(v);
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"double\\",\\"v\\":" + js + ",\\"s\\":\\"" + _ca_escape(js) + "\\"}";
}
static std::string _ca_val_impl(float v, _CaHighPrio) {
  std::string js = _ca_json(v);
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"float\\",\\"v\\":" + js + ",\\"s\\":\\"" + _ca_escape(js) + "\\"}";
}
static std::string _ca_val_impl(bool v, _CaHighPrio) {
  return v ? "{\\"k\\":\\"prim\\",\\"t\\":\\"bool\\",\\"v\\":true,\\"s\\":\\"true\\"}"
           : "{\\"k\\":\\"prim\\",\\"t\\":\\"bool\\",\\"v\\":false,\\"s\\":\\"false\\"}";
}
static std::string _ca_val_impl(char c, _CaHighPrio) {
  std::string e = _ca_escape(std::string(1, c));
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"char\\",\\"v\\":\\"" + e + "\\",\\"s\\":\\"'" + e + "'\\"}";
}
static std::string _ca_val_impl(const std::string& s, _CaHighPrio) {
  std::string clip = s.size() > 80 ? s.substr(0, 80) + "..." : s;
  std::string e = _ca_escape(clip);
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"std::string\\",\\"v\\":\\"" + e + "\\",\\"s\\":\\"\\\\\\"" + e + "\\\\\\"\\"}";
}
static std::string _ca_val_impl(const char* s, _CaHighPrio) {
  if (!s) return "{\\"k\\":\\"prim\\",\\"t\\":\\"const char*\\",\\"v\\":null,\\"s\\":\\"nullptr\\"}";
  return _ca_val_impl(std::string(s), _CaHighPrio{});
}
static std::string _ca_val_impl(ListNode* p, _CaHighPrio) {
  if (!p) return "{\\"k\\":\\"ptr\\",\\"t\\":\\"ListNode*\\",\\"ref\\":null,\\"s\\":\\"nullptr\\"}";
  std::string h = _ca_hex(reinterpret_cast<uintptr_t>(p));
  return "{\\"k\\":\\"ptr\\",\\"t\\":\\"ListNode*\\",\\"ref\\":\\"" + h + "\\",\\"s\\":\\"" + h + "\\"}";
}
static std::string _ca_val_impl(const ListNode* p, _CaHighPrio) {
  return _ca_val_impl(const_cast<ListNode*>(p), _CaHighPrio{});
}
static std::string _ca_val_impl(TreeNode* p, _CaHighPrio) {
  if (!p) return "{\\"k\\":\\"ptr\\",\\"t\\":\\"TreeNode*\\",\\"ref\\":null,\\"s\\":\\"nullptr\\"}";
  std::string h = _ca_hex(reinterpret_cast<uintptr_t>(p));
  return "{\\"k\\":\\"ptr\\",\\"t\\":\\"TreeNode*\\",\\"ref\\":\\"" + h + "\\",\\"s\\":\\"" + h + "\\"}";
}
static std::string _ca_val_impl(const TreeNode* p, _CaHighPrio) {
  return _ca_val_impl(const_cast<TreeNode*>(p), _CaHighPrio{});
}
static std::string _ca_val_impl(const std::vector<bool>& vec, _CaHighPrio) {
  size_t lim = vec.size() > 64 ? 64 : vec.size();
  std::string out = "{\\"k\\":\\"arr\\",\\"t\\":\\"std::vector<bool>[" + std::to_string(vec.size()) + "]\\",\\"len\\":" + std::to_string(vec.size()) + ",\\"trunc\\":" + (vec.size() > 64 ? "true" : "false") + ",\\"items\\":[";
  for (size_t i = 0; i < lim; ++i) {
    if (i) out += ",";
    out += vec[i] ? "\\"true\\"" : "\\"false\\"";
  }
  out += "]}";
  return out;
}
template<typename T>
static std::string _ca_val_impl(const std::vector<std::vector<T>>& mat, _CaHighPrio) {
  size_t rLim = mat.size() > 8 ? 8 : mat.size();
  bool trunc = mat.size() > 8;
  std::string out = "{\\"k\\":\\"mat\\",\\"t\\":\\"std::vector<vector>[" + std::to_string(mat.size()) + "]\\",\\"rows\\":[";
  for (size_t r = 0; r < rLim; ++r) {
    if (r) out += ",";
    size_t cLim = mat[r].size() > 8 ? 8 : mat[r].size();
    if (mat[r].size() > 8) trunc = true;
    out += "[";
    for (size_t c = 0; c < cLim; ++c) {
      if (c) out += ",";
      out += "\\"" + _ca_escape(_ca_cell_dispatch(mat[r][c], _CaHighPrio{})) + "\\"";
    }
    out += "]";
  }
  out += "],\\"trunc\\":" + std::string(trunc ? "true" : "false") + "}";
  return out;
}
template<typename T>
static std::string _ca_val_impl(const std::vector<T>& vec, _CaHighPrio) {
  size_t lim = vec.size() > 64 ? 64 : vec.size();
  std::string out = "{\\"k\\":\\"arr\\",\\"t\\":\\"std::vector[" + std::to_string(vec.size()) + "]\\",\\"len\\":" + std::to_string(vec.size()) + ",\\"trunc\\":" + (vec.size() > 64 ? "true" : "false") + ",\\"items\\":[";
  for (size_t i = 0; i < lim; ++i) {
    if (i) out += ",";
    out += "\\"" + _ca_escape(_ca_cell_dispatch(vec[i], _CaHighPrio{})) + "\\"";
  }
  out += "]}";
  return out;
}
template<typename T>
static std::string _ca_val_impl(const std::deque<T>& dq, _CaHighPrio) {
  size_t lim = dq.size() > 64 ? 64 : dq.size();
  std::string out = "{\\"k\\":\\"arr\\",\\"t\\":\\"std::deque[" + std::to_string(dq.size()) + "]\\",\\"len\\":" + std::to_string(dq.size()) + ",\\"trunc\\":" + (dq.size() > 64 ? "true" : "false") + ",\\"items\\":[";
  for (size_t i = 0; i < lim; ++i) {
    if (i) out += ",";
    out += "\\"" + _ca_escape(_ca_cell_dispatch(dq[i], _CaHighPrio{})) + "\\"";
  }
  out += "]}";
  return out;
}
template<typename T>
static std::string _ca_val_impl(const std::stack<T>& st, _CaHighPrio) {
  std::stack<T> cp = st;
  std::vector<std::string> items;
  while (!cp.empty() && items.size() < 32) {
    items.push_back(_ca_cell_dispatch(cp.top(), _CaHighPrio{}));
    cp.pop();
  }
  std::reverse(items.begin(), items.end());
  std::string out = "{\\"k\\":\\"arr\\",\\"t\\":\\"std::stack[" + std::to_string(st.size()) + "]\\",\\"len\\":" + std::to_string(st.size()) + ",\\"trunc\\":" + (st.size() > 32 ? "true" : "false") + ",\\"items\\":[";
  for (size_t i = 0; i < items.size(); ++i) {
    if (i) out += ",";
    out += "\\"" + _ca_escape(items[i]) + "\\"";
  }
  out += "]}";
  return out;
}
template<typename T>
static std::string _ca_val_impl(const std::queue<T>& q, _CaHighPrio) {
  std::queue<T> cp = q;
  std::vector<std::string> items;
  while (!cp.empty() && items.size() < 32) {
    items.push_back(_ca_cell_dispatch(cp.front(), _CaHighPrio{}));
    cp.pop();
  }
  std::string out = "{\\"k\\":\\"arr\\",\\"t\\":\\"std::queue[" + std::to_string(q.size()) + "]\\",\\"len\\":" + std::to_string(q.size()) + ",\\"trunc\\":" + (q.size() > 32 ? "true" : "false") + ",\\"items\\":[";
  for (size_t i = 0; i < items.size(); ++i) {
    if (i) out += ",";
    out += "\\"" + _ca_escape(items[i]) + "\\"";
  }
  out += "]}";
  return out;
}
template<typename K, typename V>
static std::string _ca_val_impl(const std::unordered_map<K, V>& mp, _CaHighPrio) {
  std::string out = "{\\"k\\":\\"map\\",\\"t\\":\\"std::unordered_map(" + std::to_string(mp.size()) + ")\\",\\"entries\\":[";
  size_t i = 0;
  for (const auto& kv : mp) {
    if (i >= 32) break;
    if (i++) out += ",";
    out += "{\\"key\\":\\"" + _ca_escape(_ca_cell_dispatch(kv.first, _CaHighPrio{})) + "\\",\\"val\\":\\"" + _ca_escape(_ca_cell_dispatch(kv.second, _CaHighPrio{})) + "\\"}";
  }
  out += "]}";
  return out;
}
template<typename K, typename V>
static std::string _ca_val_impl(const std::map<K, V>& mp, _CaHighPrio) {
  std::string out = "{\\"k\\":\\"map\\",\\"t\\":\\"std::map(" + std::to_string(mp.size()) + ")\\",\\"entries\\":[";
  size_t i = 0;
  for (const auto& kv : mp) {
    if (i >= 32) break;
    if (i++) out += ",";
    out += "{\\"key\\":\\"" + _ca_escape(_ca_cell_dispatch(kv.first, _CaHighPrio{})) + "\\",\\"val\\":\\"" + _ca_escape(_ca_cell_dispatch(kv.second, _CaHighPrio{})) + "\\"}";
  }
  out += "]}";
  return out;
}
template<typename T>
static std::string _ca_val_impl(const std::unordered_set<T>& st, _CaHighPrio) {
  std::string out = "{\\"k\\":\\"set\\",\\"t\\":\\"std::unordered_set(" + std::to_string(st.size()) + ")\\",\\"items\\":[";
  size_t i = 0;
  for (const auto& el : st) {
    if (i >= 32) break;
    if (i++) out += ",";
    out += "\\"" + _ca_escape(_ca_cell_dispatch(el, _CaHighPrio{})) + "\\"";
  }
  out += "]}";
  return out;
}
template<typename T>
static std::string _ca_val_impl(const std::set<T>& st, _CaHighPrio) {
  std::string out = "{\\"k\\":\\"set\\",\\"t\\":\\"std::set(" + std::to_string(st.size()) + ")\\",\\"items\\":[";
  size_t i = 0;
  for (const auto& el : st) {
    if (i >= 32) break;
    if (i++) out += ",";
    out += "\\"" + _ca_escape(_ca_cell_dispatch(el, _CaHighPrio{})) + "\\"";
  }
  out += "]}";
  return out;
}
template<typename A, typename B>
static std::string _ca_val_impl(const std::pair<A, B>& p, _CaHighPrio) {
  return "{\\"k\\":\\"obj\\",\\"t\\":\\"std::pair\\",\\"entries\\":[{\\"key\\":\\"first\\",\\"val\\":\\"" + _ca_escape(_ca_cell_dispatch(p.first, _CaHighPrio{})) + "\\"},{\\"key\\":\\"second\\",\\"val\\":\\"" + _ca_escape(_ca_cell_dispatch(p.second, _CaHighPrio{})) + "\\"}]}";
}
template<typename T>
static std::string _ca_val_impl(const T&, _CaLowPrio) {
  return "{\\"k\\":\\"prim\\",\\"t\\":\\"value\\",\\"v\\":\\"<object>\\",\\"s\\":\\"<object>\\"}";
}
template<typename T>
static std::string _ca_val(const T& x) {
  return _ca_val_impl(x, _CaHighPrio{});
}

static std::string _ca_pack(std::initializer_list<std::pair<const char*, std::string>> items) {
  std::string out = "{";
  bool first = true;
  for (const auto& kv : items) {
    if (!first) out += ",";
    first = false;
    out += "\\"";
    out += kv.first;
    out += "\\":";
    out += kv.second;
  }
  out += "}";
  return out;
}

// --- Heap Input Builders ---
static ListNode* _ca_make_list(const std::vector<int>& vals) {
  if (vals.empty()) return nullptr;
  ListNode* head = new ListNode(vals[0]);
  ListNode* cur = head;
  for (size_t i = 1; i < vals.size(); ++i) {
    cur->next = new ListNode(vals[i]);
    cur = cur->next;
  }
  return head;
}
static ListNode* _ca_make_dll(const std::vector<int>& vals) {
  if (vals.empty()) return nullptr;
  ListNode* head = new ListNode(vals[0]);
  ListNode* cur = head;
  for (size_t i = 1; i < vals.size(); ++i) {
    ListNode* nxt = new ListNode(vals[i], nullptr, cur);
    cur->next = nxt;
    cur = nxt;
  }
  return head;
}
static ListNode* _ca_make_cycle(const std::vector<int>& vals) {
  if (vals.empty()) return nullptr;
  ListNode* head = _ca_make_list(vals);
  ListNode* cur = head;
  while (cur->next) cur = cur->next;
  cur->next = head;
  return head;
}
static TreeNode* _ca_make_skewed_tree(int depth) {
  TreeNode* root = nullptr;
  for (int i = depth; i >= 1; --i) {
    root = new TreeNode(i, root, nullptr);
  }
  return root;
}

// --- RAII Multi-Frame Call Stack & Step Emitter (zero-exception WASI-safe) ---

struct _CaFrameEntry {
  int id;
  std::string fn;
  int line;
  std::string varsJson;
};
static std::vector<_CaFrameEntry> _ca_stack;
static int _ca_frame_seq = 0;

static void _ca_emit_step(int line, const char* fnName, const std::string& varsJson) {
  if (!_ca_trace_on) return;
  _ca_step_count++;
  if (!_ca_stack.empty()) {
    _ca_stack.back().line = line;
    _ca_stack.back().varsJson = varsJson;
  }
  std::ostringstream _sb;
  _sb << "__CA_STEP__{\\"line\\":" << line << ",\\"fn\\":\\"" << fnName << "\\",\\"stack\\":[";
  for (size_t i = 0; i < _ca_stack.size(); ++i) {
    if (i) _sb << ",";
    const auto& fr = _ca_stack[i];
    _sb << "{\\"id\\":" << fr.id << ",\\"fn\\":\\"" << fr.fn << "\\",\\"line\\":" << fr.line << ",\\"vars\\":" << fr.varsJson << "}";
  }
  _sb << "],\\"heap\\":[";
  int emitted = 0;
  for (ListNode* p : _ca_list_order) {
    if (emitted >= 40) break;
    uintptr_t a = reinterpret_cast<uintptr_t>(p);
    if (_ca_list_map.find(a) == _ca_list_map.end()) continue;
    if (emitted++) _sb << ",";
    _sb << "{\\"id\\":\\"" << _ca_hex(a) << "\\",\\"kind\\":\\"ListNode\\",\\"val\\":" << p->val
        << ",\\"next\\":\\"" << (p->next ? _ca_hex(reinterpret_cast<uintptr_t>(p->next)) : "") << "\\""
        << ",\\"prev\\":\\"" << (p->prev ? _ca_hex(reinterpret_cast<uintptr_t>(p->prev)) : "") << "\\"}";
  }
  for (TreeNode* t : _ca_tree_order) {
    if (emitted >= 40) break;
    uintptr_t a = reinterpret_cast<uintptr_t>(t);
    if (_ca_tree_map.find(a) == _ca_tree_map.end()) continue;
    if (emitted++) _sb << ",";
    _sb << "{\\"id\\":\\"" << _ca_hex(a) << "\\",\\"kind\\":\\"TreeNode\\",\\"val\\":" << t->val
        << ",\\"left\\":\\"" << (t->left ? _ca_hex(reinterpret_cast<uintptr_t>(t->left)) : "") << "\\""
        << ",\\"right\\":\\"" << (t->right ? _ca_hex(reinterpret_cast<uintptr_t>(t->right)) : "") << "\\"}";
  }
  _sb << "],\\"freed\\":[";
  int fEmit = 0;
  for (const auto& fp : _ca_freed_list) {
    if (fEmit >= 16) break;
    if (fEmit++) _sb << ",";
    _sb << "{\\"id\\":\\"" << _ca_hex(fp.first) << "\\",\\"kind\\":\\"" << fp.second.kind << "\\",\\"val\\":" << fp.second.val << "}";
  }
  _sb << "]}\\n";

  if (_ca_step_count <= _CA_HEAD_CAP) {
    std::cout << _sb.str();
  } else {
    if (static_cast<int>(_ca_tail_ring.size()) < _CA_TAIL_CAP) {
      _ca_tail_ring.resize(_CA_TAIL_CAP);
    }
    _ca_tail_ring[_ca_tail_cursor] = _sb.str();
    _ca_tail_cursor = (_ca_tail_cursor + 1) % _CA_TAIL_CAP;
    if (_ca_tail_count < _CA_TAIL_CAP) _ca_tail_count++;
  }
}

static void _ca_flush_tail_steps() {
  if (_ca_tail_count > 0) {
    int start = (_ca_tail_count < _CA_TAIL_CAP) ? 0 : _ca_tail_cursor;
    for (int i = 0; i < _ca_tail_count; ++i) {
      std::cout << _ca_tail_ring[(start + i) % _CA_TAIL_CAP];
    }
  }
  std::cout << "__CA_TOTAL_STEPS__" << _ca_step_count << "\\n" << std::flush;
}

struct _CaFrame {
  int id;
  _CaFrame(int line, const char* fn, const std::string& initVars) {
    id = ++_ca_frame_seq;
    if (_ca_trace_on) {
      _ca_stack.push_back({ id, fn, line, initVars });
      _ca_emit_step(line, fn, initVars);
    }
  }
  ~_CaFrame() {
    if (_ca_trace_on && !_ca_stack.empty() && _ca_stack.back().id == id) {
      _ca_stack.pop_back();
    }
  }
};
`;

const CA_PRELUDE_LINE_COUNT = CA_CPP_PRELUDE.split('\n').length;

// ----------------------------------------------------------------------------
// 4. TOKEN- & SCOPE-AWARE C++ SOURCE INSTRUMENTER
// ----------------------------------------------------------------------------
const CPP_CONTROL_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'try', 'catch', 'return', 'break', 'continue', 'goto', 'throw', 'delete', 'new', 'sizeof', 'typeof', 'decltype', 'alignof', 'noexcept',
]);

const CPP_DECL_START_TYPES = new Set([
  'const', 'static', 'unsigned', 'signed', 'long', 'short', 'int', 'char', 'bool', 'float', 'double', 'size_t', 'ssize_t', 'int64_t', 'uint64_t', 'int32_t', 'uint32_t', 'auto', 'std', 'vector', 'string', 'unordered_map', 'unordered_set', 'map', 'set', 'stack', 'queue', 'deque', 'pair', 'priority_queue', 'ListNode', 'TreeNode', 'DNode',
]);

const CPP_TYPE_MODIFIERS = new Set([
  'const', 'static', 'volatile', 'mutable', 'constexpr', 'inline', 'unsigned', 'signed', 'long', 'short', 'struct', 'class', 'typename',
]);

function stripUserIncludes(codeStr) {
  return String(codeStr || '')
    .replace(/\r\n/g, '\n')
    .replace(/^\s*#include\s+<[^>]+>/gm, '// [bundled in prelude]');
}

function tokenizeCpp(src) {
  const tokens = [];
  const n = src.length;
  let i = 0;
  let line = 1;

  while (i < n) {
    const ch = src[i];
    const nxt = i + 1 < n ? src[i + 1] : '';

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      const start = i;
      const startLine = line;
      while (i < n && (src[i] === ' ' || src[i] === '\t' || src[i] === '\r' || src[i] === '\n')) {
        if (src[i] === '\n') line++;
        i++;
      }
      tokens.push({ type: 'ws', value: src.slice(start, i), line: startLine, endLine: line });
      continue;
    }

    if (ch === '/' && nxt === '/') {
      const start = i;
      const startLine = line;
      while (i < n && src[i] !== '\n') i++;
      tokens.push({ type: 'comment', value: src.slice(start, i), line: startLine, endLine: line });
      continue;
    }

    if (ch === '/' && nxt === '*') {
      const start = i;
      const startLine = line;
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') line++;
        i++;
      }
      if (i < n) i += 2;
      tokens.push({ type: 'comment', value: src.slice(start, i), line: startLine, endLine: line });
      continue;
    }

    if (ch === '#') {
      const start = i;
      const startLine = line;
      while (i < n && src[i] !== '\n') {
        if (src[i] === '\\' && src[i + 1] === '\n') {
          line++;
          i += 2;
        } else {
          i++;
        }
      }
      tokens.push({ type: 'preproc', value: src.slice(start, i), line: startLine, endLine: line });
      continue;
    }

    if (ch === '"') {
      const start = i;
      const startLine = line;
      i++;
      while (i < n && src[i] !== '"') {
        if (src[i] === '\\' && i + 1 < n) {
          if (src[i + 1] === '\n') line++;
          i += 2;
        } else {
          if (src[i] === '\n') line++;
          i++;
        }
      }
      if (i < n) i++;
      tokens.push({ type: 'str', value: src.slice(start, i), line: startLine, endLine: line });
      continue;
    }

    if (ch === "'") {
      const start = i;
      const startLine = line;
      i++;
      while (i < n && src[i] !== "'") {
        if (src[i] === '\\' && i + 1 < n) i += 2;
        else i++;
      }
      if (i < n) i++;
      tokens.push({ type: 'char', value: src.slice(start, i), line: startLine, endLine: line });
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      const startLine = line;
      while (i < n && /[A-Za-z0-9_]/.test(src[i])) i++;
      tokens.push({ type: 'id', value: src.slice(start, i), line: startLine, endLine: line });
      continue;
    }

    if (/[0-9]/.test(ch)) {
      const start = i;
      const startLine = line;
      while (i < n && /[0-9A-Za-z._]/.test(src[i])) i++;
      tokens.push({ type: 'num', value: src.slice(start, i), line: startLine, endLine: line });
      continue;
    }

    const two = ch + nxt;
    if (['::', '->', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%='].includes(two)) {
      tokens.push({ type: 'punct', value: two, line, endLine: line });
      i += 2;
      continue;
    }

    tokens.push({ type: 'punct', value: ch, line, endLine: line });
    i++;
  }
  return tokens;
}

function nextSigIdx(tokens, idx) {
  let k = idx;
  while (k < tokens.length && (tokens[k].type === 'ws' || tokens[k].type === 'comment' || tokens[k].type === 'preproc')) {
    k++;
  }
  return k;
}

function findMatchingDelim(tokens, openIdx, openCh, closeCh) {
  let depth = 0;
  for (let k = openIdx; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.type === 'punct' && t.value === openCh) depth++;
    else if (t.type === 'punct' && t.value === closeCh) {
      depth--;
      if (depth === 0) return k;
    }
  }
  return -1;
}

function tokensToStr(tokens, from, to) {
  let s = '';
  for (let k = from; k <= to && k < tokens.length; k++) s += tokens[k].value;
  return s;
}

function parseParamNamesFromRange(tokens, openParenIdx, closeParenIdx) {
  const raw = tokensToStr(tokens, openParenIdx + 1, closeParenIdx - 1).trim();
  if (!raw || raw === 'void') return [];
  const params = [];
  let depth = 0;
  let cur = '';
  for (const ch of raw) {
    if (ch === '<' || ch === '(' || ch === '[') depth++;
    else if (ch === '>' || ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      params.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) params.push(cur.trim());

  return params
    .map((p) => {
      const noDefault = p.split('=')[0].trim();
      const cleaned = noDefault.replace(/&/g, '').trim();
      const m = /^(.+?)\s*([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?$/.exec(cleaned);
      if (!m) return null;
      return {
        raw: p,
        type: m[1].replace(/^const\s+/, '').trim(),
        name: m[2],
      };
    })
    .filter(Boolean);
}

function parsePrimaryCppSignature(codeStr) {
  const src = stripUserIncludes(codeStr);
  const tokens = tokenizeCpp(src);
  let braceDepth = 0;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'punct' && t.value === '{') { braceDepth++; continue; }
    if (t.type === 'punct' && t.value === '}') { braceDepth = Math.max(0, braceDepth - 1); continue; }
    if (braceDepth !== 0) continue;

    if (t.type === 'id' && !CPP_CONTROL_KEYWORDS.has(t.value) && t.value !== 'main' && t.value !== 'struct' && t.value !== 'class' && t.value !== 'using' && t.value !== 'namespace' && t.value !== 'typedef') {
      const pIdx = nextSigIdx(tokens, i + 1);
      if (pIdx < tokens.length && tokens[pIdx].type === 'punct' && tokens[pIdx].value === '(') {
        const closeP = findMatchingDelim(tokens, pIdx, '(', ')');
        if (closeP < 0) continue;
        let afterP = nextSigIdx(tokens, closeP + 1);
        if (afterP < tokens.length && tokens[afterP].type === 'id' && tokens[afterP].value === 'const') {
          afterP = nextSigIdx(tokens, afterP + 1);
        }
        if (afterP < tokens.length && tokens[afterP].type === 'punct' && tokens[afterP].value === '{') {
          let retStart = i - 1;
          while (retStart >= 0) {
            const rt = tokens[retStart];
            if (rt.type === 'punct' && (rt.value === ';' || rt.value === '}' || rt.value === '{')) break;
            if (rt.type === 'preproc') break;
            retStart--;
          }
          const retType = tokensToStr(tokens, retStart + 1, i - 1)
            .replace(/\/\/[^\n]*/g, '')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/\b(?:static|inline|constexpr)\b/g, '')
            .trim();
          if (!retType) continue;
          const params = parseParamNamesFromRange(tokens, pIdx, closeP);
          return { retType, name: t.value, params };
        }
      }
    }
  }
  return null;
}

function extractDeclaredVarsFromStmt(tokens, startIdx, endIdx) {
  const sig = [];
  for (let k = startIdx; k <= endIdx; k++) {
    const tk = tokens[k];
    if (tk.type !== 'ws' && tk.type !== 'comment' && tk.type !== 'preproc') {
      sig.push(tk);
    }
  }
  if (sig.length < 2) return [];
  if (sig[0].type !== 'id' || !CPP_DECL_START_TYPES.has(sig[0].value)) return [];
  if (CPP_CONTROL_KEYWORDS.has(sig[0].value)) return [];

  let p = 0;
  while (p < sig.length && sig[p].type === 'id' && CPP_TYPE_MODIFIERS.has(sig[p].value)) {
    if ((sig[p].value === 'long' || sig[p].value === 'short' || sig[p].value === 'unsigned' || sig[p].value === 'signed') && p + 1 < sig.length && sig[p + 1].type === 'id' && !CPP_TYPE_MODIFIERS.has(sig[p + 1].value) && !CPP_DECL_START_TYPES.has(sig[p + 1].value)) {
      break;
    }
    p++;
  }
  if (p >= sig.length || sig[p].type !== 'id') return [];

  p++;
  while (p + 1 < sig.length && sig[p].type === 'punct' && sig[p].value === '::' && sig[p + 1].type === 'id') {
    p += 2;
  }
  if (p < sig.length && sig[p].type === 'punct' && sig[p].value === '<') {
    let ang = 0;
    while (p < sig.length) {
      if (sig[p].type === 'punct' && sig[p].value === '<') ang++;
      else if (sig[p].type === 'punct' && sig[p].value === '>') { ang--; p++; if (ang <= 0) break; continue; }
      else if (sig[p].type === 'punct' && sig[p].value === '>>') { ang -= 2; p++; if (ang <= 0) break; continue; }
      p++;
    }
    while (p + 1 < sig.length && sig[p].type === 'punct' && sig[p].value === '::' && sig[p + 1].type === 'id') {
      p += 2;
    }
  }
  if (p < sig.length && sig[p].type === 'punct' && (sig[p].value === '(' || sig[p].value === '.')) return [];

  while (p < sig.length && sig[p].type === 'punct' && (sig[p].value === '*' || sig[p].value === '&')) p++;
  if (p < sig.length && sig[p].type === 'punct' && sig[p].value === '[') {
    const names = [];
    p++;
    while (p < sig.length && !(sig[p].type === 'punct' && sig[p].value === ']')) {
      if (sig[p].type === 'id' && !CPP_CONTROL_KEYWORDS.has(sig[p].value)) names.push(sig[p].value);
      p++;
    }
    return names;
  }

  const names = [];
  let paren = 0;
  let brace = 0;
  let bracket = 0;
  let expectName = true;
  while (p < sig.length) {
    const tk = sig[p];
    if (tk.type === 'punct' && tk.value === ';') break;
    if (expectName) {
      if (tk.type === 'punct' && (tk.value === '*' || tk.value === '&')) { p++; continue; }
      if (tk.type === 'id' && tk.value === 'const') { p++; continue; }
      if (tk.type === 'id' && !CPP_CONTROL_KEYWORDS.has(tk.value)) {
        const nextTk = sig[p + 1];
        if (!nextTk || !(nextTk.type === 'punct' && nextTk.value === '::')) {
          names.push(tk.value);
        }
        expectName = false;
        p++;
        continue;
      }
      break;
    } else {
      if (tk.type === 'punct') {
        if (tk.value === '(') paren++;
        else if (tk.value === ')') paren = Math.max(0, paren - 1);
        else if (tk.value === '{') brace++;
        else if (tk.value === '}') brace = Math.max(0, brace - 1);
        else if (tk.value === '[') bracket++;
        else if (tk.value === ']') bracket = Math.max(0, bracket - 1);
        else if (tk.value === ',' && paren === 0 && brace === 0 && bracket === 0) {
          expectName = true;
        }
      }
      p++;
    }
  }
  return names;
}

function extractForHeaderVars(tokens, openParenIdx, closeParenIdx) {
  let colonIdx = -1;
  let semiIdx = -1;
  let depth = 0;
  for (let k = openParenIdx + 1; k < closeParenIdx; k++) {
    const t = tokens[k];
    if (t.type === 'punct') {
      if (t.value === '(' || t.value === '[' || t.value === '{' || t.value === '<') depth++;
      else if (t.value === ')' || t.value === ']' || t.value === '}' || t.value === '>') depth = Math.max(0, depth - 1);
      else if (t.value === ';' && depth === 0 && semiIdx < 0) semiIdx = k;
      else if (t.value === ':' && depth === 0 && colonIdx < 0) colonIdx = k;
    }
  }
  if (semiIdx > openParenIdx) {
    return extractDeclaredVarsFromStmt(tokens, openParenIdx + 1, semiIdx);
  }
  if (colonIdx > openParenIdx) {
    return extractDeclaredVarsFromStmt(tokens, openParenIdx + 1, colonIdx - 1);
  }
  return [];
}

function buildPackCall(scopeStack, extraEntries = []) {
  const seen = new Set();
  const ordered = [];
  for (const sc of scopeStack) {
    for (const v of sc) {
      if (!seen.has(v)) {
        seen.add(v);
        ordered.push(v);
      }
    }
  }
  const parts = ordered.map((name) => `{"${name}",_ca_val(${name})}`);
  for (const ex of extraEntries) {
    parts.push(`{"${ex.name}",_ca_val(${ex.expr})}`);
  }
  return `_ca_pack({${parts.join(',')}})`;
}

function instrumentCppSource(codeStr) {
  const src = stripUserIncludes(codeStr);
  const tokens = tokenizeCpp(src);
  const out = [];

  function emitRangeVerbatim(from, to) {
    for (let k = from; k <= to && k < tokens.length; k++) {
      out.push(tokens[k].value);
    }
  }

  function findStmtEnd(startIdx, limitIdx) {
    let paren = 0;
    let brace = 0;
    let bracket = 0;
    for (let k = startIdx; k <= limitIdx; k++) {
      const t = tokens[k];
      if (t.type === 'punct') {
        if (t.value === '(') paren++;
        else if (t.value === ')') paren = Math.max(0, paren - 1);
        else if (t.value === '{') brace++;
        else if (t.value === '}') {
          if (brace === 0) return k - 1;
          brace--;
        } else if (t.value === '[') bracket++;
        else if (t.value === ']') bracket = Math.max(0, bracket - 1);
        else if (t.value === ';' && paren === 0 && brace === 0 && bracket === 0) {
          return k;
        }
      }
    }
    return limitIdx;
  }

  function instrumentStatement(idx, limitIdx, ctx, scopeStack) {
    const first = nextSigIdx(tokens, idx);
    if (first > limitIdx) {
      emitRangeVerbatim(idx, limitIdx);
      return limitIdx + 1;
    }
    if (first > idx) emitRangeVerbatim(idx, first - 1);

    const tk = tokens[first];

    if (tk.type === 'punct' && tk.value === '{') {
      const closeB = findMatchingDelim(tokens, first, '{', '}');
      if (closeB < 0 || closeB > limitIdx) {
        emitRangeVerbatim(first, limitIdx);
        return limitIdx + 1;
      }
      out.push('{');
      scopeStack.push(new Set());
      instrumentBlock(first + 1, closeB - 1, ctx, scopeStack);
      scopeStack.pop();
      out.push('}');
      return closeB + 1;
    }

    if (tk.type === 'punct' && tk.value === ';') {
      out.push(';');
      return first + 1;
    }

    if (tk.type === 'id' && tk.value === 'if') {
      const openP = nextSigIdx(tokens, first + 1);
      if (openP <= limitIdx && tokens[openP].type === 'punct' && tokens[openP].value === '(') {
        const closeP = findMatchingDelim(tokens, openP, '(', ')');
        if (closeP > 0 && closeP <= limitIdx) {
          emitRangeVerbatim(first, closeP);
          const bodyStart = nextSigIdx(tokens, closeP + 1);
          if (bodyStart > closeP + 1) emitRangeVerbatim(closeP + 1, bodyStart - 1);
          let nextAfterBody;
          if (bodyStart <= limitIdx && tokens[bodyStart].type === 'punct' && tokens[bodyStart].value === '{') {
            nextAfterBody = instrumentStatement(bodyStart, limitIdx, ctx, scopeStack);
          } else if (bodyStart <= limitIdx) {
            out.push('{');
            scopeStack.push(new Set());
            nextAfterBody = instrumentStatement(bodyStart, limitIdx, ctx, scopeStack);
            scopeStack.pop();
            out.push('}');
          } else {
            return bodyStart;
          }

          const maybeElse = nextSigIdx(tokens, nextAfterBody);
          if (maybeElse <= limitIdx && tokens[maybeElse].type === 'id' && tokens[maybeElse].value === 'else') {
            emitRangeVerbatim(nextAfterBody, maybeElse);
            const elseBody = nextSigIdx(tokens, maybeElse + 1);
            if (elseBody > maybeElse + 1) emitRangeVerbatim(maybeElse + 1, elseBody - 1);
            if (
              elseBody <= limitIdx &&
              ((tokens[elseBody].type === 'punct' && tokens[elseBody].value === '{') ||
                (tokens[elseBody].type === 'id' && tokens[elseBody].value === 'if'))
            ) {
              return instrumentStatement(elseBody, limitIdx, ctx, scopeStack);
            } else if (elseBody <= limitIdx) {
              out.push('{');
              scopeStack.push(new Set());
              const afterElse = instrumentStatement(elseBody, limitIdx, ctx, scopeStack);
              scopeStack.pop();
              out.push('}');
              return afterElse;
            }
          }
          return nextAfterBody;
        }
      }
    }

    if (tk.type === 'id' && (tk.value === 'for' || tk.value === 'while')) {
      const openP = nextSigIdx(tokens, first + 1);
      if (openP <= limitIdx && tokens[openP].type === 'punct' && tokens[openP].value === '(') {
        const closeP = findMatchingDelim(tokens, openP, '(', ')');
        if (closeP > 0 && closeP <= limitIdx) {
          emitRangeVerbatim(first, closeP);
          const loopLine = tk.line;
          const loopVars = tk.value === 'for' ? extractForHeaderVars(tokens, openP, closeP) : [];
          const loopScope = new Set(loopVars);
          scopeStack.push(loopScope);

          const bodyStart = nextSigIdx(tokens, closeP + 1);
          if (bodyStart > closeP + 1) emitRangeVerbatim(closeP + 1, bodyStart - 1);
          let nextIdx;
          const stepAtTop = ` _ca_emit_step(${loopLine},"${ctx.fnName}",${buildPackCall(scopeStack)});`;

          if (bodyStart <= limitIdx && tokens[bodyStart].type === 'punct' && tokens[bodyStart].value === '{') {
            const closeB = findMatchingDelim(tokens, bodyStart, '{', '}');
            if (closeB > 0 && closeB <= limitIdx) {
              out.push('{');
              out.push(stepAtTop);
              instrumentBlock(bodyStart + 1, closeB - 1, ctx, scopeStack);
              out.push('}');
              nextIdx = closeB + 1;
            } else {
              emitRangeVerbatim(bodyStart, limitIdx);
              nextIdx = limitIdx + 1;
            }
          } else if (bodyStart <= limitIdx) {
            out.push('{');
            out.push(stepAtTop);
            nextIdx = instrumentStatement(bodyStart, limitIdx, ctx, scopeStack);
            out.push('}');
          } else {
            nextIdx = bodyStart;
          }

          scopeStack.pop();
          return nextIdx;
        }
      }
    }

    if (tk.type === 'id' && tk.value === 'switch') {
      const openP = nextSigIdx(tokens, first + 1);
      if (openP <= limitIdx && tokens[openP].type === 'punct' && tokens[openP].value === '(') {
        const closeP = findMatchingDelim(tokens, openP, '(', ')');
        const openB = closeP > 0 ? nextSigIdx(tokens, closeP + 1) : -1;
        const closeB = openB > 0 && tokens[openB]?.value === '{' ? findMatchingDelim(tokens, openB, '{', '}') : -1;
        if (closeB > 0 && closeB <= limitIdx) {
          emitRangeVerbatim(first, closeB);
          return closeB + 1;
        }
      }
    }

    const stmtEnd = findStmtEnd(first, limitIdx);
    const stmtLine = tk.line;

    if (tk.type === 'id' && tk.value === 'return') {
      const exprStart = nextSigIdx(tokens, first + 1);
      const hasExpr = exprStart < stmtEnd;
      if (!hasExpr || ctx.retType === 'void') {
        out.push(`{_ca_emit_step(${stmtLine},"${ctx.fnName}",${buildPackCall(scopeStack)});`);
        emitRangeVerbatim(first, stmtEnd);
        out.push('}');
      } else {
        const exprStr = tokensToStr(tokens, exprStart, stmtEnd - 1).trim();
        const declType = ctx.retType && ctx.retType !== 'auto' ? ctx.retType : 'auto';
        const packWithRet = buildPackCall(scopeStack, [{ name: 'return', expr: '_ca_rv' }]);
        out.push(`{${declType} _ca_rv = ${exprStr};_ca_emit_step(${stmtLine},"${ctx.fnName}",${packWithRet});return _ca_rv;}`);
      }
      return stmtEnd + 1;
    }

    if (tk.type === 'id' && tk.value === 'delete') {
      const exprStart = nextSigIdx(tokens, first + 1);
      const isArrayDel = exprStart < stmtEnd && tokens[exprStart].type === 'punct' && tokens[exprStart].value === '[';
      if (!isArrayDel) {
        const exprStr = tokensToStr(tokens, exprStart, stmtEnd - 1).trim();
        out.push(`_ca_free(${exprStr}); _ca_emit_step(${stmtLine},"${ctx.fnName}",${buildPackCall(scopeStack)});`);
        return stmtEnd + 1;
      }
    }

    if (tk.type === 'id' && (tk.value === 'break' || tk.value === 'continue')) {
      out.push(`{_ca_emit_step(${stmtLine},"${ctx.fnName}",${buildPackCall(scopeStack)});`);
      emitRangeVerbatim(first, stmtEnd);
      out.push('}');
      return stmtEnd + 1;
    }

    const declaredVars = extractDeclaredVarsFromStmt(tokens, first, stmtEnd);
    emitRangeVerbatim(first, stmtEnd);
    if (declaredVars.length > 0 && scopeStack.length > 0) {
      const curScope = scopeStack[scopeStack.length - 1];
      for (const vName of declaredVars) curScope.add(vName);
    }
    const isNonExecDecl = tk.type === 'id' && ['using', 'typedef', 'struct', 'class', 'enum'].includes(tk.value);
    if (!isNonExecDecl && tokens[stmtEnd]?.value === ';') {
      out.push(` _ca_emit_step(${stmtLine},"${ctx.fnName}",${buildPackCall(scopeStack)});`);
    }
    return stmtEnd + 1;
  }

  function instrumentBlock(startIdx, endIdx, ctx, scopeStack) {
    let cursor = startIdx;
    while (cursor <= endIdx) {
      cursor = instrumentStatement(cursor, endIdx, ctx, scopeStack);
    }
  }

  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];

    if (t.type === 'id' && (t.value === 'struct' || t.value === 'class' || t.value === 'enum')) {
      const semiOrBrace = (() => {
        let k = i + 1;
        while (k < tokens.length) {
          if (tokens[k].type === 'punct' && tokens[k].value === '{') {
            const closeB = findMatchingDelim(tokens, k, '{', '}');
            if (closeB > 0) {
              const after = nextSigIdx(tokens, closeB + 1);
              return tokens[after]?.value === ';' ? after : closeB;
            }
          }
          if (tokens[k].type === 'punct' && tokens[k].value === ';') return k;
          k++;
        }
        return tokens.length - 1;
      })();
      emitRangeVerbatim(i, semiOrBrace);
      i = semiOrBrace + 1;
      continue;
    }

    if (
      t.type === 'id' &&
      !CPP_CONTROL_KEYWORDS.has(t.value) &&
      t.value !== 'main' &&
      t.value !== 'using' &&
      t.value !== 'namespace' &&
      t.value !== 'typedef'
    ) {
      const pIdx = nextSigIdx(tokens, i + 1);
      if (pIdx < tokens.length && tokens[pIdx].type === 'punct' && tokens[pIdx].value === '(') {
        const closeP = findMatchingDelim(tokens, pIdx, '(', ')');
        if (closeP > 0) {
          let afterP = nextSigIdx(tokens, closeP + 1);
          if (afterP < tokens.length && tokens[afterP].type === 'id' && tokens[afterP].value === 'const') {
            afterP = nextSigIdx(tokens, afterP + 1);
          }
          if (afterP < tokens.length && tokens[afterP].type === 'punct' && tokens[afterP].value === '{') {
            const closeB = findMatchingDelim(tokens, afterP, '{', '}');
            if (closeB > 0) {
              let retStart = i - 1;
              while (retStart >= 0) {
                const rt = tokens[retStart];
                if (rt.type === 'punct' && (rt.value === ';' || rt.value === '}' || rt.value === '{')) break;
                if (rt.type === 'preproc') break;
                retStart--;
              }
              const retType = tokensToStr(tokens, retStart + 1, i - 1)
                .replace(/\/\/[^\n]*/g, '')
                .replace(/\/\*[\s\S]*?\*\//g, '')
                .replace(/\b(?:static|inline|constexpr)\b/g, '')
                .trim();

              if (retType) {
                const params = parseParamNamesFromRange(tokens, pIdx, closeP);
                const paramSet = new Set(params.map((p) => p.name));
                const scopeStack = [paramSet];
                const fnLine = t.line;
                const ctx = { fnName: t.value, retType };

                emitRangeVerbatim(i, afterP);
                out.push(` _CaFrame _ca_fr(${fnLine},"${t.value}",${buildPackCall(scopeStack)});`);
                instrumentBlock(afterP + 1, closeB - 1, ctx, scopeStack);
                out.push('}');
                i = closeB + 1;
                continue;
              }
            }
          }
        }
      }
    }

    out.push(t.value);
    i++;
  }

  return out.join('');
}

// ----------------------------------------------------------------------------
// 5. INPUT MARSHALING (ALL TEST & VISUALIZER SHAPES -> C++17 LITERALS)
// ----------------------------------------------------------------------------
function treeSpecToCppLiteral(spec) {
  if (!spec || typeof spec !== 'object') return 'nullptr';
  const val = Number(spec.val) || 0;
  const leftLit = treeSpecToCppLiteral(spec.left);
  const rightLit = treeSpecToCppLiteral(spec.right);
  return `new TreeNode(${val}, ${leftLit}, ${rightLit})`;
}

function jsValToCppLiteral(val, cppType, inputSpec = null) {
  const t = String(cppType || '').replace(/\s+/g, '');

  if (t.includes('ListNode*')) {
    if (inputSpec && Array.isArray(inputSpec.cycleValues)) {
      return `_ca_make_cycle(std::vector<int>{${inputSpec.cycleValues.map((x) => Number(x) || 0).join(', ')}})`;
    }
    if (inputSpec && Array.isArray(inputSpec.dllValues)) {
      return `_ca_make_dll(std::vector<int>{${inputSpec.dllValues.map((x) => Number(x) || 0).join(', ')}})`;
    }
    const arr = Array.isArray(val)
      ? val
      : inputSpec && Array.isArray(inputSpec.values)
      ? inputSpec.values
      : inputSpec && Array.isArray(inputSpec.inputValues)
      ? inputSpec.inputValues
      : [];
    return `_ca_make_list(std::vector<int>{${arr.map((x) => Number(x) || 0).join(', ')}})`;
  }

  if (t.includes('TreeNode*')) {
    if (inputSpec && typeof inputSpec.treeDepth === 'number' && inputSpec.treeDepth > 0) {
      return `_ca_make_skewed_tree(${Math.min(200, Math.floor(inputSpec.treeDepth))})`;
    }
    if (inputSpec && inputSpec.treeShape) {
      if (inputSpec.treeShape === 'null') return 'nullptr';
      if (inputSpec.treeShape === 'single') return 'new TreeNode(1)';
      if (inputSpec.treeShape === 'left-skew') return '_ca_make_skewed_tree(3)';
      return 'new TreeNode(1, new TreeNode(2), new TreeNode(3))';
    }
    const spec = val && typeof val === 'object' ? val : inputSpec ? inputSpec.treeSpec : null;
    return treeSpecToCppLiteral(spec);
  }

  if (t.includes('vector<vector<int>>') || t.includes('vector<std::vector<int>>')) {
    const outer = Array.isArray(val) ? val : [];
    return `std::vector<std::vector<int>>{${outer
      .map((r) => `{${(Array.isArray(r) ? r : []).map((x) => Number(x) || 0).join(', ')}}`)
      .join(', ')}}`;
  }
  if (t.includes('vector<vector<string>>') || t.includes('vector<std::vector<std::string>>')) {
    const outer = Array.isArray(val) ? val : [];
    return `std::vector<std::vector<std::string>>{${outer
      .map((r) => `{${(Array.isArray(r) ? r : []).map((s) => JSON.stringify(String(s))).join(', ')}}`)
      .join(', ')}}`;
  }
  if (t.includes('vector<string>') || t.includes('vector<std::string>')) {
    const arr = Array.isArray(val) ? val : [];
    return `std::vector<std::string>{${arr.map((s) => JSON.stringify(String(s))).join(', ')}}`;
  }
  if (t.includes('vector<bool>')) {
    const arr = Array.isArray(val) ? val : [];
    return `std::vector<bool>{${arr.map((b) => (b ? 'true' : 'false')).join(', ')}}`;
  }
  if (t.includes('vector<double>') || t.includes('vector<float>')) {
    const arr = Array.isArray(val) ? val : [];
    return `std::vector<double>{${arr.map((x) => Number(x) || 0.0).join(', ')}}`;
  }
  if (t.includes('vector<longlong>')) {
    const arr = Array.isArray(val) ? val : [];
    return `std::vector<long long>{${arr.map((x) => `${Math.trunc(Number(x) || 0)}LL`).join(', ')}}`;
  }
  if (t.includes('vector<')) {
    const arr = Array.isArray(val) ? val : [];
    return `std::vector<int>{${arr.map((x) => Number(x) || 0).join(', ')}}`;
  }
  if (t.includes('string')) {
    return `std::string(${JSON.stringify(String(val ?? ''))})`;
  }
  if (t === 'bool') {
    return val ? 'true' : 'false';
  }
  if (t === 'char') {
    const s = String(val ?? '\0');
    const c = s.length > 0 ? s[0] : '\0';
    return `'${c.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  }
  if (t === 'double' || t === 'float') {
    return String(Number(val) || 0.0);
  }
  if (t === 'longlong' || t === 'int64_t') {
    return `${Math.trunc(Number(val) || 0)}LL`;
  }
  return String(Math.trunc(Number(val) || 0));
}

function resolveRawArgsFromSpec(spec) {
  if (!spec || typeof spec !== 'object') return [];
  if (Array.isArray(spec.args)) return spec.args;
  if (Array.isArray(spec.inputValues)) return [spec.inputValues];
  if (Array.isArray(spec.values)) return [spec.values];
  if (Array.isArray(spec.cycleValues)) return [spec.cycleValues];
  if (Array.isArray(spec.dllValues)) return [spec.dllValues];
  if (spec.treeSpec !== undefined) return [spec.treeSpec];
  if (spec.sessionId !== undefined) return [spec.sessionId];
  return [];
}

// ----------------------------------------------------------------------------
// 6. WORKER-SIDE TRACE BUILDER (DIFFS, CALL STACK, HEAP REACHABILITY & CYCLES)
// ----------------------------------------------------------------------------
function buildCppTraceSteps(rawOutput, primaryFnName) {
  const resultMap = new Map();
  const trace = [];
  const stdout = [];
  let runtimeError = null;
  let reportedTotalSteps = 0;
  const runtimeShapes = {};

  let prevVarMap = new Map();

  for (const rawLine of String(rawOutput || '').split('\n')) {
    const l = rawLine.trim();
    if (!l || l.startsWith('>')) continue;

    if (l.startsWith('__CA_TSTART__')) {
      continue;
    }

    const tm = /^__CA_TEST__(\d+)__([0-9.]+)__(.*)$/.exec(l);
    if (tm) {
      const idx = Number(tm[1]);
      let actual;
      try { actual = JSON.parse(tm[3]); } catch { actual = tm[3]; }
      const hostMs = hostTestElapsed.get(idx);
      const parsedMs = Number(tm[2]);
      const elapsedMs = typeof hostMs === 'number' ? hostMs : (parsedMs > 0 ? parsedMs : 0.01);
      resultMap.set(idx, { elapsedMs, actual });
      continue;
    }

    const em = /^__CA_ERR__([^_]+(?:_[^_]+)*)__(.*)$/.exec(l);
    if (em) {
      runtimeError = { name: em[1] || 'RuntimeError', message: em[2] || 'C++ runtime error' };
      continue;
    }

    if (l.startsWith('__CA_RET__')) {
      continue;
    }

    if (l.startsWith('__CA_TOTAL_STEPS__')) {
      const parsedTotal = Number(l.slice('__CA_TOTAL_STEPS__'.length));
      if (Number.isFinite(parsedTotal) && parsedTotal > 0) reportedTotalSteps = parsedTotal;
      continue;
    }

    if (l.startsWith('__CA_STEP__')) {
      let obj;
      try {
        obj = JSON.parse(l.slice('__CA_STEP__'.length));
      } catch {
        continue;
      }

      const rawStack = Array.isArray(obj.stack) ? obj.stack : [];
      const reversedStack = [...rawStack].reverse();

      const rootPtrRefs = new Set();
      const callStack = reversedStack.map((fr, fIdx) => {
        const varsObj = fr.vars && typeof fr.vars === 'object' ? fr.vars : {};
        const locals = {};
        const typedLocals = {};
        for (const [vName, vInfo] of Object.entries(varsObj)) {
          if (!vInfo || typeof vInfo !== 'object') continue;
          const prevInfo = fIdx === 0 ? prevVarMap.get(vName) : null;
          const mutated = fIdx === 0 && Boolean(prevInfo && JSON.stringify(prevInfo) !== JSON.stringify(vInfo));
          if (vInfo.k === 'ptr') {
            if (vInfo.ref) rootPtrRefs.add(vInfo.ref);
            locals[vName] = vInfo.s || 'nullptr';
            typedLocals[vName] = {
              value: vInfo.s || 'nullptr',
              type: vInfo.t || 'ptr',
              refId: vInfo.ref || null,
              mutated,
            };
          } else if (vInfo.k === 'arr') {
            const preview = `[${(vInfo.items || []).slice(0, 6).join(', ')}${(vInfo.items || []).length > 6 ? ', ...' : ''}]`;
            locals[vName] = preview;
            typedLocals[vName] = { value: preview, type: vInfo.t || 'std::vector', mutated };
          } else if (vInfo.k === 'mat') {
            const preview = `Matrix(${(vInfo.rows || []).length} rows)`;
            locals[vName] = preview;
            typedLocals[vName] = { value: preview, type: vInfo.t || 'std::vector<vector>', mutated };
          } else if (vInfo.k === 'map') {
            const preview = `{${(vInfo.entries || []).slice(0, 4).map((e) => `${e.key}: ${e.val}`).join(', ')}}`;
            locals[vName] = preview;
            typedLocals[vName] = { value: preview, type: vInfo.t || 'std::map', mutated };
          } else if (vInfo.k === 'set') {
            const preview = `{${(vInfo.items || []).slice(0, 6).join(', ')}}`;
            locals[vName] = preview;
            typedLocals[vName] = { value: preview, type: vInfo.t || 'std::set', mutated };
          } else if (vInfo.k === 'obj') {
            const preview = `{${(vInfo.entries || []).map((e) => `${e.key}: ${e.val}`).join(', ')}}`;
            locals[vName] = preview;
            typedLocals[vName] = { value: preview, type: vInfo.t || 'object', mutated };
          } else {
            const disp = vInfo.s !== undefined ? String(vInfo.s) : String(vInfo.v);
            locals[vName] = disp;
            typedLocals[vName] = { value: disp, type: vInfo.t || 'value', mutated };
          }
        }
        return {
          frameId: `cpp_f_${fr.id}`,
          fnName: `${fr.fn || primaryFnName}()`,
          line: fr.line || obj.line || 1,
          locals,
          typedLocals,
        };
      });

      const rawHeap = Array.isArray(obj.heap) ? obj.heap : [];
      const rawFreed = Array.isArray(obj.freed) ? obj.freed : [];
      const nodeById = new Map();
      for (const n of rawHeap) nodeById.set(n.id, n);

      const adj = new Map();
      const allEdges = [];
      for (const n of rawHeap) {
        const list = [];
        if (n.kind === 'TreeNode') {
          if (n.left && nodeById.has(n.left)) {
            list.push({ field: 'left', toId: n.left });
            allEdges.push({ fromId: n.id, field: 'left', toId: n.left, kind: 'left' });
          }
          if (n.right && nodeById.has(n.right)) {
            list.push({ field: 'right', toId: n.right });
            allEdges.push({ fromId: n.id, field: 'right', toId: n.right, kind: 'right' });
          }
        } else {
          if (n.next && nodeById.has(n.next)) {
            list.push({ field: 'next', toId: n.next });
            allEdges.push({ fromId: n.id, field: 'next', toId: n.next, kind: 'next' });
          }
          if (n.prev && nodeById.has(n.prev)) {
            list.push({ field: 'prev', toId: n.prev });
            allEdges.push({ fromId: n.id, field: 'prev', toId: n.prev, kind: 'prev' });
          }
        }
        adj.set(n.id, list);
      }

      const reachable = new Set();
      const queue = [];
      for (const rootId of rootPtrRefs) {
        if (nodeById.has(rootId) && !reachable.has(rootId)) {
          reachable.add(rootId);
          queue.push(rootId);
        }
      }
      while (queue.length > 0) {
        const cur = queue.shift();
        for (const edge of adj.get(cur) || []) {
          if (!reachable.has(edge.toId)) {
            reachable.add(edge.toId);
            queue.push(edge.toId);
          }
        }
      }

      const cycleAddresses = new Set();
      const cycleEdgeKeys = new Set();
      const visitState = new Map();
      const dfsCycle = (u) => {
        visitState.set(u, 1);
        for (const edge of adj.get(u) || []) {
          if (edge.field === 'prev') continue;
          const st = visitState.get(edge.toId) || 0;
          if (st === 1) {
            cycleAddresses.add(u);
            cycleAddresses.add(edge.toId);
            cycleEdgeKeys.add(`${u}:${edge.field}:${edge.toId}`);
          } else if (st === 0) {
            dfsCycle(edge.toId);
          }
        }
        visitState.set(u, 2);
      };
      for (const n of rawHeap) {
        if (!visitState.get(n.id)) dfsCycle(n.id);
      }

      const leakedAddresses = [];
      const heap = rawHeap.map((n) => {
        const isLeakedNode = rawHeap.length > 0 && rootPtrRefs.size > 0 && !reachable.has(n.id);
        if (isLeakedNode) leakedAddresses.push(n.id);
        const isPointedByStack = rootPtrRefs.has(n.id);
        const status = isLeakedNode ? 'leaked' : isPointedByStack ? 'active' : 'healthy';

        const fields =
          n.kind === 'TreeNode'
            ? {
                val: { value: String(n.val), type: 'int' },
                left: n.left
                  ? { value: n.left, type: 'TreeNode*', refId: n.left }
                  : { value: 'nullptr', type: 'nullptr_t' },
                right: n.right
                  ? { value: n.right, type: 'TreeNode*', refId: n.right }
                  : { value: 'nullptr', type: 'nullptr_t' },
              }
            : {
                val: { value: String(n.val), type: 'int' },
                next: n.next
                  ? { value: n.next, type: 'ListNode*', refId: n.next }
                  : { value: 'nullptr', type: 'nullptr_t' },
                ...(n.prev ? { prev: { value: n.prev, type: 'ListNode*', refId: n.prev } } : {}),
              };

        return {
          id: n.id,
          kind: n.kind || 'ListNode',
          label: `${n.kind || 'ListNode'}(${n.val})`,
          val: String(n.val),
          next: n.next || 'nullptr',
          status,
          isLeaked: isLeakedNode,
          fields,
        };
      });

      for (const fn of rawFreed) {
        if (!nodeById.has(fn.id)) {
          heap.push({
            id: fn.id,
            kind: fn.kind || 'ListNode',
            label: `FREED ${fn.id}`,
            val: String(fn.val),
            next: 'freed',
            status: 'freed',
            isFreed: true,
            fields: { val: { value: String(fn.val), type: 'int' }, status: { value: 'freed', type: 'delete' } },
          });
        }
      }

      const edges = allEdges.map((e) => {
        const key = `${e.fromId}:${e.field}:${e.toId}`;
        if (cycleEdgeKeys.has(key)) return { ...e, kind: 'cycle' };
        if (leakedAddresses.includes(e.fromId) || leakedAddresses.includes(e.toId)) return { ...e, kind: 'leaked' };
        return e;
      });

      const topVarsObj = reversedStack[0] && reversedStack[0].vars ? reversedStack[0].vars : {};
      const variables = [];
      const nextVarMap = new Map();

      for (const [vName, vInfo] of Object.entries(topVarsObj)) {
        if (!vInfo || typeof vInfo !== 'object') continue;
        nextVarMap.set(vName, vInfo);
        const prevInfo = prevVarMap.get(vName);
        const changedOverall = Boolean(prevInfo && JSON.stringify(prevInfo) !== JSON.stringify(vInfo));
        runtimeShapes[vName] = { type: vInfo.t || vInfo.k || 'auto' };

        if (vInfo.k === 'prim') {
          const isNumeric = typeof vInfo.v === 'number' && Number.isFinite(vInfo.v);
          const disp = vInfo.s !== undefined ? String(vInfo.s) : String(vInfo.v);
          const prevDisp =
            changedOverall && prevInfo
              ? prevInfo.s !== undefined
                ? String(prevInfo.s)
                : String(prevInfo.v)
              : null;
          variables.push({
            name: vName,
            kind: 'primitive',
            type: vInfo.t || 'int',
            value: disp,
            rawValue: isNumeric ? vInfo.v : disp,
            prevValue: prevDisp,
            mutated: changedOverall,
            scope: 'local',
          });
        } else if (vInfo.k === 'arr') {
          const prevItems = prevInfo && prevInfo.k === 'arr' && Array.isArray(prevInfo.items) ? prevInfo.items : [];
          const items = (vInfo.items || []).map((valStr, idx) => ({
            idx,
            value: String(valStr),
            changed: Boolean(prevInfo && (idx >= prevItems.length || String(prevItems[idx]) !== String(valStr))),
          }));
          variables.push({
            name: vName,
            kind: 'array',
            type: vInfo.t || 'std::vector',
            length: vInfo.len ?? items.length,
            truncated: Boolean(vInfo.trunc),
            mutated: changedOverall,
            items,
            scope: 'local',
          });
        } else if (vInfo.k === 'mat') {
          const prevRows = prevInfo && prevInfo.k === 'mat' && Array.isArray(prevInfo.rows) ? prevInfo.rows : [];
          const rows = (vInfo.rows || []).map((row, rIdx) =>
            (row || []).map((cellVal, cIdx) => {
              const prevRow = prevRows[rIdx] || [];
              return {
                value: String(cellVal),
                changed: Boolean(prevInfo && (cIdx >= prevRow.length || String(prevRow[cIdx]) !== String(cellVal))),
              };
            })
          );
          variables.push({
            name: vName,
            kind: 'matrix',
            type: vInfo.t || 'std::vector<vector>',
            truncated: Boolean(vInfo.trunc),
            mutated: changedOverall,
            rows,
            scope: 'local',
          });
        } else if (vInfo.k === 'map') {
          const prevEntriesMap = new Map(
            (prevInfo && prevInfo.k === 'map' && Array.isArray(prevInfo.entries) ? prevInfo.entries : []).map((e) => [
              String(e.key),
              String(e.val),
            ])
          );
          const entries = (vInfo.entries || []).map((e) => {
            const kStr = String(e.key);
            const vStr = String(e.val);
            const existed = prevEntriesMap.has(kStr);
            return {
              key: kStr,
              value: vStr,
              added: Boolean(prevInfo && !existed),
              changed: Boolean(prevInfo && existed && prevEntriesMap.get(kStr) !== vStr),
            };
          });
          variables.push({
            name: vName,
            kind: 'map',
            type: vInfo.t || 'std::unordered_map',
            mutated: changedOverall,
            entries,
            scope: 'local',
          });
        } else if (vInfo.k === 'set') {
          const prevSet = new Set(
            (prevInfo && prevInfo.k === 'set' && Array.isArray(prevInfo.items) ? prevInfo.items : []).map(String)
          );
          const setItems = (vInfo.items || []).map((el) => ({
            value: String(el),
            added: Boolean(prevInfo && !prevSet.has(String(el))),
          }));
          variables.push({
            name: vName,
            kind: 'set',
            type: vInfo.t || 'std::unordered_set',
            mutated: changedOverall,
            setItems,
            scope: 'local',
          });
        } else if (vInfo.k === 'ptr') {
          const targetNode = vInfo.ref ? nodeById.get(vInfo.ref) : null;
          const entries = targetNode
            ? targetNode.kind === 'TreeNode'
              ? [
                  { key: 'val', value: String(targetNode.val), changed: false },
                  { key: 'left', value: targetNode.left || 'nullptr', changed: false },
                  { key: 'right', value: targetNode.right || 'nullptr', changed: false },
                ]
              : [
                  { key: 'val', value: String(targetNode.val), changed: false },
                  { key: 'next', value: targetNode.next || 'nullptr', changed: false },
                ]
            : [{ key: 'target', value: 'nullptr', changed: false }];
          variables.push({
            name: vName,
            kind: 'pointer',
            type: vInfo.t || 'ListNode*',
            refId: vInfo.ref || null,
            value: vInfo.s || 'nullptr',
            mutated: changedOverall,
            entries,
            scope: 'local',
          });
        } else if (vInfo.k === 'obj') {
          const entries = (vInfo.entries || []).map((e) => ({
            key: String(e.key),
            value: String(e.val),
            changed: changedOverall,
          }));
          variables.push({
            name: vName,
            kind: 'object',
            type: vInfo.t || 'std::pair',
            mutated: changedOverall,
            entries,
            scope: 'local',
          });
        }
      }
      prevVarMap = nextVarMap;

      const isLeaked = leakedAddresses.length > 0 || cycleAddresses.size > 0;
      const lineNum = obj.line || 1;
      const fnLabel = obj.fn || primaryFnName || 'solve';
      trace.push({
        stepIndex: trace.length,
        line: lineNum,
        column: 1,
        callStack:
          callStack.length > 0
            ? callStack
            : [{ frameId: `cpp_f_${trace.length}`, fnName: `${fnLabel}()`, line: lineNum, locals: {}, typedLocals: {} }],
        variables,
        heap,
        edges,
        stdout: [...stdout],
        isLeaked,
        leakedAddresses,
        cycleAddresses: Array.from(cycleAddresses),
        error: null,
        aiInsight: isLeaked
          ? leakedAddresses.length > 0
            ? `Memory Leak detected at Line ${lineNum} in ${fnLabel}(): unreachable heap node(s) ${leakedAddresses.join(', ')}.`
            : `Cycle detected at Line ${lineNum} in ${fnLabel}(): cyclic node(s) ${Array.from(cycleAddresses).join(', ')}.`
          : `Step ${trace.length + 1}: Line ${lineNum} in ${fnLabel}() (${variables.length} live vars).`,
      });
    } else {
      stdout.push(l);
    }
  }

  if (runtimeError) {
    const last = trace[trace.length - 1];
    trace.push({
      stepIndex: trace.length,
      line: last ? last.line : 1,
      column: 1,
      callStack: last
        ? last.callStack
        : [{ frameId: 'cpp_err', fnName: `${primaryFnName || 'main'}()`, line: 1, locals: { error: runtimeError.message }, typedLocals: {} }],
      variables: last ? last.variables : [],
      heap: last ? last.heap : [],
      edges: last ? last.edges : [],
      stdout: [...stdout],
      isLeaked: true,
      leakedAddresses: last ? last.leakedAddresses || [] : [],
      cycleAddresses: last ? last.cycleAddresses || [] : [],
      error: runtimeError,
      aiInsight: `${runtimeError.name}: ${runtimeError.message}`,
    });
  }

  for (let idxStep = 0; idxStep < trace.length; idxStep++) {
    trace[idxStep].stepIndex = idxStep;
  }
  const totalStepsExecuted = Math.max(reportedTotalSteps, trace.length);
  const traceTruncated = totalStepsExecuted > trace.length;
  return { resultMap, trace, totalStepsExecuted, traceTruncated, stdout, runtimeError, runtimeShapes };
}

// ----------------------------------------------------------------------------
// 7. CLANG SYNTAX CHECK, COMPLETIONS & UNIFIED COMPILE-LINK-RUN
// ----------------------------------------------------------------------------
async function runClangSyntaxOnly(codeStr) {
  const api = await ensureClangLoaded();
  const userSrc = stripUserIncludes(codeStr);
  const fullSrc = preludePchReady ? `${userSrc}\n` : `${CA_CPP_PRELUDE}\n${userSrc}\n`;
  const pchArgs = preludePchReady ? ['-include-pch', 'prelude.pch'] : [];
  const lineOffset = preludePchReady ? 0 : CA_PRELUDE_LINE_COUNT;
  api.memfs.addFile('solution.cc', fullSrc);
  const clang = await api.getModule('clang');
  lastOutputBuffer = '';
  try {
    await api.run(clang, 'clang', '-cc1', '-fsyntax-only', ...pchArgs, ...api.clangCommonArgs, '-x', 'c++', 'solution.cc');
  } catch {
    // Diagnostics captured in lastOutputBuffer
  }
  return parseClangDiagnostics(lastOutputBuffer, lineOffset);
}

async function runClangComplete(codeStr, lineNumber, column) {
  const api = await ensureClangLoaded();
  const userSrc = stripUserIncludes(codeStr);
  const fullSrc = preludePchReady ? `${userSrc}\n` : `${CA_CPP_PRELUDE}\n${userSrc}\n`;
  const pchArgs = preludePchReady ? ['-include-pch', 'prelude.pch'] : [];
  const adjLine = preludePchReady ? lineNumber : lineNumber + CA_PRELUDE_LINE_COUNT;
  api.memfs.addFile('solution.cc', fullSrc);
  const clang = await api.getModule('clang');
  lastOutputBuffer = '';
  try {
    await api.run(
      clang,
      'clang',
      '-cc1',
      '-fsyntax-only',
      ...pchArgs,
      `-code-completion-at=solution.cc:${adjLine}:${column}`,
      '-code-completion-macros',
      ...api.clangCommonArgs,
      '-x',
      'c++',
      'solution.cc'
    );
  } catch {
    // Ignore non-zero exit
  }
  return parseClangCompletions(lastOutputBuffer);
}

async function compileLinkRunCpp(programSrc) {
  const api = await ensureClangLoaded();
  const effectiveSrc = preludePchReady ? programSrc : `${CA_CPP_PRELUDE}\n${programSrc}`;
  const pchArgs = preludePchReady ? ['-include-pch', 'prelude.pch'] : [];
  const lineOffset = preludePchReady ? 0 : CA_PRELUDE_LINE_COUNT;

  let wasmMod = null;
  if (lastCompiledMod && lastCompiledSrc === effectiveSrc) {
    wasmMod = lastCompiledMod;
  } else {
    lastOutputBuffer = '';
    try {
      api.memfs.addFile('solution.cc', effectiveSrc);
      const clang = await api.getModule('clang');
      await api.run(
        clang,
        'clang',
        '-cc1',
        '-emit-obj',
        ...pchArgs,
        ...api.clangCommonArgs,
        '-O0',
        '-o',
        'solution.o',
        '-x',
        'c++',
        'solution.cc'
      );
    } catch {
      const diags = parseClangDiagnostics(lastOutputBuffer, lineOffset);
      const first = diags[0];
      const cleanLines = stripAnsi(lastOutputBuffer)
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('> '));
      const err = new SyntaxError(
        first
          ? `Clang: ${first.message} (Line ${first.line}, Col ${first.column})`
          : cleanLines.join(' ').slice(0, 320) || 'Clang compilation failed'
      );
      err.line = first ? first.line : 1;
      err.column = first ? first.column : 1;
      throw err;
    }

    lastOutputBuffer = '';
    try {
      await api.link('solution.o', 'solution.wasm');
    } catch (linkErr) {
      const details = stripAnsi(lastOutputBuffer).trim();
      const err = new Error(
        details
          ? `LLD Linker Error: ${details.slice(0, 400)}`
          : `LLD Linker Error: ${linkErr && linkErr.message ? linkErr.message : 'linking failed'}`
      );
      err.line = 1;
      err.column = 1;
      throw err;
    }
    const wasmBuf = api.memfs.getFileContents('solution.wasm');
    wasmMod = await WebAssembly.compile(wasmBuf);
    lastCompiledSrc = effectiveSrc;
    lastCompiledMod = wasmMod;
  }

  lastOutputBuffer = '';
  hostLineCarry = '';
  hostTestStarts = new Map();
  hostTestElapsed = new Map();
  try {
    await api.run(wasmMod, 'solution.wasm');
  } catch (runErr) {
    const out = stripAnsi(lastOutputBuffer);
    if (out.includes('__CA_STEP__') || out.includes('__CA_ERR__') || out.includes('__CA_TEST__')) {
      return out;
    }
    const err = new Error(
      out.trim()
        ? `C++ Runtime Error: ${out.trim().slice(0, 400)}`
        : `C++ Runtime Error: ${runErr && runErr.message ? runErr.message : 'execution aborted'}`
    );
    err.line = 1;
    err.column = 1;
    throw err;
  }
  return stripAnsi(lastOutputBuffer);
}

function deepEqualJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function buildUnifiedCppProgram(codeStr, sig, activeTests, traceInputSpec, mode) {
  const instrumentedUserCode = instrumentCppSource(codeStr);
  const isVoid = sig.retType === 'void';

  const testBlocks =
    mode !== 'trace'
      ? (activeTests || []).map((t, idx) => {
          const rawArgs = resolveRawArgsFromSpec(t);
          const argDecls = sig.params.map(
            (p, pIdx) => `    auto _a${pIdx} = ${jsValToCppLiteral(rawArgs[pIdx], p.type, t)};`
          );
          const callArgs = sig.params.map((_, pIdx) => `_a${pIdx}`).join(', ');
          const callExpr = `${sig.name}(${callArgs})`;
          return `  {
    _ca_trace_on = false;
    _ca_track_alloc = false;
    _ca_flush_tail_steps();
${argDecls.join('\n')}
    std::cout << "__CA_TSTART__${idx}\\n" << std::flush;
    ${isVoid ? `${callExpr}; std::string _res = "null";` : `auto _ret = ${callExpr}; std::string _res = _ca_json(_ret);`}
    std::cout << "__CA_TEST__${idx}__0__" << _res << "\\n" << std::flush;
  }`;
        })
      : [];

  const traceArgs = resolveRawArgsFromSpec(traceInputSpec);
  const traceArgDecls = sig.params.map(
    (p, pIdx) => `    auto _ta${pIdx} = ${jsValToCppLiteral(traceArgs[pIdx], p.type, traceInputSpec)};`
  );
  const traceCallArgs = sig.params.map((_, pIdx) => `_ta${pIdx}`).join(', ');

  return `${instrumentedUserCode}

int main() {
${testBlocks.join('\n')}
  {
    _ca_reset_heap_tracking();
    _ca_stack.clear();
    _ca_frame_seq = 0;
    _ca_step_count = 0;
    _ca_track_alloc = true;
    _ca_trace_on = false;
${traceArgDecls.join('\n')}
    _ca_trace_on = true;
    ${isVoid ? `${sig.name}(${traceCallArgs});` : `auto _tret = ${sig.name}(${traceCallArgs}); std::cout << "__CA_RET__" << _ca_json(_tret) << "\\n";`}
    _ca_trace_on = false;
    _ca_track_alloc = false;
  }
  return 0;
}
`;
}

// ----------------------------------------------------------------------------
// 8. MESSAGE HANDLER
// ----------------------------------------------------------------------------
if (typeof self !== 'undefined') {
  self.__caCppTestExports = {
    CA_CPP_PRELUDE,
    MAX_CPP_TRACE_FRAMES,
    MAX_CPP_TRACE_STEPS,
    parsePrimaryCppSignature,
    instrumentCppSource,
    jsValToCppLiteral,
    resolveRawArgsFromSpec,
    buildUnifiedCppProgram,
    buildCppTraceSteps,
  };

  self.onmessage = async function (e) {
    const { runId, mode, caseObj, codeStr, language, vizInput, lineNumber, column } = e.data || {};

    if (mode === 'cpp-warmup') {
      try {
        await ensureClangLoaded();
        self.postMessage({ runId, ok: true, clangReady: true });
      } catch (err) {
        self.postMessage({
          runId,
          ok: false,
          clangReady: false,
          error: err && err.message ? err.message : String(err),
        });
      }
      return;
    }

    if (mode === 'cpp-lint') {
      if (!clangApi) {
        self.postMessage({ runId, ok: true, diagnostics: [], warm: false });
        return;
      }
      try {
        const diagnostics = await runClangSyntaxOnly(codeStr || '');
        self.postMessage({ runId, ok: true, diagnostics, warm: true });
      } catch (err) {
        self.postMessage({
          runId,
          ok: false,
          diagnostics: [],
          error: err && err.message ? err.message : String(err),
        });
      }
      return;
    }

    if (mode === 'cpp-complete') {
      if (!clangApi) {
        self.postMessage({ runId, ok: true, items: [], warm: false });
        return;
      }
      try {
        const items = await runClangComplete(codeStr || '', lineNumber || 1, column || 1);
        self.postMessage({ runId, ok: true, items, warm: true });
      } catch {
        self.postMessage({ runId, ok: true, items: [], warm: true });
      }
      return;
    }

    try {
      const sig = parsePrimaryCppSignature(codeStr || '');
      if (!sig) {
        const err = new SyntaxError(
          'Clang: Expected a C++ function definition (e.g., `int solve(...) { ... }`).'
        );
        err.line = 1;
        err.column = 1;
        throw err;
      }

      const activeTests = caseObj && Array.isArray(caseObj.tests) ? caseObj.tests : [];
      const traceInputSpec = vizInput || (activeTests && activeTests[0]) || { args: [] };

      // Phase 1: Ensure Clang + LLD + PCH toolchain is booted before starting Phase-2 execution timer
      await ensureClangLoaded();
      self.postMessage({ type: 'run-phase', runId, phase: 'executing' });

      const unifiedProg = buildUnifiedCppProgram(codeStr || '', sig, activeTests, traceInputSpec, mode);
      const tStart = performance.now();
      const output = await compileLinkRunCpp(unifiedProg);
      const totalElapsedMs = Math.round((performance.now() - tStart) * 100) / 100;

      const { resultMap, trace, totalStepsExecuted, traceTruncated, stdout, runtimeError, runtimeShapes } = buildCppTraceSteps(
        output,
        sig.name
      );

      const results =
        mode !== 'trace' && activeTests.length > 0
          ? activeTests.map((t, idx) => {
              const r = resultMap.get(idx);
              const elapsedMs = r ? Math.max(0.01, Math.round(r.elapsedMs * 100) / 100) : 0;
              const baseLimit = Number(t.timeLimitMs || 50);
              const limitMs = Math.max(baseLimit * 3, 200);
              const tle = elapsedMs > limitMs;
              const actual = r ? r.actual : undefined;
              const passed =
                Boolean(r) &&
                !tle &&
                !runtimeError &&
                (t.expected !== undefined ? deepEqualJson(actual, t.expected) : true);
              return {
                id: t.id,
                suite: t.suite || 'Basic',
                name: t.name || t.id,
                passed,
                actual,
                actualDisplay: r
                  ? JSON.stringify(actual)
                  : runtimeError
                  ? `${runtimeError.name}: ${runtimeError.message}`
                  : 'No output',
                expectedDisplay: t.expectedDisplay || JSON.stringify(t.expected),
                elapsedMs,
                timeLimitMs: limitMs,
                timeLimitExceeded: tle,
                leaks: 0,
                error: tle
                  ? `TIME_LIMIT_EXCEEDED (${elapsedMs}ms > ${limitMs}ms)`
                  : runtimeError
                  ? `${runtimeError.name}: ${runtimeError.message}`
                  : null,
              };
            })
          : null;

      self.postMessage({
        runId,
        ok: true,
        language: 'cpp',
        compiler: 'LLVM Clang + LLD (C++17 WASM)',
        results,
        generatedTests: activeTests,
        trace,
        totalStepsExecuted,
        traceTruncated,
        stdout,
        elapsedMs: totalElapsedMs,
        runtimeError,
        runtimeShapes,
      });
    } catch (compileErr) {
      self.postMessage({
        runId,
        ok: false,
        language: language || 'cpp',
        compiler: 'LLVM Clang + LLD (C++17 WASM)',
        error: compileErr.message || String(compileErr),
        line: compileErr.line || 1,
        column: compileErr.column || 1,
      });
    }
  };
}
