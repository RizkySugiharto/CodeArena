// ============================================================================
// CodeArena Multi-Language Intelligence Engines (VS Code / Antigravity Parity)
// Mirrors Antigravity IDE (VS Code 1.107) language service architecture:
//   - JavaScript / TypeScript: Runtime introspection + ES2022 stdlib + live trace
//     (complements Monaco's built-in real TypeScript Compiler Worker)
//   - Python: Typeshed-derived builtins.pyi + stdlib modules + AST/scope/expression
//     type engine (''.strip, [].append, (1).bit_length, chaining, imports)
//   - C++: C++20 STL containers/algorithms/smart pointers + '.'/'->'/'::' analyzer
//     (std::vector<int>{}.size(), curr->next, std::, using namespace std)
// Provides: Completions, Hover, Signature Help, Go-to/Peek Definition (local +
// virtual stdlib), References, Document Highlight, Document Symbols, Rename,
// Inlay Hints, Folding, and Formatting across all 4 supported languages.
// ============================================================================
(function (global) {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. HELPER CONSTRUCTORS FOR TYPED SYMBOL DEFINITIONS
  // --------------------------------------------------------------------------
  function mkFn(name, paramsStr, returnType, doc, kind = 'method', owner = '') {
    const params = parseParamList(paramsStr);
    const prefix = owner ? `${owner}.` : '';
    const sig = owner && kind === 'method'
      ? `(${kind}) ${prefix}${name}(${paramsStr}): ${returnType}`
      : `(${kind}) ${name}(${paramsStr}): ${returnType}`;
    return {
      name,
      kind,
      owner,
      paramsStr,
      params,
      returnType,
      signature: sig,
      doc: doc || '',
      insert: name,
    };
  }

  function mkProp(name, type, doc, owner = '', kind = 'property') {
    const prefix = owner ? `${owner}.` : '';
    return {
      name,
      kind,
      owner,
      paramsStr: '',
      params: [],
      returnType: type,
      signature: `(${kind}) ${prefix}${name}: ${type}`,
      doc: doc || '',
      insert: name,
    };
  }

  function parseParamList(paramsStr) {
    const raw = String(paramsStr || '').trim();
    if (!raw) return [];
    const out = [];
    let depth = 0;
    let cur = '';
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === '(' || ch === '[' || ch === '<' || ch === '{') depth++;
      else if (ch === ')' || ch === ']' || ch === '>' || ch === '}') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        const t = cur.trim();
        if (t && t !== '/' && t !== '*') out.push({ label: t, name: extractParamName(t) });
        cur = '';
      } else {
        cur += ch;
      }
    }
    const last = cur.trim();
    if (last && last !== '/' && last !== '*') out.push({ label: last, name: extractParamName(last) });
    return out;
  }

  function extractParamName(paramLabel) {
    const clean = paramLabel.split('=')[0].trim();
    if (clean.includes(':')) {
      return clean.split(':')[0].replace(/^[*.?&\s]+|\?$/g, '').trim();
    }
    const parts = clean.replace(/[*&]/g, ' ').trim().split(/\s+/);
    return (parts[parts.length - 1] || clean).replace(/^\.\.\.|[?]/g, '');
  }

  // --------------------------------------------------------------------------
  // 2. PYTHON TYPESHED-DERIVED BUILTINS & STDLIB CATALOG
  // --------------------------------------------------------------------------
  const PYTHON_TYPES = {
    str: [
      mkFn('strip', 'chars: str | None = None', 'str', 'Return a copy of the string with leading and trailing characters removed.', 'method', 'str'),
      mkFn('lstrip', 'chars: str | None = None', 'str', 'Return a copy of the string with leading characters removed.', 'method', 'str'),
      mkFn('rstrip', 'chars: str | None = None', 'str', 'Return a copy of the string with trailing characters removed.', 'method', 'str'),
      mkFn('split', 'sep: str | None = None, maxsplit: int = -1', 'list[str]', 'Return a list of the substrings in the string, using sep as the delimiter.', 'method', 'str'),
      mkFn('rsplit', 'sep: str | None = None, maxsplit: int = -1', 'list[str]', 'Return a list of substrings, splitting from the right.', 'method', 'str'),
      mkFn('splitlines', 'keepends: bool = False', 'list[str]', 'Return a list of the lines in the string, breaking at line boundaries.', 'method', 'str'),
      mkFn('join', 'iterable: Iterable[str]', 'str', 'Concatenate any number of strings using this string as separator.', 'method', 'str'),
      mkFn('replace', 'old: str, new: str, count: int = -1', 'str', 'Return a copy with occurrences of substring old replaced by new.', 'method', 'str'),
      mkFn('find', 'sub: str, start: int = 0, end: int = ...', 'int', 'Return the lowest index where substring sub is found, or -1 if not found.', 'method', 'str'),
      mkFn('rfind', 'sub: str, start: int = 0, end: int = ...', 'int', 'Return the highest index where substring sub is found, or -1.', 'method', 'str'),
      mkFn('index', 'sub: str, start: int = 0, end: int = ...', 'int', 'Like find(), but raises ValueError when the substring is not found.', 'method', 'str'),
      mkFn('rindex', 'sub: str, start: int = 0, end: int = ...', 'int', 'Like rfind(), but raises ValueError when the substring is not found.', 'method', 'str'),
      mkFn('count', 'sub: str, start: int = 0, end: int = ...', 'int', 'Return the number of non-overlapping occurrences of substring sub.', 'method', 'str'),
      mkFn('startswith', 'prefix: str | tuple[str, ...], start: int = 0, end: int = ...', 'bool', 'Return True if string starts with the specified prefix.', 'method', 'str'),
      mkFn('endswith', 'suffix: str | tuple[str, ...], start: int = 0, end: int = ...', 'bool', 'Return True if string ends with the specified suffix.', 'method', 'str'),
      mkFn('lower', '', 'str', 'Return a copy of the string converted to lowercase.', 'method', 'str'),
      mkFn('upper', '', 'str', 'Return a copy of the string converted to uppercase.', 'method', 'str'),
      mkFn('title', '', 'str', 'Return a titlecased version of the string.', 'method', 'str'),
      mkFn('capitalize', '', 'str', 'Return a capitalized version of the string.', 'method', 'str'),
      mkFn('swapcase', '', 'str', 'Convert uppercase characters to lowercase and vice versa.', 'method', 'str'),
      mkFn('casefold', '', 'str', 'Return a version of the string suitable for caseless comparisons.', 'method', 'str'),
      mkFn('isdigit', '', 'bool', 'Return True if all characters in the string are digits.', 'method', 'str'),
      mkFn('isalpha', '', 'bool', 'Return True if all characters in the string are alphabetic.', 'method', 'str'),
      mkFn('isalnum', '', 'bool', 'Return True if all characters in the string are alphanumeric.', 'method', 'str'),
      mkFn('isspace', '', 'bool', 'Return True if the string is a whitespace string.', 'method', 'str'),
      mkFn('islower', '', 'bool', 'Return True if all cased characters are lowercase.', 'method', 'str'),
      mkFn('isupper', '', 'bool', 'Return True if all cased characters are uppercase.', 'method', 'str'),
      mkFn('isnumeric', '', 'bool', 'Return True if all characters are numeric characters.', 'method', 'str'),
      mkFn('isdecimal', '', 'bool', 'Return True if all characters are decimal characters.', 'method', 'str'),
      mkFn('isascii', '', 'bool', 'Return True if all characters in the string are ASCII.', 'method', 'str'),
      mkFn('isidentifier', '', 'bool', 'Return True if the string is a valid Python identifier.', 'method', 'str'),
      mkFn('istitle', '', 'bool', 'Return True if the string is a title-cased string.', 'method', 'str'),
      mkFn('center', 'width: int, fillchar: str = " "', 'str', 'Return a centered string of length width.', 'method', 'str'),
      mkFn('ljust', 'width: int, fillchar: str = " "', 'str', 'Return a left-justified string of length width.', 'method', 'str'),
      mkFn('rjust', 'width: int, fillchar: str = " "', 'str', 'Return a right-justified string of length width.', 'method', 'str'),
      mkFn('zfill', 'width: int', 'str', 'Pad a numeric string with zeros on the left to fill width.', 'method', 'str'),
      mkFn('format', '*args: Any, **kwargs: Any', 'str', 'Return a formatted version of the string using substitutions.', 'method', 'str'),
      mkFn('encode', 'encoding: str = "utf-8", errors: str = "strict"', 'bytes', 'Encode the string using the codec registered for encoding.', 'method', 'str'),
      mkFn('partition', 'sep: str', 'tuple[str, str, str]', 'Split the string at the first occurrence of sep into a 3-tuple.', 'method', 'str'),
      mkFn('rpartition', 'sep: str', 'tuple[str, str, str]', 'Split the string at the last occurrence of sep into a 3-tuple.', 'method', 'str'),
      mkFn('removeprefix', 'prefix: str', 'str', 'Return a str with the given prefix string removed if present.', 'method', 'str'),
      mkFn('removesuffix', 'suffix: str', 'str', 'Return a str with the given suffix string removed if present.', 'method', 'str'),
      mkFn('expandtabs', 'tabsize: int = 8', 'str', 'Return a copy where all tab characters are expanded using spaces.', 'method', 'str'),
      mkFn('translate', 'table: Mapping[int, str | int | None]', 'str', 'Replace each character in the string using the given translation table.', 'method', 'str'),
      mkFn('maketrans', 'x: str | dict, y: str = ..., z: str = ...', 'dict[int, Any]', 'Return a translation table usable for str.translate().', 'method', 'str'),
    ],
    list: [
      mkFn('append', 'object: T', 'None', 'Append object to the end of the list.', 'method', 'list'),
      mkFn('extend', 'iterable: Iterable[T]', 'None', 'Extend list by appending elements from the iterable.', 'method', 'list'),
      mkFn('insert', 'index: int, object: T', 'None', 'Insert object before index.', 'method', 'list'),
      mkFn('remove', 'value: T', 'None', 'Remove first occurrence of value. Raises ValueError if not present.', 'method', 'list'),
      mkFn('pop', 'index: int = -1', 'T', 'Remove and return item at index (default last).', 'method', 'list'),
      mkFn('clear', '', 'None', 'Remove all items from list.', 'method', 'list'),
      mkFn('index', 'value: T, start: int = 0, stop: int = ...', 'int', 'Return first index of value. Raises ValueError if not present.', 'method', 'list'),
      mkFn('count', 'value: T', 'int', 'Return number of occurrences of value.', 'method', 'list'),
      mkFn('sort', '*, key: Callable[[T], Any] | None = None, reverse: bool = False', 'None', 'Sort the list in ascending order in place.', 'method', 'list'),
      mkFn('reverse', '', 'None', 'Reverse the elements of the list in place.', 'method', 'list'),
      mkFn('copy', '', 'list[T]', 'Return a shallow copy of the list.', 'method', 'list'),
    ],
    dict: [
      mkFn('get', 'key: K, default: V | None = None', 'V | None', 'Return the value for key if key is in the dictionary, else default.', 'method', 'dict'),
      mkFn('keys', '', 'dict_keys[K]', 'Return a view object displaying a list of all the keys.', 'method', 'dict'),
      mkFn('values', '', 'dict_values[V]', 'Return a view object displaying a list of all the values.', 'method', 'dict'),
      mkFn('items', '', 'dict_items[K, V]', 'Return a view object displaying a list of (key, value) tuple pairs.', 'method', 'dict'),
      mkFn('pop', 'key: K, default: V = ...', 'V', 'Remove specified key and return the corresponding value.', 'method', 'dict'),
      mkFn('popitem', '', 'tuple[K, V]', 'Remove and return the last inserted (key, value) pair as a 2-tuple.', 'method', 'dict'),
      mkFn('setdefault', 'key: K, default: V = None', 'V', 'Insert key with a value of default if key is not in the dictionary.', 'method', 'dict'),
      mkFn('update', 'm: Mapping[K, V] | Iterable[tuple[K, V]], **kwargs: V', 'None', 'Update the dictionary with the key/value pairs from other.', 'method', 'dict'),
      mkFn('clear', '', 'None', 'Remove all items from the dictionary.', 'method', 'dict'),
      mkFn('copy', '', 'dict[K, V]', 'Return a shallow copy of the dictionary.', 'method', 'dict'),
      mkFn('fromkeys', 'iterable: Iterable[K], value: V = None', 'dict[K, V]', 'Create a new dictionary with keys from iterable and values set to value.', 'method', 'dict'),
    ],
    set: [
      mkFn('add', 'element: T', 'None', 'Add an element to a set.', 'method', 'set'),
      mkFn('remove', 'element: T', 'None', 'Remove an element from a set; raises KeyError if not a member.', 'method', 'set'),
      mkFn('discard', 'element: T', 'None', 'Remove an element from a set if it is a member (no error if absent).', 'method', 'set'),
      mkFn('pop', '', 'T', 'Remove and return an arbitrary set element.', 'method', 'set'),
      mkFn('clear', '', 'None', 'Remove all elements from this set.', 'method', 'set'),
      mkFn('copy', '', 'set[T]', 'Return a shallow copy of a set.', 'method', 'set'),
      mkFn('union', '*s: Iterable[T]', 'set[T]', 'Return the union of sets as a new set.', 'method', 'set'),
      mkFn('intersection', '*s: Iterable[T]', 'set[T]', 'Return the intersection of two or more sets as a new set.', 'method', 'set'),
      mkFn('difference', '*s: Iterable[T]', 'set[T]', 'Return the difference of two or more sets as a new set.', 'method', 'set'),
      mkFn('symmetric_difference', 's: Iterable[T]', 'set[T]', 'Return the symmetric difference of two sets as a new set.', 'method', 'set'),
      mkFn('issubset', 's: Iterable[T]', 'bool', 'Report whether another set contains this set.', 'method', 'set'),
      mkFn('issuperset', 's: Iterable[T]', 'bool', 'Report whether this set contains another set.', 'method', 'set'),
      mkFn('isdisjoint', 's: Iterable[T]', 'bool', 'Return True if two sets have a null intersection.', 'method', 'set'),
      mkFn('update', '*s: Iterable[T]', 'None', 'Update a set with the union of itself and others.', 'method', 'set'),
    ],
    tuple: [
      mkFn('count', 'value: Any', 'int', 'Return number of occurrences of value.', 'method', 'tuple'),
      mkFn('index', 'value: Any, start: int = 0, stop: int = ...', 'int', 'Return first index of value.', 'method', 'tuple'),
    ],
    int: [
      mkFn('bit_length', '', 'int', 'Number of bits necessary to represent self in binary.', 'method', 'int'),
      mkFn('bit_count', '', 'int', 'Number of ones in the binary representation of the absolute value of self.', 'method', 'int'),
      mkFn('to_bytes', 'length: int = 1, byteorder: str = "big", *, signed: bool = False', 'bytes', 'Return an array of bytes representing an integer.', 'method', 'int'),
      mkFn('from_bytes', 'bytes: bytes, byteorder: str = "big", *, signed: bool = False', 'int', 'Return the integer represented by the given array of bytes.', 'method', 'int'),
      mkFn('as_integer_ratio', '', 'tuple[int, int]', 'Return a pair of integers (self, 1) whose ratio equals self.', 'method', 'int'),
      mkFn('conjugate', '', 'int', 'Returns self, the complex conjugate of any int.', 'method', 'int'),
      mkProp('real', 'int', 'The real part of a complex number.', 'int'),
      mkProp('imag', 'int', 'The imaginary part of a complex number.', 'int'),
    ],
    float: [
      mkFn('is_integer', '', 'bool', 'Return True if the float is an integer.', 'method', 'float'),
      mkFn('as_integer_ratio', '', 'tuple[int, int]', 'Return a pair of integers whose ratio is exactly equal to the original float.', 'method', 'float'),
      mkFn('hex', '', 'str', 'Return a hexadecimal representation of a floating-point number.', 'method', 'float'),
      mkFn('fromhex', 'string: str', 'float', 'Create a floating-point number from a hexadecimal string.', 'method', 'float'),
      mkProp('real', 'float', 'The real part of a complex number.', 'float'),
      mkProp('imag', 'float', 'The imaginary part of a complex number.', 'float'),
    ],
    bool: [], // inherits int
    bytes: [
      mkFn('decode', 'encoding: str = "utf-8", errors: str = "strict"', 'str', 'Decode the bytes using the codec registered for encoding.', 'method', 'bytes'),
      mkFn('hex', 'sep: str = ..., bytes_per_sep: int = 1', 'str', 'Create a string of hexadecimal numbers from a bytes object.', 'method', 'bytes'),
      mkFn('split', 'sep: bytes | None = None, maxsplit: int = -1', 'list[bytes]', 'Return a list of the sections in the bytes.', 'method', 'bytes'),
      mkFn('join', 'iterable: Iterable[bytes]', 'bytes', 'Concatenate any number of bytes objects.', 'method', 'bytes'),
      mkFn('strip', 'bytes: bytes | None = None', 'bytes', 'Strip leading and trailing bytes.', 'method', 'bytes'),
      mkFn('replace', 'old: bytes, new: bytes, count: int = -1', 'bytes', 'Return a copy with all occurrences of old replaced by new.', 'method', 'bytes'),
      mkFn('find', 'sub: bytes, start: int = 0, end: int = ...', 'int', 'Return the lowest index where sub is found.', 'method', 'bytes'),
      mkFn('startswith', 'prefix: bytes', 'bool', 'Return True if bytes starts with prefix.', 'method', 'bytes'),
      mkFn('endswith', 'suffix: bytes', 'bool', 'Return True if bytes ends with suffix.', 'method', 'bytes'),
    ],
    range: [
      mkProp('start', 'int', 'Start value of the range.', 'range'),
      mkProp('stop', 'int', 'Stop value of the range.', 'range'),
      mkProp('step', 'int', 'Step increment of the range.', 'range'),
      mkFn('count', 'value: int', 'int', 'Return number of occurrences of value in range (0 or 1).', 'method', 'range'),
      mkFn('index', 'value: int', 'int', 'Return index of value in range.', 'method', 'range'),
    ],
    deque: [
      mkFn('append', 'x: T', 'None', 'Add x to the right side of the deque.', 'method', 'deque'),
      mkFn('appendleft', 'x: T', 'None', 'Add x to the left side of the deque.', 'method', 'deque'),
      mkFn('pop', '', 'T', 'Remove and return an element from the right side of the deque.', 'method', 'deque'),
      mkFn('popleft', '', 'T', 'Remove and return an element from the left side of the deque.', 'method', 'deque'),
      mkFn('extend', 'iterable: Iterable[T]', 'None', 'Extend the right side of the deque.', 'method', 'deque'),
      mkFn('extendleft', 'iterable: Iterable[T]', 'None', 'Extend the left side of the deque.', 'method', 'deque'),
      mkFn('rotate', 'n: int = 1', 'None', 'Rotate the deque n steps to the right (left if negative).', 'method', 'deque'),
      mkFn('clear', '', 'None', 'Remove all elements from the deque.', 'method', 'deque'),
      mkFn('count', 'x: T', 'int', 'Count the number of deque elements equal to x.', 'method', 'deque'),
      mkFn('reverse', '', 'None', 'Reverse the elements of the deque in-place.', 'method', 'deque'),
      mkProp('maxlen', 'int | None', 'Maximum size of a deque or None if unbounded.', 'deque'),
    ],
    Counter: [
      mkFn('most_common', 'n: int | None = None', 'list[tuple[K, int]]', 'List the n most common elements and their counts.', 'method', 'Counter'),
      mkFn('elements', '', 'Iterator[K]', 'Iterator over elements repeating each as many times as its count.', 'method', 'Counter'),
      mkFn('subtract', 'iterable: Iterable | Mapping', 'None', 'Subtract count, keeping zero and negative counts.', 'method', 'Counter'),
      mkFn('total', '', 'int', 'Compute the sum of the counts.', 'method', 'Counter'),
    ],
    defaultdict: [
      mkProp('default_factory', 'Callable[[], V] | None', 'Factory function called to supply missing values.', 'defaultdict'),
    ],
    ListNode: [
      mkProp('val', 'int', 'Value stored in this linked-list node.', 'ListNode'),
      mkProp('next', 'ListNode | None', 'Reference to the next node in the linked list.', 'ListNode'),
      mkProp('prev', 'ListNode | None', 'Reference to the previous node (doubly-linked list).', 'ListNode'),
    ],
    TreeNode: [
      mkProp('val', 'int', 'Value stored in this binary tree node.', 'TreeNode'),
      mkProp('left', 'TreeNode | None', 'Reference to the left child node.', 'TreeNode'),
      mkProp('right', 'TreeNode | None', 'Reference to the right child node.', 'TreeNode'),
    ],
  };
  PYTHON_TYPES.bool = [...PYTHON_TYPES.int];
  PYTHON_TYPES.Counter = [...PYTHON_TYPES.Counter, ...PYTHON_TYPES.dict];
  PYTHON_TYPES.defaultdict = [...PYTHON_TYPES.defaultdict, ...PYTHON_TYPES.dict];
  PYTHON_TYPES.frozenset = PYTHON_TYPES.set.filter((m) => !['add', 'remove', 'discard', 'pop', 'clear', 'update'].includes(m.name));


  // --------------------------------------------------------------------------
  // LUA 5.4 STANDARD LIBRARY METADATA (Builtins, Modules & Keywords)
  // --------------------------------------------------------------------------
  const LUA_KEYWORDS = [
    'and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function',
    'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return',
    'then', 'true', 'until', 'while',
  ];

  const LUA_BUILTINS = [
    { name: 'pairs', kind: 'function', signature: 'pairs(t: table) -> iterator', doc: 'Iterates over all key-value pairs in table `t`.' },
    { name: 'ipairs', kind: 'function', signature: 'ipairs(t: table) -> iterator', doc: 'Iterates over sequential 1..#t integer indices in table `t`.' },
    { name: 'next', kind: 'function', signature: 'next(t: table [, index]) -> key, value', doc: 'Returns the next key-value pair in table `t`.' },
    { name: 'print', kind: 'function', signature: 'print(...)', doc: 'Prints values to CodeArena stdout separated by tabs.' },
    { name: 'tonumber', kind: 'function', signature: 'tonumber(e [, base]) -> number | nil', doc: 'Converts string/value `e` to a number.' },
    { name: 'tostring', kind: 'function', signature: 'tostring(v) -> string', doc: 'Converts any value `v` to a string.' },
    { name: 'type', kind: 'function', signature: 'type(v) -> string', doc: 'Returns the Lua runtime type name ("nil", "number", "string", "boolean", "table", "function").' },
    { name: 'select', kind: 'function', signature: 'select(index, ...)', doc: 'Returns arguments after `index` or `"#"` for vararg count.' },
    { name: 'pcall', kind: 'function', signature: 'pcall(f, ...args) -> ok, result', doc: 'Calls function `f` in protected mode.' },
    { name: 'assert', kind: 'function', signature: 'assert(v [, message])', doc: 'Raises an error if `v` is false or nil.' },
    { name: 'error', kind: 'function', signature: 'error(message [, level])', doc: 'Terminates the current protected call with an error message.' },
    { name: 'rawget', kind: 'function', signature: 'rawget(t, k)', doc: 'Gets `t[k]` without invoking metamethods.' },
    { name: 'rawset', kind: 'function', signature: 'rawset(t, k, v)', doc: 'Sets `t[k] = v` without invoking metamethods.' },
    { name: 'rawlen', kind: 'function', signature: 'rawlen(v) -> integer', doc: 'Returns raw length of table or string without invoking `__len`.' },
    { name: 'setmetatable', kind: 'function', signature: 'setmetatable(t, metatable) -> table', doc: 'Sets the metatable for table `t`.' },
    { name: 'getmetatable', kind: 'function', signature: 'getmetatable(object)', doc: 'Returns the metatable of `object` if present.' },
    { name: 'ListNode', kind: 'function', signature: 'ListNode(val, next?, prev?) -> table', doc: 'Creates a CodeArena linked-list node table `{ val, next, prev }`.' },
    { name: 'TreeNode', kind: 'function', signature: 'TreeNode(val, left?, right?) -> table', doc: 'Creates a CodeArena binary-tree node table `{ val, left, right }`.' },
  ];

  const LUA_MODULES = {
    table: [
      { name: 'insert', kind: 'method', signature: 'table.insert(list, [pos,] value)', doc: 'Inserts element `value` at position `pos` (default `#list + 1`).' },
      { name: 'remove', kind: 'method', signature: 'table.remove(list [, pos]) -> value', doc: 'Removes and returns element at `pos` (default `#list`).' },
      { name: 'sort', kind: 'method', signature: 'table.sort(list [, comp])', doc: 'Sorts list elements in-place in 1..#list order.' },
      { name: 'concat', kind: 'method', signature: 'table.concat(list [, sep [, i [, j]]]) -> string', doc: 'Concatenates sequence elements into a single string.' },
      { name: 'move', kind: 'method', signature: 'table.move(a1, f, e, t [, a2]) -> table', doc: 'Moves elements `a1[f..e]` to `a2[t..]`.' },
      { name: 'pack', kind: 'method', signature: 'table.pack(...) -> table', doc: 'Returns a new table with all arguments stored at `1..n` and field `n`.' },
      { name: 'unpack', kind: 'method', signature: 'table.unpack(list [, i [, j]]) -> ...', doc: 'Returns elements from the given list as multiple return values.' },
    ],
    string: [
      { name: 'sub', kind: 'method', signature: 'string.sub(s, i [, j]) -> string', doc: 'Returns 1-based substring of `s` from index `i` to `j`.' },
      { name: 'len', kind: 'method', signature: 'string.len(s) -> integer', doc: 'Returns byte length of string `s`.' },
      { name: 'lower', kind: 'method', signature: 'string.lower(s) -> string', doc: 'Returns lowercase copy of `s`.' },
      { name: 'upper', kind: 'method', signature: 'string.upper(s) -> string', doc: 'Returns uppercase copy of `s`.' },
      { name: 'find', kind: 'method', signature: 'string.find(s, pattern [, init [, plain]]) -> i, j', doc: 'Looks for the first match of `pattern` in `s`.' },
      { name: 'match', kind: 'method', signature: 'string.match(s, pattern [, init])', doc: 'Extracts the first capture matching `pattern` in `s`.' },
      { name: 'gmatch', kind: 'method', signature: 'string.gmatch(s, pattern) -> iterator', doc: 'Returns an iterator over all pattern matches in `s`.' },
      { name: 'gsub', kind: 'method', signature: 'string.gsub(s, pattern, repl [, n]) -> string, count', doc: 'Replaces occurrences of `pattern` with `repl`.' },
      { name: 'byte', kind: 'method', signature: 'string.byte(s [, i [, j]]) -> ...integer', doc: 'Returns internal numeric codes of characters `s[i..j]`.' },
      { name: 'char', kind: 'method', signature: 'string.char(...) -> string', doc: 'Converts byte integers into a string.' },
      { name: 'rep', kind: 'method', signature: 'string.rep(s, n [, sep]) -> string', doc: 'Repeats string `s` `n` times.' },
      { name: 'reverse', kind: 'method', signature: 'string.reverse(s) -> string', doc: 'Returns reversed string `s`.' },
      { name: 'format', kind: 'method', signature: 'string.format(fmt, ...) -> string', doc: 'Returns a formatted string using printf-style specifiers.' },
    ],
    math: [
      { name: 'abs', kind: 'method', signature: 'math.abs(x) -> number', doc: 'Absolute value of `x`.' },
      { name: 'floor', kind: 'method', signature: 'math.floor(x) -> integer', doc: 'Largest integral value <= `x`.' },
      { name: 'ceil', kind: 'method', signature: 'math.ceil(x) -> integer', doc: 'Smallest integral value >= `x`.' },
      { name: 'max', kind: 'method', signature: 'math.max(x, ...) -> number', doc: 'Returns the maximum argument.' },
      { name: 'min', kind: 'method', signature: 'math.min(x, ...) -> number', doc: 'Returns the minimum argument.' },
      { name: 'sqrt', kind: 'method', signature: 'math.sqrt(x) -> number', doc: 'Square root of `x`.' },
      { name: 'fmod', kind: 'method', signature: 'math.fmod(x, y) -> number', doc: 'Remainder of `x / y` rounding toward zero.' },
      { name: 'log', kind: 'method', signature: 'math.log(x [, base]) -> number', doc: 'Logarithm of `x` in given `base` (default natural log).' },
      { name: 'exp', kind: 'method', signature: 'math.exp(x) -> number', doc: 'Returns `e^x`.' },
      { name: 'huge', kind: 'property', signature: 'math.huge: number', doc: 'Positive infinity (`inf`).' },
      { name: 'pi', kind: 'property', signature: 'math.pi: number', doc: 'Value of pi (3.141592653589793).' },
      { name: 'maxinteger', kind: 'property', signature: 'math.maxinteger: integer', doc: 'Maximum 64-bit integer value.' },
      { name: 'mininteger', kind: 'property', signature: 'math.mininteger: integer', doc: 'Minimum 64-bit integer value.' },
      { name: 'type', kind: 'method', signature: 'math.type(x) -> "integer" | "float" | nil', doc: 'Distinguishes Lua integers from floats.' },
    ],
    utf8: [
      { name: 'char', kind: 'method', signature: 'utf8.char(...) -> string', doc: 'Encodes Unicode code points into UTF-8.' },
      { name: 'codes', kind: 'method', signature: 'utf8.codes(s) -> iterator', doc: 'Iterates over UTF-8 code points in `s`.' },
      { name: 'codepoint', kind: 'method', signature: 'utf8.codepoint(s [, i [, j]]) -> ...integer', doc: 'Returns code points of characters in `s`.' },
      { name: 'len', kind: 'method', signature: 'utf8.len(s [, i [, j]]) -> integer | nil', doc: 'Returns number of UTF-8 characters in `s`.' },
      { name: 'offset', kind: 'method', signature: 'utf8.offset(s, n [, i]) -> integer | nil', doc: 'Returns byte position of the `n`-th UTF-8 character.' },
    ],
  };

  const PYTHON_BUILTINS = [
    mkFn('len', 'obj: Sized', 'int', 'Return the number of items in a container.', 'function'),
    mkFn('range', 'start: int, stop: int = ..., step: int = 1', 'range', 'Return an object that produces a sequence of integers from start to stop by step.', 'class'),
    mkFn('enumerate', 'iterable: Iterable[T], start: int = 0', 'Iterator[tuple[int, T]]', 'Return an enumerate object yielding (index, item) pairs.', 'class'),
    mkFn('zip', '*iterables: Iterable, strict: bool = False', 'Iterator[tuple]', 'Iterate over several iterables in parallel, producing tuples.', 'class'),
    mkFn('map', 'func: Callable, *iterables: Iterable', 'Iterator', 'Return an iterator that applies function to every item of iterable.', 'class'),
    mkFn('filter', 'function: Callable | None, iterable: Iterable[T]', 'Iterator[T]', 'Construct an iterator from elements of iterable for which function returns true.', 'class'),
    mkFn('sorted', 'iterable: Iterable[T], *, key: Callable | None = None, reverse: bool = False', 'list[T]', 'Return a new sorted list from the items in iterable.', 'function'),
    mkFn('reversed', 'sequence: Reversible[T]', 'Iterator[T]', 'Return a reverse iterator over the values of the given sequence.', 'class'),
    mkFn('sum', 'iterable: Iterable[float], start: float = 0', 'int | float', 'Sums start and the items of an iterable from left to right.', 'function'),
    mkFn('min', 'iterable: Iterable[T], *, key: Callable | None = None, default: T = ...', 'T', 'Return the smallest item in an iterable or the smallest of two or more arguments.', 'function'),
    mkFn('max', 'iterable: Iterable[T], *, key: Callable | None = None, default: T = ...', 'T', 'Return the largest item in an iterable or the largest of two or more arguments.', 'function'),
    mkFn('abs', 'x: int | float', 'int | float', 'Return the absolute value of a number.', 'function'),
    mkFn('all', 'iterable: Iterable[object]', 'bool', 'Return True if bool(x) is True for all values x in the iterable.', 'function'),
    mkFn('any', 'iterable: Iterable[object]', 'bool', 'Return True if bool(x) is True for any x in the iterable.', 'function'),
    mkFn('chr', 'i: int', 'str', 'Return a Unicode string of one character with ordinal i.', 'function'),
    mkFn('ord', 'c: str', 'int', 'Return the Unicode code point for a one-character string.', 'function'),
    mkFn('divmod', 'a: int | float, b: int | float', 'tuple[int, int]', 'Return the tuple (a // b, a % b).', 'function'),
    mkFn('pow', 'base: int | float, exp: int | float, mod: int | None = None', 'int | float', 'Equivalent to base**exp with 2 arguments or base**exp % mod with 3 arguments.', 'function'),
    mkFn('round', 'number: float, ndigits: int | None = None', 'int | float', 'Round a number to a given precision in decimal digits.', 'function'),
    mkFn('isinstance', 'obj: object, class_or_tuple: type | tuple[type, ...]', 'bool', 'Return whether an object is an instance of a class or of a subclass thereof.', 'function'),
    mkFn('issubclass', 'cls: type, class_or_tuple: type | tuple[type, ...]', 'bool', 'Return whether cls is derived from another class.', 'function'),
    mkFn('hasattr', 'obj: object, name: str', 'bool', 'Return whether the object has an attribute with the given name.', 'function'),
    mkFn('getattr', 'obj: object, name: str, default: Any = ...', 'Any', 'Get a named attribute from an object.', 'function'),
    mkFn('setattr', 'obj: object, name: str, value: Any', 'None', 'Sets the named attribute on the given object to the specified value.', 'function'),
    mkFn('id', 'obj: object', 'int', 'Return the identity (memory address) of an object.', 'function'),
    mkFn('hash', 'obj: Hashable', 'int', 'Return the hash value for the given object.', 'function'),
    mkFn('repr', 'obj: object', 'str', 'Return the canonical string representation of the object.', 'function'),
    mkFn('bin', 'number: int', 'str', 'Return the binary representation of an integer (e.g. "0b101").', 'function'),
    mkFn('hex', 'number: int', 'str', 'Return the hexadecimal representation of an integer (e.g. "0xff").', 'function'),
    mkFn('oct', 'number: int', 'str', 'Return the octal representation of an integer.', 'function'),
    mkFn('format', 'value: Any, format_spec: str = ""', 'str', 'Return value.__format__(format_spec).', 'function'),
    mkFn('iter', 'iterable: Iterable[T]', 'Iterator[T]', 'Get an iterator from an object.', 'function'),
    mkFn('next', 'iterator: Iterator[T], default: T = ...', 'T', 'Return the next item from the iterator.', 'function'),
    mkFn('print', '*values: object, sep: str = " ", end: str = "\\n"', 'None', 'Prints the values to standard output.', 'function'),
    mkFn('input', 'prompt: object = ""', 'str', 'Read a string from standard input.', 'function'),
    mkFn('callable', 'obj: object', 'bool', 'Return whether the object is callable.', 'function'),
    mkFn('dir', 'obj: object = ...', 'list[str]', 'Return an alphabetized list of names in the object or local scope.', 'function'),
    mkFn('super', 't: type = ..., obj: object = ...', 'Any', 'Return a proxy object that delegates method calls to a parent or sibling class.', 'class'),
    mkFn('int', 'x: str | float | int = 0, base: int = 10', 'int', 'Convert a number or string to an integer.', 'class'),
    mkFn('float', 'x: str | float | int = 0.0', 'float', 'Convert a string or number to a floating point number.', 'class'),
    mkFn('str', 'object: object = ""', 'str', 'Create a new string object from the given object.', 'class'),
    mkFn('bool', 'x: object = False', 'bool', 'Return True when argument x is true, False otherwise.', 'class'),
    mkFn('list', 'iterable: Iterable[T] = ()', 'list[T]', 'Built-in mutable sequence.', 'class'),
    mkFn('dict', 'mapping: Mapping[K, V] = ..., **kwargs: V', 'dict[K, V]', 'Built-in hash map / dictionary.', 'class'),
    mkFn('set', 'iterable: Iterable[T] = ()', 'set[T]', 'Build an unordered collection of unique elements.', 'class'),
    mkFn('frozenset', 'iterable: Iterable[T] = ()', 'frozenset[T]', 'Build an immutable unordered collection of unique elements.', 'class'),
    mkFn('tuple', 'iterable: Iterable[T] = ()', 'tuple[T, ...]', 'Built-in immutable sequence.', 'class'),
    mkFn('bytes', 'source: Any = ..., encoding: str = ...', 'bytes', 'Immutable array of bytes.', 'class'),
    mkFn('type', 'object: object', 'type', 'Return the type of an object.', 'class'),
    mkFn('object', '', 'object', 'The base class of the class hierarchy.', 'class'),
    mkFn('ListNode', 'val: int = 0, next: ListNode | None = None', 'ListNode', 'CodeArena singly/doubly linked-list heap node.', 'class'),
    mkFn('TreeNode', 'val: int = 0, left: TreeNode | None = None, right: TreeNode | None = None', 'TreeNode', 'CodeArena binary tree heap node.', 'class'),
    mkProp('None', 'NoneType', 'The sole value of the type NoneType.', '', 'constant'),
    mkProp('True', 'bool', 'Boolean true constant.', '', 'constant'),
    mkProp('False', 'bool', 'Boolean false constant.', '', 'constant'),
    mkProp('ValueError', 'type[Exception]', 'Raised when an operation receives an argument of the right type but inappropriate value.', '', 'class'),
    mkProp('TypeError', 'type[Exception]', 'Raised when an operation is applied to an object of inappropriate type.', '', 'class'),
    mkProp('KeyError', 'type[Exception]', 'Raised when a mapping key is not found.', '', 'class'),
    mkProp('IndexError', 'type[Exception]', 'Raised when a sequence subscript is out of range.', '', 'class'),
    mkProp('RuntimeError', 'type[Exception]', 'Raised when an error does not fall into other categories.', '', 'class'),
    mkProp('Exception', 'type[BaseException]', 'Common base class for all non-exit exceptions.', '', 'class'),
  ];

  const PYTHON_MODULES = {
    collections: [
      mkFn('deque', 'iterable: Iterable[T] = (), maxlen: int | None = None', 'deque', 'Double-ended queue with O(1) appends and pops from both ends.', 'class', 'collections'),
      mkFn('Counter', 'iterable: Iterable[K] | Mapping[K, int] = None', 'Counter', 'Dict subclass for counting hashable objects.', 'class', 'collections'),
      mkFn('defaultdict', 'default_factory: Callable[[], V] | None = None', 'defaultdict', 'Dict subclass that calls a factory function to supply missing values.', 'class', 'collections'),
      mkFn('OrderedDict', 'items: Iterable = ()', 'dict', 'Dictionary that remembers insertion order with move_to_end().', 'class', 'collections'),
      mkFn('namedtuple', 'typename: str, field_names: str | Iterable[str]', 'type', 'Returns a new subclass of tuple with named fields.', 'function', 'collections'),
    ],
    heapq: [
      mkFn('heappush', 'heap: list[T], item: T', 'None', 'Push the value item onto the heap, maintaining the min-heap invariant.', 'function', 'heapq'),
      mkFn('heappop', 'heap: list[T]', 'T', 'Pop and return the smallest item from the heap.', 'function', 'heapq'),
      mkFn('heapify', 'x: list[T]', 'None', 'Transform list x into a min-heap, in-place, in O(n) time.', 'function', 'heapq'),
      mkFn('heappushpop', 'heap: list[T], item: T', 'T', 'Push item on the heap, then pop and return the smallest item.', 'function', 'heapq'),
      mkFn('heapreplace', 'heap: list[T], item: T', 'T', 'Pop and return the smallest item, then push the new item.', 'function', 'heapq'),
      mkFn('nlargest', 'n: int, iterable: Iterable[T], key: Callable | None = None', 'list[T]', 'Return a list with the n largest elements from the dataset.', 'function', 'heapq'),
      mkFn('nsmallest', 'n: int, iterable: Iterable[T], key: Callable | None = None', 'list[T]', 'Return a list with the n smallest elements from the dataset.', 'function', 'heapq'),
    ],
    math: [
      mkFn('sqrt', 'x: float', 'float', 'Return the square root of x.', 'function', 'math'),
      mkFn('isqrt', 'n: int', 'int', 'Return the integer square root of the nonnegative integer n.', 'function', 'math'),
      mkFn('floor', 'x: float', 'int', 'Return the floor of x as an Integral.', 'function', 'math'),
      mkFn('ceil', 'x: float', 'int', 'Return the ceiling of x as an Integral.', 'function', 'math'),
      mkFn('gcd', '*integers: int', 'int', 'Return the greatest common divisor of the specified integer arguments.', 'function', 'math'),
      mkFn('lcm', '*integers: int', 'int', 'Return the least common multiple of the specified integer arguments.', 'function', 'math'),
      mkFn('comb', 'n: int, k: int', 'int', 'Number of ways to choose k items from n items without repetition and without order.', 'function', 'math'),
      mkFn('perm', 'n: int, k: int | None = None', 'int', 'Number of ways to choose k items from n items without repetition and with order.', 'function', 'math'),
      mkFn('factorial', 'x: int', 'int', 'Find x!.', 'function', 'math'),
      mkFn('log', 'x: float, base: float = e', 'float', 'Return the logarithm of x to the given base.', 'function', 'math'),
      mkFn('log2', 'x: float', 'float', 'Return the base-2 logarithm of x.', 'function', 'math'),
      mkFn('log10', 'x: float', 'float', 'Return the base-10 logarithm of x.', 'function', 'math'),
      mkFn('fabs', 'x: float', 'float', 'Return the absolute value of the float x.', 'function', 'math'),
      mkFn('prod', 'iterable: Iterable[float], *, start: float = 1', 'int | float', 'Calculate the product of all the elements in the input iterable.', 'function', 'math'),
      mkProp('inf', 'float', 'Floating-point positive infinity.', 'math', 'constant'),
      mkProp('nan', 'float', 'Floating-point "not a number" value.', 'math', 'constant'),
      mkProp('pi', 'float', 'The mathematical constant π = 3.141592....', 'math', 'constant'),
      mkProp('e', 'float', 'The mathematical constant e = 2.718281....', 'math', 'constant'),
    ],
    bisect: [
      mkFn('bisect_left', 'a: Sequence[T], x: T, lo: int = 0, hi: int = len(a)', 'int', 'Locate the insertion point for x in sorted list a to maintain sorted order (leftmost).', 'function', 'bisect'),
      mkFn('bisect_right', 'a: Sequence[T], x: T, lo: int = 0, hi: int = len(a)', 'int', 'Similar to bisect_left(), but returns an insertion point after existing entries of x.', 'function', 'bisect'),
      mkFn('insort_left', 'a: list[T], x: T, lo: int = 0, hi: int = len(a)', 'None', 'Insert x in a in sorted order.', 'function', 'bisect'),
      mkFn('insort_right', 'a: list[T], x: T, lo: int = 0, hi: int = len(a)', 'None', 'Insert x in a in sorted order after existing entries.', 'function', 'bisect'),
    ],
    itertools: [
      mkFn('accumulate', 'iterable: Iterable[T], func: Callable = operator.add', 'Iterator[T]', 'Make an iterator that returns accumulated sums or binary function results.', 'function', 'itertools'),
      mkFn('combinations', 'iterable: Iterable[T], r: int', 'Iterator[tuple[T, ...]]', 'Return r-length subsequences of elements from the input iterable.', 'function', 'itertools'),
      mkFn('permutations', 'iterable: Iterable[T], r: int | None = None', 'Iterator[tuple[T, ...]]', 'Return successive r-length permutations of elements.', 'function', 'itertools'),
      mkFn('product', '*iterables: Iterable, repeat: int = 1', 'Iterator[tuple]', 'Cartesian product of input iterables.', 'function', 'itertools'),
      mkFn('chain', '*iterables: Iterable[T]', 'Iterator[T]', 'Make an iterator that returns elements from the first iterable until exhausted, then proceeds.', 'function', 'itertools'),
      mkFn('groupby', 'iterable: Iterable[T], key: Callable | None = None', 'Iterator[tuple[Any, Iterator[T]]]', 'Make an iterator that returns consecutive keys and groups from the iterable.', 'function', 'itertools'),
      mkFn('pairwise', 'iterable: Iterable[T]', 'Iterator[tuple[T, T]]', 'Return successive overlapping pairs taken from the input iterable.', 'function', 'itertools'),
    ],
    functools: [
      mkFn('lru_cache', 'maxsize: int | None = 128, typed: bool = False', 'Callable', 'Decorator to wrap a function with a memoizing callable.', 'function', 'functools'),
      mkFn('cache', 'user_function: Callable', 'Callable', 'Simple lightweight unbounded function cache (memoization).', 'function', 'functools'),
      mkFn('reduce', 'function: Callable[[T, T], T], iterable: Iterable[T], initial: T = ...', 'T', 'Apply a function of two arguments cumulatively to the items of an iterable.', 'function', 'functools'),
      mkFn('cmp_to_key', 'mycmp: Callable[[T, T], int]', 'Callable[[T], Any]', 'Convert a comparison function to a key function for sort/sorted.', 'function', 'functools'),
      mkFn('partial', 'func: Callable, *args: Any, **kwargs: Any', 'Callable', 'Return a new partial object with pre-bound arguments.', 'function', 'functools'),
    ],
    re: [
      mkFn('search', 'pattern: str, string: str, flags: int = 0', 'Match | None', 'Scan through string looking for the first location where pattern matches.', 'function', 're'),
      mkFn('match', 'pattern: str, string: str, flags: int = 0', 'Match | None', 'Try to apply the pattern at the start of the string.', 'function', 're'),
      mkFn('findall', 'pattern: str, string: str, flags: int = 0', 'list[str]', 'Return a list of all non-overlapping matches in the string.', 'function', 're'),
      mkFn('sub', 'pattern: str, repl: str, string: str, count: int = 0', 'str', 'Return the string obtained by replacing leftmost non-overlapping occurrences.', 'function', 're'),
      mkFn('split', 'pattern: str, string: str, maxsplit: int = 0', 'list[str]', 'Split the source string by the occurrences of the pattern.', 'function', 're'),
      mkFn('compile', 'pattern: str, flags: int = 0', 'Pattern', 'Compile a regular expression pattern into a Pattern object.', 'function', 're'),
    ],
    sys: [
      mkFn('setrecursionlimit', 'limit: int', 'None', 'Set the maximum depth of the Python interpreter stack.', 'function', 'sys'),
      mkProp('maxsize', 'int', 'Largest positive integer supported by the platform Py_ssize_t.', 'sys', 'constant'),
      mkProp('stdin', 'TextIO', 'Standard input stream.', 'sys', 'variable'),
      mkProp('stdout', 'TextIO', 'Standard output stream.', 'sys', 'variable'),
    ],
    json: [
      mkFn('dumps', 'obj: Any, *, indent: int | None = None, sort_keys: bool = False', 'str', 'Serialize obj to a JSON formatted str.', 'function', 'json'),
      mkFn('loads', 's: str | bytes', 'Any', 'Deserialize s (a JSON document) to a Python object.', 'function', 'json'),
    ],
    typing: [
      mkProp('List', 'type', 'Generic version of list.', 'typing', 'type'),
      mkProp('Dict', 'type', 'Generic version of dict.', 'typing', 'type'),
      mkProp('Set', 'type', 'Generic version of set.', 'typing', 'type'),
      mkProp('Tuple', 'type', 'Tuple type annotation.', 'typing', 'type'),
      mkProp('Optional', 'type', 'Optional[X] is equivalent to X | None.', 'typing', 'type'),
      mkProp('Union', 'type', 'Union type; Union[X, Y] means either X or Y.', 'typing', 'type'),
      mkProp('Any', 'type', 'Special type indicating an unconstrained type.', 'typing', 'type'),
      mkProp('Callable', 'type', 'Callable type; Callable[[int], str].', 'typing', 'type'),
      mkProp('Iterable', 'type', 'Generic version of collections.abc.Iterable.', 'typing', 'type'),
    ],
  };

  const PYTHON_KEYWORDS = [
    'def', 'class', 'return', 'yield', 'if', 'elif', 'else', 'for', 'while', 'break', 'continue',
    'pass', 'in', 'not', 'and', 'or', 'is', 'lambda', 'import', 'from', 'as', 'with', 'try',
    'except', 'finally', 'raise', 'assert', 'global', 'nonlocal', 'del', 'async', 'await', 'match', 'case',
  ];

  // --------------------------------------------------------------------------
  // 3. C++20 STL TYPES, ALGORITHMS & GLOBALS CATALOG
  // --------------------------------------------------------------------------
  const CPP_TYPES = {
    'std::vector': [
      mkFn('push_back', 'const T& value', 'void', 'Appends the given element value to the end of the container.', 'method', 'std::vector'),
      mkFn('emplace_back', 'Args&&... args', 'T&', 'Appends a new element constructed in-place at the end of the vector.', 'method', 'std::vector'),
      mkFn('pop_back', '', 'void', 'Removes the last element of the container.', 'method', 'std::vector'),
      mkFn('size', '', 'size_t', 'Returns the number of elements in the container.', 'method', 'std::vector'),
      mkFn('empty', '', 'bool', 'Checks if the container has no elements (begin() == end()).', 'method', 'std::vector'),
      mkFn('capacity', '', 'size_t', 'Returns the number of elements that can be held in currently allocated storage.', 'method', 'std::vector'),
      mkFn('reserve', 'size_t new_cap', 'void', 'Increase the capacity of the vector to at least new_cap.', 'method', 'std::vector'),
      mkFn('resize', 'size_t count, const T& value = T()', 'void', 'Resizes the container to contain count elements.', 'method', 'std::vector'),
      mkFn('shrink_to_fit', '', 'void', 'Requests the removal of unused capacity.', 'method', 'std::vector'),
      mkFn('clear', '', 'void', 'Erases all elements from the container.', 'method', 'std::vector'),
      mkFn('front', '', 'T&', 'Returns a reference to the first element in the container.', 'method', 'std::vector'),
      mkFn('back', '', 'T&', 'Returns a reference to the last element in the container.', 'method', 'std::vector'),
      mkFn('at', 'size_t pos', 'T&', 'Returns a reference to the element at specified location pos, with bounds checking.', 'method', 'std::vector'),
      mkFn('data', '', 'T*', 'Returns pointer to the underlying array serving as element storage.', 'method', 'std::vector'),
      mkFn('begin', '', 'iterator', 'Returns an iterator to the first element of the vector.', 'method', 'std::vector'),
      mkFn('end', '', 'iterator', 'Returns an iterator to the element following the last element.', 'method', 'std::vector'),
      mkFn('rbegin', '', 'reverse_iterator', 'Returns a reverse iterator to the first element of the reversed vector.', 'method', 'std::vector'),
      mkFn('rend', '', 'reverse_iterator', 'Returns a reverse iterator to the end of the reversed vector.', 'method', 'std::vector'),
      mkFn('insert', 'const_iterator pos, const T& value', 'iterator', 'Inserts elements at the specified location in the container.', 'method', 'std::vector'),
      mkFn('erase', 'const_iterator pos', 'iterator', 'Erases the specified elements from the container.', 'method', 'std::vector'),
      mkFn('assign', 'size_t count, const T& value', 'void', 'Replaces the contents with count copies of value.', 'method', 'std::vector'),
      mkFn('swap', 'std::vector<T>& other', 'void', 'Exchanges the contents of the container with those of other.', 'method', 'std::vector'),
    ],
    'std::string': [
      mkFn('size', '', 'size_t', 'Returns the number of CharT elements in the string.', 'method', 'std::string'),
      mkFn('length', '', 'size_t', 'Returns the number of CharT elements in the string (alias of size()).', 'method', 'std::string'),
      mkFn('empty', '', 'bool', 'Checks if the string has no characters.', 'method', 'std::string'),
      mkFn('clear', '', 'void', 'Removes all characters from the string.', 'method', 'std::string'),
      mkFn('push_back', 'char ch', 'void', 'Appends the given character ch to the end of the string.', 'method', 'std::string'),
      mkFn('pop_back', '', 'void', 'Removes the last character from the string.', 'method', 'std::string'),
      mkFn('append', 'const std::string& str', 'std::string&', 'Appends additional characters to the string.', 'method', 'std::string'),
      mkFn('substr', 'size_t pos = 0, size_t count = npos', 'std::string', 'Returns a substring [pos, pos+count).', 'method', 'std::string'),
      mkFn('find', 'const std::string& str, size_t pos = 0', 'size_t', 'Finds the first substring equal to str, or std::string::npos if not found.', 'method', 'std::string'),
      mkFn('rfind', 'const std::string& str, size_t pos = npos', 'size_t', 'Finds the last substring equal to str.', 'method', 'std::string'),
      mkFn('find_first_of', 'const std::string& chars, size_t pos = 0', 'size_t', 'Finds the first character equal to one of the characters in chars.', 'method', 'std::string'),
      mkFn('find_last_of', 'const std::string& chars, size_t pos = npos', 'size_t', 'Finds the last character equal to one of the characters in chars.', 'method', 'std::string'),
      mkFn('replace', 'size_t pos, size_t count, const std::string& str', 'std::string&', 'Replaces the part of the string indicated by [pos, pos+count) with str.', 'method', 'std::string'),
      mkFn('erase', 'size_t index = 0, size_t count = npos', 'std::string&', 'Removes specified characters from the string.', 'method', 'std::string'),
      mkFn('insert', 'size_t index, const std::string& str', 'std::string&', 'Inserts characters into the string at index.', 'method', 'std::string'),
      mkFn('c_str', '', 'const char*', 'Returns a pointer to a null-terminated character array.', 'method', 'std::string'),
      mkFn('data', '', 'char*', 'Returns a pointer to the underlying character storage.', 'method', 'std::string'),
      mkFn('front', '', 'char&', 'Returns reference to the first character.', 'method', 'std::string'),
      mkFn('back', '', 'char&', 'Returns reference to the last character.', 'method', 'std::string'),
      mkFn('at', 'size_t pos', 'char&', 'Access specified character with bounds checking.', 'method', 'std::string'),
      mkFn('compare', 'const std::string& str', 'int', 'Compares two character sequences lexicographically.', 'method', 'std::string'),
      mkFn('starts_with', 'std::string_view sv', 'bool', 'Checks if the string begins with the given prefix (C++20).', 'method', 'std::string'),
      mkFn('ends_with', 'std::string_view sv', 'bool', 'Checks if the string ends with the given suffix (C++20).', 'method', 'std::string'),
      mkFn('contains', 'std::string_view sv', 'bool', 'Checks if the string contains the given substring (C++23).', 'method', 'std::string'),
      mkFn('begin', '', 'iterator', 'Returns an iterator to the beginning.', 'method', 'std::string'),
      mkFn('end', '', 'iterator', 'Returns an iterator to the end.', 'method', 'std::string'),
      mkFn('reserve', 'size_t new_cap', 'void', 'Informs the string of a planned change in size.', 'method', 'std::string'),
      mkFn('resize', 'size_t count, char ch = 0', 'void', 'Resizes the string to contain count characters.', 'method', 'std::string'),
      mkProp('npos', 'static constexpr size_t', 'Special value indicating "until the end of the string" or "not found".', 'std::string', 'constant'),
    ],
    'std::unordered_map': [
      mkFn('insert', 'const std::pair<const K, V>& value', 'std::pair<iterator, bool>', 'Inserts element(s) into the container if the key does not already exist.', 'method', 'std::unordered_map'),
      mkFn('emplace', 'Args&&... args', 'std::pair<iterator, bool>', 'Inserts a new element constructed in-place if key does not exist.', 'method', 'std::unordered_map'),
      mkFn('try_emplace', 'const K& k, Args&&... args', 'std::pair<iterator, bool>', 'Inserts in-place if the key does not exist, does nothing if key exists.', 'method', 'std::unordered_map'),
      mkFn('erase', 'const K& key', 'size_t', 'Removes specified elements from the container.', 'method', 'std::unordered_map'),
      mkFn('find', 'const K& key', 'iterator', 'Finds an element with key equivalent to key (returns end() if not found).', 'method', 'std::unordered_map'),
      mkFn('count', 'const K& key', 'size_t', 'Returns the number of elements matching specific key (0 or 1).', 'method', 'std::unordered_map'),
      mkFn('contains', 'const K& key', 'bool', 'Checks if there is an element with key equivalent to key (C++20).', 'method', 'std::unordered_map'),
      mkFn('at', 'const K& key', 'V&', 'Access specified element with bounds checking (throws std::out_of_range).', 'method', 'std::unordered_map'),
      mkFn('size', '', 'size_t', 'Returns the number of key-value pairs.', 'method', 'std::unordered_map'),
      mkFn('empty', '', 'bool', 'Checks whether the container is empty.', 'method', 'std::unordered_map'),
      mkFn('clear', '', 'void', 'Clears the contents.', 'method', 'std::unordered_map'),
      mkFn('begin', '', 'iterator', 'Returns an iterator to the beginning.', 'method', 'std::unordered_map'),
      mkFn('end', '', 'iterator', 'Returns an iterator to the end.', 'method', 'std::unordered_map'),
      mkFn('reserve', 'size_t count', 'void', 'Reserves space for at least the specified number of elements.', 'method', 'std::unordered_map'),
    ],
    'std::map': [
      mkFn('lower_bound', 'const K& key', 'iterator', 'Returns an iterator to the first element not less than the given key.', 'method', 'std::map'),
      mkFn('upper_bound', 'const K& key', 'iterator', 'Returns an iterator to the first element greater than the given key.', 'method', 'std::map'),
    ],
    'std::unordered_set': [
      mkFn('insert', 'const T& value', 'std::pair<iterator, bool>', 'Inserts element into the set.', 'method', 'std::unordered_set'),
      mkFn('emplace', 'Args&&... args', 'std::pair<iterator, bool>', 'Constructs element in-place.', 'method', 'std::unordered_set'),
      mkFn('erase', 'const T& key', 'size_t', 'Removes element matching key.', 'method', 'std::unordered_set'),
      mkFn('find', 'const T& key', 'iterator', 'Finds element with specific key (or end()).', 'method', 'std::unordered_set'),
      mkFn('count', 'const T& key', 'size_t', 'Returns number of elements matching key (0 or 1).', 'method', 'std::unordered_set'),
      mkFn('contains', 'const T& key', 'bool', 'Checks if the container contains an element with key (C++20).', 'method', 'std::unordered_set'),
      mkFn('size', '', 'size_t', 'Returns the number of elements.', 'method', 'std::unordered_set'),
      mkFn('empty', '', 'bool', 'Checks whether the container is empty.', 'method', 'std::unordered_set'),
      mkFn('clear', '', 'void', 'Clears the contents.', 'method', 'std::unordered_set'),
      mkFn('begin', '', 'iterator', 'Returns an iterator to the beginning.', 'method', 'std::unordered_set'),
      mkFn('end', '', 'iterator', 'Returns an iterator to the end.', 'method', 'std::unordered_set'),
    ],
    'std::set': [
      mkFn('lower_bound', 'const T& key', 'iterator', 'Returns an iterator to the first element not less than key.', 'method', 'std::set'),
      mkFn('upper_bound', 'const T& key', 'iterator', 'Returns an iterator to the first element greater than key.', 'method', 'std::set'),
    ],
    'std::deque': [
      mkFn('push_back', 'const T& value', 'void', 'Adds an element to the end.', 'method', 'std::deque'),
      mkFn('push_front', 'const T& value', 'void', 'Inserts an element to the beginning.', 'method', 'std::deque'),
      mkFn('pop_back', '', 'void', 'Removes the last element.', 'method', 'std::deque'),
      mkFn('pop_front', '', 'void', 'Removes the first element.', 'method', 'std::deque'),
      mkFn('front', '', 'T&', 'Access the first element.', 'method', 'std::deque'),
      mkFn('back', '', 'T&', 'Access the last element.', 'method', 'std::deque'),
      mkFn('size', '', 'size_t', 'Returns the number of elements.', 'method', 'std::deque'),
      mkFn('empty', '', 'bool', 'Checks whether the container is empty.', 'method', 'std::deque'),
      mkFn('clear', '', 'void', 'Clears the contents.', 'method', 'std::deque'),
      mkFn('begin', '', 'iterator', 'Returns an iterator to the beginning.', 'method', 'std::deque'),
      mkFn('end', '', 'iterator', 'Returns an iterator to the end.', 'method', 'std::deque'),
    ],
    'std::stack': [
      mkFn('push', 'const T& value', 'void', 'Inserts element at the top.', 'method', 'std::stack'),
      mkFn('emplace', 'Args&&... args', 'void', 'Constructs element in-place at the top.', 'method', 'std::stack'),
      mkFn('pop', '', 'void', 'Removes the top element.', 'method', 'std::stack'),
      mkFn('top', '', 'T&', 'Accesses the top element.', 'method', 'std::stack'),
      mkFn('size', '', 'size_t', 'Returns the number of elements.', 'method', 'std::stack'),
      mkFn('empty', '', 'bool', 'Checks whether the underlying container is empty.', 'method', 'std::stack'),
    ],
    'std::queue': [
      mkFn('push', 'const T& value', 'void', 'Inserts element at the end.', 'method', 'std::queue'),
      mkFn('emplace', 'Args&&... args', 'void', 'Constructs element in-place at the end.', 'method', 'std::queue'),
      mkFn('pop', '', 'void', 'Removes the first element.', 'method', 'std::queue'),
      mkFn('front', '', 'T&', 'Access the first element.', 'method', 'std::queue'),
      mkFn('back', '', 'T&', 'Access the last element.', 'method', 'std::queue'),
      mkFn('size', '', 'size_t', 'Returns the number of elements.', 'method', 'std::queue'),
      mkFn('empty', '', 'bool', 'Checks whether the underlying container is empty.', 'method', 'std::queue'),
    ],
    'std::priority_queue': [
      mkFn('push', 'const T& value', 'void', 'Inserts element and sorts the underlying container.', 'method', 'std::priority_queue'),
      mkFn('emplace', 'Args&&... args', 'void', 'Constructs element in-place and sorts the underlying container.', 'method', 'std::priority_queue'),
      mkFn('pop', '', 'void', 'Removes the top element.', 'method', 'std::priority_queue'),
      mkFn('top', '', 'const T&', 'Accesses the top element.', 'method', 'std::priority_queue'),
      mkFn('size', '', 'size_t', 'Returns the number of elements.', 'method', 'std::priority_queue'),
      mkFn('empty', '', 'bool', 'Checks whether the underlying container is empty.', 'method', 'std::priority_queue'),
    ],
    'std::pair': [
      mkProp('first', 'T1', 'First element of the pair.', 'std::pair'),
      mkProp('second', 'T2', 'Second element of the pair.', 'std::pair'),
    ],
    'std::optional': [
      mkFn('has_value', '', 'bool', 'Checks whether the object contains a value.', 'method', 'std::optional'),
      mkFn('value', '', 'T&', 'Returns the contained value (throws std::bad_optional_access if empty).', 'method', 'std::optional'),
      mkFn('value_or', 'U&& default_value', 'T', 'Returns the contained value if available, another value otherwise.', 'method', 'std::optional'),
      mkFn('reset', '', 'void', 'Destroys any contained value.', 'method', 'std::optional'),
      mkFn('emplace', 'Args&&... args', 'T&', 'Constructs the contained value in-place.', 'method', 'std::optional'),
    ],
    'std::unique_ptr': [
      mkFn('get', '', 'T*', 'Returns a pointer to the managed object.', 'method', 'std::unique_ptr'),
      mkFn('reset', 'T* ptr = nullptr', 'void', 'Replaces the managed object.', 'method', 'std::unique_ptr'),
      mkFn('release', '', 'T*', 'Returns a pointer to the managed object and releases ownership.', 'method', 'std::unique_ptr'),
      mkFn('swap', 'std::unique_ptr<T>& other', 'void', 'Swaps the managed objects.', 'method', 'std::unique_ptr'),
    ],
    'std::shared_ptr': [
      mkFn('get', '', 'T*', 'Returns the stored pointer.', 'method', 'std::shared_ptr'),
      mkFn('reset', 'T* ptr = nullptr', 'void', 'Replaces the managed object.', 'method', 'std::shared_ptr'),
      mkFn('use_count', '', 'long', 'Returns the number of shared_ptr objects referring to the same managed object.', 'method', 'std::shared_ptr'),
      mkFn('swap', 'std::shared_ptr<T>& other', 'void', 'Swaps the managed objects.', 'method', 'std::shared_ptr'),
    ],
    ListNode: [
      mkProp('val', 'int', 'Integer value stored in this linked-list node.', 'ListNode'),
      mkProp('next', 'ListNode*', 'Pointer to the next node (or nullptr).', 'ListNode'),
      mkProp('prev', 'ListNode*', 'Pointer to the previous node (doubly-linked list).', 'ListNode'),
    ],
    TreeNode: [
      mkProp('val', 'int', 'Integer value stored in this binary tree node.', 'TreeNode'),
      mkProp('left', 'TreeNode*', 'Pointer to left child node (or nullptr).', 'TreeNode'),
      mkProp('right', 'TreeNode*', 'Pointer to right child node (or nullptr).', 'TreeNode'),
    ],
  };
  CPP_TYPES['std::map'] = [...CPP_TYPES['std::map'], ...CPP_TYPES['std::unordered_map']];
  CPP_TYPES['std::set'] = [...CPP_TYPES['std::set'], ...CPP_TYPES['std::unordered_set']];
  CPP_TYPES['std::string_view'] = CPP_TYPES['std::string'].filter((m) => !['push_back', 'pop_back', 'append', 'replace', 'erase', 'insert', 'clear', 'reserve', 'resize', 'c_str'].includes(m.name));
  CPP_TYPES['std::array'] = CPP_TYPES['std::vector'].filter((m) => !['push_back', 'emplace_back', 'pop_back', 'reserve', 'resize', 'shrink_to_fit', 'clear', 'insert', 'erase', 'assign', 'capacity'].includes(m.name));
  CPP_TYPES['std::list'] = CPP_TYPES['std::deque'];
  CPP_TYPES.vector = CPP_TYPES['std::vector'];
  CPP_TYPES.string = CPP_TYPES['std::string'];
  CPP_TYPES.string_view = CPP_TYPES['std::string_view'];
  CPP_TYPES.unordered_map = CPP_TYPES['std::unordered_map'];
  CPP_TYPES.map = CPP_TYPES['std::map'];
  CPP_TYPES.unordered_set = CPP_TYPES['std::unordered_set'];
  CPP_TYPES.set = CPP_TYPES['std::set'];
  CPP_TYPES.deque = CPP_TYPES['std::deque'];
  CPP_TYPES.stack = CPP_TYPES['std::stack'];
  CPP_TYPES.queue = CPP_TYPES['std::queue'];
  CPP_TYPES.priority_queue = CPP_TYPES['std::priority_queue'];
  CPP_TYPES.pair = CPP_TYPES['std::pair'];
  CPP_TYPES.optional = CPP_TYPES['std::optional'];
  CPP_TYPES.unique_ptr = CPP_TYPES['std::unique_ptr'];
  CPP_TYPES.shared_ptr = CPP_TYPES['std::shared_ptr'];

  const CPP_STD_NAMESPACE = [
    mkProp('vector', 'template<class T> class std::vector', 'Dynamic contiguous array container (<vector>).', 'std', 'class'),
    mkProp('string', 'class std::string', 'Mutable character sequence (<string>).', 'std', 'class'),
    mkProp('string_view', 'class std::string_view', 'Non-owning view over a character sequence (<string_view>).', 'std', 'class'),
    mkProp('unordered_map', 'template<class K, class V> class std::unordered_map', 'Hash-table associative container (<unordered_map>).', 'std', 'class'),
    mkProp('map', 'template<class K, class V> class std::map', 'Ordered red-black tree associative container (<map>).', 'std', 'class'),
    mkProp('unordered_set', 'template<class T> class std::unordered_set', 'Hash-table set of unique keys (<unordered_set>).', 'std', 'class'),
    mkProp('set', 'template<class T> class std::set', 'Ordered set of unique keys (<set>).', 'std', 'class'),
    mkProp('deque', 'template<class T> class std::deque', 'Double-ended queue (<deque>).', 'std', 'class'),
    mkProp('list', 'template<class T> class std::list', 'Doubly-linked list (<list>).', 'std', 'class'),
    mkProp('stack', 'template<class T> class std::stack', 'LIFO container adaptor (<stack>).', 'std', 'class'),
    mkProp('queue', 'template<class T> class std::queue', 'FIFO container adaptor (<queue>).', 'std', 'class'),
    mkProp('priority_queue', 'template<class T> class std::priority_queue', 'Max-heap container adaptor (<queue>).', 'std', 'class'),
    mkProp('pair', 'template<class T1, class T2> struct std::pair', 'Holds two heterogeneous objects: .first and .second (<utility>).', 'std', 'struct'),
    mkProp('tuple', 'template<class... Types> class std::tuple', 'Fixed-size collection of heterogeneous values (<tuple>).', 'std', 'class'),
    mkProp('array', 'template<class T, size_t N> struct std::array', 'Fixed-size contiguous array (<array>).', 'std', 'struct'),
    mkProp('optional', 'template<class T> class std::optional', 'Manages an optional contained value (<optional>).', 'std', 'class'),
    mkProp('unique_ptr', 'template<class T> class std::unique_ptr', 'Smart pointer with exclusive ownership (<memory>).', 'std', 'class'),
    mkProp('shared_ptr', 'template<class T> class std::shared_ptr', 'Smart pointer with shared reference-counted ownership (<memory>).', 'std', 'class'),
    mkFn('sort', 'RandomIt first, RandomIt last, Compare comp = ...', 'void', 'Sorts the elements in the range [first, last) in non-descending order (<algorithm>).', 'function', 'std'),
    mkFn('stable_sort', 'RandomIt first, RandomIt last, Compare comp = ...', 'void', 'Sorts elements while preserving relative order of equivalent elements (<algorithm>).', 'function', 'std'),
    mkFn('reverse', 'BidirIt first, BidirIt last', 'void', 'Reverses the order of the elements in the range [first, last) (<algorithm>).', 'function', 'std'),
    mkFn('lower_bound', 'ForwardIt first, ForwardIt last, const T& value', 'ForwardIt', 'Returns iterator to the first element not less than value (<algorithm>).', 'function', 'std'),
    mkFn('upper_bound', 'ForwardIt first, ForwardIt last, const T& value', 'ForwardIt', 'Returns iterator to the first element greater than value (<algorithm>).', 'function', 'std'),
    mkFn('binary_search', 'ForwardIt first, ForwardIt last, const T& value', 'bool', 'Checks if an element equivalent to value appears within sorted [first, last).', 'function', 'std'),
    mkFn('find', 'InputIt first, InputIt last, const T& value', 'InputIt', 'Returns an iterator to the first element equal to value (<algorithm>).', 'function', 'std'),
    mkFn('count', 'InputIt first, InputIt last, const T& value', 'ptrdiff_t', 'Returns the number of elements equal to value (<algorithm>).', 'function', 'std'),
    mkFn('min', 'const T& a, const T& b', 'const T&', 'Returns the smaller of the given values (<algorithm>).', 'function', 'std'),
    mkFn('max', 'const T& a, const T& b', 'const T&', 'Returns the greater of the given values (<algorithm>).', 'function', 'std'),
    mkFn('min_element', 'ForwardIt first, ForwardIt last', 'ForwardIt', 'Finds the smallest element in the range [first, last).', 'function', 'std'),
    mkFn('max_element', 'ForwardIt first, ForwardIt last', 'ForwardIt', 'Finds the greatest element in the range [first, last).', 'function', 'std'),
    mkFn('swap', 'T& a, T& b', 'void', 'Exchanges the given values (<utility>).', 'function', 'std'),
    mkFn('fill', 'ForwardIt first, ForwardIt last, const T& value', 'void', 'Assigns the given value to the elements in [first, last).', 'function', 'std'),
    mkFn('accumulate', 'InputIt first, InputIt last, T init', 'T', 'Computes the sum of the given value init and the elements in [first, last) (<numeric>).', 'function', 'std'),
    mkFn('iota', 'ForwardIt first, ForwardIt last, T value', 'void', 'Fills the range with sequentially increasing values (<numeric>).', 'function', 'std'),
    mkFn('gcd', 'int a, int b', 'int', 'Computes the greatest common divisor of two integers (<numeric>).', 'function', 'std'),
    mkFn('next_permutation', 'BidirIt first, BidirIt last', 'bool', 'Transforms range into the next lexicographical permutation (<algorithm>).', 'function', 'std'),
    mkFn('make_pair', 'T1&& t, T2&& u', 'std::pair<T1, T2>', 'Creates a std::pair object, deducing the target types (<utility>).', 'function', 'std'),
    mkFn('make_unique', 'Args&&... args', 'std::unique_ptr<T>', 'Constructs an object of type T and wraps it in a std::unique_ptr (<memory>).', 'function', 'std'),
    mkFn('make_shared', 'Args&&... args', 'std::shared_ptr<T>', 'Constructs an object of type T and wraps it in a std::shared_ptr (<memory>).', 'function', 'std'),
    mkFn('move', 'T&& t', 'T&&', 'Produces an xvalue expression to enable move semantics (<utility>).', 'function', 'std'),
    mkFn('to_string', 'int value', 'std::string', 'Converts a numeric value to std::string (<string>).', 'function', 'std'),
    mkFn('stoi', 'const std::string& str, size_t* pos = nullptr, int base = 10', 'int', 'Interprets a signed integer value in string str (<string>).', 'function', 'std'),
    mkFn('stoll', 'const std::string& str, size_t* pos = nullptr, int base = 10', 'long long', 'Interprets a signed long long integer in string str.', 'function', 'std'),
    mkFn('stod', 'const std::string& str, size_t* pos = nullptr', 'double', 'Interprets a floating-point value in string str.', 'function', 'std'),
    mkFn('abs', 'int n', 'int', 'Computes the absolute value of an integer or floating-point number (<cmath>).', 'function', 'std'),
    mkFn('sqrt', 'double arg', 'double', 'Computes square root (<cmath>).', 'function', 'std'),
    mkFn('pow', 'double base, double exp', 'double', 'Raises base to the power exp (<cmath>).', 'function', 'std'),
    mkFn('getline', 'std::istream& input, std::string& str', 'std::istream&', 'Extracts characters from input into str until newline (<string>).', 'function', 'std'),
    mkProp('cout', 'std::ostream', 'Standard output character stream (<iostream>).', 'std', 'variable'),
    mkProp('cin', 'std::istream', 'Standard input character stream (<iostream>).', 'std', 'variable'),
    mkProp('cerr', 'std::ostream', 'Standard error character stream (<iostream>).', 'std', 'variable'),
    mkProp('endl', 'std::ostream& (*)(std::ostream&)', 'Inserts newline and flushes stream (<iostream>).', 'std', 'constant'),
  ];

  const CPP_HEADERS = [
    'iostream', 'vector', 'string', 'string_view', 'unordered_map', 'map', 'unordered_set', 'set',
    'deque', 'list', 'stack', 'queue', 'algorithm', 'numeric', 'cmath', 'climits', 'limits',
    'utility', 'tuple', 'array', 'bitset', 'memory', 'optional', 'functional', 'cstring', 'cctype', 'sstream',
  ];

  const CPP_KEYWORDS = [
    'auto', 'bool', 'break', 'case', 'catch', 'char', 'class', 'const', 'constexpr', 'continue',
    'default', 'delete', 'do', 'double', 'else', 'enum', 'explicit', 'false', 'float', 'for',
    'if', 'inline', 'int', 'long', 'namespace', 'new', 'noexcept', 'nullptr', 'operator', 'override',
    'private', 'protected', 'public', 'return', 'short', 'signed', 'size_t', 'sizeof', 'static',
    'struct', 'switch', 'template', 'this', 'throw', 'true', 'try', 'typedef', 'typename',
    'unsigned', 'using', 'virtual', 'void', 'while', 'INT_MAX', 'INT_MIN', 'LLONG_MAX', 'LLONG_MIN',
  ];

  // --------------------------------------------------------------------------
  // 4. JAVASCRIPT / TYPESCRIPT CURATED ES2022 SIGNATURES (FOR HOVER/SIGNATURES/CHAINING)
  // --------------------------------------------------------------------------
  const JS_CURATED_MEMBERS = {
    Array: {
      includes: mkFn('includes', 'searchElement: T, fromIndex?: number', 'boolean', 'Determines whether an array includes a certain element, returning true or false.', 'method', 'Array'),
      push: mkFn('push', '...items: T[]', 'number', 'Appends new elements to the end of an array and returns the new length.', 'method', 'Array'),
      pop: mkFn('pop', '', 'T | undefined', 'Removes the last element from an array and returns it.', 'method', 'Array'),
      shift: mkFn('shift', '', 'T | undefined', 'Removes the first element from an array and returns it.', 'method', 'Array'),
      unshift: mkFn('unshift', '...items: T[]', 'number', 'Inserts new elements at the start of an array and returns the new length.', 'method', 'Array'),
      map: mkFn('map', 'callbackfn: (value: T, index: number, array: T[]) => U', 'Array', 'Calls a defined callback function on each element and returns an array of results.', 'method', 'Array'),
      filter: mkFn('filter', 'predicate: (value: T, index: number, array: T[]) => boolean', 'Array', 'Returns the elements of an array that meet the condition specified in a callback.', 'method', 'Array'),
      reduce: mkFn('reduce', 'callbackfn: (acc: U, value: T, index: number) => U, initialValue?: U', 'any', 'Calls the specified callback for all elements; return value is accumulated.', 'method', 'Array'),
      forEach: mkFn('forEach', 'callbackfn: (value: T, index: number, array: T[]) => void', 'void', 'Performs the specified action for each element in an array.', 'method', 'Array'),
      find: mkFn('find', 'predicate: (value: T, index: number) => boolean', 'T | undefined', 'Returns the first element that satisfies the provided testing function.', 'method', 'Array'),
      findIndex: mkFn('findIndex', 'predicate: (value: T, index: number) => boolean', 'number', 'Returns the index of the first element matching the predicate, or -1.', 'method', 'Array'),
      indexOf: mkFn('indexOf', 'searchElement: T, fromIndex?: number', 'number', 'Returns the index of the first occurrence of a value in an array, or -1.', 'method', 'Array'),
      slice: mkFn('slice', 'start?: number, end?: number', 'Array', 'Returns a shallow copy of a section of an array.', 'method', 'Array'),
      splice: mkFn('splice', 'start: number, deleteCount?: number, ...items: T[]', 'Array', 'Removes elements from an array and optionally inserts new elements.', 'method', 'Array'),
      sort: mkFn('sort', 'compareFn?: (a: T, b: T) => number', 'Array', 'Sorts an array in place and returns the reference to the same array.', 'method', 'Array'),
      reverse: mkFn('reverse', '', 'Array', 'Reverses the elements in an array in place.', 'method', 'Array'),
      join: mkFn('join', 'separator?: string', 'String', 'Adds all the elements of an array into a string separated by separator.', 'method', 'Array'),
      concat: mkFn('concat', '...items: (T | T[])[]', 'Array', 'Combines two or more arrays and returns a new array.', 'method', 'Array'),
      some: mkFn('some', 'predicate: (value: T, index: number) => boolean', 'boolean', 'Determines whether the specified callback returns true for any element.', 'method', 'Array'),
      every: mkFn('every', 'predicate: (value: T, index: number) => boolean', 'boolean', 'Determines whether all members of an array satisfy the specified test.', 'method', 'Array'),
      flat: mkFn('flat', 'depth?: number', 'Array', 'Returns a new array with all sub-array elements concatenated recursively.', 'method', 'Array'),
      flatMap: mkFn('flatMap', 'callback: (value: T, index: number) => U | U[]', 'Array', 'Maps each element using a mapping function, then flattens the result by 1 level.', 'method', 'Array'),
      fill: mkFn('fill', 'value: T, start?: number, end?: number', 'Array', 'Changes all elements in an array to a static value.', 'method', 'Array'),
      at: mkFn('at', 'index: number', 'T | undefined', 'Returns the item located at the specified index (supports negative indices).', 'method', 'Array'),
      length: mkProp('length', 'number', 'Gets or sets the length of the array.', 'Array'),
    },
    String: {
      trim: mkFn('trim', '', 'String', 'Removes leading and trailing whitespace and line terminator characters.', 'method', 'String'),
      trimStart: mkFn('trimStart', '', 'String', 'Removes leading whitespace from a string.', 'method', 'String'),
      trimEnd: mkFn('trimEnd', '', 'String', 'Removes trailing whitespace from a string.', 'method', 'String'),
      split: mkFn('split', 'separator: string | RegExp, limit?: number', 'Array', 'Split a string into substrings using the specified separator and return them as an array.', 'method', 'String'),
      includes: mkFn('includes', 'searchString: string, position?: number', 'boolean', 'Returns true if searchString appears as a substring.', 'method', 'String'),
      startsWith: mkFn('startsWith', 'searchString: string, position?: number', 'boolean', 'Returns true if the sequence of characters starts with searchString.', 'method', 'String'),
      endsWith: mkFn('endsWith', 'searchString: string, endPosition?: number', 'boolean', 'Returns true if the sequence of characters ends with searchString.', 'method', 'String'),
      slice: mkFn('slice', 'start?: number, end?: number', 'String', 'Returns a section of a string.', 'method', 'String'),
      substring: mkFn('substring', 'start: number, end?: number', 'String', 'Returns the substring at the specified location.', 'method', 'String'),
      replace: mkFn('replace', 'searchValue: string | RegExp, replaceValue: string', 'String', 'Replaces text in a string using a string or regular expression.', 'method', 'String'),
      replaceAll: mkFn('replaceAll', 'searchValue: string | RegExp, replaceValue: string', 'String', 'Replaces all occurrences of searchValue with replaceValue.', 'method', 'String'),
      toLowerCase: mkFn('toLowerCase', '', 'String', 'Converts all the alphabetic characters in a string to lowercase.', 'method', 'String'),
      toUpperCase: mkFn('toUpperCase', '', 'String', 'Converts all the alphabetic characters in a string to uppercase.', 'method', 'String'),
      indexOf: mkFn('indexOf', 'searchString: string, position?: number', 'number', 'Returns the position of the first occurrence of a substring, or -1.', 'method', 'String'),
      lastIndexOf: mkFn('lastIndexOf', 'searchString: string, position?: number', 'number', 'Returns the last occurrence of a substring in the string.', 'method', 'String'),
      charAt: mkFn('charAt', 'pos: number', 'String', 'Returns the character at the specified index.', 'method', 'String'),
      charCodeAt: mkFn('charCodeAt', 'index: number', 'Number', 'Returns the Unicode value of the character at the specified location.', 'method', 'String'),
      repeat: mkFn('repeat', 'count: number', 'String', 'Returns a String value made from count copies appended together.', 'method', 'String'),
      padStart: mkFn('padStart', 'maxLength: number, fillString?: string', 'String', 'Pads the current string with a given string at the start.', 'method', 'String'),
      padEnd: mkFn('padEnd', 'maxLength: number, fillString?: string', 'String', 'Pads the current string with a given string at the end.', 'method', 'String'),
      match: mkFn('match', 'matcher: string | RegExp', 'Array', 'Matches a string with a regular expression and returns an array of matches.', 'method', 'String'),
      length: mkProp('length', 'number', 'Returns the length of a String object.', 'String'),
    },
    Number: {
      toString: mkFn('toString', 'radix?: number', 'String', 'Returns a string representation of a number (radix 2..36).', 'method', 'Number'),
      toFixed: mkFn('toFixed', 'fractionDigits?: number', 'String', 'Returns a string representing a number in fixed-point notation.', 'method', 'Number'),
      toPrecision: mkFn('toPrecision', 'precision?: number', 'String', 'Returns a string containing a number represented either in exponential or fixed-point notation.', 'method', 'Number'),
      toExponential: mkFn('toExponential', 'fractionDigits?: number', 'String', 'Returns a string containing a number represented in exponential notation.', 'method', 'Number'),
      toLocaleString: mkFn('toLocaleString', 'locales?: string', 'String', 'Converts a number to a string by using the current or specified locale.', 'method', 'Number'),
      valueOf: mkFn('valueOf', '', 'Number', 'Returns the primitive value of the specified object.', 'method', 'Number'),
    },
    Map: {
      get: mkFn('get', 'key: K', 'V | undefined', 'Returns a specified element from the Map object.', 'method', 'Map'),
      set: mkFn('set', 'key: K, value: V', 'Map', 'Adds a new element with a specified key and value to the Map.', 'method', 'Map'),
      has: mkFn('has', 'key: K', 'boolean', 'Returns a boolean indicating whether an element with the specified key exists.', 'method', 'Map'),
      delete: mkFn('delete', 'key: K', 'boolean', 'Removes the specified element from the Map.', 'method', 'Map'),
      clear: mkFn('clear', '', 'void', 'Removes all elements from the Map.', 'method', 'Map'),
      keys: mkFn('keys', '', 'IterableIterator<K>', 'Returns an iterable of keys in the map.', 'method', 'Map'),
      values: mkFn('values', '', 'IterableIterator<V>', 'Returns an iterable of values in the map.', 'method', 'Map'),
      entries: mkFn('entries', '', 'IterableIterator<[K, V]>', 'Returns an iterable of key, value pairs for every entry.', 'method', 'Map'),
      forEach: mkFn('forEach', 'callbackfn: (value: V, key: K, map: Map) => void', 'void', 'Executes a provided function once per each key/value pair.', 'method', 'Map'),
      size: mkProp('size', 'number', 'Returns the number of elements in the Map.', 'Map'),
    },
    Set: {
      add: mkFn('add', 'value: T', 'Set', 'Appends a new element with a specified value to the end of the Set.', 'method', 'Set'),
      has: mkFn('has', 'value: T', 'boolean', 'Returns a boolean indicating whether an element with the specified value exists.', 'method', 'Set'),
      delete: mkFn('delete', 'value: T', 'boolean', 'Removes a specified value from the Set.', 'method', 'Set'),
      clear: mkFn('clear', '', 'void', 'Removes all elements from the Set.', 'method', 'Set'),
      values: mkFn('values', '', 'IterableIterator<T>', 'Returns an iterable of values in the set.', 'method', 'Set'),
      forEach: mkFn('forEach', 'callbackfn: (value: T, value2: T, set: Set) => void', 'void', 'Executes a provided function once per each value.', 'method', 'Set'),
      size: mkProp('size', 'number', 'Returns the number of unique elements in the Set.', 'Set'),
    },
    ListNode: {
      val: mkProp('val', 'number', 'Numeric value stored in this linked-list node.', 'ListNode'),
      next: mkProp('next', 'ListNode | null', 'Next node pointer in the linked list.', 'ListNode'),
      prev: mkProp('prev', 'ListNode | null', 'Previous node pointer in a doubly-linked list.', 'ListNode'),
    },
    TreeNode: {
      val: mkProp('val', 'number', 'Numeric value stored in this binary tree node.', 'TreeNode'),
      left: mkProp('left', 'TreeNode | null', 'Left child node pointer.', 'TreeNode'),
      right: mkProp('right', 'TreeNode | null', 'Right child node pointer.', 'TreeNode'),
    },
  };

  const JS_PROTO_CACHE = new Map();
  function introspectJsRuntime(target, ownerName) {
    if (JS_PROTO_CACHE.has(ownerName)) return JS_PROTO_CACHE.get(ownerName);
    const curated = JS_CURATED_MEMBERS[ownerName] || {};
    const items = [];
    const seen = new Set(['constructor', '__proto__', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__']);
    let cur = target;
    while (cur && cur !== Object.prototype) {
      let names = [];
      try { names = Object.getOwnPropertyNames(cur); } catch { break; }
      for (const name of names) {
        if (seen.has(name) || name.startsWith('__')) continue;
        seen.add(name);
        if (curated[name]) {
          items.push(curated[name]);
          continue;
        }
        let desc = null;
        try { desc = Object.getOwnPropertyDescriptor(cur, name); } catch {}
        const isFn = desc && typeof desc.value === 'function';
        const arity = isFn ? desc.value.length : 0;
        const pStr = isFn && arity > 0 ? Array.from({ length: Math.min(arity, 4) }, (_, i) => `arg${i + 1}: any`).join(', ') : '';
        items.push(
          isFn
            ? mkFn(name, pStr, 'any', `Built-in ${ownerName}.${name} method (ES2022).`, 'method', ownerName)
            : mkProp(name, 'any', `Built-in ${ownerName}.${name} property.`, ownerName)
        );
      }
      cur = Object.getPrototypeOf(cur);
    }
    // Add any curated props not on prototype (e.g. length/size/ListNode)
    for (const [k, v] of Object.entries(curated)) {
      if (!seen.has(k)) {
        seen.add(k);
        items.push(v);
      }
    }
    items.sort((a, b) => a.name.localeCompare(b.name));
    JS_PROTO_CACHE.set(ownerName, items);
    return items;
  }

  function getJsTypeMembers(typeName) {
    const clean = stripGenerics(typeName);
    switch (clean) {
      case 'Array': case 'array': return introspectJsRuntime(Array.prototype, 'Array');
      case 'String': case 'string': return introspectJsRuntime(String.prototype, 'String');
      case 'Number': case 'number': return introspectJsRuntime(Number.prototype, 'Number');
      case 'Boolean': case 'boolean': return introspectJsRuntime(Boolean.prototype, 'Boolean');
      case 'Map': return introspectJsRuntime(Map.prototype, 'Map');
      case 'Set': return introspectJsRuntime(Set.prototype, 'Set');
      case 'RegExp': return introspectJsRuntime(RegExp.prototype, 'RegExp');
      case 'Date': return introspectJsRuntime(Date.prototype, 'Date');
      case 'Promise': return introspectJsRuntime(Promise.prototype, 'Promise');
      case 'Math': return introspectJsRuntime(Math, 'Math');
      case 'JSON': return introspectJsRuntime(JSON, 'JSON');
      case 'console': return introspectJsRuntime(console, 'console');
      case 'Object': return introspectJsRuntime(Object, 'Object');
      case 'ArrayStatic': return introspectJsRuntime(Array, 'Array');
      case 'NumberStatic': return introspectJsRuntime(Number, 'Number');
      case 'ListNode': return Object.values(JS_CURATED_MEMBERS.ListNode);
      case 'TreeNode': return Object.values(JS_CURATED_MEMBERS.TreeNode);
      default: return [];
    }
  }

  // --------------------------------------------------------------------------
  // 5. VIRTUAL STDLIB STUB GENERATOR (FOR F12 / ALT+F12 PEEK DEFINITION)
  // --------------------------------------------------------------------------
  const VIRTUAL_STDLIB_CACHE = new Map();

  function getVirtualStdlib(lang) {
    const norm = normalizeLang(lang);
    if (VIRTUAL_STDLIB_CACHE.has(norm)) return VIRTUAL_STDLIB_CACHE.get(norm);

    const lines = [];
    const index = new Map(); // key ("str.strip", "len", "std::vector.push_back", "ListNode") -> lineNumber (1-based)

    if (norm === 'python') {
      lines.push('# Virtual Typeshed Standard Library Stub (builtins.pyi + stdlib)');
      lines.push('# Press Esc to close Peek Definition.');
      lines.push('');
      for (const [clsName, members] of Object.entries(PYTHON_TYPES)) {
        if (clsName === 'bool' || clsName === 'frozenset') continue;
        index.set(clsName, lines.length + 1);
        lines.push(`class ${clsName}:`);
        for (const m of members) {
          index.set(`${clsName}.${m.name}`, lines.length + 1);
          if (m.kind === 'method') {
            const p = m.paramsStr ? `self, ${m.paramsStr}` : 'self';
            lines.push(`    def ${m.name}(${p}) -> ${m.returnType}: ...  # ${m.doc}`);
          } else {
            lines.push(`    ${m.name}: ${m.returnType}  # ${m.doc}`);
          }
        }
        lines.push('');
      }
      lines.push('# --- Global Builtin Functions & Constants ---');
      for (const b of PYTHON_BUILTINS) {
        if (!index.has(b.name)) index.set(b.name, lines.length + 1);
        if (b.kind === 'function') {
          lines.push(`def ${b.name}(${b.paramsStr}) -> ${b.returnType}: ...  # ${b.doc}`);
        } else if (b.kind === 'class') {
          lines.push(`class ${b.name}:  # (${b.paramsStr}) -> ${b.returnType} — ${b.doc}`);
        } else {
          lines.push(`${b.name}: ${b.returnType}  # ${b.doc}`);
        }
      }
      lines.push('');
      lines.push('# --- Standard Library Modules ---');
      for (const [modName, members] of Object.entries(PYTHON_MODULES)) {
        index.set(modName, lines.length + 1);
        lines.push(`# module ${modName}`);
        for (const m of members) {
          index.set(`${modName}.${m.name}`, lines.length + 1);
          if (!index.has(m.name)) index.set(m.name, lines.length + 1);
          if (m.kind === 'function' || m.kind === 'class') {
            lines.push(`def ${modName}_${m.name}(${m.paramsStr}) -> ${m.returnType}: ...  # ${m.doc}`);
          } else {
            lines.push(`${modName}_${m.name}: ${m.returnType}  # ${m.doc}`);
          }
        }
        lines.push('');
      }
    } else if (norm === 'lua') {
      const fnRe = /^([ \t]*)(?:local\s+)?function\s+([A-Za-z_][A-Za-z0-9_.:]*)\s*\(([^)]*)\)/;
      const localRe = /^([ \t]*)local\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const ln = i + 1;
        const fm = fnRe.exec(line);
        if (fm) {
          const name = fm[2];
          const params = fm[3].split(',').map((p) => p.trim()).filter((p) => p && p !== '...');
          const col = line.indexOf(name) + 1;
          const sym = {
            name, kind: 'function', detail: `function ${name}(${params.join(', ')})`,
            signature: `function ${name}(${params.join(', ')})`,
            params: params.map((p) => ({ name: p, type: 'any' })), returnType: 'any',
            line: ln, column: col,
            range: { startLineNumber: ln, startColumn: col, endLineNumber: ln, endColumn: col + name.length },
            selectionRange: { startLineNumber: ln, startColumn: col, endLineNumber: ln, endColumn: col + name.length },
            children: [],
          };
          symbols.push(sym);
          functions.set(name, sym);
          variables.set(name, { name, type: 'function', line: ln, column: col, detail: sym.signature });
          params.forEach((p) => {
            const pCol = Math.max(1, line.indexOf(p, col) + 1);
            variables.set(p, { name: p, type: 'any', line: ln, column: pCol, detail: `(param) ${p}` });
          });
          continue;
        }
        const lm = localRe.exec(line);
        if (lm) {
          const vName = lm[2];
          const rhs = lm[3].trim();
          const col = line.indexOf(vName) + 1;
          let vType = 'any';
          const ownKeys = [];
          if (rhs.startsWith('{')) {
            vType = 'table';
            const keyRe = /\b([A-Za-z_][A-Za-z0-9_]*)\s*=/g;
            let km;
            while ((km = keyRe.exec(rhs)) !== null) ownKeys.push(km[1]);
          } else if (rhs.startsWith('"') || rhs.startsWith("'")) vType = 'string';
          else if (/^-?\d/.test(rhs)) vType = 'number';
          else if (rhs === 'true' || rhs === 'false') vType = 'boolean';
          variables.set(vName, { name: vName, type: vType, line: ln, column: col, detail: `(local) ${vName}: ${vType}`, ownKeys });
        }
      }
    } else if (norm === 'cpp') {
      lines.push('// Virtual C++20 Standard Template Library & CodeArena Declarations (<stl.hpp>)');
      lines.push('// Press Esc to close Peek Definition.');
      lines.push('namespace std {');
      lines.push('');
      const emitted = new Set();
      for (const [clsName, members] of Object.entries(CPP_TYPES)) {
        if (!clsName.startsWith('std::') && clsName !== 'ListNode' && clsName !== 'TreeNode') continue;
        if (emitted.has(clsName)) continue;
        emitted.add(clsName);
        const shortName = clsName.replace(/^std::/, '');
        index.set(clsName, lines.length + 1);
        index.set(shortName, lines.length + 1);
        lines.push(`struct ${shortName} {`);
        for (const m of members) {
          index.set(`${clsName}.${m.name}`, lines.length + 1);
          index.set(`${shortName}.${m.name}`, lines.length + 1);
          if (m.kind === 'method') {
            lines.push(`    ${m.returnType} ${m.name}(${m.paramsStr}); // ${m.doc}`);
          } else {
            lines.push(`    ${m.returnType} ${m.name}; // ${m.doc}`);
          }
        }
        lines.push('};');
        lines.push('');
      }
      lines.push('// --- std:: Algorithms & Utilities ---');
      for (const item of CPP_STD_NAMESPACE) {
        if (!index.has(`std::${item.name}`)) index.set(`std::${item.name}`, lines.length + 1);
        if (!index.has(item.name)) index.set(item.name, lines.length + 1);
        if (item.kind === 'function') {
          lines.push(`${item.returnType} ${item.name}(${item.paramsStr}); // ${item.doc}`);
        } else {
          lines.push(`// ${item.signature} — ${item.doc}`);
        }
      }
      lines.push('} // namespace std');
    } else {
      lines.push('// Virtual ECMAScript ES2022 & CodeArena Declarations (lib.es2022.d.ts)');
      lines.push('// Press Esc to close Peek Definition.');
      lines.push('');
      for (const [clsName, mapObj] of Object.entries(JS_CURATED_MEMBERS)) {
        index.set(clsName, lines.length + 1);
        lines.push(`interface ${clsName} {`);
        for (const m of Object.values(mapObj)) {
          index.set(`${clsName}.${m.name}`, lines.length + 1);
          if (m.kind === 'method') {
            lines.push(`    /** ${m.doc} */`);
            lines.push(`    ${m.name}(${m.paramsStr}): ${m.returnType};`);
          } else {
            lines.push(`    /** ${m.doc} */`);
            lines.push(`    ${m.name}: ${m.returnType};`);
          }
        }
        lines.push('}');
        lines.push('');
      }
    }

    if (norm === 'lua') {
      lines.push('-- CodeArena Lua 5.4 Standard Library Reference');
      lines.push('');
      for (const b of LUA_BUILTINS) {
        index.set(b.name, lines.length + 1);
        lines.push(`-- ${b.doc}`);
        lines.push(`function ${b.signature} end`);
        lines.push('');
      }
      for (const [modName, members] of Object.entries(LUA_MODULES)) {
        index.set(modName, lines.length + 1);
        lines.push(`--- Module ${modName}`);
        for (const m of members) {
          index.set(`${modName}.${m.name}`, lines.length + 1);
          lines.push(`-- ${m.doc}`);
          lines.push(`function ${m.signature} end`);
        }
        lines.push('');
      }
    }

    const result = {
      uri: norm === 'python'
        ? 'inmemory://codearena-stdlib/builtins.pyi'
        : norm === 'cpp'
        ? 'inmemory://codearena-stdlib/stl.hpp'
        : norm === 'lua'
        ? 'inmemory://codearena-stdlib/lua54.lua'
        : 'inmemory://codearena-stdlib/lib.es2022.d.ts',
      language: norm,
      content: lines.join('\n'),
      index,
    };
    VIRTUAL_STDLIB_CACHE.set(norm, result);
    return result;
  }

  // --------------------------------------------------------------------------
  // 6. BALANCED EXPRESSION EXTRACTOR & CHAIN EVALUATOR
  //    Handles [].includes, ''.strip, (1).toString, 1..toString, arr[0].x,
  //    "".strip().split().append, std::vector<int>{}.size(), curr->next->val
  // --------------------------------------------------------------------------
  function normalizeLang(lang) {
    const raw = String(lang || 'javascript').toLowerCase().trim();
    if (raw === 'ts' || raw === 'typescript') return 'typescript';
    if (raw === 'py' || raw === 'python') return 'python';
    if (raw === 'c++' || raw === 'cpp' || raw === 'cc' || raw === 'cxx') return 'cpp';
    if (raw === 'lua' || raw === 'lua5.4' || raw === 'lua 5.4') return 'lua';
    return 'javascript';
  }

  function stripGenerics(t) {
    return String(t || '').replace(/<[^>]*>$/, '').replace(/\[[^\]]*\]$/, '').replace(/[*&\s]+$/g, '').trim();
  }

  function extractElementType(containerType) {
    const s = String(containerType || '').trim();
    // JS/TS: string[], Array<number>
    const arrBracket = /^([A-Za-z0-9_:$]+)\[\]$/.exec(s);
    if (arrBracket) return arrBracket[1];
    const generic = /(?:Array|list|List|set|Set|deque|std::vector|vector|std::deque|deque|std::set|std::unordered_set|std::stack|std::queue|std::priority_queue|std::list|std::array)\s*[<\[]([^,>\]]+)/.exec(s);
    if (generic) return generic[1].trim();
    const mapGeneric = /(?:Map|dict|Dict|defaultdict|std::map|std::unordered_map|map|unordered_map)\s*[<\[][^,>\]]+,\s*([^>\]]+)/.exec(s);
    if (mapGeneric) return mapGeneric[1].trim();
    return null;
  }

  /**
   * Scans backward from the end of `before` (which is text up to the cursor) to
   * detect if we are in a member-access expression (`expr.`, `expr->`, `ns::`),
   * returning { operator, receiverExpr, prefix, isNumericDotFix, rawNum } or null.
   */
  function extractMemberAccess(before, lang) {
    const norm = normalizeLang(lang);
    // Match trailing partial identifier after `.` / `->` / `::`
    const tailMatch = norm === 'cpp'
      ? /(::|->|\.)([A-Za-z_][A-Za-z0-9_]*)?$/.exec(before)
      : /(\.)([A-Za-z_$][A-Za-z0-9_$]*)?$/.exec(before);

    if (!tailMatch) return null;

    const operator = tailMatch[1];
    const prefix = tailMatch[2] || '';
    let idx = tailMatch.index - 1;

    // Skip whitespace before operator
    while (idx >= 0 && /\s/.test(before[idx])) idx--;
    if (idx < 0) return null;

    // Special check for JS/TS `1.toS` or `1.` vs `1..toS`
    if ((norm === 'javascript' || norm === 'typescript') && operator === '.') {
      const numOnlyBefore = /(?:^|[^A-Za-z0-9_$.])(\d+)$/.exec(before.slice(0, tailMatch.index));
      if (numOnlyBefore) {
        return {
          operator: '.',
          receiverExpr: numOnlyBefore[1],
          prefix,
          isNumericDotFix: true,
          rawNum: numOnlyBefore[1],
          replaceStartOffset: tailMatch.index - numOnlyBefore[1].length,
        };
      }
      // `1..` (valid JS double-dot float literal member access!)
      const doubleDotBefore = /(?:^|[^A-Za-z0-9_$])(\d+\.)$/.exec(before.slice(0, tailMatch.index));
      if (doubleDotBefore) {
        return {
          operator: '.',
          receiverExpr: doubleDotBefore[1],
          prefix,
          isNumericDotFix: false,
        };
      }
    }

    // Walk backward across balanced expressions: (), [], {}, <>, strings, identifiers, chained ., ->, ::
    const endIdx = idx + 1;
    let startIdx = endIdx;

    const matchingOpen = { ')': '(', ']': '[', '}': '{', '>': '<' };
    while (idx >= 0) {
      const ch = before[idx];
      if (ch === ')' || ch === ']' || ch === '}') {
        const closeCh = ch;
        const openCh = matchingOpen[closeCh];
        let depth = 1;
        idx--;
        let inStr = null;
        while (idx >= 0 && depth > 0) {
          const c = before[idx];
          if (inStr) {
            if (c === inStr && before[idx - 1] !== '\\') inStr = null;
          } else if (c === '"' || c === "'" || c === '`') {
            inStr = c;
          } else if (c === closeCh) {
            depth++;
          } else if (c === openCh) {
            depth--;
          }
          idx--;
        }
        startIdx = idx + 1;
        // Check if preceded by identifier / template args / string prefix / `new Foo`
        continue;
      }
      if (ch === '>' && norm === 'cpp' && before[idx - 1] !== '-') {
        // Template argument list like std::vector<int>
        let depth = 1;
        idx--;
        while (idx >= 0 && depth > 0) {
          if (before[idx] === '>') depth++;
          else if (before[idx] === '<') depth--;
          idx--;
        }
        startIdx = idx + 1;
        continue;
      }
      if (ch === '"' || ch === "'" || (ch === '`' && norm !== 'python')) {
        const q = ch;
        idx--;
        while (idx >= 0) {
          if (before[idx] === q && before[idx - 1] !== '\\') {
            idx--;
            break;
          }
          idx--;
        }
        // Python string prefixes (f"", r"", b"", u"", fr"")
        if (norm === 'python') {
          while (idx >= 0 && /[fFrRbBuU]/.test(before[idx]) && (idx === 0 || !/[A-Za-z0-9_]/.test(before[idx - 1]))) {
            idx--;
          }
        }
        startIdx = idx + 1;
        break;
      }
      if (/[A-Za-z0-9_$]/.test(ch)) {
        while (idx >= 0 && /[A-Za-z0-9_$]/.test(before[idx])) idx--;
        startIdx = idx + 1;
        // Check for `new ClassName` in JS/TS/C++
        const maybeNew = before.slice(Math.max(0, idx - 4), idx + 1);
        if (/\bnew\s+$/.test(maybeNew)) {
          idx -= maybeNew.match(/\bnew\s+$/)[0].length;
          startIdx = idx + 1;
          break;
        }
        continue;
      }
      if (ch === '.') {
        idx--;
        startIdx = idx + 1;
        continue;
      }
      if (norm === 'cpp' && ch === '>' && before[idx - 1] === '-') {
        idx -= 2;
        startIdx = idx + 1;
        continue;
      }
      if (norm === 'lua' && ch === ':' && before[idx - 1] !== ':') {
        operator = ':';
        opIdx = idx;
        break;
      }
      if (norm === 'cpp' && ch === ':' && before[idx - 1] === ':') {
        idx -= 2;
        startIdx = idx + 1;
        continue;
      }
      break;
    }

    const receiverExpr = before.slice(startIdx, endIdx).trim();
    if (!receiverExpr) return null;
    // Ignore bare `...` spread or floating-point numbers like `3.14` when cursor is right after digits in Python
    if (receiverExpr === '.' || receiverExpr === '..') return null;
    if (norm === 'python' && operator === '.' && /^\d+$/.test(receiverExpr) && !prefix) {
      // In Python `1.` is float literal, `(1).` is int member access; still allow if user typed letters like `1.bit`
      return null;
    }

    return {
      operator,
      receiverExpr,
      prefix,
      isNumericDotFix: false,
    };
  }

  /**
   * Split a receiver expression into chained segments at top-level `.` or `->`
   * e.g. `"".strip().split(" ")` -> ['""', 'strip()', 'split(" ")']
   */
  function splitChainSegments(expr, lang) {
    const norm = normalizeLang(lang);
    const segs = [];
    let cur = '';
    let depthParen = 0, depthBrack = 0, depthBrace = 0, depthAngle = 0;
    let inStr = null;

    for (let i = 0; i < expr.length; i++) {
      const ch = expr[i];
      const next = expr[i + 1];
      if (inStr) {
        cur += ch;
        if (ch === '\\' && next) { cur += next; i++; continue; }
        if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'" || (ch === '`' && norm !== 'python')) {
        inStr = ch;
        cur += ch;
        continue;
      }
      if (ch === '(') depthParen++;
      else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
      else if (ch === '[') depthBrack++;
      else if (ch === ']') depthBrack = Math.max(0, depthBrack - 1);
      else if (ch === '{') depthBrace++;
      else if (ch === '}') depthBrace = Math.max(0, depthBrace - 1);
      else if (norm === 'cpp' && ch === '<' && /[A-Za-z0-9_:]/.test(expr[i - 1] || '')) depthAngle++;
      else if (norm === 'cpp' && ch === '>' && depthAngle > 0 && expr[i - 1] !== '-') depthAngle--;

      const atTop = depthParen === 0 && depthBrack === 0 && depthBrace === 0 && depthAngle === 0;
      if (atTop && ch === '.' && !/^\d+\.$/.test(cur + '.')) {
        if (cur.trim()) segs.push({ text: cur.trim(), op: '.' });
        cur = '';
        continue;
      }
      if (atTop && norm === 'cpp' && ch === '-' && next === '>') {
        if (cur.trim()) segs.push({ text: cur.trim(), op: '->' });
        cur = '';
        i++;
        continue;
      }
      cur += ch;
    }
    if (cur.trim()) segs.push({ text: cur.trim(), op: '' });
    return segs;
  }

  // --------------------------------------------------------------------------
  // 7. DOCUMENT AST / SYMBOL / REFERENCE / SCOPE ANALYZER
  // --------------------------------------------------------------------------
  function analyzeDocument(code, lang) {
    const norm = normalizeLang(lang);
    const src = String(code || '');
    const lines = src.split('\n');

    const symbols = [];        // Hierarchical DocumentSymbol[]
    const flatSymbols = new Map(); // name -> SymbolInfo (last or primary declaration)
    const allDecls = [];       // Every declaration with exact range
    const classMap = new Map(); // className -> { name, base, range, members: Map<name, MemberInfo> }
    const imports = new Map();  // localName -> { module, member? }
    let usingNamespaceStd = false;

    const addDecl = (decl, parentArr) => {
      allDecls.push(decl);
      if (!flatSymbols.has(decl.name) || decl.kind === 'function' || decl.kind === 'class' || decl.kind === 'struct') {
        flatSymbols.set(decl.name, decl);
      }
      if (parentArr) parentArr.push(decl);
      else symbols.push(decl);
    };

    if (norm === 'python') {
      const scopeStack = []; // { indent, node, cls }
      const getIndent = (l) => {
        const m = /^(\s*)/.exec(l);
        return m ? m[1].replace(/\t/g, '    ').length : 0;
      };

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNum = i + 1;
        const stripped = line.replace(/#.*$/, '');
        const trimmed = stripped.trim();
        if (!trimmed) continue;

        const indent = getIndent(line);
        while (scopeStack.length > 0 && indent <= scopeStack[scopeStack.length - 1].indent) {
          const popped = scopeStack.pop();
          popped.node.range.endLineNumber = lineNum - 1;
          popped.node.range.endColumn = Math.max(1, (lines[lineNum - 2] || '').length + 1);
        }

        const currentParent = scopeStack.length > 0 ? scopeStack[scopeStack.length - 1] : null;
        const parentChildren = currentParent ? currentParent.node.children : symbols;
        const containerName = currentParent ? currentParent.node.name : '';

        // Imports
        let m;
        if ((m = /^import\s+([A-Za-z_][\w.]*)(?:\s+as\s+([A-Za-z_]\w*))?/.exec(trimmed))) {
          const mod = m[1];
          const alias = m[2] || mod;
          imports.set(alias, { module: mod, member: null });
          const col = line.indexOf(alias) + 1;
          addDecl({
            name: alias,
            kind: 'module',
            type: `module:${mod}`,
            detail: `(module) ${mod}`,
            doc: `Imported Python module \`${mod}\`.`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: 1, endLineNumber: lineNum, endColumn: line.length + 1 },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + alias.length },
            children: [],
          }, parentChildren);
          continue;
        }
        if ((m = /^from\s+([A-Za-z_][\w.]*)\s+import\s+(.+)$/.exec(trimmed))) {
          const mod = m[1];
          const list = m[2].replace(/[()]/g, '').split(',');
          for (const entry of list) {
            const em = /^\s*([A-Za-z_]\w*)(?:\s+as\s+([A-Za-z_]\w*))?/.exec(entry);
            if (!em) continue;
            const orig = em[1];
            const alias = em[2] || orig;
            imports.set(alias, { module: mod, member: orig });
            const col = Math.max(1, line.indexOf(alias) + 1);
            const modMembers = PYTHON_MODULES[mod] || [];
            const found = modMembers.find((x) => x.name === orig);
            addDecl({
              name: alias,
              kind: found?.kind || 'class',
              type: found?.returnType || orig,
              params: found?.params || [],
              paramsStr: found?.paramsStr || '',
              returnType: found?.returnType || orig,
              detail: found?.signature || `(import) from ${mod} import ${orig}`,
              doc: found?.doc || `Imported from \`${mod}\`.`,
              containerName,
              range: { startLineNumber: lineNum, startColumn: 1, endLineNumber: lineNum, endColumn: line.length + 1 },
              selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + alias.length },
              children: [],
            }, parentChildren);
          }
          continue;
        }

        // Class declaration
        if ((m = /^class\s+([A-Za-z_]\w*)(?:\s*\(([^)]*)\))?\s*:/.exec(trimmed))) {
          const name = m[1];
          const base = (m[2] || '').split(',')[0].trim();
          const col = line.indexOf(name) + 1;
          const clsInfo = { name, base, members: new Map() };
          classMap.set(name, clsInfo);
          const node = {
            name,
            kind: 'class',
            type: name,
            detail: base ? `(class) ${name}(${base})` : `(class) ${name}`,
            doc: `Class \`${name}\` defined at line ${lineNum}.`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: 1, endLineNumber: lines.length, endColumn: 1 },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + name.length },
            children: [],
          };
          addDecl(node, parentChildren);
          scopeStack.push({ indent, node, cls: clsInfo });
          continue;
        }

        // Function / Method declaration
        if ((m = /^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)(?:\s*->\s*([^:]+))?\s*:/.exec(trimmed))) {
          const name = m[1];
          const paramsRaw = m[2].trim();
          const retType = (m[3] || 'Any').trim();
          const col = line.indexOf(name) + 1;
          const inClass = currentParent && currentParent.cls;
          const kind = inClass ? 'method' : 'function';
          const params = parseParamList(paramsRaw);
          const displayParams = inClass ? params.filter((p) => p.name !== 'self' && p.name !== 'cls') : params;
          const displayParamsStr = displayParams.map((p) => p.label).join(', ');
          const node = {
            name,
            kind,
            type: 'function',
            returnType: retType,
            params: displayParams,
            paramsStr: displayParamsStr,
            detail: `(${kind}) ${name}(${displayParamsStr}) -> ${retType}`,
            doc: `Defined at line ${lineNum}.`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: 1, endLineNumber: lines.length, endColumn: 1 },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + name.length },
            children: [],
          };
          addDecl(node, parentChildren);
          if (inClass && name !== '__init__') {
            inClass.members.set(name, mkFn(name, displayParamsStr, retType, `Method of class ${inClass.name} (line ${lineNum}).`, 'method', inClass.name));
          }
          // Register parameters
          for (const p of params) {
            if (!p.name || p.name === 'self' || p.name === 'cls') continue;
            const pType = p.label.includes(':')
              ? p.label.split(':')[1].split('=')[0].trim()
              : (p.label.includes('=') ? inferExprType(p.label.split('=')[1].trim(), norm, flatSymbols, classMap, imports) : 'Any');
            const pCol = Math.max(1, line.indexOf(p.name, col) + 1);
            addDecl({
              name: p.name,
              kind: 'variable',
              type: pType,
              detail: `(parameter) ${p.name}: ${pType}`,
              doc: `Parameter of \`${name}\` (line ${lineNum}).`,
              containerName: name,
              range: { startLineNumber: lineNum, startColumn: pCol, endLineNumber: lineNum, endColumn: pCol + p.name.length },
              selectionRange: { startLineNumber: lineNum, startColumn: pCol, endLineNumber: lineNum, endColumn: pCol + p.name.length },
              children: [],
            }, node.children);
          }
          scopeStack.push({ indent, node, cls: inClass || null });
          continue;
        }

        // self.attr = expr inside class method
        if ((m = /^self\.([A-Za-z_]\w*)(?:\s*:\s*([^=]+))?\s*=\s*(.+)$/.exec(trimmed))) {
          const attr = m[1];
          const annType = (m[2] || '').trim();
          const valExpr = m[3].trim();
          const t = annType || inferExprType(valExpr, norm, flatSymbols, classMap, imports);
          if (currentParent?.cls) {
            currentParent.cls.members.set(attr, mkProp(attr, t, `Instance attribute of ${currentParent.cls.name} (line ${lineNum}).`, currentParent.cls.name));
          }
          continue;
        }

        // For-loop target variables: `for x in expr:` or `for i, v in enumerate(arr):`
        if ((m = /^for\s+([A-Za-z_][\w,\s]*)\s+in\s+(.+):$/.exec(trimmed))) {
          const targets = m[1].split(',').map((s) => s.trim()).filter((s) => /^[A-Za-z_]\w*$/.test(s));
          const iterExpr = m[2].trim();
          const iterType = inferExprType(iterExpr, norm, flatSymbols, classMap, imports);
          targets.forEach((tName, tIdx) => {
            let vType = 'Any';
            if (/^range\s*\(/.test(iterExpr)) vType = 'int';
            else if (/^enumerate\s*\(/.test(iterExpr)) vType = tIdx === 0 ? 'int' : 'Any';
            else if (iterType === 'str') vType = 'str';
            else vType = extractElementType(iterType) || 'Any';
            const col = Math.max(1, line.indexOf(tName) + 1);
            addDecl({
              name: tName,
              kind: 'variable',
              type: vType,
              inferred: true,
              detail: `(local) ${tName}: ${vType}`,
              doc: `Loop variable (line ${lineNum}).`,
              containerName,
              range: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + tName.length },
              selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + tName.length },
              children: [],
            }, parentChildren);
          });
          continue;
        }

        // Variable assignment: `x: Type = expr` or `x = expr`
        if ((m = /^([A-Za-z_]\w*)(?:\s*:\s*([^=]+))?\s*=\s*(?!=)(.+)$/.exec(trimmed))) {
          const vName = m[1];
          const annType = (m[2] || '').trim();
          const valExpr = m[3].trim();
          const t = annType || inferExprType(valExpr, norm, flatSymbols, classMap, imports);
          const col = line.indexOf(vName) + 1;
          addDecl({
            name: vName,
            kind: 'variable',
            type: t,
            inferred: !annType && t !== 'Any',
            detail: `(variable) ${vName}: ${t}`,
            doc: `Assigned at line ${lineNum}.`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: line.length + 1 },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + vName.length },
            children: [],
          }, parentChildren);
        }
      }
      for (const s of scopeStack) {
        s.node.range.endLineNumber = lines.length;
        s.node.range.endColumn = (lines[lines.length - 1] || '').length + 1;
      }
    } else if (norm === 'cpp') {
      // Brace-depth based C++ parser
      let braceDepth = 0;
      const scopeStack = []; // { depth, node, cls }

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNum = i + 1;
        const codeOnly = line.replace(/\/\/.*$/, '').replace(/"(?:\\.|[^"])*"/g, '""');
        const trimmed = codeOnly.trim();
        if (!trimmed) continue;

        if (/^using\s+namespace\s+std\s*;/.test(trimmed)) {
          usingNamespaceStd = true;
          continue;
        }

        const currentParent = scopeStack.length > 0 ? scopeStack[scopeStack.length - 1] : null;
        const parentChildren = currentParent ? currentParent.node.children : symbols;
        const containerName = currentParent ? currentParent.node.name : '';

        let m;
        // Struct / Class
        if ((m = /^(?:template\s*<[^>]+>\s*)?(class|struct)\s+([A-Za-z_]\w*)(?:\s*:\s*(?:public|private|protected)?\s*([A-Za-z_][\w:]*))?/.exec(trimmed))) {
          const kind = m[1];
          const name = m[2];
          const base = m[3] || '';
          const col = line.indexOf(name) + 1;
          const clsInfo = { name, base, members: new Map() };
          classMap.set(name, clsInfo);
          const node = {
            name,
            kind,
            type: name,
            detail: `(${kind}) ${name}`,
            doc: `C++ ${kind} \`${name}\` defined at line ${lineNum}.`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: 1, endLineNumber: lineNum, endColumn: line.length + 1 },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + name.length },
            children: [],
          };
          addDecl(node, parentChildren);

          // Handle single-line struct/class body: `struct ListNode { int val; ListNode* next; };`
          const openB = codeOnly.indexOf('{');
          const closeB = codeOnly.lastIndexOf('}');
          if (openB >= 0 && closeB > openB) {
            const inlineBody = codeOnly.slice(openB + 1, closeB);
            for (const stmt of inlineBody.split(';')) {
              const st = stmt.trim();
              const fm = /^(?:const\s+)?((?:std::)?[A-Za-z_]\w*(?:<[^>;]+>)?\s*[*&]*)\s+([A-Za-z_]\w*)/.exec(st);
              if (fm && !['public', 'private', 'protected', 'return'].includes(fm[1].trim())) {
                clsInfo.members.set(fm[2], mkProp(fm[2], fm[1].trim(), `Field of ${name} (line ${lineNum}).`, name));
              }
            }
          } else if (codeOnly.includes('{')) {
            scopeStack.push({ depth: braceDepth + 1, node, cls: clsInfo });
          }
        }
        // Function / Method signature
        else if (
          (m = /^(?:static\s+|inline\s+|virtual\s+|constexpr\s+|const\s+)*([A-Za-z_][\w:]*(?:<[^>]+>)?\s*[*&]*)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:const\s*)?(?:override\s*)?\{/.exec(trimmed)) &&
          !['if', 'while', 'for', 'switch', 'catch'].includes(m[2])
        ) {
          const retType = m[1].trim();
          const name = m[2];
          const paramsRaw = m[3].trim();
          const col = line.indexOf(name) + 1;
          const inClass = currentParent && currentParent.cls;
          const kind = inClass ? 'method' : 'function';
          const params = parseParamList(paramsRaw);
          const node = {
            name,
            kind,
            type: 'function',
            returnType: retType,
            params,
            paramsStr: paramsRaw,
            detail: `(${kind}) ${retType} ${name}(${paramsRaw})`,
            doc: `Defined at line ${lineNum}.`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: 1, endLineNumber: lineNum, endColumn: line.length + 1 },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + name.length },
            children: [],
          };
          addDecl(node, parentChildren);
          if (inClass) {
            inClass.members.set(name, mkFn(name, paramsRaw, retType, `Member function of ${inClass.name} (line ${lineNum}).`, 'method', inClass.name));
          }
          for (const p of params) {
            if (!p.name) continue;
            const pType = p.label.replace(new RegExp(`\\b${p.name}\\b.*$`), '').replace(/^\s*const\s+/, '').trim() || 'auto';
            const pCol = Math.max(1, line.indexOf(p.name, col) + 1);
            addDecl({
              name: p.name,
              kind: 'variable',
              type: pType,
              detail: `(parameter) ${p.label}`,
              doc: `Parameter of \`${name}\` (line ${lineNum}).`,
              containerName: name,
              range: { startLineNumber: lineNum, startColumn: pCol, endLineNumber: lineNum, endColumn: pCol + p.name.length },
              selectionRange: { startLineNumber: lineNum, startColumn: pCol, endLineNumber: lineNum, endColumn: pCol + p.name.length },
              children: [],
            }, node.children);
          }
          scopeStack.push({ depth: braceDepth + 1, node, cls: inClass || null });
        }
        // Range-based for loop: `for (auto& x : vec)`
        else if ((m = /^for\s*\(\s*(?:const\s+)?([A-Za-z_][\w:]*(?:<[^>]+>)?\s*[*&]*)\s+([A-Za-z_]\w*)\s*:\s*([^)]+)\)/.exec(trimmed))) {
          let vType = m[1].trim();
          const vName = m[2];
          const containerExpr = m[3].trim();
          if (vType.startsWith('auto')) {
            const cType = inferExprType(containerExpr, norm, flatSymbols, classMap, imports);
            vType = extractElementType(cType) || 'auto';
          }
          const col = Math.max(1, line.indexOf(vName) + 1);
          addDecl({
            name: vName,
            kind: 'variable',
            type: vType,
            inferred: m[1].includes('auto'),
            detail: `(local) ${vType} ${vName}`,
            doc: `Range-for variable (line ${lineNum}).`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + vName.length },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + vName.length },
            children: [],
          }, parentChildren);
        }
        // Variable / Field declarations (handles multiple semicolon-separated statements on one line)
        else {
          for (const rawStmt of trimmed.split(';')) {
            const stmt = rawStmt.trim();
            if (!stmt) continue;
            m = /^(?:static\s+|const\s+|constexpr\s+)*((?:std::)?[A-Za-z_]\w*(?:<[^>;]+>)?\s*[*&]*)\s+([A-Za-z_]\w*)(?:\s*(?:=|\(|\{)\s*(.+))?$/.exec(stmt);
            if (!m) continue;
            if (['return', 'delete', 'throw', 'case', 'goto', 'else', 'using', 'typedef', 'if', 'while', 'for', 'switch'].includes(m[1].trim())) continue;
            let vType = m[1].trim();
            const vName = m[2];
            const initExpr = (m[3] || '').trim();
            const isAuto = /^auto\b/.test(vType);
            if (isAuto && initExpr) {
              vType = inferExprType(initExpr, norm, flatSymbols, classMap, imports);
            }
            const col = Math.max(1, line.indexOf(vName) + 1);
            const inClassOnly = currentParent && currentParent.cls && currentParent.node.kind !== 'function' && currentParent.node.kind !== 'method';
            if (inClassOnly) {
              currentParent.cls.members.set(vName, mkProp(vName, vType, `Field of ${currentParent.cls.name} (line ${lineNum}).`, currentParent.cls.name));
            }
            addDecl({
              name: vName,
              kind: inClassOnly ? 'property' : 'variable',
              type: vType,
              inferred: isAuto && vType !== 'auto',
              detail: `(${inClassOnly ? 'field' : 'variable'}) ${vType} ${vName}`,
              doc: `Declared at line ${lineNum}.`,
              containerName,
              range: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + vName.length },
              selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + vName.length },
              children: [],
            }, parentChildren);
          }
        }

        // Update brace depth
        for (const ch of codeOnly) {
          if (ch === '{') braceDepth++;
          else if (ch === '}') {
            braceDepth = Math.max(0, braceDepth - 1);
            while (scopeStack.length > 0 && braceDepth < scopeStack[scopeStack.length - 1].depth) {
              const popped = scopeStack.pop();
              popped.node.range.endLineNumber = lineNum;
              popped.node.range.endColumn = line.length + 1;
            }
          }
        }
      }
    } else {
      // JavaScript / TypeScript lightweight symbol & scope index (complements Monaco TS worker for Breadcrumbs/Outline/Trace)
      let braceDepth = 0;
      const scopeStack = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNum = i + 1;
        const codeOnly = line.replace(/\/\/.*$/, '').replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');
        const trimmed = codeOnly.trim();
        if (!trimmed) continue;

        const currentParent = scopeStack.length > 0 ? scopeStack[scopeStack.length - 1] : null;
        const parentChildren = currentParent ? currentParent.node.children : symbols;
        const containerName = currentParent ? currentParent.node.name : '';

        let m;
        if ((m = /^(?:export\s+)?(?:abstract\s+)?(?:class|interface|type)\s+([A-Za-z_$][\w$]*)/.exec(trimmed))) {
          const name = m[1];
          const isType = trimmed.includes('interface ') || trimmed.includes('type ');
          const col = line.indexOf(name) + 1;
          const clsInfo = { name, base: '', members: new Map() };
          classMap.set(name, clsInfo);
          const node = {
            name,
            kind: isType ? 'type' : 'class',
            type: name,
            detail: `(${isType ? 'interface/type' : 'class'}) ${name}`,
            doc: `Declared at line ${lineNum}.`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: 1, endLineNumber: lineNum, endColumn: line.length + 1 },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + name.length },
            children: [],
          };
          addDecl(node, parentChildren);
          if (codeOnly.includes('{')) scopeStack.push({ depth: braceDepth + 1, node, cls: clsInfo });
        } else if ((m = /^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)(?:\s*:\s*([^{]+))?/.exec(trimmed))) {
          const name = m[1];
          const paramsRaw = m[2].trim();
          const retType = (m[3] || 'any').trim();
          const col = line.indexOf(name) + 1;
          const params = parseParamList(paramsRaw);
          const node = {
            name,
            kind: 'function',
            type: 'function',
            returnType: retType,
            params,
            paramsStr: paramsRaw,
            detail: `(function) ${name}(${paramsRaw}): ${retType}`,
            doc: `Declared at line ${lineNum}.`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: 1, endLineNumber: lineNum, endColumn: line.length + 1 },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + name.length },
            children: [],
          };
          addDecl(node, parentChildren);
          for (const p of params) {
            if (!p.name) continue;
            const pType = p.label.includes(':') ? p.label.split(':')[1].split('=')[0].trim() : 'any';
            const pCol = Math.max(1, line.indexOf(p.name, col) + 1);
            addDecl({
              name: p.name,
              kind: 'variable',
              type: pType,
              detail: `(parameter) ${p.label}`,
              doc: `Parameter of \`${name}\` (line ${lineNum}).`,
              containerName: name,
              range: { startLineNumber: lineNum, startColumn: pCol, endLineNumber: lineNum, endColumn: pCol + p.name.length },
              selectionRange: { startLineNumber: lineNum, startColumn: pCol, endLineNumber: lineNum, endColumn: pCol + p.name.length },
              children: [],
            }, node.children);
          }
          if (codeOnly.includes('{')) scopeStack.push({ depth: braceDepth + 1, node, cls: null });
        } else if ((m = /^(?:export\s+)?(const|let|var)\s+([A-Za-z_$][\w$]*)(?:\s*:\s*([^=;]+))?(?:\s*=\s*(.+))?/.exec(trimmed))) {
          const vName = m[2];
          const annType = (m[3] || '').trim();
          const initRaw = (m[4] || '').replace(/;$/, '').trim();
          const isArrowFn = /=>/.test(initRaw);
          const t = annType || (isArrowFn ? 'function' : inferExprType(initRaw, norm, flatSymbols, classMap, imports));
          const col = line.indexOf(vName) + 1;
          const node = {
            name: vName,
            kind: isArrowFn ? 'function' : 'variable',
            type: t,
            inferred: !annType && t !== 'any',
            detail: `(${m[1]}) ${vName}: ${t}`,
            doc: `Declared at line ${lineNum}.`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + vName.length },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + vName.length },
            children: [],
          };
          addDecl(node, parentChildren);
          if (isArrowFn && codeOnly.includes('{')) scopeStack.push({ depth: braceDepth + 1, node, cls: null });
        } else if (currentParent?.cls && (m = /^(?:async\s+)?([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*\{/.exec(trimmed)) && !['if', 'while', 'for', 'switch', 'catch'].includes(m[1])) {
          const name = m[1];
          const paramsRaw = m[2].trim();
          const col = line.indexOf(name) + 1;
          const node = {
            name,
            kind: 'method',
            type: 'function',
            params: parseParamList(paramsRaw),
            paramsStr: paramsRaw,
            detail: `(method) ${currentParent.cls.name}.${name}(${paramsRaw})`,
            doc: `Method of \`${currentParent.cls.name}\` (line ${lineNum}).`,
            containerName,
            range: { startLineNumber: lineNum, startColumn: 1, endLineNumber: lineNum, endColumn: line.length + 1 },
            selectionRange: { startLineNumber: lineNum, startColumn: col, endLineNumber: lineNum, endColumn: col + name.length },
            children: [],
          };
          addDecl(node, parentChildren);
          currentParent.cls.members.set(name, mkFn(name, paramsRaw, 'any', node.doc, 'method', currentParent.cls.name));
          scopeStack.push({ depth: braceDepth + 1, node, cls: currentParent.cls });
        } else if (currentParent?.cls && (m = /this\.([A-Za-z_$][\w$]*)\s*=\s*([^;]+)/.exec(trimmed))) {
          const fName = m[1];
          const fType = inferExprType(m[2].trim(), norm, flatSymbols, classMap, imports);
          currentParent.cls.members.set(fName, mkProp(fName, fType, `Property of ${currentParent.cls.name}.`, currentParent.cls.name));
        }

        for (const ch of codeOnly) {
          if (ch === '{') braceDepth++;
          else if (ch === '}') {
            braceDepth = Math.max(0, braceDepth - 1);
            while (scopeStack.length > 0 && braceDepth < scopeStack[scopeStack.length - 1].depth) {
              const popped = scopeStack.pop();
              popped.node.range.endLineNumber = lineNum;
              popped.node.range.endColumn = line.length + 1;
            }
          }
        }
      }
    }

    return {
      language: norm,
      symbols,
      flatSymbols,
      allDecls,
      classMap,
      imports,
      usingNamespaceStd,
    };
  }

  // --------------------------------------------------------------------------
  // 8. EXPRESSION TYPE INFERENCE ENGINE (LITERALS, CALLS, INDEXING, CHAINS)
  // --------------------------------------------------------------------------
  function inferExprType(exprRaw, lang, flatSymbols, classMap, imports) {
    const norm = normalizeLang(lang);
    let expr = String(exprRaw || '').trim();
    if (!expr) return norm === 'python' ? 'Any' : norm === 'cpp' ? 'auto' : 'any';

    // Strip outer balanced parentheses: `(1)` -> `1`, `("abc")` -> `"abc"`
    while (expr.startsWith('(') && expr.endsWith(')') && isSingleBalancedGroup(expr, '(', ')')) {
      expr = expr.slice(1, -1).trim();
    }

    // Chained expression evaluation: `a.b().c`
    const segs = splitChainSegments(expr, norm);
    if (segs.length > 1) {
      let curType = inferSingleSegmentType(segs[0].text, norm, flatSymbols, classMap, imports);
      for (let i = 1; i < segs.length; i++) {
        curType = resolveMemberReturnType(curType, segs[i].text, norm, classMap);
      }
      return curType;
    }

    return inferSingleSegmentType(expr, norm, flatSymbols, classMap, imports);
  }

  function isSingleBalancedGroup(str, openCh, closeCh) {
    let depth = 0;
    let inStr = null;
    for (let i = 0; i < str.length; i++) {
      const c = str[i];
      if (inStr) {
        if (c === '\\') { i++; continue; }
        if (c === inStr) inStr = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
      if (c === openCh) depth++;
      else if (c === closeCh) {
        depth--;
        if (depth === 0 && i < str.length - 1) return false;
      }
    }
    return depth === 0;
  }

  function inferSingleSegmentType(seg, norm, flatSymbols, classMap, imports) {
    const s = seg.trim();
    if (!s) return norm === 'python' ? 'Any' : 'any';

    // Indexing / subscript: `arr[0]` or `s[0:2]`
    const indexMatch = /^(.+)\[([^\]]*)\]$/.exec(s);
    if (indexMatch && !s.startsWith('[')) {
      const baseType = inferExprType(indexMatch[1], norm, flatSymbols, classMap, imports);
      const idxArg = indexMatch[2];
      if (norm === 'python' && idxArg.includes(':')) return baseType; // slice preserves container type
      if (baseType === 'str' || baseType === 'String' || baseType === 'string') return baseType;
      if (baseType === 'std::string' || baseType === 'string') return 'char';
      const el = extractElementType(baseType);
      if (el) return el;
      return norm === 'python' ? 'Any' : 'any';
    }

    if (norm === 'python') {
      if (s.startsWith('[') && s.endsWith(']')) {
        const inner = s.slice(1, -1).trim();
        if (!inner) return 'list';
        if (/^["']/.test(inner)) return 'list[str]';
        if (/^-?\d+\b/.test(inner)) return 'list[int]';
        return 'list';
      }
      if (/^(?:[fFrRuU]{0,2})(?:"""[\s\S]*"""|'''[\s\S]*'''|"[^"]*"|'[^']*')$/.test(s)) return 'str';
      if (/^[bB](?:"[^"]*"|'[^']*')$/.test(s)) return 'bytes';
      if (s.startsWith('{') && s.endsWith('}')) {
        if (s === '{}' || s.includes(':')) return 'dict';
        return 'set';
      }
      if (s.startsWith('(') && s.endsWith(')') && s.includes(',')) return 'tuple';
      if (/^-?\d+$/.test(s) || /^0[xXbBoO][0-9a-fA-F_]+$/.test(s)) return 'int';
      if (/^-?\d+\.\d*$/.test(s) || /^-?\d*\.\d+$/.test(s)) return 'float';
      if (s === 'True' || s === 'False') return 'bool';
      if (s === 'None') return 'None';

      // Call expressions: `deque()`, `Counter()`, `str(...)`, `list(...)`, `ListNode(...)`, user `fn(...)`
      const callM = /^([A-Za-z_]\w*)\s*\([\s\S]*\)$/.exec(s);
      if (callM) {
        const fnName = callM[1];
        if (PYTHON_TYPES[fnName]) return fnName;
        const builtin = PYTHON_BUILTINS.find((b) => b.name === fnName);
        if (builtin) return builtin.returnType;
        if (classMap.has(fnName)) return fnName;
        const sym = flatSymbols.get(fnName);
        if (sym?.returnType) return sym.returnType;
        const imp = imports.get(fnName);
        if (imp?.member && PYTHON_TYPES[imp.member]) return imp.member;
        return 'Any';
      }

      // Identifier
      if (imports.has(s)) {
        const imp = imports.get(s);
        return imp.member ? (PYTHON_TYPES[imp.member] ? imp.member : `module:${imp.module}`) : `module:${imp.module}`;
      }
      if (PYTHON_MODULES[s]) return `module:${s}`;
      const sym = flatSymbols.get(s);
      if (sym) return sym.type;
      return 'Any';
    }

    if (norm === 'cpp') {
      // C++ temporary constructor / brace-init: `std::vector<int>{1, 2}` or `std::string("hi")`
      const ctorM = /^((?:std::)?[A-Za-z_]\w*(?:<[^>]+>)?)\s*(?:\([^)]*\)|\{[^}]*\})$/.exec(s);
      if (ctorM) return ctorM[1];
      const newM = /^new\s+((?:std::)?[A-Za-z_]\w*(?:<[^>]+>)?)/.exec(s);
      if (newM) return `${newM[1]}*`;
      if (/^"[^"]*"$/.test(s)) return 'std::string';
      if (/^'.'$/.test(s)) return 'char';
      if (/^-?\d+$/.test(s)) return 'int';
      if (/^-?\d+\.\d+f?$/.test(s)) return 'double';
      if (s === 'true' || s === 'false') return 'bool';
      if (s === 'nullptr') return 'nullptr_t';

      // Function call
      const callM = /^((?:std::)?[A-Za-z_]\w*)\s*\([\s\S]*\)$/.exec(s);
      if (callM) {
        const fnName = callM[1];
        const shortFn = fnName.replace(/^std::/, '');
        const stdItem = CPP_STD_NAMESPACE.find((x) => x.name === shortFn);
        if (stdItem) return stdItem.returnType;
        const sym = flatSymbols.get(shortFn);
        if (sym?.returnType) return sym.returnType;
        return 'auto';
      }

      const sym = flatSymbols.get(s);
      if (sym) return sym.type;
      if (s === 'std') return 'namespace:std';
      return 'auto';
    }

    // JavaScript / TypeScript
    if (s.startsWith('[') && s.endsWith(']')) return 'Array';
    if (/^(?:"[^"]*"|'[^']*'|`[^`]*`)$/.test(s)) return 'String';
    if (/^-?\d+(\.\d*)?$/.test(s) || s === 'Infinity' || s === 'NaN') return 'Number';
    if (s === 'true' || s === 'false') return 'Boolean';
    if (/^\/.+\/[gimsuy]*$/.test(s)) return 'RegExp';
    if (/^new\s+([A-Za-z_$][\w$]*)/.test(s)) {
      return /^new\s+([A-Za-z_$][\w$]*)/.exec(s)[1];
    }
    if (s.startsWith('{') && s.endsWith('}')) return 'Object';
    if (['Math', 'JSON', 'console', 'Object'].includes(s)) return s;
    if (s === 'Array') return 'ArrayStatic';
    if (s === 'Number') return 'NumberStatic';
    const callM = /^([A-Za-z_$][\w$]*)\s*\([\s\S]*\)$/.exec(s);
    if (callM) {
      const fn = callM[1];
      if (['String', 'Number', 'Boolean', 'Array', 'Map', 'Set', 'RegExp', 'Date'].includes(fn)) return fn;
      const sym = flatSymbols.get(fn);
      if (sym?.returnType && sym.returnType !== 'any') return sym.returnType;
      return 'any';
    }
    const sym = flatSymbols.get(s);
    if (sym) return sym.type;
    return 'any';
  }

  function resolveMemberReturnType(ownerType, memberSeg, norm, classMap) {
    const isCall = /\([\s\S]*\)$/.test(memberSeg);
    const memberName = memberSeg.replace(/\([\s\S]*\)$/, '').trim();
    const members = getMembersForType(ownerType, norm, classMap);
    const found = members.find((m) => m.name === memberName);
    if (found) {
      if (found.returnType === 'T' || found.returnType === 'T&' || found.returnType === 'T*' || found.returnType === 'V' || found.returnType === 'V&') {
        return extractElementType(ownerType) || found.returnType;
      }
      return found.returnType;
    }
    return norm === 'python' ? 'Any' : norm === 'cpp' ? 'auto' : (isCall ? 'any' : 'any');
  }

  function getMembersForType(typeName, norm, classMap) {
    const clean = stripGenerics(typeName);
    if (!clean) return [];

    if (norm === 'python') {
      if (clean.startsWith('module:')) {
        return PYTHON_MODULES[clean.slice(7)] || [];
      }
      if (classMap && classMap.has(clean)) {
        const cls = classMap.get(clean);
        const list = [...cls.members.values()];
        if (cls.base && (classMap.has(cls.base) || PYTHON_TYPES[cls.base])) {
          list.push(...getMembersForType(cls.base, norm, classMap));
        }
        return list;
      }
      if (PYTHON_TYPES[clean]) return PYTHON_TYPES[clean];
      if (clean === 'Array') return PYTHON_TYPES.list;
      if (clean === 'String') return PYTHON_TYPES.str;
      if (clean === 'Object' || clean === 'Map') return PYTHON_TYPES.dict;
      if (clean === 'Set') return PYTHON_TYPES.set;
      if (clean === 'Number') return PYTHON_TYPES.int;
      return [];
    }

    if (norm === 'cpp') {
      if (clean === 'namespace:std' || clean === 'std') return CPP_STD_NAMESPACE;
      if (classMap && classMap.has(clean)) {
        const cls = classMap.get(clean);
        const list = [...cls.members.values()];
        if (cls.base) list.push(...getMembersForType(cls.base, norm, classMap));
        return list;
      }
      if (CPP_TYPES[clean]) return CPP_TYPES[clean];
      if (CPP_TYPES[`std::${clean}`]) return CPP_TYPES[`std::${clean}`];
      return [];
    }

    // JS / TS
    if (classMap && classMap.has(clean)) {
      return [...classMap.get(clean).members.values()];
    }
    return getJsTypeMembers(clean);
  }

  // --------------------------------------------------------------------------
  // 9. REFERENCES, DOCUMENT HIGHLIGHT & RENAME ENGINE
  // --------------------------------------------------------------------------
  function findAllOccurrences(code, word, lang) {
    if (!word || !/^[A-Za-z_$][\w$]*$/.test(word)) return [];
    const norm = normalizeLang(lang);
    const lines = String(code || '').split('\n');
    const results = [];
    let inBlockComment = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let inStr = null;
      let j = 0;
      while (j < line.length) {
        const ch = line[j];
        const next = line[j + 1];
        if (inBlockComment) {
          if (ch === '*' && next === '/') { inBlockComment = false; j += 2; continue; }
          j++;
          continue;
        }
        if (inStr) {
          if (ch === '\\') { j += 2; continue; }
          if (ch === inStr) inStr = null;
          j++;
          continue;
        }
        if (norm === 'python' && ch === '#') break;
        if (norm !== 'python' && ch === '/' && next === '/') break;
        if (norm !== 'python' && ch === '/' && next === '*') { inBlockComment = true; j += 2; continue; }
        if (ch === '"' || ch === "'" || (ch === '`' && norm !== 'python')) { inStr = ch; j++; continue; }

        if (/[A-Za-z_$]/.test(ch)) {
          const start = j;
          while (j < line.length && /[A-Za-z0-9_$]/.test(line[j])) j++;
          const tok = line.slice(start, j);
          if (tok === word) {
            const afterRest = line.slice(j).trimStart();
            const isWrite = /^=(?!=)/.test(afterRest) || /^\+\+|^--/.test(afterRest);
            results.push({
              range: {
                startLineNumber: i + 1,
                startColumn: start + 1,
                endLineNumber: i + 1,
                endColumn: j + 1,
              },
              isWrite,
            });
          }
          continue;
        }
        j++;
      }
    }
    return results;
  }

  // --------------------------------------------------------------------------
  // 10. COMPLETION, HOVER, SIGNATURE HELP, DEFINITION, INLAY HINTS, FORMATTER
  // --------------------------------------------------------------------------
  function getCompletions(code, offset, lang, extraCtx = {}) {
    const norm = normalizeLang(lang);
    const before = String(code || '').slice(0, offset);
    const analysis = analyzeDocument(code, norm);

    // Special case: C++ `#include <...`
    if (norm === 'cpp') {
      const incM = /#include\s*<([A-Za-z0-9_]*)$/.exec(before);
      if (incM) {
        const pfx = incM[1].toLowerCase();
        return {
          mode: 'include',
          prefix: pfx,
          items: CPP_HEADERS.filter((h) => !pfx || h.startsWith(pfx)).map((h) => ({
            label: h,
            kind: 'module',
            detail: `C++ Standard Header <${h}>`,
            doc: `Standard C++ library header \`<${h}>\`.`,
            insert: `${h}>`,
          })),
        };
      }
    }

    // Special case: Python `import ...` / `from mod import ...`
    if (norm === 'python') {
      const fromM = /\bfrom\s+([A-Za-z_]\w*)\s+import\s+([A-Za-z_0-9]*)$/.exec(before);
      if (fromM && PYTHON_MODULES[fromM[1]]) {
        const pfx = fromM[2].toLowerCase();
        return {
          mode: 'import',
          prefix: pfx,
          items: PYTHON_MODULES[fromM[1]]
            .filter((m) => !pfx || m.name.toLowerCase().includes(pfx))
            .map(toCompletionItem),
        };
      }
      const impM = /\b(?:import|from)\s+([A-Za-z_0-9]*)$/.exec(before);
      if (impM) {
        const pfx = impM[1].toLowerCase();
        return {
          mode: 'import',
          prefix: pfx,
          items: Object.keys(PYTHON_MODULES)
            .filter((mod) => !pfx || mod.startsWith(pfx))
            .map((mod) => ({
              label: mod,
              kind: 'module',
              detail: `Python stdlib module '${mod}'`,
              doc: `Standard library module \`${mod}\`.`,
              insert: mod,
            })),
        };
      }
    }

    // Case A: Member / Namespace Access (`[].inc`, `''.strip`, `(1).toString`, `std::`, `curr->`)
    const access = extractMemberAccess(before, norm);
    if (access) {
      const pool = [];
      const seen = new Set();
      const push = (item) => {
        if (!item || !item.label || seen.has(item.label)) return;
        seen.add(item.label);
        pool.push(item);
      };

      // C++ `std::` namespace
      if (norm === 'lua' && access) {
      const recv = String(access.receiverExpr || '').trim();
      const modMembers = LUA_MODULES[recv];
      if (modMembers && access.operator === '.') {
        const filtered = modMembers
          .filter((m) => !access.prefix || m.name.toLowerCase().startsWith(access.prefix.toLowerCase()))
          .map((m) => ({
            label: m.name, kind: m.kind, detail: m.signature, doc: m.doc,
            insert: m.kind === 'method' ? `${m.name}()` : m.name, priority: 1,
          }));
        return { mode: 'member', prefix: access.prefix || '', items: filtered };
      }
      if (access.operator === ':') {
        const filtered = LUA_MODULES.string
          .filter((m) => !access.prefix || m.name.toLowerCase().startsWith(access.prefix.toLowerCase()))
          .map((m) => ({
            label: m.name, kind: 'method', detail: m.signature, doc: m.doc,
            insert: `${m.name}()`, priority: 1,
          }));
        return { mode: 'member', prefix: access.prefix || '', items: filtered };
      }
      const rtShape = extraCtx && extraCtx.runtimeShapes && extraCtx.runtimeShapes[recv];
      const varInfo = analysis.variables && analysis.variables.get(recv);
      const keys = new Set([...(rtShape?.keys || []), ...(varInfo?.ownKeys || [])]);
      if (keys.size > 0) {
        const items = Array.from(keys)
          .filter((k) => !access.prefix || k.toLowerCase().startsWith(access.prefix.toLowerCase()))
          .map((k) => ({
            label: k, kind: 'property', detail: `(lua table field) ${recv}.${k}`,
            doc: `Field \`${k}\` on Lua table \`${recv}\`.`, insert: k, priority: 1,
          }));
        return { mode: 'member', prefix: access.prefix || '', items };
      }
    }
    if (norm === 'cpp' && access.operator === '::') {
        if (access.receiverExpr === 'std') {
          CPP_STD_NAMESPACE.forEach((m) => push(toCompletionItem(m)));
        } else if (analysis.classMap.has(access.receiverExpr)) {
          [...analysis.classMap.get(access.receiverExpr).members.values()].forEach((m) => push(toCompletionItem(m)));
        } else if (CPP_TYPES[access.receiverExpr]) {
          CPP_TYPES[access.receiverExpr].forEach((m) => push(toCompletionItem(m)));
        }
      } else {
        // Resolve expression type!
        const recvType = inferExprType(access.receiverExpr, norm, analysis.flatSymbols, analysis.classMap, analysis.imports);
        const members = getMembersForType(recvType, norm, analysis.classMap);
        members.forEach((m) => {
          const item = toCompletionItem(m);
          // For JS `1.toString`, rewrite `1.toS` -> `(1).toString` via additional replace metadata
          if (access.isNumericDotFix) {
            item.numericDotFix = {
              rawNum: access.rawNum,
              replaceStartOffset: access.replaceStartOffset,
            };
          }
          push(item);
        });

        // Enrich with live runtime trace shapes (CodeArena Web Worker)
        if (extraCtx.runtimeShapes && /^[A-Za-z_$][\w$]*$/.test(access.receiverExpr)) {
          const shape = extraCtx.runtimeShapes[access.receiverExpr];
          if (shape) {
            (shape.ownKeys || []).forEach((k) => {
              push({
                label: k,
                kind: 'property',
                detail: `(runtime ${shape.protoType || shape.type || 'object'}) .${k}`,
                doc: `Observed at runtime on \`${access.receiverExpr}\` during execution trace.`,
                insert: k,
              });
            });
            const rtMembers = getMembersForType(shape.protoType || shape.type || '', norm, analysis.classMap);
            rtMembers.forEach((m) => push(toCompletionItem(m)));
          }
        }
      }

      const pfx = access.prefix.toLowerCase();
      const starts = pool.filter((it) => !pfx || it.label.toLowerCase().startsWith(pfx));
      const contains = pfx
        ? pool.filter((it) => !it.label.toLowerCase().startsWith(pfx) && it.label.toLowerCase().includes(pfx))
        : [];
      return {
        mode: 'member',
        operator: access.operator,
        receiverExpr: access.receiverExpr,
        prefix: access.prefix,
        isNumericDotFix: access.isNumericDotFix,
        items: [...starts, ...contains],
      };
    }

    // Case B: Lexical Scope + Globals + Keywords
    const wordM = /[A-Za-z_$][A-Za-z0-9_$]*$/.exec(before);
    const prefix = wordM ? wordM[0] : '';
    const pfx = prefix.toLowerCase();
    const items = [];
    const seen = new Set();
    const push = (it) => {
      if (!it || !it.label || seen.has(it.label)) return;
      seen.add(it.label);
      items.push(it);
    };

    // 1. User-declared symbols in current document (variables, functions, classes, structs, params)
    for (const sym of analysis.flatSymbols.values()) {
      push({
        label: sym.name,
        kind: sym.kind,
        detail: sym.detail,
        doc: sym.doc,
        insert: sym.name,
        priority: 1,
      });
    }

    // 2. Runtime trace variables
    if (extraCtx.runtimeShapes) {
      for (const [vName, shape] of Object.entries(extraCtx.runtimeShapes)) {
        push({
          label: vName,
          kind: 'variable',
          detail: `(runtime) ${vName}: ${shape.protoType || shape.type || 'any'}`,
          doc: `Observed in CodeArena execution trace.`,
          insert: vName,
          priority: 1,
        });
      }
    }

    // 3. Language globals, stdlib & keywords
    if (norm === 'python') {
      PYTHON_BUILTINS.forEach((b) => push({ ...toCompletionItem(b), priority: 2 }));
      Object.keys(PYTHON_MODULES).forEach((mod) => push({
        label: mod,
        kind: 'module',
        detail: `(stdlib module) ${mod}`,
        doc: `Python standard library module \`${mod}\`.`,
        insert: mod,
        priority: 3,
      }));
      PYTHON_KEYWORDS.forEach((kw) => push({
        label: kw,
        kind: 'keyword',
        detail: `keyword · ${kw}`,
        doc: `Python keyword \`${kw}\`.`,
        insert: kw,
        priority: 4,
      }));
    } else if (norm === 'lua') {
      LUA_BUILTINS.forEach((b) => push({ ...toCompletionItem(b), priority: 2 }));
      Object.keys(LUA_MODULES).forEach((mod) => push({
        label: mod, kind: 'module', detail: `(lua stdlib) ${mod}`,
        doc: `Lua 5.4 standard library \`${mod}\` (${LUA_MODULES[mod].length} members).`,
        insert: mod, priority: 2,
      }));
      LUA_KEYWORDS.forEach((kw) => push({
        label: kw, kind: 'keyword', detail: `keyword · ${kw}`,
        doc: `Lua 5.4 keyword \`${kw}\`.`, insert: kw, priority: 4,
      }));
    } else if (norm === 'cpp') {
      push({ label: 'std', kind: 'module', detail: 'namespace std', doc: 'C++ Standard Library namespace.', insert: 'std', priority: 2 });
      push({ label: 'ListNode', kind: 'struct', detail: 'struct ListNode { int val; ListNode* next; }', doc: 'CodeArena linked-list node.', insert: 'ListNode', priority: 2 });
      push({ label: 'TreeNode', kind: 'struct', detail: 'struct TreeNode { int val; TreeNode* left; TreeNode* right; }', doc: 'CodeArena binary tree node.', insert: 'TreeNode', priority: 2 });
      CPP_STD_NAMESPACE.forEach((item) => {
        if (analysis.usingNamespaceStd) {
          push({ ...toCompletionItem(item), priority: 2 });
        } else {
          push({
            label: `std::${item.name}`,
            kind: item.kind,
            detail: item.signature,
            doc: item.doc,
            insert: `std::${item.name}`,
            priority: 3,
          });
        }
      });
      CPP_KEYWORDS.forEach((kw) => push({
        label: kw,
        kind: 'keyword',
        detail: `keyword · ${kw}`,
        doc: `C++ keyword/type \`${kw}\`.`,
        insert: kw,
        priority: 4,
      }));
    } else {
      // JS/TS globals (for non-Monaco fallback; Monaco's TS worker already provides complete lib.es2022)
      const jsGlobals = [
        'Array', 'Object', 'String', 'Number', 'Boolean', 'Map', 'Set', 'WeakMap', 'WeakSet',
        'Math', 'JSON', 'Date', 'RegExp', 'Promise', 'Error', 'Symbol', 'BigInt', 'console',
        'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'structuredClone', 'Infinity', 'NaN', 'undefined',
        'ListNode', 'TreeNode', 'describe', 'it', 'test', 'expect', 'gen',
      ];
      jsGlobals.forEach((g) => push({
        label: g,
        kind: /^[A-Z]/.test(g) ? 'class' : 'function',
        detail: `global · ${g}`,
        doc: `Global identifier \`${g}\`.`,
        insert: g,
        priority: 2,
      }));
    }

    const starts = items.filter((it) => !pfx || it.label.toLowerCase().startsWith(pfx));
    const contains = pfx
      ? items.filter((it) => !it.label.toLowerCase().startsWith(pfx) && it.label.toLowerCase().includes(pfx))
      : [];
    return { mode: 'scope', prefix, items: [...starts, ...contains] };
  }

  function toCompletionItem(m) {
    return {
      label: m.name,
      kind: m.kind,
      detail: m.signature,
      doc: m.doc,
      insert: m.name,
      params: m.params,
      returnType: m.returnType,
    };
  }

  function getBeforeWordStart(line, column) {
    let idx = Math.max(0, Math.min(line.length, column - 1));
    while (idx > 0 && /[A-Za-z0-9_$]/.test(line[idx - 1])) idx--;
    return line.slice(0, idx);
  }

  function getHoverInfo(code, lineNumber, column, word, lang) {
    const norm = normalizeLang(lang);
    const analysis = analyzeDocument(code, norm);
    const lines = String(code || '').split('\n');
    const line = lines[lineNumber - 1] || '';
    const beforeWord = getBeforeWordStart(line, column);

    // Check if word is a member access (`expr.word` or `expr->word` or `std::word`)
    const access = extractMemberAccess(beforeWord + word, norm);
    if (access && access.prefix === word) {
      if (norm === 'cpp' && access.operator === '::' && access.receiverExpr === 'std') {
        const found = CPP_STD_NAMESPACE.find((x) => x.name === word);
        if (found) return formatHover(found.signature, found.doc, norm);
      }
      const recvType = inferExprType(access.receiverExpr, norm, analysis.flatSymbols, analysis.classMap, analysis.imports);
      const members = getMembersForType(recvType, norm, analysis.classMap);
      const found = members.find((m) => m.name === word);
      if (found) return formatHover(found.signature, found.doc, norm);
    }

    // Local declaration
    if (analysis.flatSymbols.has(word)) {
      const sym = analysis.flatSymbols.get(word);
      return formatHover(sym.detail, sym.doc, norm);
    }

    // Builtins / stdlib globals
    if (norm === 'python') {
      const b = PYTHON_BUILTINS.find((x) => x.name === word);
      if (b) return formatHover(b.signature, b.doc, 'python');
      if (PYTHON_MODULES[word]) {
        return formatHover(`(module) ${word}`, `Python standard library module \`${word}\` (${PYTHON_MODULES[word].length} exported symbols).`, 'python');
      }
    } else if (norm === 'lua') {
      const b = LUA_BUILTINS.find((x) => x.name === word);
      if (b) return formatHover(b.signature, b.doc, 'lua');
      if (LUA_MODULES[word]) {
        return formatHover(`(lua stdlib) ${word}`, `Lua 5.4 standard library \`${word}\` (${LUA_MODULES[word].length} members).`, 'lua');
      }
      for (const [, members] of Object.entries(LUA_MODULES)) {
        const hit = members.find((m) => m.name === word);
        if (hit) return formatHover(hit.signature, hit.doc, 'lua');
      }
    } else if (norm === 'cpp') {
      const s = CPP_STD_NAMESPACE.find((x) => x.name === word);
      if (s) return formatHover(s.signature, s.doc, 'cpp');
      if (word === 'ListNode') return formatHover('struct ListNode { int val; ListNode* next; }', 'CodeArena linked-list node tracked by the Visual Memory Debugger.', 'cpp');
      if (word === 'TreeNode') return formatHover('struct TreeNode { int val; TreeNode* left; TreeNode* right; }', 'CodeArena binary tree node.', 'cpp');
    }

    return null;
  }

  function formatHover(signature, doc, lang) {
    const fence = lang === 'cpp' ? 'cpp' : lang === 'python' ? 'python' : lang === 'lua' ? 'lua' : 'typescript';
    const parts = [`\`\`\`${fence}\n${signature}\n\`\`\``];
    if (doc) parts.push(doc);
    return parts;
  }

  function getSignatureHelp(code, offset, lang) {
    const norm = normalizeLang(lang);
    const before = String(code || '').slice(0, offset);

    // Walk backward to find the enclosing unclosed `(` and count commas at depth 0
    let depth = 0;
    let activeParameter = 0;
    let openParenIdx = -1;
    let inStr = null;

    for (let i = before.length - 1; i >= 0; i--) {
      const ch = before[i];
      if (inStr) {
        if (ch === inStr && before[i - 1] !== '\\') inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'" || (ch === '`' && norm !== 'python')) {
        inStr = ch;
        continue;
      }
      if (ch === ')' || ch === ']' || ch === '}') depth++;
      else if (ch === '(' || ch === '[' || ch === '{') {
        if (depth === 0) {
          if (ch === '(') openParenIdx = i;
          break;
        }
        depth--;
      } else if (ch === ',' && depth === 0) {
        activeParameter++;
      }
    }

    if (openParenIdx < 0) return null;

    const callHead = before.slice(0, openParenIdx).trimEnd();
    const analysis = analyzeDocument(code, norm);

    // Case 1: Method / member call: `expr.method(` or `std::sort(`
    const access = extractMemberAccess(callHead, norm);
    let callable = null;
    if (access && access.prefix) {
      if (norm === 'cpp' && access.operator === '::' && access.receiverExpr === 'std') {
        callable = CPP_STD_NAMESPACE.find((x) => x.name === access.prefix);
      } else {
        const recvType = inferExprType(access.receiverExpr, norm, analysis.flatSymbols, analysis.classMap, analysis.imports);
        const members = getMembersForType(recvType, norm, analysis.classMap);
        callable = members.find((m) => m.name === access.prefix);
      }
    } else {
      // Case 2: Direct function / constructor call: `len(`, `range(`, `solve(`
      const fnM = /([A-Za-z_$][\w$]*)$/.exec(callHead);
      if (fnM) {
        const fnName = fnM[1];
        if (analysis.flatSymbols.has(fnName)) {
          const sym = analysis.flatSymbols.get(fnName);
          if (sym.params) {
            callable = {
              signature: sym.detail,
              doc: sym.doc,
              params: sym.params,
            };
          }
        }
        if (!callable && norm === 'python') {
          callable = norm === 'lua'
        ? (LUA_BUILTINS.find((b) => b.name === fnName) ||
           Object.entries(LUA_MODULES).flatMap(([m, list]) => list.map((it) => ({ ...it, fullName: `${m}.${it.name}` }))).find((it) => it.fullName === fnName || it.name === fnName))
        : PYTHON_BUILTINS.find((b) => b.name === fnName);
        }
        if (!callable && norm === 'cpp') {
          callable = CPP_STD_NAMESPACE.find((s) => s.name === fnName);
        }
      }
    }

    if (!callable || !callable.params) return null;
    return {
      signatures: [
        {
          label: callable.signature,
          documentation: callable.doc || '',
          parameters: callable.params.map((p) => ({ label: p.label })),
        },
      ],
      activeSignature: 0,
      activeParameter: Math.min(activeParameter, Math.max(0, callable.params.length - 1)),
    };
  }

  function getDefinition(code, lineNumber, column, word, lang) {
    const norm = normalizeLang(lang);
    const analysis = analyzeDocument(code, norm);

    // 1. Local symbol definition in current document
    if (analysis.flatSymbols.has(word)) {
      const sym = analysis.flatSymbols.get(word);
      return {
        isStdlib: false,
        range: sym.selectionRange || sym.range,
      };
    }

    // 2. Virtual stdlib definition (builtins.pyi / stl.hpp / lib.es2022.d.ts)
    const stdlib = getVirtualStdlib(norm);
    const lines = String(code || '').split('\n');
    const line = lines[lineNumber - 1] || '';
    const beforeWord = getBeforeWordStart(line, column);
    const access = extractMemberAccess(beforeWord + word, norm);

    if (access && access.prefix === word) {
      const recvType = stripGenerics(inferExprType(access.receiverExpr, norm, analysis.flatSymbols, analysis.classMap, analysis.imports));
      const directKey = `${recvType}.${word}`;
      const modKey = recvType.startsWith('module:') ? `${recvType.slice(7)}.${word}` : directKey;
      const targetLine = stdlib.index.get(modKey) || stdlib.index.get(directKey) || stdlib.index.get(`std::${word}`);
      if (targetLine) {
        return {
          isStdlib: true,
          stdlib,
          lineNumber: targetLine,
        };
      }
    }

    const globalLine = stdlib.index.get(word) || stdlib.index.get(`std::${word}`);
    if (globalLine) {
      return {
        isStdlib: true,
        stdlib,
        lineNumber: globalLine,
      };
    }

    return null;
  }

  function getInlayHints(code, lang) {
    const norm = normalizeLang(lang);
    const analysis = analyzeDocument(code, norm);
    const hints = [];

    // Show inferred type hints on unannotated Python variables and C++ `auto` variables
    for (const decl of analysis.allDecls) {
      if (decl.inferred && decl.kind === 'variable' && decl.type && !['Any', 'any', 'auto'].includes(decl.type)) {
        hints.push({
          lineNumber: decl.selectionRange.endLineNumber,
          column: decl.selectionRange.endColumn,
          label: `: ${decl.type}`,
          kind: 'type',
          tooltip: `Inferred type: ${decl.type}`,
        });
      }
    }
    return hints.slice(0, 60);
  }

  function getFoldingRanges(code, lang) {
    const norm = normalizeLang(lang);
    const lines = String(code || '').split('\n');
    const ranges = [];

    if (norm === 'python') {
      const stack = [];
      for (let i = 0; i < lines.length; i++) {
        const trimmed = lines[i].replace(/#.*$/, '').trim();
        if (!trimmed) continue;
        const indent = (/^(\s*)/.exec(lines[i])[1] || '').replace(/\t/g, '    ').length;
        while (stack.length > 0 && indent <= stack[stack.length - 1].indent) {
          const top = stack.pop();
          if (i - 1 > top.start) {
            ranges.push({ start: top.start + 1, end: i });
          }
        }
        if (trimmed.endsWith(':')) {
          stack.push({ indent, start: i });
        }
      }
      while (stack.length > 0) {
        const top = stack.pop();
        if (lines.length - 1 > top.start) {
          ranges.push({ start: top.start + 1, end: lines.length });
        }
      }
    } else {
      const stack = [];
      for (let i = 0; i < lines.length; i++) {
        const clean = lines[i].replace(/\/\/.*$/, '').replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');
        for (const ch of clean) {
          if (ch === '{') stack.push(i + 1);
          else if (ch === '}' && stack.length > 0) {
            const start = stack.pop();
            if (i + 1 > start) ranges.push({ start, end: i + 1 });
          }
        }
      }
    }
    return ranges;
  }

  function formatDocument(code, lang, tabSize = 2) {
    const norm = normalizeLang(lang);
    const lines = String(code || '').replace(/\r\n/g, '\n').split('\n');
    const unit = ' '.repeat(norm === 'python' ? Math.max(2, tabSize) : Math.max(2, tabSize));

    if (norm === 'python') {
      // Preserve logical indentation while converting tabs to spaces & trimming trailing spaces
      const pyUnit = ' '.repeat(tabSize === 2 ? 2 : 4);
      return lines
        .map((l) => l.replace(/\t/g, pyUnit).replace(/[ \t]+$/g, ''))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n');
    }

    if (norm === 'lua') {
      let depth = 0;
      const formatted = [];
      for (let i = 0; i < lines.length; i++) {
        const trimmed = lines[i].trim();
        if (!trimmed) {
          if (formatted.length > 0 && formatted[formatted.length - 1] !== '') formatted.push('');
          continue;
        }
        const codeOnly = trimmed.replace(/--.*$/, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""');
        const dedentBefore = /^(?:end\b|else\b|elseif\b|until\b|\})/.test(codeOnly);
        if (dedentBefore) depth = Math.max(0, depth - 1);
        formatted.push(`${unit.repeat(depth)}${trimmed}`);
        const opensBlock =
          /\b(?:function|then|do|repeat)\b/.test(codeOnly) ||
          /\{\s*$/.test(codeOnly);
        const closesSameLine =
          /\bend\b/.test(codeOnly) || /\buntil\b/.test(codeOnly) || /^\s*\}/.test(codeOnly);
        if (opensBlock && !closesSameLine) {
          depth++;
        } else if (/^(?:else\b|elseif\b)/.test(codeOnly) && !/\bend\b/.test(codeOnly)) {
          depth++;
        }
      }
      return formatted.join('\n').replace(/\n+$/, '\n');
    }

    // Brace-based formatter for JS / TS / C++
    let depth = 0;
    const formatted = [];
    let inBlockComment = false;

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const trimmed = raw.trim();
      if (!trimmed) {
        if (formatted.length > 0 && formatted[formatted.length - 1] !== '') {
          formatted.push('');
        }
        continue;
      }

      if (inBlockComment) {
        formatted.push(`${unit.repeat(depth)} ${trimmed}`);
        if (trimmed.includes('*/')) inBlockComment = false;
        continue;
      }
      if (trimmed.startsWith('/*') && !trimmed.includes('*/')) {
        inBlockComment = true;
        formatted.push(`${unit.repeat(depth)}${trimmed}`);
        continue;
      }

      const codeOnly = trimmed.replace(/\/\/.*$/, '').replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');
      const leadingClose = /^[\}\])]/.test(codeOnly) || /^(?:case\b|default\b|public:|private:|protected:)/.test(codeOnly);
      const lineDepth = Math.max(0, leadingClose ? depth - 1 : depth);
      formatted.push(`${unit.repeat(lineDepth)}${trimmed}`);

      let opens = 0;
      let closes = 0;
      for (const ch of codeOnly) {
        if (ch === '{') opens++;
        else if (ch === '}') closes++;
      }
      depth = Math.max(0, depth + opens - closes);
    }

    return formatted.join('\n').replace(/\n+$/, '\n');
  }

  // --------------------------------------------------------------------------
  // EXPORT PUBLIC API
  // --------------------------------------------------------------------------
  global.CodeArenaLangEngines = {
    normalizeLang,
    analyzeDocument,
    extractMemberAccess,
    inferExprType,
    getMembersForType,
    getCompletions,
    getHoverInfo,
    getSignatureHelp,
    getDefinition,
    findAllOccurrences,
    getInlayHints,
    getFoldingRanges,
    formatDocument,
    getVirtualStdlib,
    introspectJsRuntime,
    PYTHON_TYPES,
    PYTHON_BUILTINS,
    PYTHON_MODULES,
    CPP_TYPES,
    CPP_STD_NAMESPACE,
    LUA_BUILTINS,
    LUA_MODULES,
    LUA_KEYWORDS,
  };
})(window);
