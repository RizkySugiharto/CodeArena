// ============================================================================
// @code-arena/testkit — Production-Grade Isomorphic Test Suite Generator,
// TypeScript Typechecker, Acorn AST Structure Validator & Display Formatter
// Works identically in Browser, Web Worker, and Node.js.
// ============================================================================
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof root !== 'undefined' && root) {
    root.CodeArenaTestKit = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_SUITE_TIME_LIMITS = {
    basic: 50,
    complex: 150,
    random: 100,
  };

  const VALID_SUITES = ['Basic', 'Complex', 'Random'];
  const MAX_REPEAT_COUNT = 50;
  const MAX_TOTAL_TESTS = 150;
  const MAX_SUITE_TESTS = 60;

  const FORBIDDEN_IDENTIFIERS = new Set([
    'window',
    'self',
    'globalThis',
    'global',
    'document',
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'EventSource',
    'importScripts',
    'eval',
    'Function',
    'process',
    'require',
    'module',
    'exports',
    '__dirname',
    '__filename',
    'Buffer',
    'localStorage',
    'sessionStorage',
    'indexedDB',
    'navigator',
    'location',
    'postMessage',
    'Worker',
    'SharedWorker',
    'Deno',
    'Bun',
    'setTimeout',
    'setInterval',
    'setImmediate',
    'queueMicrotask',
  ]);

  const FORBIDDEN_PROPERTIES = new Set(['__proto__', 'constructor', 'prototype']);

  // --------------------------------------------------------------------------
  // 1. Ambient TypeScript Declarations (@code-arena/testkit + Safe ES Sandbox)
  // --------------------------------------------------------------------------
  const TESTKIT_DTS = `
// @code-arena/testkit v1.0 — Public Creator API Declarations
type SuiteName = 'Basic' | 'Complex' | 'Random';

interface ExpectCaseSpec {
  /** Positional arguments passed to the solver's function in order. */
  args: unknown[];
  /**
   * Expected return value. Omit (or leave undefined) to automatically
   * compute the expected output from your case's Reference Solution.
   */
  expected?: unknown;
  /** Optional override for parameter names shown in the test display. */
  paramNames?: string[];
  /** Optional custom formatted input display string. */
  inputDisplay?: string;
  /** Optional custom formatted expected display string. */
  expectedDisplay?: string;
  /** Optional per-test performance time limit override in milliseconds (5–5000). */
  timeLimitMs?: number;
  /** Optional labels for categorizing edge cases (e.g. ['boundary', 'negative']). */
  tags?: string[];
}

interface ArrayGenOptions {
  /** Ensure all generated elements are distinct. */
  unique?: boolean;
  /** Sort output ascending (true / 'asc') or descending ('desc'). */
  sorted?: boolean | 'asc' | 'desc';
}

interface StringArrayGenOptions extends ArrayGenOptions {
  minWordLength?: number;
  maxWordLength?: number;
  charset?: string;
}

interface GraphEdgeOptions {
  directed?: boolean;
  weighted?: boolean;
  minWeight?: number;
  maxWeight?: number;
  allowSelfLoops?: boolean;
}

interface TestKitGen {
  /** Random integer in inclusive range [min, max]. */
  int(min: number, max: number): number;
  /** Random floating-point number in [min, max] rounded to decimals (default 2). */
  float(min: number, max: number, decimals?: number): number;
  /** Random boolean with given probability of true (default 0.5). */
  bool(probability?: number): boolean;
  /** Random string with length in [minLen, maxLen] drawn from charset (default a-z). */
  string(minLen: number, maxLen: number, charset?: string): string;
  /** Random lowercase word with length in [minLen, maxLen]. */
  word(minLen?: number, maxLen?: number): string;
  /** Random space-separated sentence with word count in [minWords, maxWords]. */
  sentence(minWords?: number, maxWords?: number): string;
  /** Single random character from charset (default a-z). */
  char(charset?: string): string;
  /** Random alphanumeric string [a-zA-Z0-9]. */
  alphaNumeric(minLen: number, maxLen: number): string;
  /** Random binary string ('0' and '1'). */
  binaryString(minLen: number, maxLen: number): string;
  /** Pick a random element from a non-empty array. */
  choice<T>(items: readonly T[]): T;
  /** Return a shuffled shallow copy of an array. */
  shuffle<T>(items: readonly T[]): T[];
  /** Generate an array of length [minLen, maxLen] using itemFactory. */
  array<T>(itemFactory: (index: number) => T, minLen: number, maxLen: number, options?: ArrayGenOptions): T[];
  /** Generate an array of random integers. */
  intArray(minLen: number, maxLen: number, minVal?: number, maxVal?: number, options?: ArrayGenOptions): number[];
  /** Generate an array of unique integers of exact length count. */
  uniqueInts(count: number, minVal: number, maxVal: number, options?: { sorted?: boolean | 'asc' | 'desc' }): number[];
  /** Generate an array of random strings. */
  stringArray(minLen: number, maxLen: number, options?: StringArrayGenOptions): string[];
  /** Generate a 2D matrix of dimensions rows x cols. */
  matrix<T>(rows: number, cols: number, itemFactory: (r: number, c: number) => T): T[][];
  /** Generate a plain object from a record of value factory functions. */
  record<T extends Record<string, () => unknown>>(shape: T): { [K in keyof T]: ReturnType<T[K]> };
  /** Generate a fixed-length tuple from factory functions. */
  tuple<T extends Array<() => unknown>>(...factories: T): { [K in keyof T]: T[K] extends () => infer R ? R : never };
  /** Generate either itemFactory() or null with nullProbability (default 0.25). */
  nullable<T>(itemFactory: () => T, nullProbability?: number): T | null;
  /** Generate a sorted [low, high] integer pair within [min, max]. */
  sortedPair(min: number, max: number): [number, number];
  /** Generate a list of graph edges [u, v] or [u, v, w]. */
  graphEdges(nodeCount: number, edgeCount: number, options?: GraphEdgeOptions): number[][];
  /** Raw seeded PRNG float in [0, 1). */
  random(): number;
}

interface TestKitAssert {
  ok(condition: unknown, message?: string): void;
}

/** Declare one of the three required suites: 'Basic', 'Complex', or 'Random'. */
declare function describe(suite: SuiteName, fn: () => void): void;
/** Register a named test case inside a describe(...) suite. */
declare function it(name: string, fn: () => void): void;
/** Alias for it(name, fn). */
declare function test(name: string, fn: () => void): void;
/** Repeat a test-generating callback count times (1 to 50). */
declare function repeat(count: number, fn: (index: number) => void): void;
/** Register the test case inputs and optional expected value inside an it(...) block. */
declare function expectCase(spec: ExpectCaseSpec): void;
/** Seeded deterministic random value generator library. */
declare const gen: TestKitGen;
/** Assertion helper for verifying invariants inside test generators. */
declare const assert: TestKitAssert;
`.trim();

  // Curated allowlist of safe, pure modules permitted in CodeArena test generators
  // (both bare names and node: prefix). Host/IO built-ins (fs, child_process, net,
  // http, os, vm, worker_threads, module, process) and external packages stay blocked.
  const ALLOWED_IMPORT_MODULES = new Set([
    '@code-arena/testkit',
    '@codearena/testkit',
    'assert',
    'node:assert',
    'node:assert/strict',
    'util',
    'node:util',
    'path',
    'node:path',
    'node:path/posix',
    'url',
    'node:url',
    'buffer',
    'node:buffer',
    'crypto',
    'node:crypto',
  ]);

  const TESTKIT_MODULES_DTS = `
declare module '@code-arena/testkit' {
  export type {
    SuiteName,
    ExpectCaseSpec,
    ArrayGenOptions,
    StringArrayGenOptions,
    GraphEdgeOptions,
    TestKitGen,
    TestKitAssert,
  };
  export { describe, it, test, repeat, expectCase, gen, assert };
  const _default: {
    describe: typeof describe;
    it: typeof it;
    test: typeof test;
    repeat: typeof repeat;
    expectCase: typeof expectCase;
    gen: typeof gen;
    assert: typeof assert;
  };
  export default _default;
}

declare module '@codearena/testkit' {
  export * from '@code-arena/testkit';
  import _aliasDefault from '@code-arena/testkit';
  export default _aliasDefault;
}

declare module 'assert' {
  export function ok(value: unknown, message?: string): void;
  export function strictEqual<T>(actual: unknown, expected: T, message?: string): void;
  export function notStrictEqual(actual: unknown, expected: unknown, message?: string): void;
  export function deepStrictEqual<T>(actual: unknown, expected: T, message?: string): void;
  export function notDeepStrictEqual(actual: unknown, expected: unknown, message?: string): void;
  export function equal(actual: unknown, expected: unknown, message?: string): void;
  export function deepEqual(actual: unknown, expected: unknown, message?: string): void;
  export function throws(fn: () => unknown, message?: string | RegExp): void;
  export function doesNotThrow(fn: () => unknown, message?: string): void;
  export function fail(message?: string): never;
  const _assert: {
    (value: unknown, message?: string): void;
    ok: typeof ok;
    strictEqual: typeof strictEqual;
    notStrictEqual: typeof notStrictEqual;
    deepStrictEqual: typeof deepStrictEqual;
    notDeepStrictEqual: typeof notDeepStrictEqual;
    equal: typeof equal;
    deepEqual: typeof deepEqual;
    throws: typeof throws;
    doesNotThrow: typeof doesNotThrow;
    fail: typeof fail;
  };
  export default _assert;
}
declare module 'node:assert' {
  export * from 'assert';
  import _default from 'assert';
  export default _default;
}
declare module 'node:assert/strict' {
  export * from 'assert';
  import _default from 'assert';
  export default _default;
}

declare module 'util' {
  export function isDeepStrictEqual(val1: unknown, val2: unknown): boolean;
  export function format(format?: unknown, ...param: unknown[]): string;
  const _util: {
    isDeepStrictEqual: typeof isDeepStrictEqual;
    format: typeof format;
  };
  export default _util;
}
declare module 'node:util' {
  export * from 'util';
  import _default from 'util';
  export default _default;
}

declare module 'path' {
  export const sep: string;
  export const delimiter: string;
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
  export function normalize(path: string): string;
  export function basename(path: string, suffix?: string): string;
  export function dirname(path: string): string;
  export function extname(path: string): string;
  export function isAbsolute(path: string): boolean;
  export function parse(path: string): { root: string; dir: string; base: string; ext: string; name: string };
  const _path: {
    sep: string;
    delimiter: string;
    join: typeof join;
    resolve: typeof resolve;
    normalize: typeof normalize;
    basename: typeof basename;
    dirname: typeof dirname;
    extname: typeof extname;
    isAbsolute: typeof isAbsolute;
    parse: typeof parse;
  };
  export default _path;
}
declare module 'node:path' {
  export * from 'path';
  import _default from 'path';
  export default _default;
}
declare module 'node:path/posix' {
  export * from 'path';
  import _default from 'path';
  export default _default;
}

declare module 'url' {
  export class URL {
    constructor(input: string, base?: string);
    href: string;
    origin: string;
    protocol: string;
    host: string;
    hostname: string;
    port: string;
    pathname: string;
    search: string;
    hash: string;
    readonly searchParams: URLSearchParams;
    toString(): string;
  }
  export class URLSearchParams {
    constructor(init?: string | Record<string, string> | Array<[string, string]>);
    append(name: string, value: string): void;
    delete(name: string): void;
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string): boolean;
    set(name: string, value: string): void;
    toString(): string;
  }
  const _url: { URL: typeof URL; URLSearchParams: typeof URLSearchParams };
  export default _url;
}
declare module 'node:url' {
  export * from 'url';
  import _default from 'url';
  export default _default;
}

declare module 'buffer' {
  export interface SafeBuffer {
    readonly length: number;
    readonly [index: number]: number;
    toString(encoding?: 'utf8' | 'utf-8' | 'hex' | 'base64'): string;
    slice(start?: number, end?: number): SafeBuffer;
    equals(other: SafeBuffer): boolean;
  }
  export interface SafeBufferConstructor {
    from(value: string | ArrayLike<number>, encoding?: 'utf8' | 'utf-8' | 'hex' | 'base64'): SafeBuffer;
    alloc(size: number, fill?: number): SafeBuffer;
    concat(list: SafeBuffer[]): SafeBuffer;
    byteLength(value: string, encoding?: 'utf8' | 'utf-8' | 'hex' | 'base64'): number;
    isBuffer(obj: unknown): obj is SafeBuffer;
  }
  export const Buffer: SafeBufferConstructor;
  const _buffer: { Buffer: SafeBufferConstructor };
  export default _buffer;
}
declare module 'node:buffer' {
  export * from 'buffer';
  import _default from 'buffer';
  export default _default;
}

declare module 'crypto' {
  export function randomUUID(): string;
  export function randomInt(max: number): number;
  export function randomInt(min: number, max: number): number;
  export function createHash(algorithm: string): {
    update(data: string): { digest(encoding?: 'hex' | 'base64'): string };
  };
  const _crypto: {
    randomUUID: typeof randomUUID;
    randomInt: typeof randomInt;
    createHash: typeof createHash;
  };
  export default _crypto;
}
declare module 'node:crypto' {
  export * from 'crypto';
  import _default from 'crypto';
  export default _default;
}
`.trim();

  // Compact safe ES2022 standard library subset for ultra-fast noLib TypeScript semantic checking
  const SAFE_ES_LIB_DTS = `
type PropertyKey = string | number | symbol;
type Partial<T> = { [P in keyof T]?: T[P] };
type Required<T> = { [P in keyof T]-?: T[P] };
type Readonly<T> = { readonly [P in keyof T]: T[P] };
type Record<K extends keyof any, T> = { [P in K]: T };
type Pick<T, K extends keyof T> = { [P in K]: T[P] };
type Omit<T, K extends keyof any> = Pick<T, Exclude<keyof T, K>>;
type Exclude<T, U> = T extends U ? never : T;
type Extract<T, U> = T extends U ? T : never;
type NonNullable<T> = T & {};
type ReturnType<T extends (...args: any) => any> = T extends (...args: any) => infer R ? R : any;
type Parameters<T extends (...args: any) => any> = T extends (...args: infer P) => any ? P : never;

interface Boolean { valueOf(): boolean; }
interface BooleanConstructor { new(value?: any): Boolean; <T>(value?: T): boolean; }
declare var Boolean: BooleanConstructor;

interface Function { apply(this: Function, thisArg: any, argArray?: any): any; call(this: Function, thisArg: any, ...argArray: any[]): any; bind(this: Function, thisArg: any, ...argArray: any[]): any; readonly length: number; readonly name: string; }
interface IArguments { [index: number]: any; length: number; }
interface Object { toString(): string; valueOf(): Object; hasOwnProperty(v: PropertyKey): boolean; }
interface ObjectConstructor {
  keys(o: object): string[];
  values<T>(o: { [s: string]: T } | ArrayLike<T>): T[];
  values(o: {}): any[];
  entries<T>(o: { [s: string]: T } | ArrayLike<T>): [string, T][];
  entries(o: {}): [string, any][];
  fromEntries<T = any>(entries: Iterable<readonly [PropertyKey, T]>): { [k: string]: T };
  assign<T extends {}, U>(target: T, source: U): T & U;
  assign(target: object, ...sources: any[]): any;
  freeze<T>(o: T): Readonly<T>;
  is(value1: any, value2: any): boolean;
}
declare var Object: ObjectConstructor;

interface SymbolConstructor {
  readonly iterator: unique symbol;
}
declare var Symbol: SymbolConstructor;

interface IteratorResult<T> { done?: boolean; value: T; }
interface Iterator<T> { next(): IteratorResult<T>; }
interface Iterable<T> { [Symbol.iterator](): Iterator<T>; }
interface IterableIterator<T> extends Iterator<T> { [Symbol.iterator](): IterableIterator<T>; }
interface ArrayLike<T> { readonly length: number; readonly [n: number]: T; }

interface ReadonlyArray<T> extends Iterable<T> {
  readonly length: number;
  readonly [n: number]: T;
  [Symbol.iterator](): IterableIterator<T>;
  concat(...items: (T | ReadonlyArray<T>)[]): T[];
  join(separator?: string): string;
  slice(start?: number, end?: number): T[];
  indexOf(searchElement: T, fromIndex?: number): number;
  lastIndexOf(searchElement: T, fromIndex?: number): number;
  includes(searchElement: T, fromIndex?: number): boolean;
  every(predicate: (value: T, index: number, array: readonly T[]) => unknown): boolean;
  some(predicate: (value: T, index: number, array: readonly T[]) => unknown): boolean;
  forEach(callbackfn: (value: T, index: number, array: readonly T[]) => void): void;
  map<U>(callbackfn: (value: T, index: number, array: readonly T[]) => U): U[];
  filter<S extends T>(predicate: (value: T, index: number, array: readonly T[]) => value is S): S[];
  filter(predicate: (value: T, index: number, array: readonly T[]) => unknown): T[];
  reduce(callbackfn: (previousValue: T, currentValue: T, currentIndex: number, array: readonly T[]) => T): T;
  reduce<U>(callbackfn: (previousValue: U, currentValue: T, currentIndex: number, array: readonly T[]) => U, initialValue: U): U;
  find(predicate: (value: T, index: number, obj: readonly T[]) => unknown): T | undefined;
  findIndex(predicate: (value: T, index: number, obj: readonly T[]) => unknown): number;
  flat<D extends number = 1>(depth?: D): any[];
  flatMap<U>(callback: (value: T, index: number, array: readonly T[]) => U | ReadonlyArray<U>): U[];
  at(index: number): T | undefined;
}

interface Array<T> extends ReadonlyArray<T> {
  length: number;
  [n: number]: T;
  push(...items: T[]): number;
  pop(): T | undefined;
  shift(): T | undefined;
  unshift(...items: T[]): number;
  reverse(): T[];
  sort(compareFn?: (a: T, b: T) => number): this;
  splice(start: number, deleteCount?: number, ...items: T[]): T[];
  fill(value: T, start?: number, end?: number): this;
}
interface ArrayConstructor {
  new(arrayLength?: number): any[];
  new<T>(arrayLength: number): T[];
  new<T>(...items: T[]): T[];
  (arrayLength?: number): any[];
  isArray(arg: any): arg is any[];
  from<T>(arrayLike: ArrayLike<T> | Iterable<T>): T[];
  from<T, U>(arrayLike: ArrayLike<T> | Iterable<T>, mapfn: (v: T, k: number) => U): U[];
  of<T>(...items: T[]): T[];
}
declare var Array: ArrayConstructor;

interface String extends Iterable<string> {
  readonly length: number;
  readonly [index: number]: string;
  [Symbol.iterator](): IterableIterator<string>;
  charAt(pos: number): string;
  charCodeAt(index: number): number;
  codePointAt(pos: number): number | undefined;
  concat(...strings: string[]): string;
  indexOf(searchString: string, position?: number): number;
  lastIndexOf(searchString: string, position?: number): number;
  includes(searchString: string, position?: number): boolean;
  startsWith(searchString: string, position?: number): boolean;
  endsWith(searchString: string, endPosition?: number): boolean;
  slice(start?: number, end?: number): string;
  substring(start: number, end?: number): string;
  substr(from: number, length?: number): string;
  split(separator: string | RegExp, limit?: number): string[];
  toLowerCase(): string;
  toUpperCase(): string;
  trim(): string;
  trimStart(): string;
  trimEnd(): string;
  repeat(count: number): string;
  padStart(maxLength: number, fillString?: string): string;
  padEnd(maxLength: number, fillString?: string): string;
  replace(searchValue: string | RegExp, replaceValue: string | ((substring: string, ...args: any[]) => string)): string;
  replaceAll(searchValue: string | RegExp, replaceValue: string): string;
  match(matcher: string | RegExp): string[] | null;
  at(index: number): string | undefined;
}
interface StringConstructor {
  (value?: any): string;
  fromCharCode(...codes: number[]): string;
  fromCodePoint(...codePoints: number[]): string;
}
declare var String: StringConstructor;

interface Number {
  toString(radix?: number): string;
  toFixed(fractionDigits?: number): string;
  toPrecision(precision?: number): string;
  valueOf(): number;
}
interface NumberConstructor {
  (value?: any): number;
  readonly MAX_SAFE_INTEGER: number;
  readonly MIN_SAFE_INTEGER: number;
  readonly MAX_VALUE: number;
  readonly MIN_VALUE: number;
  readonly EPSILON: number;
  readonly POSITIVE_INFINITY: number;
  readonly NEGATIVE_INFINITY: number;
  isFinite(number: unknown): boolean;
  isInteger(number: unknown): boolean;
  isNaN(number: unknown): boolean;
  isSafeInteger(number: unknown): boolean;
  parseInt(string: string, radix?: number): number;
  parseFloat(string: string): number;
}
declare var Number: NumberConstructor;

interface Math {
  readonly E: number;
  readonly PI: number;
  readonly LN2: number;
  readonly SQRT2: number;
  abs(x: number): number;
  acos(x: number): number;
  asin(x: number): number;
  atan(x: number): number;
  atan2(y: number, x: number): number;
  ceil(x: number): number;
  clz32(x: number): number;
  cos(x: number): number;
  exp(x: number): number;
  floor(x: number): number;
  hypot(...values: number[]): number;
  imul(x: number, y: number): number;
  log(x: number): number;
  log2(x: number): number;
  log10(x: number): number;
  max(...values: number[]): number;
  min(...values: number[]): number;
  pow(x: number, y: number): number;
  random(): number;
  round(x: number): number;
  sign(x: number): number;
  sin(x: number): number;
  sqrt(x: number): number;
  tan(x: number): number;
  trunc(x: number): number;
}
declare var Math: Math;

interface JSON {
  parse(text: string): any;
  stringify(value: any, replacer?: any, space?: string | number): string;
}
declare var JSON: JSON;

interface RegExp {
  test(string: string): boolean;
  exec(string: string): string[] | null;
  readonly source: string;
  readonly flags: string;
}
interface RegExpConstructor {
  new(pattern: string | RegExp, flags?: string): RegExp;
  (pattern: string | RegExp, flags?: string): RegExp;
}
declare var RegExp: RegExpConstructor;

interface Set<T> extends Iterable<T> {
  readonly size: number;
  add(value: T): this;
  clear(): void;
  delete(value: T): boolean;
  forEach(callbackfn: (value: T, value2: T, set: Set<T>) => void): void;
  has(value: T): boolean;
  values(): IterableIterator<T>;
}
interface SetConstructor { new<T = any>(values?: readonly T[] | Iterable<T> | null): Set<T>; }
declare var Set: SetConstructor;

interface Map<K, V> extends Iterable<[K, V]> {
  readonly size: number;
  clear(): void;
  delete(key: K): boolean;
  forEach(callbackfn: (value: V, key: K, map: Map<K, V>) => void): void;
  get(key: K): V | undefined;
  has(key: K): boolean;
  set(key: K, value: V): this;
  keys(): IterableIterator<K>;
  values(): IterableIterator<V>;
  entries(): IterableIterator<[K, V]>;
}
interface MapConstructor { new<K = any, V = any>(entries?: readonly (readonly [K, V])[] | null): Map<K, V>; }
declare var Map: MapConstructor;

interface Error { name: string; message: string; stack?: string; }
interface ErrorConstructor { new(message?: string): Error; (message?: string): Error; }
declare var Error: ErrorConstructor;

declare function parseInt(string: string, radix?: number): number;
declare function parseFloat(string: string): number;
declare function isNaN(number: number): boolean;
declare function isFinite(number: number): boolean;
declare const Infinity: number;
declare const NaN: number;
declare const undefined: undefined;
`.trim();

  // --------------------------------------------------------------------------
  // 2. Seeded Deterministic PRNG & Typed `gen` Factory
  // --------------------------------------------------------------------------
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    if (seed === undefined || seed === null || String(seed).trim() === '') {
      const randomSeed = `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
      return createRng(randomSeed);
    }
    let state = hashSeed(seed) || 1;
    return function nextFloat() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createGen(seed) {
    const rng = createRng(seed);
    const LOWER = 'abcdefghijklmnopqrstuvwxyz';
    const ALPHANUM = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const WORDS = [
      'alpha', 'bravo', 'delta', 'echo', 'focus', 'graph', 'heap', 'index',
      'kernel', 'logic', 'matrix', 'node', 'orbit', 'pixel', 'queue', 'radar',
      'stack', 'token', 'union', 'vector', 'worker', 'yield', 'zero', 'code',
      'arena', 'trace', 'parse', 'shift', 'merge', 'split', 'prime', 'cache',
    ];

    function int(min, max) {
      const lo = Math.ceil(Number.isFinite(min) ? min : 0);
      const hi = Math.floor(Number.isFinite(max) ? max : 100);
      const a = Math.min(lo, hi);
      const b = Math.max(lo, hi);
      return a + Math.floor(rng() * (b - a + 1));
    }

    function float(min, max, decimals) {
      const lo = Number.isFinite(min) ? min : 0;
      const hi = Number.isFinite(max) ? max : 100;
      const d = Number.isInteger(decimals) && decimals >= 0 && decimals <= 8 ? decimals : 2;
      const a = Math.min(lo, hi);
      const b = Math.max(lo, hi);
      const factor = Math.pow(10, d);
      return Math.round((a + rng() * (b - a)) * factor) / factor;
    }

    function bool(probability) {
      const p = Number.isFinite(probability) ? Math.max(0, Math.min(1, probability)) : 0.5;
      return rng() < p;
    }

    function char(charset) {
      const chars = typeof charset === 'string' && charset.length > 0 ? charset : LOWER;
      return chars[Math.floor(rng() * chars.length)];
    }

    function string(minLen, maxLen, charset) {
      const chars = typeof charset === 'string' && charset.length > 0 ? charset : LOWER;
      const len = Math.max(0, Math.min(500, int(minLen ?? 3, maxLen ?? 10)));
      let out = '';
      for (let i = 0; i < len; i++) {
        out += chars[Math.floor(rng() * chars.length)];
      }
      return out;
    }

    function word(minLen, maxLen) {
      if (minLen === undefined && maxLen === undefined) {
        return WORDS[Math.floor(rng() * WORDS.length)];
      }
      return string(minLen ?? 3, maxLen ?? 8, LOWER);
    }

    function sentence(minWords, maxWords) {
      const count = Math.max(1, Math.min(40, int(minWords ?? 2, maxWords ?? 6)));
      const parts = [];
      for (let i = 0; i < count; i++) {
        parts.push(WORDS[Math.floor(rng() * WORDS.length)]);
      }
      return parts.join(' ');
    }

    function alphaNumeric(minLen, maxLen) {
      return string(minLen, maxLen, ALPHANUM);
    }

    function binaryString(minLen, maxLen) {
      return string(minLen, maxLen, '01');
    }

    function choice(items) {
      if (!Array.isArray(items) || items.length === 0) {
        throw new Error('gen.choice(items) requires a non-empty array.');
      }
      return items[Math.floor(rng() * items.length)];
    }

    function shuffle(items) {
      if (!Array.isArray(items)) {
        throw new Error('gen.shuffle(items) requires an array.');
      }
      const copy = items.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    }

    function applySort(arr, sorted) {
      if (!sorted) return arr;
      const desc = sorted === 'desc';
      return arr.sort((a, b) => {
        if (typeof a === 'number' && typeof b === 'number') {
          return desc ? b - a : a - b;
        }
        const sa = String(a);
        const sb = String(b);
        return desc ? sb.localeCompare(sa) : sa.localeCompare(sb);
      });
    }

    function array(itemFactory, minLen, maxLen, options) {
      if (typeof itemFactory !== 'function') {
        throw new Error('gen.array(itemFactory, minLen, maxLen) requires a factory function as first argument.');
      }
      const opts = options || {};
      const len = Math.max(0, Math.min(500, int(minLen ?? 1, maxLen ?? 8)));
      const out = [];
      const seen = new Set();
      let guard = 0;
      const maxGuard = Math.max(40, len * 25);
      while (out.length < len && guard < maxGuard) {
        guard++;
        const v = itemFactory(out.length);
        if (opts.unique) {
          const key = typeof v === 'object' && v !== null ? JSON.stringify(v) : `${typeof v}:${String(v)}`;
          if (seen.has(key)) continue;
          seen.add(key);
        }
        out.push(v);
      }
      return applySort(out, opts.sorted);
    }

    function intArray(minLen, maxLen, minVal, maxVal, options) {
      const lo = minVal ?? 0;
      const hi = maxVal ?? 100;
      return array(() => int(lo, hi), minLen, maxLen, options);
    }

    function uniqueInts(count, minVal, maxVal, options) {
      const c = Math.max(0, Math.min(500, Math.floor(Number(count) || 0)));
      const opts = options || {};
      return array(() => int(minVal, maxVal), c, c, { unique: true, sorted: opts.sorted });
    }

    function stringArray(minLen, maxLen, options) {
      const opts = options || {};
      return array(
        () => string(opts.minWordLength ?? 2, opts.maxWordLength ?? 7, opts.charset),
        minLen,
        maxLen,
        opts
      );
    }

    function matrix(rows, cols, itemFactory) {
      const rCount = Math.max(0, Math.min(50, Math.floor(Number(rows) || 0)));
      const cCount = Math.max(0, Math.min(50, Math.floor(Number(cols) || 0)));
      if (typeof itemFactory !== 'function') {
        throw new Error('gen.matrix(rows, cols, itemFactory) requires a factory function.');
      }
      const out = [];
      for (let r = 0; r < rCount; r++) {
        const row = [];
        for (let c = 0; c < cCount; c++) {
          row.push(itemFactory(r, c));
        }
        out.push(row);
      }
      return out;
    }

    function record(shape) {
      if (!shape || typeof shape !== 'object' || Array.isArray(shape)) {
        throw new Error('gen.record(shape) requires an object mapping keys to factory functions.');
      }
      const out = {};
      for (const [k, factoryFn] of Object.entries(shape)) {
        out[k] = typeof factoryFn === 'function' ? factoryFn() : factoryFn;
      }
      return out;
    }

    function tuple() {
      const out = [];
      for (let i = 0; i < arguments.length; i++) {
        const fn = arguments[i];
        out.push(typeof fn === 'function' ? fn() : fn);
      }
      return out;
    }

    function nullable(itemFactory, nullProbability) {
      const p = Number.isFinite(nullProbability) ? Math.max(0, Math.min(1, nullProbability)) : 0.25;
      if (rng() < p) return null;
      return typeof itemFactory === 'function' ? itemFactory() : itemFactory;
    }

    function sortedPair(min, max) {
      const a = int(min, max);
      const b = int(min, max);
      return a <= b ? [a, b] : [b, a];
    }

    function graphEdges(nodeCount, edgeCount, options) {
      const n = Math.max(1, Math.min(100, Math.floor(Number(nodeCount) || 1)));
      const e = Math.max(0, Math.min(200, Math.floor(Number(edgeCount) || 0)));
      const opts = options || {};
      const seen = new Set();
      const edges = [];
      let guard = 0;
      while (edges.length < e && guard < e * 20 + 20) {
        guard++;
        const u = int(0, n - 1);
        const v = int(0, n - 1);
        if (!opts.allowSelfLoops && u === v) continue;
        const key = opts.directed ? `${u}->${v}` : `${Math.min(u, v)}-${Math.max(u, v)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (opts.weighted) {
          edges.push([u, v, int(opts.minWeight ?? 1, opts.maxWeight ?? 20)]);
        } else {
          edges.push([u, v]);
        }
      }
      return edges;
    }

    return Object.freeze({
      int,
      float,
      bool,
      char,
      string,
      word,
      sentence,
      alphaNumeric,
      binaryString,
      choice,
      shuffle,
      array,
      intArray,
      uniqueInts,
      stringArray,
      matrix,
      record,
      tuple,
      nullable,
      sortedPair,
      graphEdges,
      random: () => rng(),
    });
  }

  // --------------------------------------------------------------------------
  // 3. Function Signature Parser & Type-Aware Display Formatter
  // --------------------------------------------------------------------------
  function splitTopLevelCommas(str) {
    const parts = [];
    let cur = '';
    let depthParen = 0;
    let depthBracket = 0;
    let depthBrace = 0;
    let depthAngle = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '(') depthParen++;
      else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
      else if (ch === '[') depthBracket++;
      else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
      else if (ch === '{') depthBrace++;
      else if (ch === '}') depthBrace = Math.max(0, depthBrace - 1);
      else if (ch === '<') depthAngle++;
      else if (ch === '>') depthAngle = Math.max(0, depthAngle - 1);

      if (ch === ',' && depthParen === 0 && depthBracket === 0 && depthBrace === 0 && depthAngle === 0) {
        if (cur.trim()) parts.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
  }

  function parseFnSignature(sig) {
    const raw = String(sig || '').trim();
    if (!raw) return { fnName: 'solve', params: [], returnType: 'unknown' };

    const openIdx = raw.indexOf('(');
    const closeIdx = raw.lastIndexOf(')');
    if (openIdx < 0 || closeIdx < openIdx) {
      return { fnName: raw.replace(/[^a-zA-Z0-9_$]/g, '') || 'solve', params: [], returnType: 'unknown' };
    }

    const headPart = raw.slice(0, openIdx).trim();
    const fnTokens = headPart.split(/\s+/);
    const fnName = fnTokens[fnTokens.length - 1].replace(/^[*&]+/, '') || 'solve';

    const paramsStr = raw.slice(openIdx + 1, closeIdx).trim();
    const afterParen = raw.slice(closeIdx + 1).trim();
    let returnType = 'unknown';
    if (afterParen.startsWith(':')) {
      returnType = afterParen.slice(1).trim() || 'unknown';
    } else if (afterParen.startsWith('->')) {
      returnType = afterParen.slice(2).trim() || 'unknown';
    } else if (fnTokens.length > 1) {
      returnType = fnTokens.slice(0, -1).join(' ');
    }

    const params = [];
    if (paramsStr) {
      for (const token of splitTopLevelCommas(paramsStr)) {
        const cleaned = token.replace(/^\.\.\./, '').trim();
        const colonIdx = cleaned.indexOf(':');
        if (colonIdx > 0) {
          const name = cleaned.slice(0, colonIdx).replace(/\?$/, '').trim();
          const rawType = cleaned.slice(colonIdx + 1).replace(/=.*$/, '').trim();
          params.push({ name, type: rawType || 'unknown' });
        } else {
          // C++ or untyped JS style: e.g. "int n" or "std::vector<int> nums" or "nums"
          const noDefault = cleaned.replace(/=.*$/, '').trim();
          const pieces = noDefault.split(/\s+/);
          if (pieces.length >= 2) {
            const name = pieces[pieces.length - 1].replace(/^[*&]+/, '');
            const rawType = pieces.slice(0, -1).join(' ');
            params.push({ name, type: rawType });
          } else {
            params.push({ name: noDefault || `arg${params.length + 1}`, type: 'unknown' });
          }
        }
      }
    }

    return { fnName, params, returnType };
  }

  function inferRuntimeType(val) {
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    if (typeof val === 'boolean') return 'boolean';
    if (typeof val === 'number') return Number.isInteger(val) ? 'int' : 'float';
    if (typeof val === 'string') return 'string';
    if (Array.isArray(val)) {
      if (val.length === 0) return 'unknown[]';
      if (Array.isArray(val[0])) {
        const inner = val[0].length > 0 ? inferRuntimeType(val[0][0]) : 'unknown';
        return `${inner}[][]`;
      }
      const firstType = inferRuntimeType(val[0]);
      const uniform = val.every((x) => inferRuntimeType(x) === firstType);
      return uniform ? `${firstType}[]` : 'tuple';
    }
    if (typeof val === 'object') {
      if ('left' in val || 'right' in val) return 'TreeNode';
      if ('prev' in val && 'next' in val) return 'DNode';
      if ('val' in val && 'next' in val) return 'ListNode';
      const keys = Object.keys(val);
      if (keys.length === 0) return 'Record<string, never>';
      if (keys.length <= 3) {
        return `{ ${keys.map((k) => `${k}: ${inferRuntimeType(val[k])}`).join('; ')} }`;
      }
      return 'Record<string, unknown>';
    }
    return typeof val;
  }

  function formatValueDisplay(val, typeHint, maxLen) {
    const cap = maxLen || 96;
    if (val === undefined) return 'undefined';
    if (val === null) return 'null';
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    if (typeof val === 'number') {
      if (Number.isNaN(val)) return 'NaN';
      if (!Number.isFinite(val)) return val > 0 ? 'Infinity' : '-Infinity';
      return String(val);
    }
    if (typeof val === 'string') {
      if (val.length > 48) {
        return `${JSON.stringify(val.slice(0, 45) + '…')} (len=${val.length})`;
      }
      return JSON.stringify(val);
    }
    if (Array.isArray(val)) {
      // Matrix preview
      if (val.length > 0 && Array.isArray(val[0]) && val.length > 4) {
        const preview = val.slice(0, 3).map((r) => JSON.stringify(r)).join(', ');
        return `[${preview}, … (${val.length}×${val[0].length})]`;
      }
      if (val.length > 10) {
        const head = val.slice(0, 6).map((x) => JSON.stringify(x)).join(', ');
        const tail = val.slice(-2).map((x) => JSON.stringify(x)).join(', ');
        return `[${head}, …, ${tail}] (len=${val.length})`;
      }
      const raw = JSON.stringify(val);
      return raw.length > cap ? `${raw.slice(0, cap - 1)}…` : raw;
    }
    try {
      const raw = JSON.stringify(val);
      return raw.length > cap ? `${raw.slice(0, cap - 1)}…` : raw;
    } catch {
      return String(val);
    }
  }

  function formatInputDisplay(args, paramNames, paramTypes) {
    if (!Array.isArray(args) || args.length === 0) return '(no arguments)';
    return args
      .map((val, idx) => {
        const name = (paramNames && paramNames[idx]) || `arg${idx + 1}`;
        const typeStr = (paramTypes && paramTypes[idx]) || inferRuntimeType(val);
        const formatted = formatValueDisplay(val, typeStr, 80);
        return typeStr && typeStr !== 'unknown'
          ? `${name}: ${typeStr} = ${formatted}`
          : `${name} = ${formatted}`;
      })
      .join(', ');
  }

  function deepEqual(a, b) {
    if (a === b) return true;
    if (typeof a === 'number' && typeof b === 'number') {
      if (Number.isNaN(a) && Number.isNaN(b)) return true;
      return Math.abs(a - b) <= 1e-6;
    }
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (!deepEqual(a[i], b[i])) return false;
      }
      return true;
    }
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (const k of ka) {
      if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
      if (!deepEqual(a[k], b[k])) return false;
    }
    return true;
  }

  function cloneValue(val) {
    if (val === null || val === undefined || typeof val !== 'object') return val;
    if (typeof structuredClone === 'function') {
      try {
        return structuredClone(val);
      } catch {}
    }
    return JSON.parse(JSON.stringify(val));
  }

  function normalizeSuiteLimits(limits) {
    const src = limits && typeof limits === 'object' ? limits : {};
    const clamp = (v, fallback) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(5, Math.min(5000, Math.round(n)));
    };
    return {
      basic: clamp(src.basic, DEFAULT_SUITE_TIME_LIMITS.basic),
      complex: clamp(src.complex, DEFAULT_SUITE_TIME_LIMITS.complex),
      random: clamp(src.random, DEFAULT_SUITE_TIME_LIMITS.random),
    };
  }

  // --------------------------------------------------------------------------
  // 4. TypeScript Typechecking & Transpilation (with Cached Virtual Lib)
  // --------------------------------------------------------------------------
  let cachedLibSourceFile = null;
  let cachedDtsSourceFile = null;
  let cachedTsRef = null;

  function resolveTs(options) {
    if (options && options.ts) return options.ts;
    if (typeof globalThis !== 'undefined' && globalThis.ts) return globalThis.ts;
    return null;
  }

  function resolveAcorn(options) {
    if (options && options.acorn) return options.acorn;
    if (typeof globalThis !== 'undefined' && globalThis.acorn) return globalThis.acorn;
    return null;
  }

  function typecheckWithTypeScript(code, tsLib) {
    const diagnostics = [];
    if (!tsLib || typeof tsLib.createProgram !== 'function') {
      return { diagnostics, transpiledJs: null, usedTypeScript: false };
    }

    const USER_FILE = 'test-suite.ts';
    const LIB_FILE = 'safe-es.d.ts';
    const DTS_FILE = 'testkit.d.ts';
    const FULL_DTS = `${TESTKIT_DTS}\n\n${TESTKIT_MODULES_DTS}`;

    if (cachedTsRef !== tsLib) {
      cachedTsRef = tsLib;
      cachedLibSourceFile = tsLib.createSourceFile(LIB_FILE, SAFE_ES_LIB_DTS, tsLib.ScriptTarget.ES2022, true);
      cachedDtsSourceFile = tsLib.createSourceFile(DTS_FILE, FULL_DTS, tsLib.ScriptTarget.ES2022, true);
    }

    const userSourceFile = tsLib.createSourceFile(USER_FILE, code, tsLib.ScriptTarget.ES2022, true);
    const compilerOptions = {
      target: tsLib.ScriptTarget.ES2022,
      module: tsLib.ModuleKind.ESNext,
      moduleResolution: tsLib.ModuleResolutionKind ? tsLib.ModuleResolutionKind.NodeJs : 2,
      esModuleInterop: true,
      allowSyntheticDefaultImports: true,
      strict: false,
      noImplicitAny: false,
      strictNullChecks: false,
      noLib: true,
      allowJs: true,
      noEmit: false,
    };

    let emittedJs = '';
    const host = {
      getSourceFile(fileName) {
        if (fileName === USER_FILE) return userSourceFile;
        if (fileName === LIB_FILE) return cachedLibSourceFile;
        if (fileName === DTS_FILE) return cachedDtsSourceFile;
        return undefined;
      },
      writeFile(fileName, text) {
        if (fileName.endsWith('.js')) emittedJs = text;
      },
      getDefaultLibFileName: () => LIB_FILE,
      useCaseSensitiveFileNames: () => true,
      getCanonicalFileName: (f) => f,
      getCurrentDirectory: () => '',
      getNewLine: () => '\n',
      fileExists: (f) => f === USER_FILE || f === LIB_FILE || f === DTS_FILE,
      readFile: (f) => (f === USER_FILE ? code : f === LIB_FILE ? SAFE_ES_LIB_DTS : f === DTS_FILE ? FULL_DTS : undefined),
      directoryExists: () => true,
      getDirectories: () => [],
    };

    const program = tsLib.createProgram([LIB_FILE, DTS_FILE, USER_FILE], compilerOptions, host);
    const allDiags = [
      ...program.getSyntacticDiagnostics(userSourceFile),
      ...program.getSemanticDiagnostics(userSourceFile),
    ];

    for (const d of allDiags) {
      let line = 1;
      let column = 1;
      if (d.file && typeof d.start === 'number') {
        const lc = d.file.getLineAndCharacterOfPosition(d.start);
        line = lc.line + 1;
        column = lc.character + 1;
      }
      const msg = tsLib.flattenDiagnosticMessageText(d.messageText, '\n');
      diagnostics.push({
        severity: d.category === tsLib.DiagnosticCategory.Warning ? 'warning' : 'error',
        code: `TS${d.code}`,
        message: msg,
        line,
        column,
        source: 'typecheck',
      });
    }

    if (diagnostics.every((d) => d.severity !== 'error')) {
      program.emit(userSourceFile);
    }

    if (!emittedJs && typeof tsLib.transpileModule === 'function') {
      emittedJs = tsLib.transpileModule(code, {
        compilerOptions: { target: tsLib.ScriptTarget.ES2022, module: tsLib.ModuleKind.None },
      }).outputText;
    }

    return { diagnostics, transpiledJs: emittedJs, usedTypeScript: true };
  }

  // --------------------------------------------------------------------------
  // 5. Acorn AST Structure & Security Checker
  // --------------------------------------------------------------------------
  function walkAst(node, visitor, parent) {
    if (!node || typeof node !== 'object') return;
    visitor(node, parent);
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'range') continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (item && typeof item.type === 'string') walkAst(item, visitor, node);
        }
      } else if (child && typeof child.type === 'string') {
        walkAst(child, visitor, node);
      }
    }
  }

  function checkTsAstStructureAndSecurity(code, tsLib) {
    const diagnostics = [];
    const suitesFound = new Set();
    let itCount = 0;
    let expectCaseCount = 0;

    const sf = tsLib.createSourceFile('test-suite.ts', code, tsLib.ScriptTarget.ES2022, true);
    const getPos = (node) => {
      const lc = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      return { line: lc.line + 1, column: lc.character + 1 };
    };

    const hasLoopExit = (node) => {
      let found = false;
      const scan = (n) => {
        if (found) return;
        if (
          tsLib.isBreakStatement(n) ||
          tsLib.isReturnStatement(n) ||
          tsLib.isThrowStatement(n)
        ) {
          found = true;
          return;
        }
        tsLib.forEachChild(n, scan);
      };
      scan(node);
      return found;
    };

    const allowedImportedBindings = new Set();
    const visit = (node) => {
      if (tsLib.isImportDeclaration(node)) {
        const spec = node.moduleSpecifier && tsLib.isStringLiteral(node.moduleSpecifier)
          ? node.moduleSpecifier.text.trim()
          : '';
        if (!ALLOWED_IMPORT_MODULES.has(spec)) {
          const { line, column } = getPos(node);
          diagnostics.push({
            severity: 'error',
            code: 'SEC_MODULE',
            message: `Importing '${spec || 'unknown'}' is blocked for security. Allowed modules: @code-arena/testkit and safe built-ins (assert, util, path, url, buffer, crypto).`,
            line,
            column,
            source: 'security',
          });
        } else if (node.importClause) {
          if (node.importClause.name) allowedImportedBindings.add(node.importClause.name.text);
          const nb = node.importClause.namedBindings;
          if (nb) {
            if (tsLib.isNamespaceImport(nb) && nb.name) {
              allowedImportedBindings.add(nb.name.text);
            } else if (tsLib.isNamedImports(nb) && nb.elements) {
              for (const el of nb.elements) {
                if (el.name) allowedImportedBindings.add(el.name.text);
              }
            }
          }
        }
        return;
      }

      if (tsLib.isExportDeclaration(node) || tsLib.isExportAssignment(node)) {
        const { line, column } = getPos(node);
        diagnostics.push({
          severity: 'error',
          code: 'SEC_MODULE',
          message: 'export statements are not allowed inside test suite generators.',
          line,
          column,
          source: 'security',
        });
      }

      if (tsLib.isWithStatement(node)) {
        const { line, column } = getPos(node);
        diagnostics.push({
          severity: 'error',
          code: 'SEC_SYNTAX',
          message: 'with statements are blocked inside the CodeArena test sandbox.',
          line,
          column,
          source: 'security',
        });
      }

      if (tsLib.isIdentifier(node) && FORBIDDEN_IDENTIFIERS.has(node.text) && !allowedImportedBindings.has(node.text)) {
        const parent = node.parent;
        const isPropName =
          parent &&
          ((tsLib.isPropertyAccessExpression(parent) && parent.name === node) ||
            (tsLib.isPropertyAssignment(parent) && parent.name === node) ||
            (tsLib.isPropertySignature(parent) && parent.name === node));
        if (!isPropName) {
          const { line, column } = getPos(node);
          diagnostics.push({
            severity: 'error',
            code: 'SEC_GLOBAL',
            message: `Access to '${node.text}' is forbidden in test generators.`,
            line,
            column,
            source: 'security',
          });
        }
      }

      if (tsLib.isPropertyAccessExpression(node) && FORBIDDEN_PROPERTIES.has(node.name.text)) {
        const { line, column } = getPos(node);
        diagnostics.push({
          severity: 'error',
          code: 'SEC_PROTO',
          message: `Accessing '.${node.name.text}' is forbidden in test generators.`,
          line,
          column,
          source: 'security',
        });
      }

      if (
        tsLib.isElementAccessExpression(node) &&
        node.argumentExpression &&
        tsLib.isStringLiteral(node.argumentExpression) &&
        FORBIDDEN_PROPERTIES.has(node.argumentExpression.text)
      ) {
        const { line, column } = getPos(node);
        diagnostics.push({
          severity: 'error',
          code: 'SEC_PROTO',
          message: `Computed access to ['${node.argumentExpression.text}'] is forbidden in test generators.`,
          line,
          column,
          source: 'security',
        });
      }

      if (
        (tsLib.isWhileStatement(node) && node.expression.kind === tsLib.SyntaxKind.TrueKeyword) ||
        (tsLib.isForStatement(node) && !node.condition)
      ) {
        if (!hasLoopExit(node.statement)) {
          const { line, column } = getPos(node);
          diagnostics.push({
            severity: 'error',
            code: 'STRUCT_INFINITE_LOOP',
            message: 'Unbounded infinite loop detected without a break or return statement.',
            line,
            column,
            source: 'structure',
          });
        }
      }

      if (tsLib.isCallExpression(node) && tsLib.isIdentifier(node.expression)) {
        const callee = node.expression.text;
        const { line, column } = getPos(node);
        if (callee === 'describe') {
          const arg0 = node.arguments[0];
          if (!arg0 || !tsLib.isStringLiteralLike(arg0)) {
            diagnostics.push({
              severity: 'error',
              code: 'STRUCT_SUITE_NAME',
              message: "describe(suite, fn) must pass a string literal: 'Basic', 'Complex', or 'Random'.",
              line,
              column,
              source: 'structure',
            });
          } else if (!VALID_SUITES.includes(arg0.text)) {
            diagnostics.push({
              severity: 'error',
              code: 'STRUCT_INVALID_SUITE',
              message: `Invalid suite name '${arg0.text}'. Allowed suites are 'Basic', 'Complex', and 'Random'.`,
              line,
              column,
              source: 'structure',
            });
          } else {
            suitesFound.add(arg0.text);
          }
          if (node.arguments.length < 2) {
            diagnostics.push({
              severity: 'error',
              code: 'STRUCT_DESCRIBE_CB',
              message: 'describe(suite, fn) requires a callback function as the second argument.',
              line,
              column,
              source: 'structure',
            });
          }
        } else if (callee === 'it' || callee === 'test') {
          itCount++;
          if (node.arguments.length < 2) {
            diagnostics.push({
              severity: 'error',
              code: 'STRUCT_IT_ARGS',
              message: `${callee}(name, fn) requires both a test title and a callback function.`,
              line,
              column,
              source: 'structure',
            });
          }
        } else if (callee === 'expectCase') {
          expectCaseCount++;
          const specArg = node.arguments[0];
          if (!specArg) {
            diagnostics.push({
              severity: 'error',
              code: 'STRUCT_EXPECT_ARGS',
              message: 'expectCase({ args, expected? }) requires a spec object.',
              line,
              column,
              source: 'structure',
            });
          } else if (tsLib.isObjectLiteralExpression(specArg)) {
            const hasArgs = specArg.properties.some(
              (p) =>
                (tsLib.isPropertyAssignment(p) || tsLib.isShorthandPropertyAssignment(p)) &&
                p.name &&
                ((tsLib.isIdentifier(p.name) && p.name.text === 'args') ||
                  (tsLib.isStringLiteral(p.name) && p.name.text === 'args'))
            );
            if (!hasArgs) {
              diagnostics.push({
                severity: 'error',
                code: 'STRUCT_EXPECT_NO_ARGS',
                message: 'expectCase(...) spec object must include an `args: [...]` array property.',
                line,
                column,
                source: 'structure',
              });
            }
          }
        } else if (callee === 'repeat') {
          const countArg = node.arguments[0];
          if (countArg && tsLib.isNumericLiteral(countArg)) {
            const val = Number(countArg.text);
            if (val < 1 || val > MAX_REPEAT_COUNT) {
              diagnostics.push({
                severity: 'error',
                code: 'STRUCT_REPEAT_BOUNDS',
                message: `repeat(count, fn) count must be between 1 and ${MAX_REPEAT_COUNT} (got ${val}).`,
                line,
                column,
                source: 'structure',
              });
            }
          }
        }
      }

      tsLib.forEachChild(node, visit);
    };

    visit(sf);

    for (const requiredSuite of VALID_SUITES) {
      if (!suitesFound.has(requiredSuite)) {
        diagnostics.push({
          severity: 'error',
          code: `STRUCT_MISSING_${requiredSuite.toUpperCase()}`,
          message: `Missing required describe('${requiredSuite}', () => { ... }) suite. Every case must define Basic, Complex, and Random test suites.`,
          line: 1,
          column: 1,
          source: 'structure',
        });
      }
    }

    if (itCount === 0) {
      diagnostics.push({
        severity: 'error',
        code: 'STRUCT_NO_TESTS',
        message: 'No it(...) test declarations found. Add at least one test inside each suite.',
        line: 1,
        column: 1,
        source: 'structure',
      });
    }
    if (expectCaseCount === 0) {
      diagnostics.push({
        severity: 'error',
        code: 'STRUCT_NO_EXPECTCASE',
        message: 'No expectCase({ args, expected? }) calls found.',
        line: 1,
        column: 1,
        source: 'structure',
      });
    }

    return { diagnostics, suitesFound, itCount, expectCaseCount };
  }

  function checkAstStructureAndSecurity(jsCode, acornLib, tsLib, originalTsCode) {
    if (tsLib && typeof tsLib.createSourceFile === 'function') {
      return checkTsAstStructureAndSecurity(originalTsCode || jsCode, tsLib);
    }
    const diagnostics = [];
    const suitesFound = new Set();
    let itCount = 0;
    let expectCaseCount = 0;

    if (!acornLib || typeof acornLib.parse !== 'function') {
      // Regex fallback if Acorn is unavailable in a minimal environment
      for (const s of VALID_SUITES) {
        if (new RegExp(`describe\\s*\\(\\s*['"\`]${s}['"\`]`).test(jsCode)) {
          suitesFound.add(s);
        }
      }
      return { diagnostics, suitesFound, itCount, expectCaseCount };
    }

    let ast;
    try {
      ast = acornLib.parse(jsCode, {
        ecmaVersion: 2022,
        sourceType: 'module',
        locations: true,
      });
    } catch (err) {
      diagnostics.push({
        severity: 'error',
        code: 'AST_SYNTAX',
        message: err.message || 'Syntax error in test generator code.',
        line: (err.loc && err.loc.line) || 1,
        column: ((err.loc && err.loc.column) || 0) + 1,
        source: 'structure',
      });
      return { diagnostics, suitesFound, itCount, expectCaseCount };
    }

    walkAst(ast, (node, parent) => {
      const line = (node.loc && node.loc.start && node.loc.start.line) || 1;
      const column = ((node.loc && node.loc.start && node.loc.start.column) || 0) + 1;

      // Allow @code-arena/testkit and curated safe built-in modules; block all host/IO/external imports
      if (node.type === 'ImportDeclaration') {
        const spec = node.source && typeof node.source.value === 'string' ? node.source.value.trim() : '';
        if (!ALLOWED_IMPORT_MODULES.has(spec)) {
          diagnostics.push({
            severity: 'error',
            code: 'SEC_MODULE',
            message: `Importing '${spec || 'unknown'}' is blocked for security. Allowed modules: @code-arena/testkit and safe built-ins (assert, util, path, url, buffer, crypto).`,
            line,
            column,
            source: 'security',
          });
        }
      }
      if (node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration') {
        diagnostics.push({
          severity: 'error',
          code: 'SEC_MODULE',
          message: 'export statements are not allowed inside test suite generators.',
          line,
          column,
          source: 'security',
        });
      }
      if (node.type === 'ImportExpression' || node.type === 'WithStatement') {
        diagnostics.push({
          severity: 'error',
          code: 'SEC_SYNTAX',
          message: `${node.type} is blocked inside the CodeArena test sandbox.`,
          line,
          column,
          source: 'security',
        });
      }

      // Disallow forbidden globals as unbound references
      if (node.type === 'Identifier' && FORBIDDEN_IDENTIFIERS.has(node.name)) {
        const isPropKey =
          parent &&
          ((parent.type === 'Property' && parent.key === node && !parent.computed) ||
            (parent.type === 'MemberExpression' && parent.property === node && !parent.computed));
        if (!isPropKey) {
          diagnostics.push({
            severity: 'error',
            code: 'SEC_GLOBAL',
            message: `Access to '${node.name}' is forbidden in test generators.`,
            line,
            column,
            source: 'security',
          });
        }
      }

      // Disallow prototype pollution / escape vectors
      if (node.type === 'MemberExpression' && !node.computed && node.property && FORBIDDEN_PROPERTIES.has(node.property.name)) {
        diagnostics.push({
          severity: 'error',
          code: 'SEC_PROTO',
          message: `Accessing '.${node.property.name}' is forbidden in test generators.`,
          line,
          column,
          source: 'security',
        });
      }
      if (
        node.type === 'MemberExpression' &&
        node.computed &&
        node.property &&
        node.property.type === 'Literal' &&
        FORBIDDEN_PROPERTIES.has(String(node.property.value))
      ) {
        diagnostics.push({
          severity: 'error',
          code: 'SEC_PROTO',
          message: `Computed access to ['${node.property.value}'] is forbidden in test generators.`,
          line,
          column,
          source: 'security',
        });
      }

      // Detect obvious infinite loops: while(true) / for(;;) without break or return
      if (
        (node.type === 'WhileStatement' && node.test && node.test.type === 'Literal' && node.test.value === true) ||
        (node.type === 'ForStatement' && !node.test)
      ) {
        let hasExit = false;
        walkAst(node.body, (inner) => {
          if (inner.type === 'BreakStatement' || inner.type === 'ReturnStatement' || inner.type === 'ThrowStatement') {
            hasExit = true;
          }
        });
        if (!hasExit) {
          diagnostics.push({
            severity: 'error',
            code: 'STRUCT_INFINITE_LOOP',
            message: 'Unbounded infinite loop detected without a break or return statement.',
            line,
            column,
            source: 'structure',
          });
        }
      }

      // Inspect DSL calls: describe / it / test / repeat / expectCase
      if (node.type === 'CallExpression' && node.callee && node.callee.type === 'Identifier') {
        const callee = node.callee.name;
        if (callee === 'describe') {
          const arg0 = node.arguments[0];
          if (!arg0 || arg0.type !== 'Literal' || typeof arg0.value !== 'string') {
            diagnostics.push({
              severity: 'error',
              code: 'STRUCT_SUITE_NAME',
              message: "describe(suite, fn) must pass a string literal: 'Basic', 'Complex', or 'Random'.",
              line,
              column,
              source: 'structure',
            });
          } else if (!VALID_SUITES.includes(arg0.value)) {
            diagnostics.push({
              severity: 'error',
              code: 'STRUCT_INVALID_SUITE',
              message: `Invalid suite name '${arg0.value}'. Allowed suites are 'Basic', 'Complex', and 'Random'.`,
              line,
              column,
              source: 'structure',
            });
          } else {
            suitesFound.add(arg0.value);
          }
          if (node.arguments.length < 2) {
            diagnostics.push({
              severity: 'error',
              code: 'STRUCT_DESCRIBE_CB',
              message: 'describe(suite, fn) requires a callback function as the second argument.',
              line,
              column,
              source: 'structure',
            });
          }
        } else if (callee === 'it' || callee === 'test') {
          itCount++;
          if (node.arguments.length < 2) {
            diagnostics.push({
              severity: 'error',
              code: 'STRUCT_IT_ARGS',
              message: `${callee}(name, fn) requires both a test title and a callback function.`,
              line,
              column,
              source: 'structure',
            });
          }
        } else if (callee === 'expectCase') {
          expectCaseCount++;
          const specArg = node.arguments[0];
          if (!specArg) {
            diagnostics.push({
              severity: 'error',
              code: 'STRUCT_EXPECT_ARGS',
              message: 'expectCase({ args, expected? }) requires a spec object.',
              line,
              column,
              source: 'structure',
            });
          } else if (specArg.type === 'ObjectExpression') {
            const hasArgsProp = specArg.properties.some(
              (p) => p.type === 'Property' && ((p.key.type === 'Identifier' && p.key.name === 'args') || (p.key.type === 'Literal' && p.key.value === 'args'))
            );
            if (!hasArgsProp) {
              diagnostics.push({
                severity: 'error',
                code: 'STRUCT_EXPECT_NO_ARGS',
                message: 'expectCase(...) spec object must include an `args: [...]` array property.',
                line,
                column,
                source: 'structure',
              });
            }
          }
        } else if (callee === 'repeat') {
          const countArg = node.arguments[0];
          if (countArg && countArg.type === 'Literal' && typeof countArg.value === 'number') {
            if (countArg.value < 1 || countArg.value > MAX_REPEAT_COUNT) {
              diagnostics.push({
                severity: 'error',
                code: 'STRUCT_REPEAT_BOUNDS',
                message: `repeat(count, fn) count must be between 1 and ${MAX_REPEAT_COUNT} (got ${countArg.value}).`,
                line,
                column,
                source: 'structure',
              });
            }
          }
        }
      }
    });

    // Strictly require all 3 suites
    for (const requiredSuite of VALID_SUITES) {
      if (!suitesFound.has(requiredSuite)) {
        diagnostics.push({
          severity: 'error',
          code: `STRUCT_MISSING_${requiredSuite.toUpperCase()}`,
          message: `Missing required describe('${requiredSuite}', () => { ... }) suite. Every case must define Basic, Complex, and Random test suites.`,
          line: 1,
          column: 1,
          source: 'structure',
        });
      }
    }

    if (itCount === 0) {
      diagnostics.push({
        severity: 'error',
        code: 'STRUCT_NO_TESTS',
        message: 'No it(...) test declarations found. Add at least one test inside each suite.',
        line: 1,
        column: 1,
        source: 'structure',
      });
    }
    if (expectCaseCount === 0) {
      diagnostics.push({
        severity: 'error',
        code: 'STRUCT_NO_EXPECTCASE',
        message: 'No expectCase({ args, expected? }) calls found.',
        line: 1,
        column: 1,
        source: 'structure',
      });
    }

    return { diagnostics, suitesFound, itCount, expectCaseCount };
  }

  // --------------------------------------------------------------------------
  // 5b. Pure Isomorphic Built-In Module Shims & ESM Import Rewriter
  // --------------------------------------------------------------------------
  function createSafeBuiltins(testkitExports, rng) {
    const assertFn = function assertOk(cond, msg) {
      if (!cond) throw new Error(msg || 'Assertion failed.');
    };
    assertFn.ok = assertFn;
    assertFn.strictEqual = function (a, b, msg) {
      if (!Object.is(a, b)) throw new Error(msg || `Expected ${JSON.stringify(a)} to strictly equal ${JSON.stringify(b)}`);
    };
    assertFn.notStrictEqual = function (a, b, msg) {
      if (Object.is(a, b)) throw new Error(msg || `Expected values not to strictly equal ${JSON.stringify(b)}`);
    };
    assertFn.deepStrictEqual = function (a, b, msg) {
      if (!deepEqual(a, b)) throw new Error(msg || `Expected ${JSON.stringify(a)} to deepStrictEqual ${JSON.stringify(b)}`);
    };
    assertFn.notDeepStrictEqual = function (a, b, msg) {
      if (deepEqual(a, b)) throw new Error(msg || `Expected values not to deepStrictEqual ${JSON.stringify(b)}`);
    };
    assertFn.equal = assertFn.strictEqual;
    assertFn.deepEqual = assertFn.deepStrictEqual;
    assertFn.throws = function (fn, msg) {
      let threw = false;
      try { fn(); } catch { threw = true; }
      if (!threw) throw new Error(typeof msg === 'string' ? msg : 'Expected function to throw.');
    };
    assertFn.doesNotThrow = function (fn, msg) {
      try { fn(); } catch (e) { throw new Error(msg || `Unexpected error thrown: ${e && e.message ? e.message : e}`); }
    };
    assertFn.fail = function (msg) {
      throw new Error(msg || 'Failed');
    };
    assertFn.default = assertFn;

    const utilMod = Object.freeze({
      isDeepStrictEqual: deepEqual,
      format: function (fmt, ...args) {
        if (typeof fmt !== 'string') return [fmt, ...args].map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ');
        let idx = 0;
        let out = fmt.replace(/%[sdifjoO%]/g, (m) => {
          if (m === '%%') return '%';
          if (idx >= args.length) return m;
          const v = args[idx++];
          if (m === '%s') return String(v);
          if (m === '%d' || m === '%i') return String(parseInt(v, 10));
          if (m === '%f') return String(parseFloat(v));
          return JSON.stringify(v);
        });
        while (idx < args.length) out += ' ' + (typeof args[idx] === 'string' ? args[idx] : JSON.stringify(args[idx])), idx++;
        return out;
      },
    });

    function normalizePosix(p) {
      const str = String(p || '');
      if (!str) return '.';
      const isAbs = str.startsWith('/');
      const trailing = str.endsWith('/') && str.length > 1;
      const parts = str.split('/');
      const stack = [];
      for (const part of parts) {
        if (!part || part === '.') continue;
        if (part === '..') {
          if (stack.length > 0 && stack[stack.length - 1] !== '..') stack.pop();
          else if (!isAbs) stack.push('..');
        } else {
          stack.push(part);
        }
      }
      let out = (isAbs ? '/' : '') + stack.join('/');
      if (!out) out = isAbs ? '/' : '.';
      if (trailing && !out.endsWith('/')) out += '/';
      return out;
    }

    const pathMod = Object.freeze({
      sep: '/',
      delimiter: ':',
      normalize: normalizePosix,
      isAbsolute: (p) => String(p || '').startsWith('/'),
      join: (...parts) => normalizePosix(parts.filter((p) => p !== '' && p != null).join('/')),
      resolve: (...parts) => {
        let resolved = '';
        for (let i = parts.length - 1; i >= 0; i--) {
          const seg = String(parts[i] || '');
          if (!seg) continue;
          resolved = resolved ? `${seg}/${resolved}` : seg;
          if (seg.startsWith('/')) break;
        }
        return normalizePosix(resolved.startsWith('/') ? resolved : `/${resolved}`);
      },
      basename: (p, suffix) => {
        const clean = String(p || '').replace(/\/+$/, '');
        const idx = clean.lastIndexOf('/');
        let base = idx >= 0 ? clean.slice(idx + 1) : clean;
        if (suffix && base.endsWith(suffix)) base = base.slice(0, -suffix.length);
        return base;
      },
      dirname: (p) => {
        const clean = String(p || '').replace(/\/+$/, '');
        const idx = clean.lastIndexOf('/');
        if (idx < 0) return '.';
        if (idx === 0) return '/';
        return clean.slice(0, idx);
      },
      extname: (p) => {
        const base = pathMod.basename(p);
        const dot = base.lastIndexOf('.');
        return dot <= 0 ? '' : base.slice(dot);
      },
      parse: (p) => {
        const str = String(p || '');
        const root = str.startsWith('/') ? '/' : '';
        const dir = pathMod.dirname(str);
        const base = pathMod.basename(str);
        const ext = pathMod.extname(str);
        const name = ext ? base.slice(0, -ext.length) : base;
        return { root, dir, base, ext, name };
      },
    });

    function utf8Encode(str) {
      if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
      const bytes = [];
      for (let i = 0; i < str.length; i++) {
        let cp = str.charCodeAt(i);
        if (cp < 0x80) bytes.push(cp);
        else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
        else bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      }
      return new Uint8Array(bytes);
    }

    function utf8Decode(bytes) {
      if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
      let out = '';
      for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
      return out;
    }

    const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    function toBase64(bytes) {
      let out = '';
      for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i];
        const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
        const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
        const trip = (a << 16) | (b << 8) | c;
        out += B64_CHARS[(trip >> 18) & 63];
        out += B64_CHARS[(trip >> 12) & 63];
        out += i + 1 < bytes.length ? B64_CHARS[(trip >> 6) & 63] : '=';
        out += i + 2 < bytes.length ? B64_CHARS[trip & 63] : '=';
      }
      return out;
    }

    function fromBase64(str) {
      const clean = String(str || '').replace(/[^A-Za-z0-9+/]/g, '');
      const out = [];
      for (let i = 0; i < clean.length; i += 4) {
        const n0 = B64_CHARS.indexOf(clean[i]);
        const n1 = B64_CHARS.indexOf(clean[i + 1]);
        const n2 = i + 2 < clean.length ? B64_CHARS.indexOf(clean[i + 2]) : -1;
        const n3 = i + 3 < clean.length ? B64_CHARS.indexOf(clean[i + 3]) : -1;
        out.push(((n0 << 2) | (n1 >> 4)) & 255);
        if (n2 >= 0) out.push((((n1 & 15) << 4) | (n2 >> 2)) & 255);
        if (n3 >= 0) out.push((((n2 & 3) << 6) | n3) & 255);
      }
      return new Uint8Array(out);
    }

    class SafeBuffer extends Uint8Array {
      toString(encoding = 'utf8') {
        const enc = String(encoding || 'utf8').toLowerCase();
        if (enc === 'hex') return Array.from(this, (b) => b.toString(16).padStart(2, '0')).join('');
        if (enc === 'base64') return toBase64(this);
        return utf8Decode(this);
      }
      equals(other) {
        if (!other || this.length !== other.length) return false;
        for (let i = 0; i < this.length; i++) if (this[i] !== other[i]) return false;
        return true;
      }
      static from(value, encoding = 'utf8') {
        if (typeof value === 'string') {
          const enc = String(encoding || 'utf8').toLowerCase();
          if (enc === 'hex') {
            const clean = value.replace(/[^0-9a-fA-F]/g, '');
            const arr = new SafeBuffer(Math.floor(clean.length / 2));
            for (let i = 0; i < arr.length; i++) arr[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
            return arr;
          }
          if (enc === 'base64') return new SafeBuffer(fromBase64(value));
          return new SafeBuffer(utf8Encode(value));
        }
        return new SafeBuffer(value || []);
      }
      static alloc(size, fill = 0) {
        const b = new SafeBuffer(Math.max(0, Math.min(1024 * 64, Number(size) || 0)));
        if (fill) b.fill(Number(fill) & 255);
        return b;
      }
      static concat(list) {
        const arrs = Array.isArray(list) ? list : [];
        const total = arrs.reduce((s, a) => s + (a ? a.length : 0), 0);
        const out = new SafeBuffer(total);
        let off = 0;
        for (const a of arrs) {
          if (!a) continue;
          out.set(a, off);
          off += a.length;
        }
        return out;
      }
      static byteLength(value, encoding = 'utf8') {
        return SafeBuffer.from(String(value || ''), encoding).length;
      }
      static isBuffer(obj) {
        return obj instanceof SafeBuffer;
      }
    }

    const bufferMod = Object.freeze({ Buffer: SafeBuffer, default: { Buffer: SafeBuffer } });
    const urlMod = Object.freeze({
      URL: typeof URL !== 'undefined' ? URL : undefined,
      URLSearchParams: typeof URLSearchParams !== 'undefined' ? URLSearchParams : undefined,
    });

    const cryptoMod = Object.freeze({
      randomUUID() {
        const hex = (n) => {
          let s = '';
          for (let i = 0; i < n; i++) s += Math.floor(rng() * 16).toString(16);
          return s;
        };
        return `${hex(8)}-${hex(4)}-4${hex(3)}-${(8 + Math.floor(rng() * 4)).toString(16)}${hex(3)}-${hex(12)}`;
      },
      randomInt(minOrMax, maybeMax) {
        const lo = maybeMax === undefined ? 0 : Math.ceil(Number(minOrMax));
        const hi = maybeMax === undefined ? Math.floor(Number(minOrMax)) : Math.floor(Number(maybeMax));
        if (!(hi > lo)) throw new RangeError('crypto.randomInt requires max > min');
        return lo + Math.floor(rng() * (hi - lo));
      },
      createHash(algorithm) {
        let acc = String(algorithm || 'sha256') + ':';
        const api = {
          update(data) {
            acc += String(data ?? '');
            return api;
          },
          digest(encoding = 'hex') {
            // Deterministic 256-bit mixing hash (pure JS, zero host IO)
            const words = [];
            for (let lane = 0; lane < 8; lane++) {
              let h = (0x811c9dc5 ^ (lane * 0x9e3779b9)) >>> 0;
              for (let i = 0; i < acc.length; i++) {
                h ^= acc.charCodeAt(i) + ((lane + 1) * (i + 1));
                h = Math.imul(h, 0x01000193) >>> 0;
              }
              words.push(h);
            }
            const bytes = new SafeBuffer(32);
            for (let i = 0; i < 8; i++) {
              bytes[i * 4] = (words[i] >>> 24) & 255;
              bytes[i * 4 + 1] = (words[i] >>> 16) & 255;
              bytes[i * 4 + 2] = (words[i] >>> 8) & 255;
              bytes[i * 4 + 3] = words[i] & 255;
            }
            return bytes.toString(encoding === 'base64' ? 'base64' : 'hex');
          },
        };
        return api;
      },
    });

    const tkMod = Object.freeze({ ...testkitExports, default: testkitExports });
    return {
      '@code-arena/testkit': tkMod,
      '@codearena/testkit': tkMod,
      assert: assertFn,
      'node:assert': assertFn,
      'node:assert/strict': assertFn,
      util: Object.freeze({ ...utilMod, default: utilMod }),
      'node:util': Object.freeze({ ...utilMod, default: utilMod }),
      path: Object.freeze({ ...pathMod, default: pathMod }),
      'node:path': Object.freeze({ ...pathMod, default: pathMod }),
      'node:path/posix': Object.freeze({ ...pathMod, default: pathMod }),
      url: Object.freeze({ ...urlMod, default: urlMod }),
      'node:url': Object.freeze({ ...urlMod, default: urlMod }),
      buffer: bufferMod,
      'node:buffer': bufferMod,
      crypto: Object.freeze({ ...cryptoMod, default: cryptoMod }),
      'node:crypto': Object.freeze({ ...cryptoMod, default: cryptoMod }),
    };
  }

  function rewriteAllowedEsmImports(codeStr) {
    // Handles: import type ...; import * as ns from '...'; import def from '...';
    // import { a, b as c } from '...'; import def, { a } from '...'; import '...';
    return String(codeStr || '').replace(
      /^\s*import\s+(?:type\s+[\s\S]*?from\s+['"]([^'"]+)['"]|([\s\S]*?)\s+from\s+['"]([^'"]+)['"]|['"]([^'"]+)['"])\s*;?/gm,
      (full, typeSpec, clause, fromSpec, sideEffectSpec) => {
        if (typeSpec) return '';
        const spec = (fromSpec || sideEffectSpec || '').trim();
        if (!ALLOWED_IMPORT_MODULES.has(spec)) {
          throw new Error(
            `Importing '${spec}' is blocked for security. Allowed modules: @code-arena/testkit and safe built-ins (assert, util, path, url, buffer, crypto).`
          );
        }
        if (!clause) return `__ca_import(${JSON.stringify(spec)});`;
        const c = clause.trim();
        // Namespace import: * as ns
        const nsMatch = c.match(/^\*\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/);
        if (nsMatch) {
          return `const ${nsMatch[1]} = __ca_import(${JSON.stringify(spec)});`;
        }
        // Default + named: def, { a, b as c }
        const defNamedMatch = c.match(/^([A-Za-z_$][A-Za-z0-9_$]*)\s*,\s*\{([\s\S]*)\}$/);
        if (defNamedMatch) {
          const defName = defNamedMatch[1];
          const bindings = defNamedMatch[2]
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => s.replace(/^type\s+/, '').replace(/\s+as\s+/, ': '))
            .join(', ');
          return `const __ca_m_${defName} = __ca_import(${JSON.stringify(spec)}); const ${defName} = __ca_m_${defName}.default ?? __ca_m_${defName}; const { ${bindings} } = __ca_m_${defName};`;
        }
        // Named only: { a, b as c }
        const namedMatch = c.match(/^\{([\s\S]*)\}$/);
        if (namedMatch) {
          const bindings = namedMatch[1]
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => s.replace(/^type\s+/, '').replace(/\s+as\s+/, ': '))
            .join(', ');
          if (!bindings) return '';
          return `const { ${bindings} } = __ca_import(${JSON.stringify(spec)});`;
        }
        // Default only: def
        if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(c)) {
          return `const ${c} = (__ca_import(${JSON.stringify(spec)}).default ?? __ca_import(${JSON.stringify(spec)}));`;
        }
        return '';
      }
    );
  }

  // --------------------------------------------------------------------------
  // 6. Sandboxed Execution of Test Generator Code
  // --------------------------------------------------------------------------
  function executeTestGenerator(code, options) {
    const opts = options || {};
    const limits = normalizeSuiteLimits(opts.suiteTimeLimits);
    const sigInfo = parseFnSignature(opts.fnSignature || '');
    const tsLib = resolveTs(opts);

    let jsCode = rewriteAllowedEsmImports(String(code || ''));
    if (tsLib && typeof tsLib.transpileModule === 'function') {
      jsCode = tsLib.transpileModule(jsCode, {
        compilerOptions: {
          target: tsLib.ScriptTarget.ES2022,
          module: tsLib.ModuleKind.None,
        },
      }).outputText;
    }

    const genApi = createGen(opts.seed);
    const tests = [];
    const suiteCounters = { Basic: 0, Complex: 0, Random: 0 };
    let currentSuite = null;
    let currentTestName = null;
    let expectRegisteredInCurrentIt = false;

    const assertApi = Object.freeze({
      ok(cond, msg) {
        if (!cond) throw new Error(msg || 'Generator assertion failed.');
      },
    });

    function describe(suiteName, fn) {
      if (!VALID_SUITES.includes(suiteName)) {
        throw new Error(`Invalid suite '${suiteName}'. Use 'Basic', 'Complex', or 'Random'.`);
      }
      if (typeof fn !== 'function') {
        throw new Error(`describe('${suiteName}', fn) requires a function callback.`);
      }
      const prevSuite = currentSuite;
      currentSuite = suiteName;
      try {
        fn();
      } finally {
        currentSuite = prevSuite;
      }
    }

    function it(name, fn) {
      if (!currentSuite) {
        throw new Error(`it('${name}', ...) must be called inside describe('Basic' | 'Complex' | 'Random', ...).`);
      }
      if (typeof name !== 'string' || !name.trim()) {
        throw new Error('it(name, fn) requires a non-empty string title.');
      }
      if (typeof fn !== 'function') {
        throw new Error(`it('${name}', fn) requires a callback function.`);
      }
      const prevTest = currentTestName;
      const prevRegistered = expectRegisteredInCurrentIt;
      currentTestName = name.trim();
      expectRegisteredInCurrentIt = false;
      try {
        fn();
        if (!expectRegisteredInCurrentIt) {
          throw new Error(`Test '${currentSuite} > ${currentTestName}' did not call expectCase({ args, expected? }).`);
        }
      } finally {
        currentTestName = prevTest;
        expectRegisteredInCurrentIt = prevRegistered;
      }
    }

    function repeat(count, fn) {
      const n = Math.floor(Number(count));
      if (!Number.isFinite(n) || n < 1 || n > MAX_REPEAT_COUNT) {
        throw new Error(`repeat(count, fn) requires count between 1 and ${MAX_REPEAT_COUNT}.`);
      }
      if (typeof fn !== 'function') {
        throw new Error('repeat(count, fn) requires a callback function.');
      }
      for (let i = 0; i < n; i++) {
        fn(i);
      }
    }

    function expectCase(spec) {
      if (!currentSuite) {
        throw new Error('expectCase(...) must be called inside describe(...) and it(...).');
      }
      if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
        throw new Error('expectCase(...) expects an object: { args: [...], expected?: ... }.');
      }
      if (!Array.isArray(spec.args)) {
        throw new Error(`expectCase(...) in '${currentTestName || currentSuite}' requires \`args\` to be an array.`);
      }
      if (tests.length >= MAX_TOTAL_TESTS) {
        throw new Error(`Test generator exceeded maximum limit of ${MAX_TOTAL_TESTS} total test cases.`);
      }
      if (suiteCounters[currentSuite] >= MAX_SUITE_TESTS) {
        throw new Error(`Suite '${currentSuite}' exceeded maximum limit of ${MAX_SUITE_TESTS} test cases.`);
      }

      suiteCounters[currentSuite] += 1;
      expectRegisteredInCurrentIt = true;

      const idxInSuite = suiteCounters[currentSuite];
      const clonedArgs = cloneValue(spec.args);
      const hasExplicitExpected = Object.prototype.hasOwnProperty.call(spec, 'expected') && spec.expected !== undefined;
      const clonedExpected = hasExplicitExpected ? cloneValue(spec.expected) : undefined;

      const paramNames = clonedArgs.map((_, i) => {
        if (Array.isArray(spec.paramNames) && spec.paramNames[i]) return String(spec.paramNames[i]);
        if (sigInfo.params[i] && sigInfo.params[i].name) return sigInfo.params[i].name;
        return `arg${i + 1}`;
      });

      const paramTypes = clonedArgs.map((val, i) => {
        if (sigInfo.params[i] && sigInfo.params[i].type && sigInfo.params[i].type !== 'unknown') {
          return sigInfo.params[i].type;
        }
        return inferRuntimeType(val);
      });

      const expectedType =
        sigInfo.returnType && sigInfo.returnType !== 'unknown'
          ? sigInfo.returnType
          : hasExplicitExpected
          ? inferRuntimeType(clonedExpected)
          : 'inferred';

      const defaultLimit = limits[currentSuite.toLowerCase()] || 50;
      const timeLimitMs =
        typeof spec.timeLimitMs === 'number' && Number.isFinite(spec.timeLimitMs)
          ? Math.max(5, Math.min(5000, Math.round(spec.timeLimitMs)))
          : defaultLimit;

      const inputDisplay =
        typeof spec.inputDisplay === 'string' && spec.inputDisplay.trim()
          ? spec.inputDisplay.trim()
          : formatInputDisplay(clonedArgs, paramNames, paramTypes);

      const expectedDisplay =
        typeof spec.expectedDisplay === 'string' && spec.expectedDisplay.trim()
          ? spec.expectedDisplay.trim()
          : hasExplicitExpected
          ? formatValueDisplay(clonedExpected, expectedType, 96)
          : 'Auto-computed from Reference Solution';

      tests.push({
        id: `${currentSuite.toLowerCase()}_${idxInSuite}`,
        suite: currentSuite,
        name: currentTestName || `${currentSuite} Case #${idxInSuite}`,
        args: clonedArgs,
        paramNames,
        paramTypes,
        expected: clonedExpected,
        expectedType,
        computeExpected: !hasExplicitExpected,
        inputDisplay,
        expectedDisplay,
        timeLimitMs,
        tags: Array.isArray(spec.tags) ? spec.tags.map(String).slice(0, 6) : [],
      });
    }

    const testkitExports = { describe, it, test: it, repeat, expectCase, gen: genApi, assert: assertApi };
    const sandboxModules = createSafeBuiltins(testkitExports, createRng(opts.seed || 'codearena-crypto-seed'));
    function __ca_import(specifier) {
      const key = String(specifier || '').trim();
      if (!ALLOWED_IMPORT_MODULES.has(key) || !Object.prototype.hasOwnProperty.call(sandboxModules, key)) {
        throw new Error(
          `Importing '${key}' is blocked for security. Allowed modules: @code-arena/testkit and safe built-ins (assert, util, path, url, buffer, crypto).`
        );
      }
      return sandboxModules[key];
    }

    // Shadow forbidden globals in the execution scope; omit any identifier explicitly bound via an allowed import
    // (e.g. `import { Buffer } from 'node:buffer'` or `import { describe } from '@code-arena/testkit'`)
    const localBoundRe = /\b(?:const|let|var)\s+(?:\{([^}]+)\}|([A-Za-z_$][A-Za-z0-9_$]*))/g;
    const localDeclNames = new Set();
    let lbm;
    while ((lbm = localBoundRe.exec(jsCode)) !== null) {
      if (lbm[2]) localDeclNames.add(lbm[2]);
      if (lbm[1]) {
        for (const seg of lbm[1].split(',')) {
          const parts = seg.split(':').map((x) => x.trim()).filter(Boolean);
          const name = parts[parts.length - 1];
          if (name && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) localDeclNames.add(name);
        }
      }
    }

    const baseGlobals = [
      ['describe', describe],
      ['it', it],
      ['test', it],
      ['repeat', repeat],
      ['expectCase', expectCase],
      ['gen', genApi],
      ['assert', assertApi],
    ].filter(([name]) => !localDeclNames.has(name));

    const shadowedNames = Array.from(FORBIDDEN_IDENTIFIERS).filter(
      (n) => n !== 'eval' && n !== 'arguments' && !localDeclNames.has(n)
    );
    const paramList = ['__ca_import', ...baseGlobals.map(([n]) => n), ...shadowedNames];
    const argValues = [__ca_import, ...baseGlobals.map(([, v]) => v), ...shadowedNames.map(() => undefined)];

    const runner = new Function(...paramList, `"use strict";\n${jsCode}`);
    runner(...argValues);

    return {
      tests,
      counts: {
        Basic: suiteCounters.Basic,
        Complex: suiteCounters.Complex,
        Random: suiteCounters.Random,
        total: tests.length,
      },
      signature: sigInfo,
      suiteTimeLimits: limits,
    };
  }

  // --------------------------------------------------------------------------
  // 7. Full Validation Pipeline (Typecheck + AST + Security + Runtime + Arity)
  // --------------------------------------------------------------------------
  function validateTestGenerator(code, options) {
    const opts = options || {};
    const src = String(code || '');
    const sigInfo = parseFnSignature(opts.fnSignature || '');
    const limits = normalizeSuiteLimits(opts.suiteTimeLimits);
    const diagnostics = [];

    if (!src.trim()) {
      diagnostics.push({
        severity: 'error',
        code: 'EMPTY_GENERATOR',
        message: 'Test suite generator code cannot be empty.',
        line: 1,
        column: 1,
        source: 'structure',
      });
      return {
        ok: false,
        diagnostics,
        summary: {
          hasBasic: false,
          hasComplex: false,
          hasRandom: false,
          counts: { Basic: 0, Complex: 0, Random: 0, total: 0 },
          signature: sigInfo,
          suiteTimeLimits: limits,
          usedTypeScript: false,
        },
        generatedTests: [],
      };
    }

    // Layer 1: TypeScript Typecheck & Transpile
    const tsLib = resolveTs(opts);
    const tsResult = typecheckWithTypeScript(src, tsLib);
    diagnostics.push(...tsResult.diagnostics);

    // Layer 2: AST Structure & Security Check (TypeScript 5.9 AST primary, Acorn fallback)
    const jsForAst = tsResult.transpiledJs || src;
    const acornLib = resolveAcorn(opts);
    const astResult = checkAstStructureAndSecurity(jsForAst, acornLib, tsLib, src);
    diagnostics.push(...astResult.diagnostics);

    const hasStaticErrors = diagnostics.some((d) => d.severity === 'error');
    let generatedTests = [];
    let counts = { Basic: 0, Complex: 0, Random: 0, total: 0 };

    // Layer 3: Execute Generator (if static checks passed)
    if (!hasStaticErrors) {
      try {
        const execOut = executeTestGenerator(src, {
          ...opts,
          seed: opts.seed || 'codearena-validate-seed',
          suiteTimeLimits: limits,
        });
        generatedTests = execOut.tests;
        counts = execOut.counts;

        // Verify all 3 suites actually produced >= 1 test at runtime
        for (const suite of VALID_SUITES) {
          if (counts[suite] < 1) {
            diagnostics.push({
              severity: 'error',
              code: `RUNTIME_EMPTY_${suite.toUpperCase()}`,
              message: `Suite '${suite}' produced 0 test cases at runtime. Each suite (Basic, Complex, Random) must generate at least 1 test.`,
              line: 1,
              column: 1,
              source: 'runtime',
            });
          }
        }

        // Verify arity against fnSignature when parameters are declared
        if (sigInfo.params.length > 0) {
          for (const t of generatedTests) {
            if (t.args.length !== sigInfo.params.length) {
              diagnostics.push({
                severity: 'error',
                code: 'TYPE_ARITY_MISMATCH',
                message: `Test '${t.suite} > ${t.name}' passed ${t.args.length} arg(s), but function signature '${sigInfo.fnName}(${sigInfo.params.map((p) => p.name).join(', ')})' expects ${sigInfo.params.length}.`,
                line: 1,
                column: 1,
                source: 'typecheck',
              });
              break;
            }
          }
        }
      } catch (runtimeErr) {
        diagnostics.push({
          severity: 'error',
          code: 'RUNTIME_ERROR',
          message: runtimeErr && runtimeErr.message ? runtimeErr.message : String(runtimeErr),
          line: 1,
          column: 1,
          source: 'runtime',
        });
      }
    }

    const ok = diagnostics.every((d) => d.severity !== 'error');
    return {
      ok,
      diagnostics,
      summary: {
        hasBasic: counts.Basic > 0 || astResult.suitesFound.has('Basic'),
        hasComplex: counts.Complex > 0 || astResult.suitesFound.has('Complex'),
        hasRandom: counts.Random > 0 || astResult.suitesFound.has('Random'),
        counts,
        signature: sigInfo,
        suiteTimeLimits: limits,
        usedTypeScript: tsResult.usedTypeScript,
      },
      generatedTests,
    };
  }

  // --------------------------------------------------------------------------
  // 8. Reference Solution Dry-Run Evaluator (for JS/TS validation & seeding)
  // --------------------------------------------------------------------------
  function compileReferenceJsFn(solutionCode, fnNameHint, tsLib) {
    let jsCode = String(solutionCode || '');
    if (tsLib && typeof tsLib.transpileModule === 'function') {
      jsCode = tsLib.transpileModule(jsCode, {
        compilerOptions: { target: tsLib.ScriptTarget.ES2022, module: tsLib.ModuleKind.None },
      }).outputText;
    }

    const fnMatch =
      jsCode.match(/function\s+([a-zA-Z_$][\w$]*)\s*\(/) ||
      jsCode.match(/(?:const|let|var)\s+([a-zA-Z_$][\w$]*)\s*=\s*(?:function|\()/);
    const fnName = (fnMatch && fnMatch[1]) || fnNameHint || 'solve';
    const shadowedNames = Array.from(FORBIDDEN_IDENTIFIERS).filter((n) => n !== 'eval' && n !== 'arguments');
    const wrapper = new Function(
      ...shadowedNames,
      `"use strict";\n${jsCode}\nif (typeof ${fnName} !== 'function') throw new Error('Reference function ${fnName} not found.');\nreturn ${fnName};`
    );
    const fn = wrapper(...shadowedNames.map(() => undefined));
    return { fn, fnName };
  }

  function dryRunWithReferenceSolution(generatedTests, solutionCode, options) {
    const opts = options || {};
    const tsLib = resolveTs(opts);
    const sigInfo = parseFnSignature(opts.fnSignature || '');
    const nowFn =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? () => performance.now()
        : () => Date.now();

    let refFn;
    try {
      const compiled = compileReferenceJsFn(solutionCode, sigInfo.fnName, tsLib);
      refFn = compiled.fn;
    } catch (err) {
      return {
        ok: false,
        allPassed: false,
        error: `Reference solution compile error: ${err.message || String(err)}`,
        passedCount: 0,
        totalCount: generatedTests.length,
        maxElapsedMs: 0,
        results: [],
        resolvedTests: generatedTests,
      };
    }

    const results = [];
    const resolvedTests = [];
    let passedCount = 0;
    let maxElapsedMs = 0;

    for (const t of generatedTests) {
      const clonedArgs = cloneValue(t.args);
      const t0 = nowFn();
      try {
        const actual = refFn(...clonedArgs);
        const elapsedMs = Math.max(0.01, Number((nowFn() - t0).toFixed(2)));
        if (elapsedMs > maxElapsedMs) maxElapsedMs = elapsedMs;

        const isAutoExpected = t.computeExpected || t.expected === undefined;
        const resolvedExpected = isAutoExpected ? cloneValue(actual) : t.expected;
        const resolvedExpectedType =
          t.expectedType && t.expectedType !== 'inferred' && t.expectedType !== 'unknown'
            ? t.expectedType
            : inferRuntimeType(resolvedExpected);
        const resolvedExpectedDisplay = isAutoExpected
          ? formatValueDisplay(resolvedExpected, resolvedExpectedType, 96)
          : t.expectedDisplay;

        const valueMatches = isAutoExpected ? true : deepEqual(actual, resolvedExpected);
        const timeLimitExceeded = elapsedMs > t.timeLimitMs;
        const passed = valueMatches && !timeLimitExceeded;
        if (passed) passedCount++;

        const resolvedTest = {
          ...t,
          expected: resolvedExpected,
          expectedType: resolvedExpectedType,
          expectedDisplay: resolvedExpectedDisplay,
          computeExpected: false,
        };
        resolvedTests.push(resolvedTest);
        results.push({
          id: t.id,
          suite: t.suite,
          name: t.name,
          passed,
          timeLimitExceeded,
          elapsedMs,
          timeLimitMs: t.timeLimitMs,
          actual: cloneValue(actual),
          actualDisplay: formatValueDisplay(actual, resolvedExpectedType, 96),
          expectedDisplay: resolvedExpectedDisplay,
          error: timeLimitExceeded
            ? `TIME_LIMIT_EXCEEDED (${elapsedMs}ms > ${t.timeLimitMs}ms)`
            : !valueMatches
            ? `Expected ${resolvedExpectedDisplay}, got ${formatValueDisplay(actual, resolvedExpectedType, 96)}`
            : null,
        });
      } catch (err) {
        const elapsedMs = Math.max(0.01, Number((nowFn() - t0).toFixed(2)));
        resolvedTests.push(t);
        results.push({
          id: t.id,
          suite: t.suite,
          name: t.name,
          passed: false,
          timeLimitExceeded: false,
          elapsedMs,
          timeLimitMs: t.timeLimitMs,
          actualDisplay: `${err.name || 'RuntimeError'}: ${err.message || String(err)}`,
          expectedDisplay: t.expectedDisplay,
          error: `${err.name || 'RuntimeError'}: ${err.message || String(err)}`,
        });
      }
    }

    const allPassed = generatedTests.length > 0 && passedCount === generatedTests.length;
    return {
      ok: allPassed,
      allPassed,
      error: allPassed ? null : `${generatedTests.length - passedCount} of ${generatedTests.length} test(s) failed against Reference Solution.`,
      passedCount,
      totalCount: generatedTests.length,
      maxElapsedMs,
      results,
      resolvedTests,
    };
  }

  // --------------------------------------------------------------------------
  // 9. Creator Studio Starter Templates
  // --------------------------------------------------------------------------
  function buildTemplateGenerator(kind) {
    if (kind === 'array') {
      return `// @code-arena/testkit — Universal Test Suite Generator
// Works across JavaScript, TypeScript, Python & C++

describe('Basic', () => {
  it('sums positive integers', () => {
    expectCase({ args: [[1, 2, 3, 4]], expected: 10 });
  });

  it('handles single element array', () => {
    expectCase({ args: [[42]], expected: 42 });
  });
});

describe('Complex', () => {
  it('handles empty array', () => {
    expectCase({ args: [[]], expected: 0, tags: ['edge'] });
  });

  it('handles negative and mixed values', () => {
    expectCase({ args: [[-10, 5, -5, 20]], expected: 10, tags: ['negative'] });
  });

  it('handles large array performance test', () => {
    const big: number[] = gen.intArray(200, 200, -100, 100);
    expectCase({
      args: [big],
      expected: big.reduce((acc, n) => acc + n, 0),
      tags: ['stress'],
    });
  });
});

describe('Random', () => {
  repeat(10, (i) => {
    const nums: number[] = gen.intArray(1, 20, -100, 100);
    it(\`random array #\${i + 1}\`, () => {
      // Omit expected to auto-compute from your Reference Solution!
      expectCase({ args: [nums] });
    });
  });
});
`;
    }

    if (kind === 'string') {
      return `// @code-arena/testkit — Universal Test Suite Generator

describe('Basic', () => {
  it('reverses a standard word', () => {
    expectCase({ args: ['hello'], expected: 'olleh' });
  });

  it('reverses a palindrome', () => {
    expectCase({ args: ['radar'], expected: 'radar' });
  });
});

describe('Complex', () => {
  it('handles empty string', () => {
    expectCase({ args: [''], expected: '', tags: ['edge'] });
  });

  it('preserves punctuation and spaces', () => {
    expectCase({ args: ['Code Arena!'], expected: '!anerA edoC', tags: ['whitespace'] });
  });
});

describe('Random', () => {
  repeat(10, (i) => {
    const text: string = gen.string(3, 18);
    it(\`random string #\${i + 1}\`, () => {
      expectCase({ args: [text] });
    });
  });
});
`;
    }

    // Default: math / two-argument starter
    return `// @code-arena/testkit — Universal Test Suite Generator
// Define Basic, Complex, and Random suites. Types are checked automatically.

describe('Basic', () => {
  it('adds two positive integers', () => {
    expectCase({ args: [2, 3], expected: 5 });
  });

  it('adds zero', () => {
    expectCase({ args: [0, 7], expected: 7 });
  });
});

describe('Complex', () => {
  it('handles negative numbers canceling out', () => {
    expectCase({ args: [-50, 50], expected: 0, tags: ['negative'] });
  });

  it('handles large integers', () => {
    expectCase({ args: [100000, 250000], expected: 350000, tags: ['large'] });
  });
});

describe('Random', () => {
  repeat(10, (i) => {
    const a: number = gen.int(-500, 500);
    const b: number = gen.int(-500, 500);
    it(\`random pair #\${i + 1}\`, () => {
      // Omit expected to auto-compute from Reference Solution, or pass expected explicitly
      expectCase({ args: [a, b], expected: a + b });
    });
  });
});
`;
  }

  return {
    DEFAULT_SUITE_TIME_LIMITS,
    VALID_SUITES,
    MAX_REPEAT_COUNT,
    MAX_TOTAL_TESTS,
    ALLOWED_IMPORT_MODULES,
    TESTKIT_DTS,
    TESTKIT_MODULES_DTS,
    SAFE_ES_LIB_DTS,
    createRng,
    createGen,
    parseFnSignature,
    inferRuntimeType,
    formatValueDisplay,
    formatInputDisplay,
    deepEqual,
    normalizeSuiteLimits,
    typecheckWithTypeScript,
    checkAstStructureAndSecurity,
    executeTestGenerator,
    validateTestGenerator,
    dryRunWithReferenceSolution,
    buildTemplateGenerator,
  };
});
