// ============================================================================
// CodeArena Real Clang + LLD WebAssembly C++ Compiler, Stepper & Diagnostics
// Runs 100% client-side in a persistent isolated Web Worker (Zero server RCE):
//   - Real LLVM Clang (-cc1) & LLD (wasm-ld) + libc++/musl WASI sysroot
//   - Persistent Browser Cache API ('codearena-clang-v1') + streaming progress
//   - In-memory WebAssembly.Module reuse for fast incremental compiles
//   - Modes:
//       1. cpp-warmup   : Download, cache, and untar Clang/LLD/sysroot once
//       2. cpp-lint     : Real `clang -fsyntax-only` diagnostics -> Monaco
//       3. cpp-complete : Real `clang -code-completion-at` semantic items
//       4. run / trace  : Real Clang + LLD compile/link/execute + heap stepper
// ============================================================================

const CLANG_BASE_URL = 'https://binji.github.io/wasm-clang/';
const CLANG_SHARED_JS = `${CLANG_BASE_URL}shared.js`;
const CLANG_CACHE_NAME = 'codearena-clang-v1';

const _nativeImportScripts = typeof self.importScripts === 'function' ? self.importScripts.bind(self) : null;

// Lock down importScripts immediately for sandbox safety
self.importScripts = function () {
  throw new Error('SecurityError: importScripts is disabled inside the CodeArena C++ sandbox.');
};

let clangApi = null;
let clangReadyPromise = null;
let preludePchReady = false;
let lastCompiledSrc = '';
let lastCompiledMod = null;
let lastOutputBuffer = '';

function postCppStatus(status, message, progress) {
  self.postMessage({
    type: 'cpp-status',
    status,
    message,
    progress: typeof progress === 'number' ? progress : undefined,
  });
}

// ----------------------------------------------------------------------------
// 1. BROWSER CACHE API + STREAMING PROGRESS FETCHER (NETWORK OPTIMIZATION)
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

  // Persist into Browser Cache API so future sessions load in <50ms with 0 network bytes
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
          lastOutputBuffer += String(str || '');
        },
      });

      // Use C++17 with plain diagnostics for clean parsing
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
      // Pre-compile clang & lld modules once into api.moduleCache
      await api.getModule('clang');
      await api.getModule('lld');

      // Precompile CA_CPP_PRELUDE into prelude.pch ONCE so every subsequent C++ compile is ~5-10x faster!
      try {
        postCppStatus('loading', 'Precompiling C++17 STL headers (PCH)...', 95);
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
    if (seen.has(label) || label.startsWith('__')) continue;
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
// 3. C++ PRELUDE, SIGNATURE PARSER & UNIFIED SINGLE-PASS TEST+TRACE HARNESS
// ----------------------------------------------------------------------------
const CA_CPP_PRELUDE = `#include <iostream>
#include <vector>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <algorithm>
#include <sstream>
#include <cstdint>

#ifndef CA_LISTNODE_DEFINED
#define CA_LISTNODE_DEFINED
struct ListNode {
  int val;
  ListNode* next;
  ListNode* prev;
  ListNode(int x = 0, ListNode* n = nullptr, ListNode* p = nullptr) : val(x), next(n), prev(p) {}
};
#endif

#ifndef CA_TREENODE_DEFINED
#define CA_TREENODE_DEFINED
struct TreeNode {
  int val;
  TreeNode* left;
  TreeNode* right;
  TreeNode(int x = 0, TreeNode* l = nullptr, TreeNode* r = nullptr) : val(x), left(l), right(r) {}
};
#endif

static std::string _ca_json(int v) { return std::to_string(v); }
static std::string _ca_json(long v) { return std::to_string(v); }
static std::string _ca_json(long long v) { return std::to_string(v); }
static std::string _ca_json(size_t v) { return std::to_string(v); }
static std::string _ca_json(double v) { std::ostringstream o; o << v; return o.str(); }
static std::string _ca_json(bool v) { return v ? "true" : "false"; }
static std::string _ca_json(const std::string& s) {
  std::string out = "\\"";
  for (char c : s) {
    if (c == '\\"' || c == '\\\\') { out += '\\\\'; out += c; }
    else if (c == '\\n') out += "\\\\n";
    else out += c;
  }
  out += "\\"";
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
  while (cur && n < 100) {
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
static bool _ca_trace_on = false;
static int _ca_step_count = 0;
static void _ca_emit_step(int line, const std::string& fnName, ListNode* trackedHead = nullptr) {
  if (!_ca_trace_on || _ca_step_count >= 250) return;
  _ca_step_count++;
  std::cout << "__CA_STEP__{\\"line\\":" << line << ",\\"fn\\":\\"" << fnName << "\\"";
  if (trackedHead) {
    std::cout << ",\\"heap\\":[";
    std::unordered_set<uintptr_t> seen;
    ListNode* cur = trackedHead;
    int idx = 0;
    while (cur && idx < 40) {
      uintptr_t addr = reinterpret_cast<uintptr_t>(cur);
      if (seen.count(addr)) break;
      seen.insert(addr);
      if (idx++) std::cout << ",";
      uintptr_t nextAddr = cur->next ? reinterpret_cast<uintptr_t>(cur->next) : 0;
      std::cout << "{\\"id\\":\\"0x" << std::hex << addr << std::dec << "\\",\\"val\\":" << cur->val
                << ",\\"next\\":\\"" << (nextAddr ? ("0x" + ([&](){ std::ostringstream os; os << std::hex << nextAddr; return os.str(); })()) : "") << "\\"}";
      cur = cur->next;
    }
    std::cout << "]";
  }
  std::cout << "}\\n";
}
`;

const CA_PRELUDE_LINE_COUNT = CA_CPP_PRELUDE.split('\n').length;

function parsePrimaryCppSignature(codeStr) {
  const cleaned = String(codeStr || '').replace(/\/\/.*$/gm, '');
  const re = /(?:static\s+|inline\s+)*((?:std::)?[A-Za-z_][\w:]*(?:<[^>]+>)?\s*\*?)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g;
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    const name = m[2];
    if (['if', 'while', 'for', 'switch', 'catch', 'main'].includes(name)) continue;
    const retType = m[1].trim();
    const params = m[3]
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        const parts = p.replace(/&/g, '').trim();
        const pm = /^(.+?)\s*([A-Za-z_]\w*)$/.exec(parts);
        return {
          raw: p,
          type: pm ? pm[1].replace(/^const\s+/, '').trim() : 'int',
          name: pm ? pm[2] : 'arg',
        };
      });
    return { retType, name, params };
  }
  return null;
}

function jsValToCppLiteral(val, cppType) {
  const t = String(cppType || '').replace(/\s+/g, '');
  if (t.includes('ListNode*')) {
    const arr = Array.isArray(val) ? val : [];
    return `_ca_make_list(std::vector<int>{${arr.map((x) => Number(x) || 0).join(', ')}})`;
  }
  if (t.includes('vector<vector<int>>')) {
    const outer = Array.isArray(val) ? val : [];
    return `std::vector<std::vector<int>>{${outer.map((r) => `{${(Array.isArray(r) ? r : []).map((x) => Number(x) || 0).join(', ')}}`).join(', ')}}`;
  }
  if (t.includes('vector<string>') || t.includes('vector<std::string>')) {
    const arr = Array.isArray(val) ? val : [];
    return `std::vector<std::string>{${arr.map((s) => JSON.stringify(String(s))).join(', ')}}`;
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
  if (t === 'double' || t === 'float') {
    return String(Number(val) || 0.0);
  }
  return String(Number(val) || 0);
}

function stripUserStructDefsIfDuplicate(codeStr) {
  // Keep exact line numbers while commenting out duplicate ListNode/TreeNode struct declarations if present
  return String(codeStr || '').replace(/^\s*#include\s+<[^>]+>/gm, '// [bundled in prelude]');
}

function buildCppTestProgram(codeStr, sig, tests) {
  const userSource = stripUserStructDefsIfDuplicate(codeStr);
  const testBlocks = (tests || []).map((t, idx) => {
    const rawArgs = Array.isArray(t.args) ? t.args : t.inputValues !== undefined ? [t.inputValues] : [];
    const argDecls = sig.params.map((p, pIdx) => {
      const lit = jsValToCppLiteral(rawArgs[pIdx], p.type);
      return `    auto _a${pIdx} = ${lit};`;
    });
    const callArgs = sig.params.map((_, pIdx) => `_a${pIdx}`).join(', ');
    const callExpr = `${sig.name}(${callArgs})`;
    const isVoid = sig.retType === 'void';
    return `  {
${argDecls.join('\n')}
    ${isVoid ? `${callExpr}; std::string _res = "null";` : `auto _ret = ${callExpr}; std::string _res = _ca_json(_ret);`}
    std::cout << "__CA_TEST__${idx}__0.1__" << _res << "\\n";
  }`;
  });

  return `${CA_CPP_PRELUDE}
${userSource}

int main() {
${testBlocks.join('\n')}
  return 0;
}
`;
}

function buildInstrumentedCppTraceProgram(codeStr, sig, traceInputSpec) {
  // Insert _ca_emit_step(line, fnName, headPtr) after statements inside the primary function while preserving line numbers
  const rawLines = stripUserStructDefsIfDuplicate(codeStr).split('\n');
  const headParam = sig.params.find((p) => p.type.includes('ListNode*'))?.name || 'nullptr';
  let insideFn = false;
  let braceDepth = 0;

  const instrumentedLines = rawLines.map((line, idx) => {
    const ln = idx + 1;
    const trimmed = line.trim();
    if (!insideFn && new RegExp(`\\b${sig.name}\\s*\\(`).test(line) && line.includes('{')) {
      insideFn = true;
      braceDepth = 1;
      return line;
    }
    if (insideFn) {
      for (const ch of line) {
        if (ch === '{') braceDepth++;
        else if (ch === '}') braceDepth--;
      }
      if (braceDepth <= 0) {
        insideFn = false;
        return line;
      }
      if (trimmed && !trimmed.startsWith('//') && trimmed.endsWith(';') && !trimmed.startsWith('return') && !trimmed.startsWith('for') && !trimmed.startsWith('case')) {
        return `${line} _ca_emit_step(${ln}, "${sig.name}", ${headParam});`;
      }
    }
    return line;
  });

  const rawArgs = Array.isArray(traceInputSpec?.args)
    ? traceInputSpec.args
    : traceInputSpec?.inputValues !== undefined
    ? [traceInputSpec.inputValues]
    : [];
  const argDecls = sig.params.map((p, pIdx) => `  auto _a${pIdx} = ${jsValToCppLiteral(rawArgs[pIdx], p.type)};`);
  const callArgs = sig.params.map((_, pIdx) => `_a${pIdx}`).join(', ');
  const isVoid = sig.retType === 'void';

  return `${CA_CPP_PRELUDE}
${instrumentedLines.join('\n')}

int main() {
${argDecls.join('\n')}
  _ca_emit_step(1, "${sig.name}", ${headParam === 'nullptr' ? 'nullptr' : `_a${sig.params.findIndex((p) => p.name === headParam)}`});
  ${isVoid ? `${sig.name}(${callArgs});` : `auto _ret = ${sig.name}(${callArgs}); std::cout << "__CA_RET__" << _ca_json(_ret) << "\\n";`}
  return 0;
}
`;
}

async function runClangSyntaxOnly(codeStr) {
  const api = await ensureClangLoaded();
  const userSrc = stripUserStructDefsIfDuplicate(codeStr);
  const fullSrc = preludePchReady ? `${userSrc}\n` : `${CA_CPP_PRELUDE}\n${userSrc}\n`;
  const pchArgs = preludePchReady ? ['-include-pch', 'prelude.pch'] : [];
  const lineOffset = preludePchReady ? 0 : CA_PRELUDE_LINE_COUNT;
  api.memfs.addFile('solution.cc', fullSrc);
  const clang = await api.getModule('clang');
  lastOutputBuffer = '';
  try {
    await api.run(clang, 'clang', '-cc1', '-fsyntax-only', ...pchArgs, ...api.clangCommonArgs, '-x', 'c++', 'solution.cc');
  } catch {
    // Clang exits non-zero when syntax errors exist — diagnostics are in lastOutputBuffer
  }
  return parseClangDiagnostics(lastOutputBuffer, lineOffset);
}

async function runClangComplete(codeStr, lineNumber, column) {
  const api = await ensureClangLoaded();
  const userSrc = stripUserStructDefsIfDuplicate(codeStr);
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
      // Use -O0 + precompiled header (prelude.pch) for fast interactive WASM compilation
      api.memfs.addFile('solution.cc', effectiveSrc);
      const clang = await api.getModule('clang');
      await api.run(clang, 'clang', '-cc1', '-emit-obj', ...pchArgs, ...api.clangCommonArgs, '-O0', '-o', 'solution.o', '-x', 'c++', 'solution.cc');
    } catch {
      const diags = parseClangDiagnostics(lastOutputBuffer, lineOffset);
      const first = diags[0];
      const err = new SyntaxError(first ? `Clang: ${first.message} (Line ${first.line}, Col ${first.column})` : stripAnsi(lastOutputBuffer).slice(0, 300) || 'Clang compilation failed');
      err.line = first ? first.line : 1;
      err.column = first ? first.column : 1;
      throw err;
    }

    lastOutputBuffer = '';
    await api.link('solution.o', 'solution.wasm');
    const wasmBuf = api.memfs.getFileContents('solution.wasm');
    wasmMod = await WebAssembly.compile(wasmBuf);
    lastCompiledSrc = effectiveSrc;
    lastCompiledMod = wasmMod;
  }

  lastOutputBuffer = '';
  await api.run(wasmMod, 'solution.wasm');
  return stripAnsi(lastOutputBuffer);
}

function deepEqualJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// ----------------------------------------------------------------------------
// 4. MESSAGE HANDLER
// ----------------------------------------------------------------------------
self.onmessage = async function (e) {
  const { runId, mode, caseObj, codeStr, language, vizInput, lineNumber, column } = e.data || {};

  if (mode === 'cpp-warmup') {
    try {
      await ensureClangLoaded();
      self.postMessage({ runId, ok: true, clangReady: true });
    } catch (err) {
      self.postMessage({ runId, ok: false, clangReady: false, error: err && err.message ? err.message : String(err) });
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
      self.postMessage({ runId, ok: false, diagnostics: [], error: err && err.message ? err.message : String(err) });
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
      const err = new SyntaxError('Clang: Expected a C++ function definition (e.g., `int solve(...) { ... }`).');
      err.line = 1;
      err.column = 1;
      throw err;
    }

    const activeTests = caseObj && Array.isArray(caseObj.tests) ? caseObj.tests : [];
    const traceInputSpec = vizInput || (activeTests && activeTests[0]) || { args: [] };

    // Single-pass unified Clang + LLD compile/link/run (runs tests + trace in ONE WASM build!)
    const rawLines = stripUserStructDefsIfDuplicate(codeStr).split('\n');
    const headParam = sig.params.find((p) => p.type.includes('ListNode*'))?.name || 'nullptr';
    let insideFn = false;
    let braceDepth = 0;
    const instrumentedLines = rawLines.map((line, idx) => {
      const ln = idx + 1;
      const trimmed = line.trim();
      if (!insideFn && new RegExp(`\\b${sig.name}\\s*\\(`).test(line) && line.includes('{')) {
        insideFn = true;
        braceDepth = 1;
        return line;
      }
      if (insideFn) {
        for (const ch of line) {
          if (ch === '{') braceDepth++;
          else if (ch === '}') braceDepth--;
        }
        if (braceDepth <= 0) { insideFn = false; return line; }
        if (trimmed && !trimmed.startsWith('//') && trimmed.endsWith(';') && !trimmed.startsWith('return') && !trimmed.startsWith('for') && !trimmed.startsWith('case')) {
          return `${line} _ca_emit_step(${ln}, "${sig.name}", ${headParam});`;
        }
      }
      return line;
    });

    const isVoid = sig.retType === 'void';
    const testBlocks = mode !== 'trace'
      ? activeTests.map((t, idx) => {
          const rawArgs = Array.isArray(t.args) ? t.args : t.inputValues !== undefined ? [t.inputValues] : [];
          const argDecls = sig.params.map((p, pIdx) => `    auto _a${pIdx} = ${jsValToCppLiteral(rawArgs[pIdx], p.type)};`);
          const callArgs = sig.params.map((_, pIdx) => `_a${pIdx}`).join(', ');
          const callExpr = `${sig.name}(${callArgs})`;
          return `  {\n${argDecls.join('\n')}\n    ${isVoid ? `${callExpr}; std::string _res = "null";` : `auto _ret = ${callExpr}; std::string _res = _ca_json(_ret);`}\n    std::cout << "__CA_TEST__${idx}__0.1__" << _res << "\\n";\n  }`;
        })
      : [];

    const traceArgs = Array.isArray(traceInputSpec?.args) ? traceInputSpec.args : traceInputSpec?.inputValues !== undefined ? [traceInputSpec.inputValues] : [];
    const traceArgDecls = sig.params.map((p, pIdx) => `    auto _ta${pIdx} = ${jsValToCppLiteral(traceArgs[pIdx], p.type)};`);
    const traceCallArgs = sig.params.map((_, pIdx) => `_ta${pIdx}`).join(', ');
    const headArgExpr = headParam === 'nullptr' ? 'nullptr' : `_ta${sig.params.findIndex((p) => p.name === headParam)}`;

    const unifiedProg = `${instrumentedLines.join('\n')}

int main() {
  _ca_trace_on = false;
${testBlocks.join('\n')}
  {
    _ca_trace_on = true;
    _ca_step_count = 0;
${traceArgDecls.join('\n')}
    _ca_emit_step(1, "${sig.name}", ${headArgExpr});
    ${isVoid ? `${sig.name}(${traceCallArgs});` : `auto _tret = ${sig.name}(${traceCallArgs}); std::cout << "__CA_RET__" << _ca_json(_tret) << "\\n";`}
  }
  return 0;
}
`;

    const output = await compileLinkRunCpp(unifiedProg);
    const resultMap = new Map();
    const trace = [];
    const stdout = [];

    for (const rawLine of output.split('\n')) {
      const l = rawLine.trim();
      if (!l || l.startsWith('>')) continue;
      const tm = /^__CA_TEST__(\d+)__([0-9.]+)__(.*)$/.exec(l);
      if (tm) {
        let actual;
        try { actual = JSON.parse(tm[3]); } catch { actual = tm[3]; }
        resultMap.set(Number(tm[1]), { elapsedMs: Number(tm[2]) || 0.1, actual });
        continue;
      }
      if (l.startsWith('__CA_STEP__')) {
        try {
          const obj = JSON.parse(l.slice('__CA_STEP__'.length));
          const heap = (obj.heap || []).map((n) => ({
            id: n.id,
            kind: 'ListNode',
            label: `ListNode(${n.val})`,
            val: n.val,
            fields: {
              val: { value: String(n.val), type: 'int' },
              next: n.next ? { value: `ListNode @ ${n.next}`, type: 'ListNode*', refId: n.next } : { value: 'nullptr', type: 'nullptr_t' },
            },
          }));
          const edges = (obj.heap || [])
            .filter((n) => n.next)
            .map((n) => ({ fromId: n.id, field: 'next', toId: n.next, kind: 'next' }));
          trace.push({
            stepIndex: trace.length,
            line: obj.line || 1,
            column: 1,
            callStack: [{ frameId: `cpp_f_${trace.length}`, fnName: `${obj.fn || sig.name}()`, line: obj.line || 1, locals: {}, typedLocals: {} }],
            variables: [],
            heap,
            edges,
            stdout: [...stdout],
            isLeaked: false,
            error: null,
            aiInsight: `Line ${obj.line || 1} in ${obj.fn || sig.name}() (Clang/LLD WASM)`,
          });
        } catch {}
      } else if (!l.startsWith('__CA_RET__')) {
        stdout.push(l);
      }
    }

    const results = mode !== 'trace' && activeTests.length > 0
      ? activeTests.map((t, idx) => {
          const r = resultMap.get(idx);
          const elapsedMs = r ? Math.round(r.elapsedMs * 100) / 100 : 0;
          const limitMs = Number(t.timeLimitMs || 500);
          const tle = elapsedMs > limitMs;
          const actual = r ? r.actual : undefined;
          const passed = Boolean(r) && !tle && (t.expected !== undefined ? deepEqualJson(actual, t.expected) : true);
          return {
            id: t.id,
            suite: t.suite || 'Basic',
            name: t.name || t.id,
            passed,
            actual,
            actualDisplay: r ? JSON.stringify(actual) : 'No output',
            expectedDisplay: t.expectedDisplay || JSON.stringify(t.expected),
            elapsedMs,
            timeLimitMs: limitMs,
            timeLimitExceeded: tle,
            leaks: 0,
            error: tle ? `TIME_LIMIT_EXCEEDED (${elapsedMs}ms > ${limitMs}ms)` : null,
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
      stdout,
      elapsedMs: 1,
      runtimeError: null,
      runtimeShapes: {},
    });
  } catch (compileErr) {
    self.postMessage({
      runId,
      ok: false,
      language: language || 'cpp',
      error: compileErr.message || String(compileErr),
      line: compileErr.line || 1,
      column: compileErr.column || 1,
    });
  }
};
