// ============================================================================
// CodeArena Production-Grade Isolated Lua 5.4 WebAssembly Compiler, Stepper,
// Debugger, Heap/Graph Visualizer & Test Runner (Zero Server-Side RCE).
//   - Compiler / VM : Real C Lua 5.4 WebAssembly via local /vendor/wasmoon.js
//                     + /vendor/wasmoon.wasm (strictly local, ZERO CDN fallback)
//   - Stepper       : Native Lua 5.4 debug.sethook("cl") + comment/string-safe
//                     line-preserving return-value & tail-call instrumenter
//   - Visualizer    : Deterministic table heap IDs (0x1000..), 1-based 1D/2D
//                     arrays, map/object diffs, BFS leak & DFS cycle detection
//   - Buffer Policy : Unlimited execution steps (bounded by Phase-2 timer) +
//                     O(1) 5,000-frame head (2,500) + latest-tail (2,500) buffer
// ============================================================================

const WASMOON_JS_URL = '/vendor/wasmoon.js';
const WASMOON_WASM_URL = '/vendor/wasmoon.wasm';
const MAX_VISUAL_FRAMES = 5000;
const HEAD_FRAME_CAP = 2500;
const TAIL_FRAME_CAP = 2500;

// Lock down importScripts for any user code (worker loads /vendor/wasmoon.js via fetch)
if (typeof self !== 'undefined') {
  self.importScripts = function () {
    throw new Error('SecurityError: importScripts is disabled inside the CodeArena Lua sandbox.');
  };
}

let luaFactoryPromise = null;
let luaFactoryInstance = null;

function postLuaStatus(status, message, progress) {
  if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
    self.postMessage({ type: 'lua-status', status, message, progress });
  }
}

// ----------------------------------------------------------------------------
// 1. STRICT LOCAL /vendor/wasmoon.* LOADER (ZERO CDN FALLBACK)
// ----------------------------------------------------------------------------
function extractLuaFactory(exported) {
  if (!exported) return null;
  if (typeof exported.LuaFactory === 'function') return exported.LuaFactory;
  if (exported.default && typeof exported.default.LuaFactory === 'function') {
    return exported.default.LuaFactory;
  }
  if (typeof exported === 'function') return exported;
  return null;
}

async function ensureLuaFactory() {
  if (luaFactoryInstance) return luaFactoryInstance;
  if (luaFactoryPromise) return luaFactoryPromise;

  luaFactoryPromise = (async () => {
    try {
      postLuaStatus('loading', 'Loading Lua 5.4 WebAssembly (/vendor/wasmoon)...', 10);

      const [jsRes, wasmRes] = await Promise.all([
        fetch(WASMOON_JS_URL, { credentials: 'same-origin' }),
        fetch(WASMOON_WASM_URL, { credentials: 'same-origin' }),
      ]);

      if (!jsRes.ok) {
        throw new Error(
          `Failed to load local Lua 5.4 runtime (${WASMOON_JS_URL}: HTTP ${jsRes.status}). Run "npm install" to install wasmoon.`
        );
      }
      if (!wasmRes.ok) {
        throw new Error(
          `Failed to load local Lua 5.4 WebAssembly binary (${WASMOON_WASM_URL}: HTTP ${wasmRes.status}). Run "npm install" to install wasmoon.`
        );
      }

      const [jsSource, wasmBuf] = await Promise.all([jsRes.text(), wasmRes.arrayBuffer()]);
      const magic = new Uint8Array(wasmBuf, 0, Math.min(4, wasmBuf.byteLength));
      if (
        magic.length < 4 ||
        magic[0] !== 0x00 ||
        magic[1] !== 0x61 ||
        magic[2] !== 0x73 ||
        magic[3] !== 0x6d
      ) {
        throw new Error(
          `Invalid WebAssembly binary at ${WASMOON_WASM_URL} (missing \\0asm magic header). Verify wasmoon is installed properly.`
        );
      }

      postLuaStatus('loading', 'Initializing Lua 5.4 WASM VM...', 60);

      let LuaFactoryCtor = extractLuaFactory(typeof self !== 'undefined' ? self.wasmoon : null);
      if (!LuaFactoryCtor) {
        const mod = { exports: {} };
        const fakeRequire = (id) => {
          if (id === 'path') return { dirname: (p) => String(p || '').replace(/\/[^/]*$/, ''), join: (...a) => a.join('/') };
          if (id === 'fs') return {};
          if (id === 'url') return { fileURLToPath: (u) => String(u || '') };
          if (id === 'module') return { createRequire: () => fakeRequire };
          return {};
        };
        const fn = new Function('module', 'exports', 'require', 'process', jsSource);
        fn(mod, mod.exports, fakeRequire, { env: {}, versions: {} });
        LuaFactoryCtor =
          extractLuaFactory(mod.exports) ||
          extractLuaFactory(typeof self !== 'undefined' ? self.wasmoon : null);
      }

      if (typeof LuaFactoryCtor !== 'function') {
        throw new Error(
          `Local ${WASMOON_JS_URL} loaded but did not expose LuaFactory. Ensure wasmoon is installed cleanly.`
        );
      }

      const factory = new LuaFactoryCtor(WASMOON_WASM_URL);
      const probe = await factory.createEngine({ openStandardLibs: true, injectObjects: false, enableProxy: false });
      try {
        await probe.doString('local _ = 1 + 1');
      } finally {
        try { probe.global.close(); } catch {}
      }

      luaFactoryInstance = factory;
      postLuaStatus('ready', 'Lua 5.4 WASM Ready', 100);
      return factory;
    } catch (err) {
      luaFactoryPromise = null;
      const msg = (err && err.message) || 'Failed to initialize local Lua 5.4 WebAssembly compiler.';
      postLuaStatus('error', msg);
      throw new Error(msg);
    }
  })();

  return luaFactoryPromise;
}

// ----------------------------------------------------------------------------
// 2. COMMENT/STRING-SAFE LINE-PRESERVING LUA RETURN & TAIL-CALL INSTRUMENTER
// ----------------------------------------------------------------------------
function readLuaLongBracket(src, pos) {
  if (src[pos] !== '[') return null;
  let i = pos + 1;
  while (i < src.length && src[i] === '=') i++;
  if (src[i] !== '[') return null;
  const eqCount = i - pos - 1;
  const closeSeq = ']' + '='.repeat(eqCount) + ']';
  const closeIdx = src.indexOf(closeSeq, i + 1);
  if (closeIdx < 0) return { end: src.length };
  return { end: closeIdx + closeSeq.length };
}

function tokenizeLua(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      const start = i;
      while (i < n && /\s/.test(src[i])) i++;
      tokens.push({ type: 'ws', text: src.slice(start, i), start, end: i });
      continue;
    }
    if (ch === '-' && src[i + 1] === '-') {
      const start = i;
      i += 2;
      if (src[i] === '[') {
        const lb = readLuaLongBracket(src, i);
        if (lb) {
          i = lb.end;
          tokens.push({ type: 'comment', text: src.slice(start, i), start, end: i });
          continue;
        }
      }
      while (i < n && src[i] !== '\n') i++;
      tokens.push({ type: 'comment', text: src.slice(start, i), start, end: i });
      continue;
    }
    if (ch === '"' || ch === "'") {
      const start = i;
      const quote = ch;
      i++;
      while (i < n) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === quote) { i++; break; }
        if (src[i] === '\n') break;
        i++;
      }
      tokens.push({ type: 'string', text: src.slice(start, i), start, end: i });
      continue;
    }
    if (ch === '[' && (src[i + 1] === '[' || src[i + 1] === '=')) {
      const lb = readLuaLongBracket(src, i);
      if (lb) {
        tokens.push({ type: 'string', text: src.slice(i, lb.end), start: i, end: lb.end });
        i = lb.end;
        continue;
      }
    }
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      i++;
      while (i < n && /[A-Za-z0-9_]/.test(src[i])) i++;
      tokens.push({ type: 'ident', text: src.slice(start, i), start, end: i });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      const start = i;
      i++;
      while (i < n && /[0-9A-Za-z_.]/.test(src[i])) {
        if ((src[i] === 'e' || src[i] === 'E' || src[i] === 'p' || src[i] === 'P') && (src[i + 1] === '+' || src[i + 1] === '-')) {
          i += 2;
          continue;
        }
        i++;
      }
      tokens.push({ type: 'number', text: src.slice(start, i), start, end: i });
      continue;
    }
    const two = src.slice(i, i + 2);
    const three = src.slice(i, i + 3);
    if (three === '...') {
      tokens.push({ type: 'punct', text: three, start: i, end: i + 3 });
      i += 3;
      continue;
    }
    if (['==', '~=', '<=', '>=', '//', '<<', '>>', '::', '..'].includes(two)) {
      tokens.push({ type: 'punct', text: two, start: i, end: i + 2 });
      i += 2;
      continue;
    }
    tokens.push({ type: 'punct', text: ch, start: i, end: i + 1 });
    i++;
  }

  return tokens;
}

function instrumentLuaReturns(codeStr) {
  const src = String(codeStr || '').replace(/\r\n/g, '\n');
  const tokens = tokenizeLua(src);
  const blockTerminators = new Set(['end', 'else', 'elseif', 'until']);

  function prevSigToken(idx) {
    for (let k = idx - 1; k >= 0; k--) {
      if (tokens[k].type !== 'ws' && tokens[k].type !== 'comment') return tokens[k];
    }
    return null;
  }

  function rewriteSlice(startIdx, endIdx) {
    let out = '';
    let i = startIdx;

    while (i < endIdx) {
      const tk = tokens[i];
      if (tk.type === 'ident' && tk.text === 'return') {
        const prev = prevSigToken(i);
        if (prev && prev.type === 'punct' && (prev.text === '.' || prev.text === ':')) {
          out += tk.text;
          i++;
          continue;
        }

        let j = i + 1;
        let parenDepth = 0;
        let braceDepth = 0;
        let bracketDepth = 0;
        let blockDepth = 0;

        while (j < endIdx) {
          const cur = tokens[j];
          if (cur.type === 'punct') {
            if (cur.text === '(') parenDepth++;
            else if (cur.text === ')') parenDepth = Math.max(0, parenDepth - 1);
            else if (cur.text === '{') braceDepth++;
            else if (cur.text === '}') braceDepth = Math.max(0, braceDepth - 1);
            else if (cur.text === '[') bracketDepth++;
            else if (cur.text === ']') bracketDepth = Math.max(0, bracketDepth - 1);
            else if (cur.text === ';' && parenDepth === 0 && braceDepth === 0 && bracketDepth === 0 && blockDepth === 0) {
              break;
            }
          } else if (cur.type === 'ident') {
            const p = prevSigToken(j);
            const isMember = p && p.type === 'punct' && (p.text === '.' || p.text === ':');
            if (!isMember) {
              if (cur.text === 'function' || cur.text === 'if' || cur.text === 'do' || cur.text === 'repeat') {
                blockDepth++;
              } else if (cur.text === 'end' || cur.text === 'until') {
                if (parenDepth === 0 && braceDepth === 0 && bracketDepth === 0 && blockDepth === 0) {
                  break;
                }
                blockDepth = Math.max(0, blockDepth - 1);
              } else if (
                blockTerminators.has(cur.text) &&
                parenDepth === 0 &&
                braceDepth === 0 &&
                bracketDepth === 0 &&
                blockDepth === 0
              ) {
                break;
              }
            }
          }
          j++;
        }

        let exprStart = i + 1;
        while (exprStart < j && (tokens[exprStart].type === 'ws' || tokens[exprStart].type === 'comment')) {
          exprStart++;
        }
        let exprEnd = j;
        while (exprEnd > exprStart && (tokens[exprEnd - 1].type === 'ws' || tokens[exprEnd - 1].type === 'comment')) {
          exprEnd--;
        }

        const leadingTrivia = tokens.slice(i + 1, exprStart).map((t) => t.text).join('');
        const trailingTrivia = tokens.slice(exprEnd, j).map((t) => t.text).join('');

        if (exprStart >= exprEnd) {
          out += 'do __ca_ret({ n = 0 }); return end' + leadingTrivia;
        } else {
          const exprRewritten = rewriteSlice(exprStart, exprEnd);
          const hasLeadingNewline = leadingTrivia.includes('\n');
          const prefixGlue = hasLeadingNewline ? leadingTrivia : '';
          out +=
            'do local __ca_r = table.pack(' +
            prefixGlue +
            exprRewritten +
            '); __ca_ret(__ca_r); return table.unpack(__ca_r, 1, __ca_r.n) end' +
            trailingTrivia;
        }

        i = j;
        continue;
      }

      out += tk.text;
      i++;
    }

    return out;
  }

  return rewriteSlice(0, tokens.length);
}

function extractLuaEntryFnName(codeStr, fnSignature) {
  const sig = String(fnSignature || '');
  const sigM = sig.match(/^(?:local\s+)?(?:function\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(/);
  const preferred = sigM ? sigM[1] : null;

  const src = String(codeStr || '');
  const declared = [];
  const fnRe = /(?:^|[\n;])[ \t]*(?:local[ \t]+)?function[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]*\(/g;
  let m;
  while ((m = fnRe.exec(src)) !== null) declared.push(m[1]);
  const assignFnRe = /(?:^|[\n;])[ \t]*(?:local[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)[ \t]*=[ \t]*function[ \t]*\(/g;
  while ((m = assignFnRe.exec(src)) !== null) declared.push(m[1]);

  if (preferred && declared.includes(preferred)) return preferred;
  if (declared.length > 0) return declared[declared.length - 1];
  return preferred || 'solve';
}

// ----------------------------------------------------------------------------
// 3. LUA 5.4 IN-VM SANDBOXED TRACER & SERIALIZER HARNESS
// ----------------------------------------------------------------------------
const LUA_HARNESS_SCRIPT = `
local __CA = {}

local function __json_escape(s)
  return s:gsub('[\\\\"%z\\1-\\31]', function(c)
    local b = c:byte()
    if c == '\\\\' then return '\\\\\\\\'
    elseif c == '"' then return '\\\\"'
    elseif c == '\\b' then return '\\\\b'
    elseif c == '\\f' then return '\\\\f'
    elseif c == '\\n' then return '\\\\n'
    elseif c == '\\r' then return '\\\\r'
    elseif c == '\\t' then return '\\\\t'
    else return string.format('\\\\u%04x', b) end
  end)
end

local function __json_encode(val, seen)
  local t = type(val)
  if val == nil then return 'null'
  elseif t == 'boolean' then return val and 'true' or 'false'
  elseif t == 'number' then
    if val ~= val or val == math.huge or val == -math.huge then return 'null' end
    if math.type and math.type(val) == 'integer' then return tostring(val) end
    return string.format('%.15g', val)
  elseif t == 'string' then
    return '"' .. __json_escape(val) .. '"'
  elseif t == 'table' then
    seen = seen or {}
    if seen[val] then return '"[Circular]"' end
    seen[val] = true
    if val.__ca_array then
      local out = {}
      local n = val.__ca_len or #val
      for i = 1, n do out[i] = __json_encode(val[i], seen) end
      seen[val] = nil
      return '[' .. table.concat(out, ',') .. ']'
    end
    local count, max_i, is_arr = 0, 0, true
    for k, _ in pairs(val) do
      count = count + 1
      if type(k) == 'number' and k >= 1 and math.floor(k) == k then
        if k > max_i then max_i = k end
      else
        is_arr = false
      end
    end
    if count == 0 then seen[val] = nil; return '{}' end
    if is_arr and max_i == count then
      local out = {}
      for i = 1, count do out[i] = __json_encode(val[i], seen) end
      seen[val] = nil
      return '[' .. table.concat(out, ',') .. ']'
    else
      local out = {}
      for k, v in pairs(val) do
        out[#out + 1] = '"' .. __json_escape(tostring(k)) .. '":' .. __json_encode(v, seen)
      end
      seen[val] = nil
      return '{' .. table.concat(out, ',') .. '}'
    end
  end
  return 'null'
end

local function __json_decode(str)
  local pos = 1
  local len = #str
  local function skip_ws()
    while pos <= len do
      local c = str:sub(pos, pos)
      if c == ' ' or c == '\\t' or c == '\\n' or c == '\\r' then pos = pos + 1 else break end
    end
  end
  local parse_val
  local function parse_str()
    pos = pos + 1
    local out = {}
    while pos <= len do
      local c = str:sub(pos, pos)
      if c == '"' then pos = pos + 1; return table.concat(out)
      elseif c == '\\\\' then
        pos = pos + 1
        local esc = str:sub(pos, pos)
        if esc == '"' or esc == '\\\\' or esc == '/' then out[#out + 1] = esc
        elseif esc == 'b' then out[#out + 1] = '\\b'
        elseif esc == 'f' then out[#out + 1] = '\\f'
        elseif esc == 'n' then out[#out + 1] = '\\n'
        elseif esc == 'r' then out[#out + 1] = '\\r'
        elseif esc == 't' then out[#out + 1] = '\\t'
        elseif esc == 'u' then
          local hex = str:sub(pos + 1, pos + 4)
          local cp = tonumber(hex, 16) or 32
          if utf8 and utf8.char then out[#out + 1] = utf8.char(cp) else out[#out + 1] = string.char(cp % 256) end
          pos = pos + 4
        else out[#out + 1] = esc end
        pos = pos + 1
      else
        out[#out + 1] = c; pos = pos + 1
      end
    end
    return table.concat(out)
  end
  local function parse_num()
    local sub = str:match('^-?%d+%.?%d*[eE]?[+-]?%d*', pos)
    pos = pos + #sub
    return tonumber(sub)
  end
  local function parse_arr()
    pos = pos + 1
    local arr = {}
    skip_ws()
    if str:sub(pos, pos) == ']' then pos = pos + 1; return arr end
    local idx = 1
    while pos <= len do
      skip_ws()
      arr[idx] = parse_val()
      idx = idx + 1
      skip_ws()
      local c = str:sub(pos, pos)
      if c == ',' then pos = pos + 1
      elseif c == ']' then pos = pos + 1; break
      else break end
    end
    return arr
  end
  local function parse_obj()
    pos = pos + 1
    local obj = {}
    skip_ws()
    if str:sub(pos, pos) == '}' then pos = pos + 1; return obj end
    while pos <= len do
      skip_ws()
      local k = parse_str()
      skip_ws()
      if str:sub(pos, pos) == ':' then pos = pos + 1 end
      skip_ws()
      obj[k] = parse_val()
      skip_ws()
      local c = str:sub(pos, pos)
      if c == ',' then pos = pos + 1
      elseif c == '}' then pos = pos + 1; break
      else break end
    end
    return obj
  end
  parse_val = function()
    skip_ws()
    local c = str:sub(pos, pos)
    if c == '"' then return parse_str()
    elseif c == '{' then return parse_obj()
    elseif c == '[' then return parse_arr()
    elseif c == 't' then pos = pos + 4; return true
    elseif c == 'f' then pos = pos + 5; return false
    elseif c == 'n' then pos = pos + 4; return nil
    else return parse_num() end
  end
  if not str or str == '' then return nil end
  return parse_val()
end

local function __build_linked_list(vals, cycle_pos)
  if type(vals) ~= 'table' or #vals == 0 then return nil end
  local nodes = {}
  for i = 1, #vals do nodes[i] = { val = vals[i], next = nil } end
  for i = 1, #nodes - 1 do nodes[i].next = nodes[i + 1] end
  if cycle_pos ~= nil and type(cycle_pos) == 'number' then
    local target_idx = cycle_pos + 1
    if target_idx >= 1 and target_idx <= #nodes then nodes[#nodes].next = nodes[target_idx] end
  end
  return nodes[1]
end

local function __build_dll(vals)
  if type(vals) ~= 'table' or #vals == 0 then return nil end
  local nodes = {}
  for i = 1, #vals do nodes[i] = { val = vals[i], prev = nil, next = nil } end
  for i = 1, #nodes do
    if i > 1 then nodes[i].prev = nodes[i - 1] end
    if i < #nodes then nodes[i].next = nodes[i + 1] end
  end
  return nodes[1]
end

local function __build_tree(spec)
  if type(spec) ~= 'table' or #spec == 0 or spec[1] == nil then return nil end
  local nodes = {}
  for i = 1, #spec do
    if spec[i] ~= nil then nodes[i] = { val = spec[i], left = nil, right = nil } end
  end
  for i = 1, #spec do
    if nodes[i] then
      if nodes[2 * i] then nodes[i].left = nodes[2 * i] end
      if nodes[2 * i + 1] then nodes[i].right = nodes[2 * i + 1] end
    end
  end
  return nodes[1]
end

local function __has_graph_keys(t)
  if type(t) ~= 'table' then return false end
  return t.next ~= nil or t.prev ~= nil or t.left ~= nil or t.right ~= nil or t.neighbors ~= nil or t.children ~= nil
end

local function __serialize_result_for_grading(val, expect_shape)
  if val == nil then return nil end
  local tv = type(val)
  if tv == 'number' or tv == 'string' or tv == 'boolean' then return val end
  if tv ~= 'table' then return tostring(val) end

  if expect_shape == 'list' or (val.val ~= nil and (val.next ~= nil or val.prev ~= nil)) then
    local out = { __ca_array = true, __ca_len = 0 }
    local seen = {}
    local cur = val
    local steps = 0
    while type(cur) == 'table' and not seen[cur] and steps < 500 do
      seen[cur] = true
      steps = steps + 1
      out[steps] = cur.val
      cur = cur.next
    end
    out.__ca_len = steps
    return out
  end

  if expect_shape == 'tree' or (val.val ~= nil and (val.left ~= nil or val.right ~= nil)) then
    local out = { __ca_array = true, __ca_len = 0 }
    local q = { val }
    local head = 1
    local seen = {}
    while head <= #q and out.__ca_len < 256 do
      local node = q[head]; head = head + 1
      if type(node) == 'table' and not seen[node] then
        seen[node] = true
        out.__ca_len = out.__ca_len + 1
        out[out.__ca_len] = node.val
        if node.left ~= nil or node.right ~= nil then
          q[#q + 1] = node.left or false
          q[#q + 1] = node.right or false
        end
      end
    end
    return out
  end

  if next(val) == nil then
    return { __ca_empty_table = true }
  end

  local count, max_i, all_int = 0, 0, true
  for k, _ in pairs(val) do
    count = count + 1
    if type(k) == 'number' and k >= 1 and math.floor(k) == k then
      if k > max_i then max_i = k end
    else
      all_int = false
    end
  end
  if all_int and max_i == count then
    local out = { __ca_array = true, __ca_len = count }
    for i = 1, count do out[i] = __serialize_result_for_grading(val[i], nil) end
    return out
  end

  local obj = {}
  for k, v in pairs(val) do obj[tostring(k)] = __serialize_result_for_grading(v, nil) end
  return obj
end

local function __create_sandbox_env(stdout_buf, ret_cb)
  local env = {
    _VERSION = _VERSION,
    assert = assert, error = error, getmetatable = getmetatable,
    ipairs = ipairs, next = next, pairs = pairs, pcall = pcall,
    rawequal = rawequal, rawget = rawget, rawlen = rawlen, rawset = rawset,
    select = select, setmetatable = setmetatable,
    tonumber = tonumber, tostring = tostring, type = type, xpcall = xpcall,
    math = math, string = string, table = table, utf8 = utf8,
    unpack = table.unpack,
    os = { clock = os.clock, difftime = os.difftime, time = os.time },
    ListNode = function(val, nxt, prv) return { val = val, next = nxt, prev = prv } end,
    TreeNode = function(val, left, right) return { val = val, left = left, right = right } end,
    print = function(...)
      local parts = {}
      local n = select('#', ...)
      for i = 1, n do parts[i] = tostring(select(i, ...)) end
      stdout_buf[#stdout_buf + 1] = table.concat(parts, '\\t')
    end,
    __ca_ret = ret_cb,
  }
  env._G = env
  local base_keys = {}
  for k, _ in pairs(env) do base_keys[k] = true end
  return env, base_keys
end

function __CA.lint(code_str)
  local fn, err = load(code_str, '@solution.lua', 't', {})
  if fn then
    return __json_encode({ ok = true, diagnostics = { __ca_array = true, __ca_len = 0 } })
  end
  local err_str = tostring(err or 'Syntax error')
  local ln, msg = err_str:match(':(%d+):%s*(.+)$')
  local line_num = tonumber(ln) or 1
  return __json_encode({
    ok = false,
    diagnostics = {
      __ca_array = true,
      __ca_len = 1,
      [1] = {
        line = line_num, column = 1, endLine = line_num, endColumn = 80,
        severity = 'error', code = 'lua-syntax', message = msg or err_str,
      }
    }
  })
end

function __CA.run_trace(instrumented_code, raw_code, fn_name, input_json)
  local input_cfg = __json_decode(input_json) or {}
  local stdout_buf = {}
  local head_frames = {}
  local tail_ring = {}
  local tail_count = 0
  local total_steps = 0
  local HEAD_CAP = 2500
  local TAIL_CAP = 2500

  local addr_map = {}
  local tracked_tables = {}
  local next_addr = 0x1000
  local function get_addr(t)
    local a = addr_map[t]
    if a then return a end
    a = string.format('0x%X', next_addr)
    next_addr = next_addr + 0x40
    addr_map[t] = a
    if #tracked_tables < 256 then tracked_tables[#tracked_tables + 1] = t end
    return a
  end

  local function format_short(v, depth)
    depth = depth or 0
    local tv = type(v)
    if v == nil then return 'nil'
    elseif tv == 'boolean' then return v and 'true' or 'false'
    elseif tv == 'number' then
      if math.type and math.type(v) == 'integer' then return tostring(v) end
      return string.format('%.6g', v)
    elseif tv == 'string' then
      if #v > 32 then return '"' .. v:sub(1, 29) .. '..."' end
      return '"' .. v .. '"'
    elseif tv == 'function' then return 'function()'
    elseif tv == 'table' then
      if depth >= 1 or __has_graph_keys(v) then return get_addr(v) end
      local c, mi, is_seq = 0, 0, true
      for k, _ in pairs(v) do
        c = c + 1
        if type(k) == 'number' and k >= 1 and math.floor(k) == k then
          if k > mi then mi = k end
        else is_seq = false end
      end
      if c == 0 then return '{}' end
      if is_seq and mi == c then
        local parts = {}
        local lim = math.min(c, 6)
        for i = 1, lim do parts[i] = format_short(v[i], depth + 1) end
        if c > lim then parts[#parts + 1] = '...' end
        return '{' .. table.concat(parts, ', ') .. '}'
      end
      return get_addr(v)
    end
    return tostring(v)
  end

  local function classify_value(v)
    local tv = type(v)
    if v == nil then return { k = 'prim', t = 'nil', s = 'nil', rv = nil }
    elseif tv == 'boolean' then return { k = 'prim', t = 'boolean', s = v and 'true' or 'false', rv = v }
    elseif tv == 'number' then
      local is_int = (math.type and math.type(v) == 'integer') or (math.floor(v) == v)
      return { k = 'prim', t = is_int and 'integer' or 'number', s = format_short(v, 0), rv = v }
    elseif tv == 'string' then return { k = 'prim', t = 'string', s = format_short(v, 0), rv = v }
    elseif tv == 'function' then return { k = 'prim', t = 'function', s = 'function()', rv = nil }
    elseif tv == 'table' then
      local addr = get_addr(v)
      if __has_graph_keys(v) or (v.val ~= nil and next(v, 'val') == nil) then
        local entries = { __ca_array = true, __ca_len = 0 }
        local keys = {}
        for k, _ in pairs(v) do keys[#keys + 1] = k end
        table.sort(keys, function(a, b) return tostring(a) < tostring(b) end)
        for i = 1, math.min(#keys, 12) do
          local kk = keys[i]
          entries.__ca_len = entries.__ca_len + 1
          entries[entries.__ca_len] = { key = tostring(kk), value = format_short(v[kk], 1) }
        end
        return { k = 'ptr', t = 'table (node)', s = addr, ref = addr, entries = entries }
      end

      local count, max_i, all_int = 0, 0, true
      for k, _ in pairs(v) do
        count = count + 1
        if type(k) == 'number' and k >= 1 and math.floor(k) == k then
          if k > max_i then max_i = k end
        else all_int = false end
      end

      if count == 0 then
        return { k = 'map', t = 'table (empty)', s = '{}', ref = addr, entries = { __ca_array = true, __ca_len = 0 } }
      end

      if all_int and max_i == count then
        local is_matrix = count > 0 and count <= 64 and type(v[1]) == 'table' and not __has_graph_keys(v[1])
        if is_matrix then
          for i = 1, math.min(count, 8) do
            if type(v[i]) ~= 'table' or __has_graph_keys(v[i]) then is_matrix = false; break end
            local rc, rm = 0, 0
            for rk, _ in pairs(v[i]) do
              rc = rc + 1
              if type(rk) == 'number' and rk >= 1 and math.floor(rk) == rk then
                if rk > rm then rm = rk end
              else is_matrix = false; break end
            end
            if not is_matrix or rc == 0 or rm ~= rc then is_matrix = false; break end
          end
        end

        if is_matrix then
          local rows = { __ca_array = true, __ca_len = 0 }
          local rlim = math.min(count, 8)
          local truncated = count > 8
          for r = 1, rlim do
            local row_arr = { __ca_array = true, __ca_len = 0 }
            local clim = math.min(#v[r], 8)
            if #v[r] > 8 then truncated = true end
            for c = 1, clim do
              row_arr.__ca_len = row_arr.__ca_len + 1
              row_arr[row_arr.__ca_len] = { value = format_short(v[r][c], 1) }
            end
            rows.__ca_len = rows.__ca_len + 1
            rows[rows.__ca_len] = row_arr
          end
          return {
            k = 'matrix', t = 'table[' .. tostring(count) .. '×' .. tostring(#v[1]) .. ']',
            s = addr, ref = addr, rows = rows, indexBase = 1, truncated = truncated,
          }
        end

        local items = { __ca_array = true, __ca_len = 0 }
        local lim = math.min(count, 64)
        for i = 1, lim do
          items.__ca_len = items.__ca_len + 1
          items[items.__ca_len] = { idx = i, value = format_short(v[i], 1) }
        end
        return {
          k = 'array', t = 'table[' .. tostring(count) .. ']', s = format_short(v, 0),
          ref = addr, items = items, length = count, truncated = count > 64,
        }
      end

      local entries = { __ca_array = true, __ca_len = 0 }
      local keys = {}
      for k, _ in pairs(v) do keys[#keys + 1] = k end
      table.sort(keys, function(a, b) return tostring(a) < tostring(b) end)
      for i = 1, math.min(#keys, 32) do
        local kk = keys[i]
        entries.__ca_len = entries.__ca_len + 1
        entries[entries.__ca_len] = { key = tostring(kk), value = format_short(v[kk], 1) }
      end
      return { k = 'map', t = 'table(' .. tostring(#keys) .. ')', s = addr, ref = addr, entries = entries }
    end
    return { k = 'prim', t = tv, s = tostring(v), rv = nil }
  end

  local user_env, base_keys
  local pending_return = nil
  local tracing_active = false

  local function capture_snapshot(active_line, is_return_step)
    total_steps = total_steps + 1
    local stack = { __ca_array = true, __ca_len = 0 }
    local level = 2
    while true do
      local info = debug.getinfo(level, 'nSluf')
      if not info then break end
      if info.source == '@solution.lua' then
        local fn_label = info.name or (info.what == 'main' and 'main' or 'anonymous')
        local frame_vars = { __ca_array = true, __ca_len = 0 }
        local seen_names = {}

        local idx = 1
        while true do
          local lname, lval = debug.getlocal(level, idx)
          if not lname then break end
          if lname:sub(1, 1) ~= '(' and lname:sub(1, 5) ~= '__ca_' then
            seen_names[lname] = true
            local c = classify_value(lval)
            c.name = lname; c.scope = 'local'
            frame_vars.__ca_len = frame_vars.__ca_len + 1
            frame_vars[frame_vars.__ca_len] = c
          end
          idx = idx + 1
        end

        if is_return_step and stack.__ca_len == 0 and pending_return ~= nil then
          local rv_item
          if pending_return.n == 0 then rv_item = classify_value(nil)
          elseif pending_return.n == 1 then rv_item = classify_value(pending_return[1])
          else
            local pack_arr = {}
            for ri = 1, pending_return.n do pack_arr[ri] = pending_return[ri] end
            rv_item = classify_value(pack_arr)
            rv_item.t = 'multi-return(' .. tostring(pending_return.n) .. ')'
          end
          rv_item.name = 'return'; rv_item.scope = 'local'
          frame_vars.__ca_len = frame_vars.__ca_len + 1
          frame_vars[frame_vars.__ca_len] = rv_item
        end

        if info.func then
          local uidx = 1
          while true do
            local uname, uval = debug.getupvalue(info.func, uidx)
            if not uname then break end
            if uname ~= '_ENV' and uname:sub(1, 5) ~= '__ca_' and not seen_names[uname] then
              seen_names[uname] = true
              local c = classify_value(uval)
              c.name = uname; c.scope = 'closure'
              frame_vars.__ca_len = frame_vars.__ca_len + 1
              frame_vars[frame_vars.__ca_len] = c
            end
            uidx = uidx + 1
          end
        end

        if stack.__ca_len == 0 and user_env then
          local gkeys = {}
          for gk, gv in pairs(user_env) do
            if not base_keys[gk] and type(gk) == 'string' and gk:sub(1, 5) ~= '__ca_' and type(gv) ~= 'function' and not seen_names[gk] then
              gkeys[#gkeys + 1] = gk
            end
          end
          table.sort(gkeys)
          for gi = 1, math.min(#gkeys, 16) do
            local gk = gkeys[gi]
            local c = classify_value(user_env[gk])
            c.name = gk; c.scope = 'outer'
            frame_vars.__ca_len = frame_vars.__ca_len + 1
            frame_vars[frame_vars.__ca_len] = c
          end
        end

        stack.__ca_len = stack.__ca_len + 1
        stack[stack.__ca_len] = {
          fn = fn_label,
          line = (stack.__ca_len == 1 and active_line) or info.currentline or 1,
          vars = frame_vars,
        }
      end
      level = level + 1
    end

    if stack.__ca_len == 0 then return end

    local heap = { __ca_array = true, __ca_len = 0 }
    local edges = { __ca_array = true, __ca_len = 0 }
    local heap_seen = {}

    local function register_graph_node(t)
      if type(t) ~= 'table' or heap_seen[t] or heap.__ca_len >= 40 then return end
      if not __has_graph_keys(t) and not (t.val ~= nil and next(t, 'val') == nil) then return end
      heap_seen[t] = true
      local addr = get_addr(t)
      local fields = {}
      local kind = (t.left ~= nil or t.right ~= nil) and 'TreeNode' or (t.prev ~= nil and 'DoublyListNode' or 'ListNode')
      local label = t.val ~= nil and ('val: ' .. format_short(t.val, 1)) or 'TableNode'
      for k, v in pairs(t) do
        local ks = tostring(k)
        if type(v) == 'table' then
          local target_addr = get_addr(v)
          fields[ks] = { value = target_addr, refId = target_addr }
          if ks == 'next' or ks == 'prev' or ks == 'left' or ks == 'right' then
            edges.__ca_len = edges.__ca_len + 1
            edges[edges.__ca_len] = { fromId = addr, field = ks, toId = target_addr, kind = 'pointer' }
            register_graph_node(v)
          elseif ks == 'neighbors' or ks == 'children' then
            for ni = 1, math.min(#v, 16) do
              if type(v[ni]) == 'table' then
                local na = get_addr(v[ni])
                edges.__ca_len = edges.__ca_len + 1
                edges[edges.__ca_len] = { fromId = addr, field = ks .. '[' .. ni .. ']', toId = na, kind = 'pointer' }
                register_graph_node(v[ni])
              end
            end
          end
        else
          fields[ks] = { value = format_short(v, 1) }
        end
      end
      heap.__ca_len = heap.__ca_len + 1
      heap[heap.__ca_len] = { id = addr, kind = kind, label = label, fields = fields }
    end

    for ti = 1, #tracked_tables do register_graph_node(tracked_tables[ti]) end

    local stdout_copy = { __ca_array = true, __ca_len = #stdout_buf }
    for si = 1, #stdout_buf do stdout_copy[si] = stdout_buf[si] end

    local snap = { line = active_line or stack[1].line or 1, stack = stack, heap = heap, edges = edges, stdout = stdout_copy }

    if #head_frames < HEAD_CAP then
      head_frames[#head_frames + 1] = snap
    else
      tail_count = tail_count + 1
      tail_ring[((tail_count - 1) % TAIL_CAP) + 1] = snap
    end
  end

  local function ret_cb(packed)
    if not tracing_active then return end
    pending_return = packed
    local info = debug.getinfo(2, 'Sl')
    local ln = (info and info.currentline and info.currentline > 0) and info.currentline or 1
    capture_snapshot(ln, true)
    pending_return = nil
  end

  user_env, base_keys = __create_sandbox_env(stdout_buf, ret_cb)

  local chunk, compile_err = load(instrumented_code, '@solution.lua', 't', user_env)
  if not chunk then
    local _, raw_err = load(raw_code, '@solution.lua', 't', user_env)
    local msg = tostring(raw_err or compile_err)
    return __json_encode({ ok = false, errorName = 'SyntaxError', error = msg, line = tonumber(msg:match(':(%d+):')) or 1 })
  end

  local ok_load, load_err = pcall(chunk)
  if not ok_load then
    local msg = tostring(load_err)
    return __json_encode({ ok = false, errorName = 'RuntimeError', error = msg, line = tonumber(msg:match(':(%d+):')) or 1 })
  end

  local entry_fn = user_env[fn_name]
  if type(entry_fn) ~= 'function' then
    for k, v in pairs(user_env) do
      if not base_keys[k] and type(v) == 'function' then entry_fn = v; fn_name = k; break end
    end
  end
  if type(entry_fn) ~= 'function' then
    return __json_encode({ ok = false, errorName = 'ReferenceError', error = 'Expected Lua function "' .. tostring(fn_name) .. '".', line = 1 })
  end

  local call_args = {}
  local expect_shape = nil
  if input_cfg.kind == 'list' then
    expect_shape = 'list'
    call_args[1] = __build_linked_list(input_cfg.values, input_cfg.cyclePos)
    if type(input_cfg.extraArgs) == 'table' then
      for ei = 1, #input_cfg.extraArgs do call_args[ei + 1] = input_cfg.extraArgs[ei] end
    end
  elseif input_cfg.kind == 'dll' then
    expect_shape = 'list'
    call_args[1] = __build_dll(input_cfg.values)
  elseif input_cfg.kind == 'tree' then
    expect_shape = 'tree'
    call_args[1] = __build_tree(input_cfg.values)
  elseif type(input_cfg.args) == 'table' then
    local n_args = input_cfg.argCount or #input_cfg.args
    for ai = 1, n_args do call_args[ai] = input_cfg.args[ai] end
  end

  for ai = 1, #call_args do
    if type(call_args[ai]) == 'table' then
      local q = { call_args[ai] }
      local seen_seed = {}
      local qi = 1
      while qi <= #q and #tracked_tables < 128 do
        local cur = q[qi]; qi = qi + 1
        if type(cur) == 'table' and not seen_seed[cur] then
          seen_seed[cur] = true
          if __has_graph_keys(cur) or (cur.val ~= nil and next(cur, 'val') == nil) then
            get_addr(cur)
            if type(cur.next) == 'table' then q[#q + 1] = cur.next end
            if type(cur.prev) == 'table' then q[#q + 1] = cur.prev end
            if type(cur.left) == 'table' then q[#q + 1] = cur.left end
            if type(cur.right) == 'table' then q[#q + 1] = cur.right end
          end
        end
      end
    end
  end

  tracing_active = true
  debug.sethook(function(event, line)
    if not tracing_active then return end
    if event == 'line' then
      local info = debug.getinfo(2, 'S')
      if info and info.source == '@solution.lua' then capture_snapshot(line, false) end
    elseif event == 'call' then
      local info = debug.getinfo(2, 'Sl')
      if info and info.source == '@solution.lua' then capture_snapshot(info.linedefined or info.currentline or 1, false) end
    end
  end, 'cl')

  local run_ok, ret_or_err = pcall(function()
    return entry_fn(table.unpack(call_args, 1, input_cfg.argCount or #call_args))
  end)

  tracing_active = false
  debug.sethook()

  local final_frames = { __ca_array = true, __ca_len = 0 }
  for i = 1, #head_frames do
    final_frames.__ca_len = final_frames.__ca_len + 1
    final_frames[final_frames.__ca_len] = head_frames[i]
  end
  if tail_count > 0 then
    local total_tail = math.min(tail_count, TAIL_CAP)
    local start_slot = (tail_count > TAIL_CAP) and ((tail_count % TAIL_CAP) + 1) or 1
    for i = 0, total_tail - 1 do
      final_frames.__ca_len = final_frames.__ca_len + 1
      final_frames[final_frames.__ca_len] = tail_ring[((start_slot - 1 + i) % TAIL_CAP) + 1]
    end
  end

  local stdout_out = { __ca_array = true, __ca_len = #stdout_buf }
  for i = 1, #stdout_buf do stdout_out[i] = stdout_buf[i] end

  if not run_ok then
    local msg = tostring(ret_or_err)
    return __json_encode({
      ok = false, errorName = 'RuntimeError', error = msg,
      line = tonumber(msg:match(':(%d+):')) or 1,
      frames = final_frames, totalStepsExecuted = total_steps,
      traceTruncated = total_steps > (HEAD_CAP + TAIL_CAP), stdout = stdout_out,
    })
  end

  return __json_encode({
    ok = true, result = __serialize_result_for_grading(ret_or_err, expect_shape),
    frames = final_frames, totalStepsExecuted = total_steps,
    traceTruncated = total_steps > (HEAD_CAP + TAIL_CAP), stdout = stdout_out,
  })
end

function __CA.run_single_test(raw_code, fn_name, input_json)
  local input_cfg = __json_decode(input_json) or {}
  local stdout_buf = {}
  local user_env, base_keys = __create_sandbox_env(stdout_buf, function() end)

  local chunk, compile_err = load(raw_code, '@solution.lua', 't', user_env)
  if not chunk then
    local msg = tostring(compile_err)
    return __json_encode({ ok = false, errorName = 'SyntaxError', error = msg, line = tonumber(msg:match(':(%d+):')) or 1 })
  end

  local ok_load, load_err = pcall(chunk)
  if not ok_load then
    local msg = tostring(load_err)
    return __json_encode({ ok = false, errorName = 'RuntimeError', error = msg, line = tonumber(msg:match(':(%d+):')) or 1 })
  end

  local entry_fn = user_env[fn_name]
  if type(entry_fn) ~= 'function' then
    for k, v in pairs(user_env) do
      if not base_keys[k] and type(v) == 'function' then entry_fn = v; break end
    end
  end
  if type(entry_fn) ~= 'function' then
    return __json_encode({ ok = false, errorName = 'ReferenceError', error = 'Function "' .. tostring(fn_name) .. '" not found.', line = 1 })
  end

  local call_args = {}
  local expect_shape = nil
  if input_cfg.kind == 'list' then expect_shape = 'list'; call_args[1] = __build_linked_list(input_cfg.values, input_cfg.cyclePos)
  elseif input_cfg.kind == 'dll' then expect_shape = 'list'; call_args[1] = __build_dll(input_cfg.values)
  elseif input_cfg.kind == 'tree' then expect_shape = 'tree'; call_args[1] = __build_tree(input_cfg.values)
  elseif type(input_cfg.args) == 'table' then
    local n_args = input_cfg.argCount or #input_cfg.args
    for ai = 1, n_args do call_args[ai] = input_cfg.args[ai] end
  end

  local run_ok, ret_or_err = pcall(function()
    return entry_fn(table.unpack(call_args, 1, input_cfg.argCount or #call_args))
  end)

  if not run_ok then
    local msg = tostring(ret_or_err)
    return __json_encode({ ok = false, errorName = 'RuntimeError', error = msg, line = tonumber(msg:match(':(%d+):')) or 1 })
  end

  return __json_encode({ ok = true, result = __serialize_result_for_grading(ret_or_err, expect_shape) })
end

return __CA
`;

// ----------------------------------------------------------------------------
// 4. SHAPE-AWARE EMPTY TABLE {} GRADING & DEEP EQUALITY
// ----------------------------------------------------------------------------
function isEmptyLuaTableMarker(val) {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val) && val.__ca_empty_table === true);
}

function normalizeLuaResultForDisplay(val, expected) {
  if (isEmptyLuaTableMarker(val)) {
    return Array.isArray(expected) ? [] : {};
  }
  if (Array.isArray(val)) {
    return val.map((item, idx) =>
      normalizeLuaResultForDisplay(item, Array.isArray(expected) ? expected[idx] : undefined)
    );
  }
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = normalizeLuaResultForDisplay(v, expected && typeof expected === 'object' ? expected[k] : undefined);
    }
    return out;
  }
  return val;
}

function deepEqualLua(actual, expected) {
  if (isEmptyLuaTableMarker(actual)) {
    if (Array.isArray(expected)) return expected.length === 0;
    if (expected && typeof expected === 'object') return Object.keys(expected).length === 0;
    return false;
  }
  if (actual === expected) return true;
  if (typeof actual === 'number' && typeof expected === 'number') {
    if (Number.isNaN(actual) && Number.isNaN(expected)) return true;
    return Math.abs(actual - expected) <= 1e-6;
  }
  if (actual == null || expected == null) return actual == null && expected == null;
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) return false;
    for (let i = 0; i < expected.length; i++) {
      if (!deepEqualLua(actual[i], expected[i])) return false;
    }
    return true;
  }
  if (typeof actual === 'object' && typeof expected === 'object') {
    const ka = Object.keys(actual);
    const kb = Object.keys(expected);
    if (ka.length !== kb.length) return false;
    for (const k of kb) {
      if (!Object.prototype.hasOwnProperty.call(actual, k)) return false;
      if (!deepEqualLua(actual[k], expected[k])) return false;
    }
    return true;
  }
  return false;
}

// ----------------------------------------------------------------------------
// 5. INPUT MARSHALER & TRACE POST-PROCESSOR
// ----------------------------------------------------------------------------
function buildLuaInputConfig(caseObj, testOrViz) {
  const src = testOrViz || {};
  if (Array.isArray(src.dllValues)) return { kind: 'dll', values: src.dllValues };
  if (Array.isArray(src.cycleValues)) return { kind: 'list', values: src.cycleValues, cyclePos: typeof src.cyclePos === 'number' ? src.cyclePos : 0 };
  if (Array.isArray(src.treeSpec)) return { kind: 'tree', values: src.treeSpec };
  if (typeof src.treeDepth === 'number' && src.treeDepth > 0) {
    const count = Math.min(15, (1 << Math.min(4, src.treeDepth)) - 1);
    const vals = [];
    for (let i = 1; i <= count; i++) vals.push(i * 10);
    return { kind: 'tree', values: vals };
  }
  if (Array.isArray(src.values) && !Array.isArray(src.args)) return { kind: 'list', values: src.values };
  if (Array.isArray(src.inputValues) && !Array.isArray(src.args)) return { kind: 'list', values: src.inputValues };
  if (Array.isArray(src.args)) return { kind: 'args', args: src.args, argCount: src.args.length };
  const firstTest = caseObj && Array.isArray(caseObj.tests) && caseObj.tests[0];
  if (firstTest) return buildLuaInputConfig(null, firstTest);
  return { kind: 'args', args: [], argCount: 0 };
}

function analyzeHeapReachabilityAndCycles(callStack, heap, edges) {
  if (!Array.isArray(heap) || heap.length === 0) {
    return { isLeaked: false, leakedAddresses: [], cycleAddresses: [] };
  }
  const adj = new Map();
  for (const e of edges || []) {
    if (!e || !e.fromId || !e.toId) continue;
    const list = adj.get(e.fromId) || [];
    list.push(e.toId);
    adj.set(e.fromId, list);
  }
  const reachable = new Set();
  const queue = [];
  for (const frame of callStack || []) {
    const typed = frame.typedLocals || {};
    for (const info of Object.values(typed)) {
      if (info && info.refId && !reachable.has(info.refId)) {
        reachable.add(info.refId);
        queue.push(info.refId);
      }
    }
  }
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const nxt of adj.get(cur) || []) {
      if (!reachable.has(nxt)) {
        reachable.add(nxt);
        queue.push(nxt);
      }
    }
  }
  const leakedAddresses = [];
  for (const node of heap) {
    const leaked = !reachable.has(node.id);
    node.isLeaked = leaked;
    if (leaked) leakedAddresses.push(node.id);
  }
  const color = new Map();
  const cycleSet = new Set();
  function dfs(u) {
    color.set(u, 1);
    for (const v of adj.get(u) || []) {
      const c = color.get(v) || 0;
      if (c === 1) { cycleSet.add(u); cycleSet.add(v); }
      else if (c === 0) dfs(v);
    }
    color.set(u, 2);
  }
  for (const node of heap) if (!color.get(node.id)) dfs(node.id);
  for (const e of edges || []) {
    if (cycleSet.has(e.fromId) && cycleSet.has(e.toId)) e.kind = 'cycle';
  }
  return { isLeaked: leakedAddresses.length > 0, leakedAddresses, cycleAddresses: Array.from(cycleSet) };
}

function buildLuaTraceSteps(rawFrames) {
  const frames = Array.isArray(rawFrames) ? rawFrames : [];
  const trace = [];
  const runtimeShapes = {};
  let prevVarsMap = new Map();

  for (let i = 0; i < frames.length; i++) {
    const raw = frames[i] || {};
    const rawStack = Array.isArray(raw.stack) ? raw.stack : [];
    const callStack = rawStack.map((f, fIdx) => {
      const locals = {};
      const typedLocals = {};
      for (const v of Array.isArray(f.vars) ? f.vars : []) {
        locals[v.name] = v.s;
        typedLocals[v.name] = { value: v.s, type: v.t, refId: v.ref || undefined, scope: v.scope || 'local' };
      }
      return { frameId: `lua_f_${i}_${fIdx}`, fnName: f.fn || 'main', line: f.line || raw.line || 1, locals, typedLocals };
    });

    const topRawVars = rawStack[0] && Array.isArray(rawStack[0].vars) ? rawStack[0].vars : [];
    const nextVarsMap = new Map();
    const variables = topRawVars.map((v) => {
      const prev = prevVarsMap.get(v.name);
      const isMutated = Boolean(prev && prev.s !== v.s);
      if (v.entries && Array.isArray(v.entries) && v.entries.length > 0) {
        runtimeShapes[v.name] = { type: v.t, keys: v.entries.map((e) => e.key) };
      }

      if (v.k === 'array') {
        const prevByIdx = new Map(((prev && prev.items) || []).map((it) => [it.idx, it.value]));
        const items = (v.items || []).map((it) => ({
          idx: it.idx, value: it.value, changed: prev ? prevByIdx.get(it.idx) !== it.value : false,
        }));
        nextVarsMap.set(v.name, { s: v.s, items });
        return {
          name: v.name, kind: 'array', type: v.t, scope: v.scope || 'local',
          refId: v.ref || undefined, items, length: v.length || items.length,
          truncated: Boolean(v.truncated), mutated: isMutated || items.some((it) => it.changed),
        };
      }

      if (v.k === 'matrix') {
        const prevRows = (prev && prev.rows) || [];
        const rows = (v.rows || []).map((r, rIdx) =>
          (r || []).map((cell, cIdx) => ({
            value: cell.value,
            changed: Boolean(prevRows[rIdx] && prevRows[rIdx][cIdx] && prevRows[rIdx][cIdx].value !== cell.value),
          }))
        );
        nextVarsMap.set(v.name, { s: v.s, rows });
        return {
          name: v.name, kind: 'matrix', type: v.t, scope: v.scope || 'local',
          refId: v.ref || undefined, rows, indexBase: v.indexBase || 1,
          truncated: Boolean(v.truncated), mutated: isMutated || rows.some((r) => r.some((c) => c.changed)),
        };
      }

      if (v.k === 'map' || v.k === 'ptr') {
        const prevEntMap = new Map(((prev && prev.entries) || []).map((e) => [e.key, e.value]));
        const entries = (v.entries || []).map((e) => ({
          key: e.key, value: e.value,
          added: Boolean(prev && !prevEntMap.has(e.key)),
          changed: Boolean(prev && prevEntMap.has(e.key) && prevEntMap.get(e.key) !== e.value),
        }));
        nextVarsMap.set(v.name, { s: v.s, entries });
        return {
          name: v.name, kind: v.k === 'ptr' ? 'pointer' : 'map', type: v.t,
          scope: v.scope || 'local', refId: v.ref || undefined, entries,
          mutated: isMutated || entries.some((e) => e.added || e.changed),
        };
      }

      nextVarsMap.set(v.name, { s: v.s });
      return {
        name: v.name, kind: 'primitive', type: v.t, scope: v.scope || 'local',
        value: v.s, rawValue: v.rv, prevValue: isMutated && prev ? prev.s : null, mutated: isMutated,
      };
    });

    prevVarsMap = nextVarsMap;
    const heap = Array.isArray(raw.heap) ? raw.heap : [];
    const edges = Array.isArray(raw.edges) ? raw.edges : [];
    const reach = analyzeHeapReachabilityAndCycles(callStack, heap, edges);

    trace.push({
      stepIndex: i, line: raw.line || (callStack[0] && callStack[0].line) || 1, column: 1,
      callStack, variables, heap, edges,
      stdout: Array.isArray(raw.stdout) ? raw.stdout : [],
      isLeaked: reach.isLeaked, leakedAddresses: reach.leakedAddresses,
      cycleAddresses: reach.cycleAddresses, error: null,
    });
  }

  return { trace, runtimeShapes };
}

// ----------------------------------------------------------------------------
// 6. HIGH-LEVEL LUA EXECUTION ORCHESTRATOR
// ----------------------------------------------------------------------------
async function createLoadedHarnessEngine() {
  const factory = await ensureLuaFactory();
  const engine = await factory.createEngine({ openStandardLibs: true, injectObjects: false, enableProxy: false });
  const harness = await engine.doString(LUA_HARNESS_SCRIPT);
  return { engine, harness };
}

async function runLuaLint(codeStr) {
  const { engine, harness } = await createLoadedHarnessEngine();
  try {
    const raw = await harness.lint(String(codeStr || ''));
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.diagnostics) ? parsed.diagnostics : [];
  } finally {
    try { engine.global.close(); } catch {}
  }
}

async function runLuaExecution({ runId, mode, caseObj, codeStr, vizInput }) {
  const code = String(codeStr || '');
  const fnSig = (caseObj && caseObj.fnSignatureByLang && caseObj.fnSignatureByLang.lua) || (caseObj && caseObj.fnSignature) || '';
  const fnName = extractLuaEntryFnName(code, fnSig);
  const instrumented = instrumentLuaReturns(code);

  await ensureLuaFactory();

  if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
    self.postMessage({ type: 'run-phase', runId, phase: 'executing' });
  }

  const traceInputCfg = buildLuaInputConfig(caseObj, vizInput || (caseObj && caseObj.tests && caseObj.tests[0]));
  const traceEngineWrap = await createLoadedHarnessEngine();
  let tracePayload;
  try {
    const rawTraceJson = await traceEngineWrap.harness.run_trace(instrumented, code, fnName, JSON.stringify(traceInputCfg));
    tracePayload = JSON.parse(rawTraceJson);
  } finally {
    try { traceEngineWrap.engine.global.close(); } catch {}
  }

  const { trace, runtimeShapes } = buildLuaTraceSteps(tracePayload.frames || []);

  if (!tracePayload.ok) {
    const errObj = { name: tracePayload.errorName || 'LuaError', message: tracePayload.error || 'Lua 5.4 execution failed.', line: tracePayload.line || 1 };
    const errorTrace = trace.length > 0 ? trace : [{
      stepIndex: 0, line: errObj.line, column: 1,
      callStack: [{ frameId: 'lua_err', fnName: 'lua54()', line: errObj.line, locals: { error: errObj.message } }],
      variables: [], heap: [], edges: [], stdout: tracePayload.stdout || [],
      isLeaked: false, leakedAddresses: [], cycleAddresses: [], error: errObj,
    }];
    if (errorTrace.length > 0) errorTrace[errorTrace.length - 1].error = errObj;
    const failedTests = mode === 'trace' ? null : (caseObj && Array.isArray(caseObj.tests) ? caseObj.tests : []).map((t) => ({
      id: t.id, name: t.name, suite: t.suite || 'Basic', passed: false,
      actualDisplay: `${errObj.name}: ${errObj.message}`, expectedDisplay: t.expectedDisplay || JSON.stringify(t.expected),
      elapsedMs: 0, leaks: 0, error: true,
    }));
    return {
      ok: false, error: errObj.message, errorName: errObj.name, line: errObj.line,
      results: failedTests, trace: errorTrace,
      totalStepsExecuted: tracePayload.totalStepsExecuted || errorTrace.length,
      traceTruncated: Boolean(tracePayload.traceTruncated), stdout: tracePayload.stdout || [],
      runtimeShapes, compiler: 'Lua 5.4 (wasmoon WASM)',
    };
  }

  if (mode === 'trace') {
    return {
      ok: true, results: null, trace,
      totalStepsExecuted: tracePayload.totalStepsExecuted || trace.length,
      traceTruncated: Boolean(tracePayload.traceTruncated), stdout: tracePayload.stdout || [],
      runtimeShapes, compiler: 'Lua 5.4 (wasmoon WASM)',
    };
  }

  const tests = caseObj && Array.isArray(caseObj.tests) ? caseObj.tests : [];
  const results = [];
  const testEngineWrap = await createLoadedHarnessEngine();
  try {
    for (let idx = 0; idx < tests.length; idx++) {
      const t = tests[idx];
      const baseLimit = typeof t.timeLimitMs === 'number' && Number.isFinite(t.timeLimitMs) && t.timeLimitMs > 0 ? t.timeLimitMs : 50;
      const effectiveLimitMs = Math.max(baseLimit * 3, 150);
      const tCfg = buildLuaInputConfig(caseObj, t);

      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const rawOut = await testEngineWrap.harness.run_single_test(code, fnName, JSON.stringify(tCfg));
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const elapsedMs = Number(Math.max(0.01, t1 - t0).toFixed(2));
      const parsed = JSON.parse(rawOut);

      if (!parsed.ok) {
        results.push({
          id: t.id || `t${idx + 1}`, name: t.name || `Test #${idx + 1}`, suite: t.suite || 'Basic',
          passed: false, actual: null, actualDisplay: `${parsed.errorName || 'RuntimeError'}: ${parsed.error}`,
          expectedDisplay: t.expectedDisplay || JSON.stringify(t.expected),
          elapsedMs, timeLimitMs: effectiveLimitMs, leaks: 0, error: true,
        });
        continue;
      }

      const normalizedActual = normalizeLuaResultForDisplay(parsed.result, t.expected);
      const tle = elapsedMs > effectiveLimitMs;
      const eq = deepEqualLua(parsed.result, t.expected);
      results.push({
        id: t.id || `t${idx + 1}`, name: t.name || `Test #${idx + 1}`, suite: t.suite || 'Basic',
        passed: eq && !tle, actual: normalizedActual,
        actualDisplay: tle ? `TIME_LIMIT_EXCEEDED (${elapsedMs}ms > ${effectiveLimitMs}ms)` : JSON.stringify(normalizedActual),
        expectedDisplay: t.expectedDisplay || JSON.stringify(t.expected),
        elapsedMs, timeLimitMs: effectiveLimitMs, leaks: 0,
        error: tle ? `TIME_LIMIT_EXCEEDED (${elapsedMs}ms > ${effectiveLimitMs}ms)` : null,
      });
    }
  } finally {
    try { testEngineWrap.engine.global.close(); } catch {}
  }

  return {
    ok: true, results, trace,
    totalStepsExecuted: tracePayload.totalStepsExecuted || trace.length,
    traceTruncated: Boolean(tracePayload.traceTruncated), stdout: tracePayload.stdout || [],
    runtimeShapes, compiler: 'Lua 5.4 (wasmoon WASM)',
  };
}

if (typeof module === 'object' && module.exports) {
  module.exports = {
    instrumentLuaReturns,
    extractLuaEntryFnName,
    deepEqualLua,
    normalizeLuaResultForDisplay,
    buildLuaInputConfig,
    buildLuaTraceSteps,
    analyzeHeapReachabilityAndCycles,
    LUA_HARNESS_SCRIPT,
    WASMOON_JS_URL,
    WASMOON_WASM_URL,
    MAX_VISUAL_FRAMES,
  };
} else if (typeof self !== 'undefined') {
  self.onmessage = async function (e) {
    const msg = e.data || {};
    const { runId, mode, caseObj, codeStr, vizInput } = msg;
    try {
      if (mode === 'lua-warmup') {
        await ensureLuaFactory();
        self.postMessage({ runId, ok: true, compiler: 'Lua 5.4 (wasmoon WASM)' });
        return;
      }
      if (mode === 'lua-lint') {
        const diagnostics = await runLuaLint(codeStr);
        self.postMessage({ runId, ok: true, diagnostics });
        return;
      }
      const out = await runLuaExecution({ runId, mode: mode || 'run', caseObj, codeStr, vizInput });
      self.postMessage({ runId, ...out });
    } catch (err) {
      const message = (err && err.message) || 'Lua 5.4 WebAssembly compiler failed to execute.';
      self.postMessage({
        runId, ok: false, errorName: 'CompilerError', error: message, line: 1,
        compiler: 'Lua 5.4 (wasmoon WASM)',
        results: mode === 'trace' ? null : (caseObj && Array.isArray(caseObj.tests) ? caseObj.tests : []).map((t) => ({
          id: t.id, name: t.name, suite: t.suite || 'Basic', passed: false,
          actualDisplay: `CompilerError: ${message}`, expectedDisplay: t.expectedDisplay || JSON.stringify(t.expected),
          elapsedMs: 0, leaks: 0, error: true,
        })),
        trace: [{
          stepIndex: 0, line: 1, column: 1,
          callStack: [{ frameId: 'lua_boot_err', fnName: 'lua54()', line: 1, locals: { error: message } }],
          variables: [], heap: [], edges: [], stdout: [],
          isLeaked: false, leakedAddresses: [], cycleAddresses: [],
          error: { name: 'CompilerError', message },
        }],
      });
    }
  };
}
