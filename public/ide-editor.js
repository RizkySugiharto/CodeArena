// ============================================================================
// CodeArena Standard VS Code / Antigravity Monaco IDE Component
// Mirrors Antigravity IDE (VS Code 1.107 / Monaco) architecture:
//   1. Monaco Editor Core (PieceTree, bracket colorization, minimap, sticky
//      scroll, multi-cursor, Command Palette F1, Find/Replace, Folding)
//   2. Full Language Intelligence Engines for ALL 4 supported languages:
//      - JS/TS: Real TypeScript Compiler Web Worker (lib.es2022 + dom,
//        checkJs toggle, // @ts-check, codearena-globals.d.ts) + 1.toString fix
//      - Python: Typeshed builtins.pyi + stdlib + AST/expression-type engine
//      - C++: C++20 STL + '.'/'->'/'::' pointer/namespace AST engine
//   3. Complete VS Code Provider Suite: Completion, Hover, Signature Help,
//      Go-to/Peek Definition (local + virtual stdlib), Find References,
//      Document Highlight, Document Symbols, Rename (F2), Inlay Hints,
//      Formatting (Shift+Alt+F), Folding, Quick Fixes (Ctrl+.), Ghost Tab
//   4. VS Code Editor Chrome: Breadcrumbs bar (clickable symbol jump),
//      collapsible Outline & Problems drawers, Editor Settings popover
//      (persisted in localStorage), Full Status Bar, & Read-Only Viewer mode
// ============================================================================
(function (global) {
  'use strict';

  const MONACO_VERSION = '0.52.2';
  const MONACO_CDN_BASES = [
    `https://cdn.jsdelivr.net/npm/monaco-editor@${MONACO_VERSION}/min/vs`,
    `https://unpkg.com/monaco-editor@${MONACO_VERSION}/min/vs`,
  ];
  const LINT_OWNER = 'codearena-lint';
  const SUPPORTED_LANGS = ['javascript', 'typescript', 'python', 'cpp', 'lua'];
  const PREFS_KEY = 'ca_vscode_prefs_v1';

  const DEFAULT_PREFS = {
    tabSize: 2,
    minimap: 'auto', // 'auto' | 'on' | 'off'
    wordWrap: 'off', // 'off' | 'on'
    stickyScroll: true,
    inlayHints: true,
    checkJs: false,
    tabCompletions: true,
  };

  function loadPrefs() {
    try {
      const raw = global.localStorage?.getItem(PREFS_KEY);
      if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
    } catch {}
    return { ...DEFAULT_PREFS };
  }

  function savePrefs(prefs) {
    try {
      global.localStorage?.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {}
  }

  const state = {
    monaco: null,
    activeCdnBase: MONACO_CDN_BASES[0],
    loadingPromise: null,
    loadFailed: false,
    providersRegistered: false,
    prefs: loadPrefs(),
    instances: new Map(), // id -> entry
    savedViewStates: new Map(), // id -> { viewState, problemsOpen, outlineOpen }
    stdlibModels: new Map(), // lang -> monaco.editor.ITextModel
    themeObserverAttached: false,
  };

  function normalizeLanguage(lang) {
    const raw = String(lang || 'javascript').toLowerCase().trim();
    if (raw === 'ts' || raw === 'typescript') return 'typescript';
    if (raw === 'py' || raw === 'python') return 'python';
    if (raw === 'c++' || raw === 'cpp' || raw === 'cc' || raw === 'cxx') return 'cpp';
    if (raw === 'lua' || raw === 'lua5.4' || raw === 'lua 5.4') return 'lua';
    if (raw === 'md' || raw === 'markdown') return 'markdown';
    if (raw === 'json') return 'json';
    return 'javascript';
  }

  function formatLangLabel(lang) {
    switch (normalizeLanguage(lang)) {
      case 'typescript': return 'TypeScript';
      case 'python': return 'Python';
      case 'cpp': return 'C++';
      case 'lua': return 'Lua';
      case 'markdown': return 'Markdown';
      case 'json': return 'JSON';
      default: return 'JavaScript';
    }
  }

  function getFileExtension(lang) {
    switch (normalizeLanguage(lang)) {
      case 'typescript': return 'ts';
      case 'python': return 'py';
      case 'cpp': return 'cpp';
      case 'lua': return 'lua';
      case 'markdown': return 'md';
      case 'json': return 'json';
      default: return 'js';
    }
  }

  function getDefaultFileName(el, lang) {
    if (el?.dataset?.caFilename) return el.dataset.caFilename;
    const ext = getFileExtension(lang);
    const id = el?.id || '';
    if (id.includes('test-generator')) return `testkit.spec.${ext}`;
    if (id.includes('lesson')) return `lesson.${ext}`;
    if (id.includes('trace')) return `trace.${ext}`;
    return `solution.${ext}`;
  }

  function isDarkMode() {
    return document.documentElement.classList.contains('dark');
  }

  function getEditorFontSize(el) {
    const attrSize = Number(el?.dataset?.caFontSize || 0);
    if (attrSize >= 11 && attrSize <= 28) return attrSize;
    try {
      const styleSize = parseInt(el?.style?.fontSize || '', 10);
      if (styleSize >= 11 && styleSize <= 28) return styleSize;
    } catch {}
    return 13;
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // --------------------------------------------------------------------------
  // 1. MULTI-CDN MONACO AMD LOADER + CROSS-ORIGIN WORKER SHIM
  // --------------------------------------------------------------------------
  function loadMonacoFromBase(cdnBase) {
    return new Promise((resolve, reject) => {
      if (global.monaco && global.monaco.editor) {
        state.monaco = global.monaco;
        configureMonacoOnce(state.monaco);
        resolve(state.monaco);
        return;
      }

      state.activeCdnBase = cdnBase;
      global.MonacoEnvironment = {
        getWorkerUrl: function (_moduleId, _label) {
          const workerScript = `
            self.MonacoEnvironment = { baseUrl: '${cdnBase.replace(/\/vs$/, '/')}' };
            importScripts('${cdnBase}/base/worker/workerMain.js');
          `;
          return `data:text/javascript;charset=utf-8,${encodeURIComponent(workerScript)}`;
        },
      };

      const finishRequire = () => {
        if (typeof global.require !== 'function') {
          reject(new Error('Monaco AMD require not available'));
          return;
        }
        try {
          global.require.config({ paths: { vs: cdnBase } });
          global.require(
            ['vs/editor/editor.main'],
            () => {
              if (!global.monaco || !global.monaco.editor) {
                reject(new Error('Monaco failed to initialize'));
                return;
              }
              state.monaco = global.monaco;
              configureMonacoOnce(state.monaco);
              resolve(state.monaco);
            },
            (err) => reject(err)
          );
        } catch (err) {
          reject(err);
        }
      };

      const existing = document.querySelector(`script[data-monaco-loader="${cdnBase}"]`);
      if (existing) {
        if (typeof global.require === 'function') finishRequire();
        else {
          existing.addEventListener('load', finishRequire, { once: true });
          existing.addEventListener('error', reject, { once: true });
        }
        return;
      }

      const script = document.createElement('script');
      script.src = `${cdnBase}/loader.js`;
      script.async = true;
      script.dataset.monacoLoader = cdnBase;
      script.onload = finishRequire;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  function loadMonaco() {
    if (state.monaco) return Promise.resolve(state.monaco);
    if (state.loadFailed) return Promise.reject(new Error('Monaco loader previously failed'));
    if (state.loadingPromise) return state.loadingPromise;

    state.loadingPromise = loadMonacoFromBase(MONACO_CDN_BASES[0])
      .catch(() => loadMonacoFromBase(MONACO_CDN_BASES[1]))
      .catch((err) => {
        state.loadFailed = true;
        throw err;
      });

    return state.loadingPromise;
  }

  // --------------------------------------------------------------------------
  // 2. VIRTUAL STDLIB MODELS (F12 / ALT+F12 PEEK DEFINITION FOR BUILTINS)
  // --------------------------------------------------------------------------
  function ensureVirtualStdlibModel(monaco, lang) {
    const E = global.CodeArenaLangEngines;
    if (!E || typeof E.getVirtualStdlib !== 'function') return null;
    const norm = E.normalizeLang(lang);
    const existing = state.stdlibModels.get(norm);
    if (existing && !existing.isDisposed()) return existing;

    const stdlib = E.getVirtualStdlib(norm);
    const uri = monaco.Uri.parse(stdlib.uri);
    let model = monaco.editor.getModel(uri);
    if (!model) {
      model = monaco.editor.createModel(stdlib.content, norm === 'javascript' ? 'typescript' : norm, uri);
    }
    state.stdlibModels.set(norm, model);
    return model;
  }

  // --------------------------------------------------------------------------
  // 3. MONACO THEMES, REAL TS/JS WORKER CONFIG & FULL VS CODE PROVIDERS
  // --------------------------------------------------------------------------
  function applyTsJsCompilerOptions(monaco) {
    try {
      const tsLang = monaco.languages.typescript;
      const tsDefaults = tsLang.typescriptDefaults;
      const jsDefaults = tsLang.javascriptDefaults;

      const baseOpts = {
        target: tsLang.ScriptTarget.ES2022,
        lib: ['es2022', 'dom'],
        module: tsLang.ModuleKind.ESNext,
        moduleResolution: tsLang.ModuleResolutionKind.NodeJs,
        allowNonTsExtensions: true,
        allowJs: true,
        noEmit: true,
        esModuleInterop: true,
        strictNullChecks: false,
      };

      tsDefaults.setCompilerOptions({ ...baseOpts, checkJs: true });
      jsDefaults.setCompilerOptions({ ...baseOpts, checkJs: Boolean(state.prefs.checkJs) });
      tsDefaults.setEagerModelSync(true);
      jsDefaults.setEagerModelSync(true);

      if (typeof tsDefaults.setInlayHintsOptions === 'function') {
        const hintOpts = state.prefs.inlayHints
          ? {
              includeInlayParameterNameHints: 'literals',
              includeInlayParameterNameHintsWhenArgumentMatchesName: false,
              includeInlayFunctionParameterTypeHints: true,
              includeInlayVariableTypeHints: true,
              includeInlayFunctionLikeReturnTypeHints: true,
            }
          : {
              includeInlayParameterNameHints: 'none',
              includeInlayFunctionParameterTypeHints: false,
              includeInlayVariableTypeHints: false,
              includeInlayFunctionLikeReturnTypeHints: false,
            };
        tsDefaults.setInlayHintsOptions(hintOpts);
        jsDefaults.setInlayHintsOptions(hintOpts);
      }

      tsDefaults.setDiagnosticsOptions({
        noSemanticValidation: false,
        noSyntaxValidation: false,
        diagnosticCodesToIgnore: [1108, 1375],
      });
      jsDefaults.setDiagnosticsOptions({
        noSemanticValidation: !state.prefs.checkJs,
        noSyntaxValidation: false,
        diagnosticCodesToIgnore: [1108, 1375, 80001],
      });
    } catch (err) {
      console.warn('[CodeArenaIDE] TS/JS worker defaults config warning:', err);
    }
  }

  function configureMonacoOnce(monaco) {
    if (state.providersRegistered) return;
    state.providersRegistered = true;

    // Antigravity Dark Theme (VS Code Dark+ / CodeArena obsidian + indigo/cyan/emerald)
    monaco.editor.defineTheme('antigravity-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '64748b', fontStyle: 'italic' },
        { token: 'keyword', foreground: '818cf8', fontStyle: 'bold' },
        { token: 'string', foreground: '34d399' },
        { token: 'number', foreground: 'fbbf24' },
        { token: 'type', foreground: '38bdf8' },
        { token: 'identifier', foreground: 'e2e8f0' },
        { token: 'delimiter', foreground: '94a3b8' },
      ],
      colors: {
        'editor.background': '#0b0f17',
        'editor.foreground': '#e2e8f0',
        'editor.lineHighlightBackground': '#131b2e',
        'editor.selectionBackground': '#312e8199',
        'editor.selectionHighlightBackground': '#38bdf822',
        'editor.wordHighlightBackground': '#38bdf828',
        'editor.wordHighlightStrongBackground': '#34d39930',
        'editorCursor.foreground': '#38bdf8',
        'editorLineNumber.foreground': '#475569',
        'editorLineNumber.activeForeground': '#38bdf8',
        'editorGutter.background': '#090d14',
        'editorGhostText.foreground': '#64748b',
        'editorInlayHint.foreground': '#64748b',
        'editorInlayHint.background': '#1e293b88',
        'editorSuggestWidget.background': '#0f172a',
        'editorSuggestWidget.border': '#334155',
        'editorSuggestWidget.selectedBackground': '#1e293b',
        'editorHoverWidget.background': '#0f172a',
        'editorHoverWidget.border': '#334155',
        'peekView.border': '#38bdf8',
        'peekViewEditor.background': '#0c1322',
        'peekViewTitle.background': '#0f172a',
        'peekViewResult.background': '#090d14',
      },
    });

    // Antigravity Light Theme
    monaco.editor.defineTheme('antigravity-light', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '64748b', fontStyle: 'italic' },
        { token: 'keyword', foreground: '4f46e5', fontStyle: 'bold' },
        { token: 'string', foreground: '059669' },
        { token: 'number', foreground: 'd97706' },
        { token: 'type', foreground: '0284c7' },
      ],
      colors: {
        'editor.background': '#f8fafc',
        'editor.foreground': '#0f172a',
        'editor.lineHighlightBackground': '#e2e8f066',
        'editorGutter.background': '#f1f5f9',
        'editorLineNumber.foreground': '#94a3b8',
        'editorLineNumber.activeForeground': '#0284c7',
        'editorGhostText.foreground': '#94a3b8',
        'editorInlayHint.foreground': '#64748b',
        'editorInlayHint.background': '#e2e8f0aa',
        'peekView.border': '#0284c7',
      },
    });

    // Rich CodeArena global typings for Monaco's real TypeScript Compiler Worker
    const codeArenaExtraLib = `
      /** CodeArena singly/doubly linked-list heap node tracked by the Visual Memory Debugger. */
      declare class ListNode {
        /** Numeric value stored in this node. */
        val: number;
        /** Pointer to the next node in the linked list, or null. */
        next: ListNode | null;
        /** Optional pointer to the previous node (doubly-linked list). */
        prev?: ListNode | null;
        constructor(val?: number, next?: ListNode | null);
      }

      /** CodeArena binary tree heap node tracked by the Visual Memory Debugger. */
      declare class TreeNode {
        /** Numeric value stored in this node. */
        val: number;
        /** Left child subtree pointer, or null. */
        left: TreeNode | null;
        /** Right child subtree pointer, or null. */
        right: TreeNode | null;
        constructor(val?: number, left?: TreeNode | null, right?: TreeNode | null);
      }

    `;

    const tkFallbackDts = `
type SuiteName = 'Basic' | 'Complex' | 'Random';
interface ExpectCaseSpec {
  args: unknown[];
  expected?: unknown;
  paramNames?: string[];
  inputDisplay?: string;
  expectedDisplay?: string;
  timeLimitMs?: number;
  tags?: string[];
}
interface ArrayGenOptions { unique?: boolean; sorted?: boolean | 'asc' | 'desc'; }
interface StringArrayGenOptions extends ArrayGenOptions { minWordLength?: number; maxWordLength?: number; charset?: string; }
interface GraphEdgeOptions { directed?: boolean; weighted?: boolean; minWeight?: number; maxWeight?: number; allowSelfLoops?: boolean; }
interface TestKitGen {
  int(min: number, max: number): number;
  float(min: number, max: number, decimals?: number): number;
  bool(probability?: number): boolean;
  string(minLen: number, maxLen: number, charset?: string): string;
  word(minLen?: number, maxLen?: number): string;
  sentence(minWords?: number, maxWords?: number): string;
  char(charset?: string): string;
  alphaNumeric(minLen: number, maxLen: number): string;
  binaryString(minLen: number, maxLen: number): string;
  choice<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  array<T>(itemFactory: (index: number) => T, minLen: number, maxLen: number, options?: ArrayGenOptions): T[];
  intArray(minLen: number, maxLen: number, minVal?: number, maxVal?: number, options?: ArrayGenOptions): number[];
  uniqueInts(count: number, minVal: number, maxVal: number, options?: { sorted?: boolean | 'asc' | 'desc' }): number[];
  stringArray(minLen: number, maxLen: number, options?: StringArrayGenOptions): string[];
  matrix<T>(rows: number, cols: number, itemFactory: (r: number, c: number) => T): T[][];
  record<T extends Record<string, () => unknown>>(shape: T): { [K in keyof T]: ReturnType<T[K]> };
  tuple<T extends Array<() => unknown>>(...factories: T): { [K in keyof T]: T[K] extends () => infer R ? R : never };
  nullable<T>(itemFactory: () => T, nullProbability?: number): T | null;
  sortedPair(min: number, max: number): [number, number];
  graphEdges(nodeCount: number, edgeCount: number, options?: GraphEdgeOptions): number[][];
  random(): number;
}
interface TestKitAssert {
  ok(condition: unknown, message?: string): void;
  strictEqual?<T>(actual: unknown, expected: T, message?: string): void;
  deepStrictEqual?<T>(actual: unknown, expected: T, message?: string): void;
  notStrictEqual?(actual: unknown, expected: unknown, message?: string): void;
  throws?(fn: () => unknown, message?: string): void;
  fail?(message?: string): never;
}
declare function describe(suite: SuiteName, fn: () => void): void;
declare function it(name: string, fn: () => void): void;
declare function test(name: string, fn: () => void): void;
declare function repeat(count: number, fn: (index: number) => void): void;
declare function expectCase(spec: ExpectCaseSpec): void;
declare const gen: TestKitGen;
declare const assert: TestKitAssert;
`;

    const tkModulesFallbackDts = `
declare module '@code-arena/testkit' {
  export type { SuiteName, ExpectCaseSpec, ArrayGenOptions, StringArrayGenOptions, GraphEdgeOptions, TestKitGen, TestKitAssert };
  export { describe, it, test, repeat, expectCase, gen, assert };
  const _default: { describe: typeof describe; it: typeof it; test: typeof test; repeat: typeof repeat; expectCase: typeof expectCase; gen: typeof gen; assert: typeof assert };
  export default _default;
}
declare module '@codearena/testkit' { export * from '@code-arena/testkit'; import _d from '@code-arena/testkit'; export default _d; }
declare module 'assert' {
  export function ok(value: unknown, message?: string): void;
  export function strictEqual<T>(actual: unknown, expected: T, message?: string): void;
  export function notStrictEqual(actual: unknown, expected: unknown, message?: string): void;
  export function deepStrictEqual<T>(actual: unknown, expected: T, message?: string): void;
  export function notDeepStrictEqual(actual: unknown, expected: unknown, message?: string): void;
  export function throws(fn: () => unknown, message?: string | RegExp): void;
  export function fail(message?: string): never;
  const _assert: { (v: unknown, msg?: string): void; ok: typeof ok; strictEqual: typeof strictEqual; notStrictEqual: typeof notStrictEqual; deepStrictEqual: typeof deepStrictEqual; throws: typeof throws; fail: typeof fail };
  export default _assert;
}
declare module 'node:assert' { export * from 'assert'; import _d from 'assert'; export default _d; }
declare module 'node:assert/strict' { export * from 'assert'; import _d from 'assert'; export default _d; }
declare module 'util' {
  export function isDeepStrictEqual(val1: unknown, val2: unknown): boolean;
  export function format(format?: unknown, ...param: unknown[]): string;
  const _util: { isDeepStrictEqual: typeof isDeepStrictEqual; format: typeof format };
  export default _util;
}
declare module 'node:util' { export * from 'util'; import _d from 'util'; export default _d; }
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
  const _path: { sep: string; delimiter: string; join: typeof join; resolve: typeof resolve; normalize: typeof normalize; basename: typeof basename; dirname: typeof dirname; extname: typeof extname; isAbsolute: typeof isAbsolute; parse: typeof parse };
  export default _path;
}
declare module 'node:path' { export * from 'path'; import _d from 'path'; export default _d; }
declare module 'node:path/posix' { export * from 'path'; import _d from 'path'; export default _d; }
declare module 'url' {
  export const URL: typeof globalThis.URL;
  export const URLSearchParams: typeof globalThis.URLSearchParams;
  const _url: { URL: typeof URL; URLSearchParams: typeof URLSearchParams };
  export default _url;
}
declare module 'node:url' { export * from 'url'; import _d from 'url'; export default _d; }
declare module 'buffer' {
  export interface SafeBuffer { readonly length: number; readonly [i: number]: number; toString(enc?: 'utf8' | 'utf-8' | 'hex' | 'base64'): string; slice(start?: number, end?: number): SafeBuffer; equals(other: SafeBuffer): boolean; }
  export interface SafeBufferConstructor { from(v: string | ArrayLike<number>, enc?: 'utf8' | 'utf-8' | 'hex' | 'base64'): SafeBuffer; alloc(size: number, fill?: number): SafeBuffer; concat(list: SafeBuffer[]): SafeBuffer; byteLength(v: string, enc?: 'utf8' | 'utf-8' | 'hex' | 'base64'): number; isBuffer(o: unknown): o is SafeBuffer; }
  export const Buffer: SafeBufferConstructor;
  const _buffer: { Buffer: SafeBufferConstructor };
  export default _buffer;
}
declare module 'node:buffer' { export * from 'buffer'; import _d from 'buffer'; export default _d; }
declare module 'crypto' {
  export function randomUUID(): string;
  export function randomInt(max: number): number;
  export function randomInt(min: number, max: number): number;
  export function createHash(algorithm: string): { update(data: string): { digest(encoding?: 'hex' | 'base64'): string } };
  const _crypto: { randomUUID: typeof randomUUID; randomInt: typeof randomInt; createHash: typeof createHash };
  export default _crypto;
}
declare module 'node:crypto' { export * from 'crypto'; import _d from 'crypto'; export default _d; }
`;

    const activeTestKitDts =
      (typeof window !== 'undefined' && window.CodeArenaTestKit && window.CodeArenaTestKit.TESTKIT_DTS) ||
      tkFallbackDts;
    const activeTestKitModulesDts =
      (typeof window !== 'undefined' && window.CodeArenaTestKit && window.CodeArenaTestKit.TESTKIT_MODULES_DTS) ||
      tkModulesFallbackDts;

    try {
      monaco.languages.typescript.typescriptDefaults.addExtraLib(codeArenaExtraLib, 'ts:codearena-globals.d.ts');
      monaco.languages.typescript.javascriptDefaults.addExtraLib(codeArenaExtraLib, 'ts:codearena-globals.d.ts');
      monaco.languages.typescript.typescriptDefaults.addExtraLib(activeTestKitDts, 'ts:codearena-testkit-globals.d.ts');
      monaco.languages.typescript.javascriptDefaults.addExtraLib(activeTestKitDts, 'ts:codearena-testkit-globals.d.ts');
      monaco.languages.typescript.typescriptDefaults.addExtraLib(activeTestKitModulesDts, 'file:///node_modules/@code-arena/testkit/index.d.ts');
      monaco.languages.typescript.javascriptDefaults.addExtraLib(activeTestKitModulesDts, 'file:///node_modules/@code-arena/testkit/index.d.ts');
    } catch {}
    applyTsJsCompilerOptions(monaco);

    // Handle F12 / Ctrl+Click jumping into virtual stdlib files by opening Peek Definition inline!
    if (typeof monaco.editor.registerEditorOpener === 'function') {
      monaco.editor.registerEditorOpener({
        openCodeEditor: (source, resource, selectionOrPosition) => {
          if (resource && String(resource.toString()).startsWith('inmemory://codearena-stdlib/')) {
            if (source && typeof source.trigger === 'function') {
              source.trigger('codearena', 'editor.action.peekDefinition', null);
              return true;
            }
          }
          if (source && resource && source.getModel()?.uri?.toString() === resource.toString() && selectionOrPosition) {
            const pos = selectionOrPosition.startLineNumber
              ? { lineNumber: selectionOrPosition.startLineNumber, column: selectionOrPosition.startColumn }
              : selectionOrPosition;
            source.revealPositionInCenter(pos);
            source.setPosition(pos);
            return true;
          }
          return false;
        },
      });
    }

    registerCompletionProviders(monaco);
    registerHoverProviders(monaco);
    registerSignatureHelpProviders(monaco);
    registerDefinitionProviders(monaco);
    registerReferenceAndHighlightProviders(monaco);
    registerDocumentSymbolProviders(monaco);
    registerRenameProviders(monaco);
    registerInlayHintsProviders(monaco);
    registerFormattingProviders(monaco);
    registerFoldingProviders(monaco);
    registerQuickFixProviders(monaco);
    registerInlineGhostProviders(monaco);
    attachThemeObserver(monaco);
  }

  function attachThemeObserver(monaco) {
    if (state.themeObserverAttached) return;
    state.themeObserverAttached = true;
    const observer = new MutationObserver(() => {
      monaco.editor.setTheme(isDarkMode() ? 'antigravity-dark' : 'antigravity-light');
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }

  // --------------------------------------------------------------------------
  // 4. ALL STANDARD VS CODE LANGUAGE PROVIDERS (JS, TS, PYTHON, C++)
  // --------------------------------------------------------------------------
  function getActiveRuntimeShapes() {
    try {
      if (global.state && global.state.page === 'lesson-display') {
        return global.state.lessonRuntimeShapes || null;
      }
      if (global.state && global.state.arenaRuntimeShapes) {
        return global.state.arenaRuntimeShapes;
      }
    } catch {}
    return null;
  }

  function mapCompletionKind(monaco, kind) {
    const K = monaco.languages.CompletionItemKind;
    switch (String(kind || '').toLowerCase()) {
      case 'method': return K.Method;
      case 'function': return K.Function;
      case 'property': return K.Property;
      case 'class': return K.Class;
      case 'struct': return K.Struct;
      case 'module': return K.Module;
      case 'constant': return K.Constant;
      case 'type': return K.Interface;
      case 'keyword': return K.Keyword;
      case 'snippet': return K.Snippet;
      case 'variable': return K.Variable;
      default: return K.Field;
    }
  }

  function mapSymbolKind(monaco, kind) {
    const S = monaco.languages.SymbolKind;
    switch (String(kind || '').toLowerCase()) {
      case 'class': return S.Class;
      case 'struct': return S.Struct;
      case 'method': return S.Method;
      case 'function': return S.Function;
      case 'property': return S.Property;
      case 'module': return S.Module;
      case 'type': return S.Interface;
      case 'constant': return S.Constant;
      default: return S.Variable;
    }
  }

  function registerCompletionProviders(monaco) {
    // A. Python & C++: Full expression-type, stdlib, STL, import, and scope completions
    //    For C++, also enriches with real LLVM Clang `-code-completion-at` when Clang WASM is warm!
    for (const lang of ['python', 'cpp', 'lua']) {
      monaco.languages.registerCompletionItemProvider(lang, {
        triggerCharacters: lang === 'cpp' ? ['.', '>', ':', '<'] : lang === 'lua' ? ['.', ':', '('] : ['.', '('],
        provideCompletionItems: async (model, position, context, token) => {
          if (token?.isCancellationRequested) return { suggestions: [] };
          const E = global.CodeArenaLangEngines;
          if (!E) return { suggestions: [] };
          const offset = model.getOffsetAt(position);
          const word = model.getWordUntilPosition(position);
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
          };
          const res = E.getCompletions(model.getValue(), offset, lang, {
            runtimeShapes: getActiveRuntimeShapes(),
          });
          const seen = new Set();
          const suggestions = [];

          // Enrich C++ completions with real Clang semantic completions on explicit Ctrl+Space when warm
          if (
            lang === 'cpp' &&
            global.__caCppStatus === 'ready' &&
            !isExecutionBusy() &&
            typeof global.CodeArenaCppComplete === 'function' &&
            context?.triggerKind === monaco.languages.CompletionTriggerKind.Invoke
          ) {
            try {
              const clangItems = await global.CodeArenaCppComplete(model.getValue(), position.lineNumber, position.column);
              if (token?.isCancellationRequested) return { suggestions: [] };
              for (let i = 0; i < clangItems.length; i++) {
                const ci = clangItems[i];
                if (!ci || !ci.label || seen.has(ci.label)) continue;
                seen.add(ci.label);
                suggestions.push({
                  label: ci.label,
                  kind: mapCompletionKind(monaco, ci.kind),
                  detail: `${ci.detail || ''} (Clang)`,
                  insertText: ci.insert || ci.label,
                  sortText: `0_clang_${String(i).padStart(3, '0')}`,
                  range,
                });
              }
            } catch {}
          }

          (res?.items || []).slice(0, 120).forEach((item, idx) => {
            if (!item || !item.label || seen.has(item.label)) return;
            seen.add(item.label);
            suggestions.push({
              label: item.label,
              kind: mapCompletionKind(monaco, item.kind),
              detail: item.detail || '',
              documentation: item.doc ? { value: item.doc } : undefined,
              insertText: item.insert || item.label,
              sortText: `${item.priority || 1}_${String(idx).padStart(3, '0')}`,
              range,
            });
          });
          return { suggestions };
        },
      });
    }

    // B. JS & TS: Preserve Monaco's native TypeScript Compiler Worker (lib.es2022)
    //    without clobbering/duplicating; ONLY add:
    //    1. Smart numeric literal dot auto-box (`1.toString` -> `(1).toString`)
    //    2. Live CodeArena execution trace runtime properties
    for (const lang of ['javascript', 'typescript']) {
      monaco.languages.registerCompletionItemProvider(lang, {
        triggerCharacters: ['.'],
        provideCompletionItems: (model, position) => {
          const E = global.CodeArenaLangEngines;
          if (!E) return { suggestions: [] };
          const code = model.getValue();
          const offset = model.getOffsetAt(position);
          const before = code.slice(0, offset);
          const word = model.getWordUntilPosition(position);
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
          };
          const suggestions = [];

          // 1. Numeric literal dot fix: `1.toS` -> `(1).toString`
          const access = E.extractMemberAccess(before, lang);
          if (access && access.isNumericDotFix) {
            const numStartPos = model.getPositionAt(access.replaceStartOffset);
            const fullRange = new monaco.Range(
              numStartPos.lineNumber,
              numStartPos.column,
              position.lineNumber,
              position.column
            );
            const res = E.getCompletions(code, offset, lang, {});
            for (const item of (res?.items || []).slice(0, 20)) {
              suggestions.push({
                label: item.label,
                kind: mapCompletionKind(monaco, item.kind),
                detail: `${item.detail} (auto-wraps ${access.rawNum} → (${access.rawNum}).${item.label})`,
                documentation: item.doc ? { value: item.doc } : undefined,
                insertText: `(${access.rawNum}).${item.label}`,
                filterText: item.label,
                range: fullRange,
              });
            }
          }

          // 2. Runtime trace heap keys not statically visible to TS worker
          const shapes = getActiveRuntimeShapes();
          if (access && !access.isNumericDotFix && shapes && /^[A-Za-z_$][\w$]*$/.test(access.receiverExpr)) {
            const shape = shapes[access.receiverExpr];
            if (shape && Array.isArray(shape.ownKeys)) {
              const pfx = (access.prefix || '').toLowerCase();
              shape.ownKeys.forEach((k, idx) => {
                if (pfx && !k.toLowerCase().includes(pfx)) return;
                suggestions.push({
                  label: k,
                  kind: monaco.languages.CompletionItemKind.Property,
                  detail: `(runtime trace ${shape.protoType || shape.type || 'object'}) .${k}`,
                  documentation: { value: `Observed at runtime on \`${access.receiverExpr}\` during execution trace.` },
                  insertText: k,
                  sortText: `0_rt_${String(idx).padStart(2, '0')}`,
                  range,
                });
              });
            }
          }

          return { suggestions };
        },
      });
    }
  }

  function registerHoverProviders(monaco) {
    // Python & C++ full hover docs; JS/TS already gets full hover from TS Compiler Worker
    // (we only add CodeArena trace/doc hints on JS/TS if needed)
    for (const lang of ['python', 'cpp', 'lua']) {
      monaco.languages.registerHoverProvider(lang, {
        provideHover: (model, position) => {
          const E = global.CodeArenaLangEngines;
          if (!E) return null;
          const word = model.getWordAtPosition(position);
          if (!word) return null;
          const contents = E.getHoverInfo(model.getValue(), position.lineNumber, position.column, word.word, lang);
          if (!contents || !contents.length) return null;
          return {
            range: new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
            contents: contents.map((v) => ({ value: v })),
          };
        },
      });
    }
  }

  function registerSignatureHelpProviders(monaco) {
    for (const lang of ['python', 'cpp', 'lua']) {
      monaco.languages.registerSignatureHelpProvider(lang, {
        signatureHelpTriggerCharacters: ['(', ','],
        signatureHelpRetriggerCharacters: [','],
        provideSignatureHelp: (model, position) => {
          const E = global.CodeArenaLangEngines;
          if (!E) return null;
          const sig = E.getSignatureHelp(model.getValue(), model.getOffsetAt(position), lang);
          if (!sig) return null;
          return {
            value: sig,
            dispose: () => {},
          };
        },
      });
    }
  }

  function registerDefinitionProviders(monaco) {
    for (const lang of SUPPORTED_LANGS) {
      monaco.languages.registerDefinitionProvider(lang, {
        provideDefinition: (model, position) => {
          const E = global.CodeArenaLangEngines;
          if (!E) return null;
          const word = model.getWordAtPosition(position);
          if (!word) return null;

          // For JS/TS, let Monaco's native TS worker resolve local symbols; we supply virtual stdlib Peek fallback
          const def = E.getDefinition(model.getValue(), position.lineNumber, position.column, word.word, lang);
          if (!def) return null;

          if (!def.isStdlib) {
            if (lang === 'javascript' || lang === 'typescript') return null; // avoid duplicating TS worker local def
            return {
              uri: model.uri,
              range: def.range,
            };
          }

          const stdModel = ensureVirtualStdlibModel(monaco, lang);
          if (!stdModel) return null;
          const ln = Math.max(1, Math.min(def.lineNumber, stdModel.getLineCount()));
          return {
            uri: stdModel.uri,
            range: new monaco.Range(ln, 1, ln, stdModel.getLineMaxColumn(ln)),
          };
        },
      });
    }
  }

  function registerReferenceAndHighlightProviders(monaco) {
    for (const lang of ['python', 'cpp', 'lua']) {
      monaco.languages.registerReferenceProvider(lang, {
        provideReferences: (model, position) => {
          const E = global.CodeArenaLangEngines;
          if (!E) return [];
          const word = model.getWordAtPosition(position);
          if (!word) return [];
          return E.findAllOccurrences(model.getValue(), word.word, lang).map((occ) => ({
            uri: model.uri,
            range: occ.range,
          }));
        },
      });

      monaco.languages.registerDocumentHighlightProvider(lang, {
        provideDocumentHighlights: (model, position) => {
          const E = global.CodeArenaLangEngines;
          if (!E) return [];
          const word = model.getWordAtPosition(position);
          if (!word) return [];
          const Kind = monaco.languages.DocumentHighlightKind;
          return E.findAllOccurrences(model.getValue(), word.word, lang).map((occ) => ({
            range: occ.range,
            kind: occ.isWrite ? Kind.Write : Kind.Read,
          }));
        },
      });
    }
  }

  function registerDocumentSymbolProviders(monaco) {
    const convertSym = (sym) => ({
      name: sym.name,
      detail: sym.detail || '',
      kind: mapSymbolKind(monaco, sym.kind),
      tags: [],
      range: sym.range,
      selectionRange: sym.selectionRange || sym.range,
      children: (sym.children || []).map(convertSym),
    });

    for (const lang of ['python', 'cpp', 'lua']) {
      monaco.languages.registerDocumentSymbolProvider(lang, {
        provideDocumentSymbols: (model) => {
          const E = global.CodeArenaLangEngines;
          if (!E) return [];
          const analysis = E.analyzeDocument(model.getValue(), lang);
          return (analysis.symbols || []).map(convertSym);
        },
      });
    }
  }

  function registerRenameProviders(monaco) {
    for (const lang of ['python', 'cpp', 'lua']) {
      monaco.languages.registerRenameProvider(lang, {
        resolveRenameLocation: (model, position) => {
          const word = model.getWordAtPosition(position);
          if (!word) return { rejectReason: 'No symbol at cursor to rename.' };
          return {
            range: new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
            text: word.word,
          };
        },
        provideRenameEdits: (model, position, newName) => {
          const E = global.CodeArenaLangEngines;
          if (!E) return null;
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(newName)) {
            return { rejectReason: `'${newName}' is not a valid identifier.` };
          }
          const word = model.getWordAtPosition(position);
          if (!word) return null;
          const occs = E.findAllOccurrences(model.getValue(), word.word, lang);
          return {
            edits: occs.map((occ) => ({
              resource: model.uri,
              versionId: model.getVersionId(),
              textEdit: { range: occ.range, text: newName },
            })),
          };
        },
      });
    }
  }

  function registerInlayHintsProviders(monaco) {
    if (typeof monaco.languages.registerInlayHintsProvider !== 'function') return;
    for (const lang of ['python', 'cpp', 'lua']) {
      monaco.languages.registerInlayHintsProvider(lang, {
        provideInlayHints: (model) => {
          if (!state.prefs.inlayHints) return { hints: [], dispose: () => {} };
          const E = global.CodeArenaLangEngines;
          if (!E) return { hints: [], dispose: () => {} };
          const rawHints = E.getInlayHints(model.getValue(), lang);
          return {
            hints: rawHints.map((h) => ({
              position: { lineNumber: h.lineNumber, column: h.column },
              label: h.label,
              kind: monaco.languages.InlayHintKind?.Type || 1,
              tooltip: h.tooltip,
              paddingLeft: false,
            })),
            dispose: () => {},
          };
        },
      });
    }
  }

  function registerFormattingProviders(monaco) {
    for (const lang of ['python', 'cpp', 'lua']) {
      monaco.languages.registerDocumentFormattingEditProvider(lang, {
        provideDocumentFormattingEdits: (model, options) => {
          const E = global.CodeArenaLangEngines;
          if (!E) return [];
          const formatted = E.formatDocument(model.getValue(), lang, options?.tabSize || state.prefs.tabSize);
          return [
            {
              range: model.getFullModelRange(),
              text: formatted,
            },
          ];
        },
      });
    }
  }

  function registerFoldingProviders(monaco) {
    for (const lang of ['python', 'cpp', 'lua']) {
      monaco.languages.registerFoldingRangeProvider(lang, {
        provideFoldingRanges: (model) => {
          const E = global.CodeArenaLangEngines;
          if (!E) return [];
          return E.getFoldingRanges(model.getValue(), lang);
        },
      });
    }
  }

  // --------------------------------------------------------------------------
  // 5. CUSTOM ANTIGRAVITY-STYLE LINTER & QUICK FIXES (JS, TS, PYTHON, C++)
  // --------------------------------------------------------------------------
  function runCustomLint(monaco, model, lang) {
    if (!model || model.isDisposed()) return [];
    const code = model.getValue();
    const lines = code.split('\n');
    const markers = [];
    const normLang = normalizeLanguage(lang);
    const Sev = monaco.MarkerSeverity;

    // 5A. Universal bracket/brace/paren balance check
    const stack = [];
    const openToClose = { '(': ')', '[': ']', '{': '}' };
    const closeToOpen = { ')': '(', ']': '[', '}': '{' };
    let inBlockComment = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let inStr = null;
      for (let j = 0; j < line.length; j++) {
        const ch = line[j];
        const next = line[j + 1];
        if (inBlockComment) {
          if (ch === '*' && next === '/') { inBlockComment = false; j++; }
          continue;
        }
        if (inStr) {
          if (ch === '\\') { j++; continue; }
          if (ch === inStr) inStr = null;
          continue;
        }
        if (normLang !== 'python' && ch === '/' && next === '/') break;
        if (normLang !== 'python' && ch === '/' && next === '*') { inBlockComment = true; j++; continue; }
        if (normLang === 'python' && ch === '#') break;
        if (ch === '"' || ch === "'" || (ch === '`' && normLang !== 'python')) { inStr = ch; continue; }
        if (openToClose[ch]) {
          stack.push({ ch, line: i + 1, col: j + 1 });
        } else if (closeToOpen[ch]) {
          const top = stack[stack.length - 1];
          if (!top || top.ch !== closeToOpen[ch]) {
            markers.push({
              severity: Sev.Error,
              code: 'CA007',
              source: 'CodeArena Lint',
              message: `Unexpected closing '${ch}' with no matching '${closeToOpen[ch]}'.`,
              startLineNumber: i + 1,
              startColumn: j + 1,
              endLineNumber: i + 1,
              endColumn: j + 2,
            });
          } else {
            stack.pop();
          }
        }
      }
    }
    for (const unclosed of stack.slice(-3)) {
      markers.push({
        severity: Sev.Error,
        code: 'CA007',
        source: 'CodeArena Lint',
        message: `Unclosed '${unclosed.ch}' — expected matching '${openToClose[unclosed.ch]}'.`,
        startLineNumber: unclosed.line,
        startColumn: unclosed.col,
        endLineNumber: unclosed.line,
        endColumn: unclosed.col + 1,
      });
    }

    // 5B. JS / TS lint rules
    if (normLang === 'javascript' || normLang === 'typescript') {
      const declaredVars = [];
      let activeWhileVar = null;
      let activeWhileLine = -1;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
        const codeOnly = line.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""').replace(/\/\/.*$/, '');

        const eqRe = /(^|[^=!<>])(==|!=)(?!=)/g;
        let m;
        while ((m = eqRe.exec(codeOnly)) !== null) {
          const opCol = m.index + m[1].length + 1;
          markers.push({
            severity: Sev.Warning,
            code: 'CA001',
            source: 'CodeArena Lint',
            message: `Use strict equality '${m[2]}=' instead of '${m[2]}'.`,
            startLineNumber: i + 1,
            startColumn: opCol,
            endLineNumber: i + 1,
            endColumn: opCol + 2,
          });
        }

        const varMatch = /\bvar\s+([A-Za-z_$][\w$]*)/.exec(codeOnly);
        if (varMatch) {
          const col = varMatch.index + 1;
          markers.push({
            severity: Sev.Warning,
            code: 'CA002',
            source: 'CodeArena Lint',
            message: `Avoid 'var' for '${varMatch[1]}'; prefer 'let' or 'const'.`,
            startLineNumber: i + 1,
            startColumn: col,
            endLineNumber: i + 1,
            endColumn: col + 3,
          });
        }

        const dbgMatch = /\bdebugger\b/.exec(codeOnly);
        if (dbgMatch) {
          markers.push({
            severity: Sev.Warning,
            code: 'CA003',
            source: 'CodeArena Lint',
            message: `Remove 'debugger' statement before submitting.`,
            startLineNumber: i + 1,
            startColumn: dbgMatch.index + 1,
            endLineNumber: i + 1,
            endColumn: dbgMatch.index + 9,
          });
        }

        const whileSingle = /\bwhile\s*\(\s*([A-Za-z_$][\w$]*)\s*(?:!==?\s*null)?\s*\)/.exec(codeOnly);
        if (whileSingle) {
          activeWhileVar = whileSingle[1];
          activeWhileLine = i;
        }
        if (activeWhileVar && i > activeWhileLine && i <= activeWhileLine + 8) {
          const derefRe = new RegExp(`\\b${activeWhileVar}\\.next\\.next\\b`);
          const derefMatch = derefRe.exec(codeOnly);
          if (derefMatch && !codeOnly.includes(`${activeWhileVar}.next &&`) && !codeOnly.includes(`${activeWhileVar}.next?.`)) {
            markers.push({
              severity: Sev.Info,
              code: 'CA004',
              source: 'CodeArena Pointer Safety',
              message: `Potential null dereference on '${activeWhileVar}.next.next' — guard '${activeWhileVar}.next' first.`,
              startLineNumber: i + 1,
              startColumn: derefMatch.index + 1,
              endLineNumber: i + 1,
              endColumn: derefMatch.index + derefMatch[0].length + 1,
            });
          }
        }

        const infMatch = /\bwhile\s*\(\s*true\s*\)/.exec(codeOnly);
        if (infMatch && !/\b(break|return|throw)\b/.test(code)) {
          markers.push({
            severity: Sev.Warning,
            code: 'CA005',
            source: 'CodeArena Lint',
            message: `Possible infinite loop: 'while (true)' has no 'break' or 'return'.`,
            startLineNumber: i + 1,
            startColumn: infMatch.index + 1,
            endLineNumber: i + 1,
            endColumn: infMatch.index + infMatch[0].length + 1,
          });
        }

        const declMatch = /\b(?:let|const)\s+([A-Za-z_$][\w$]*)\s*=/.exec(codeOnly);
        if (declMatch && !declMatch[1].startsWith('_')) {
          declaredVars.push({
            name: declMatch[1],
            line: i + 1,
            col: declMatch.index + declMatch[0].indexOf(declMatch[1]) + 1,
          });
        }
      }

      const strippedAll = code.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const v of declaredVars) {
        const occurrences = (strippedAll.match(new RegExp(`\\b${v.name}\\b`, 'g')) || []).length;
        if (occurrences <= 1) {
          markers.push({
            severity: Sev.Hint,
            code: 'CA006',
            source: 'CodeArena Lint',
            message: `'${v.name}' is declared but its value is never read.`,
            startLineNumber: v.line,
            startColumn: v.col,
            endLineNumber: v.line,
            endColumn: v.col + v.name.length,
            tags: [monaco.MarkerTag.Unnecessary],
          });
        }
      }
    }

    // 5C. Python lint rules
    if (normLang === 'python') {
      const hasTabs = lines.some((l) => /^\t/.test(l));
      const hasSpaces = lines.some((l) => /^  +/.test(l));
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const codeOnly = line.replace(/#.*$/, '').trimEnd();
        const trimmed = codeOnly.trim();
        if (!trimmed) continue;

        if (/^(def|class|if|elif|else|for|while|try|except|finally|with)\b/.test(trimmed) && !trimmed.endsWith(':') && !trimmed.endsWith('\\')) {
          markers.push({
            severity: Sev.Error,
            code: 'PY001',
            source: 'CodeArena Python Lint',
            message: `Expected ':' at the end of '${trimmed.split(/\s+/)[0]}' statement.`,
            startLineNumber: i + 1,
            startColumn: Math.max(1, codeOnly.length),
            endLineNumber: i + 1,
            endColumn: codeOnly.length + 1,
          });
        }
        if (hasTabs && hasSpaces && /^\t/.test(line)) {
          markers.push({
            severity: Sev.Warning,
            code: 'PY002',
            source: 'CodeArena Python Lint',
            message: 'Inconsistent indentation: mixing tabs and spaces.',
            startLineNumber: i + 1,
            startColumn: 1,
            endLineNumber: i + 1,
            endColumn: 2,
          });
        }
        const noneEq = /([=!]=)\s*None\b/.exec(codeOnly);
        if (noneEq) {
          markers.push({
            severity: Sev.Info,
            code: 'PY003',
            source: 'CodeArena Python Lint',
            message: `Comparison to None should use '${noneEq[1] === '==' ? 'is None' : 'is not None'}'.`,
            startLineNumber: i + 1,
            startColumn: noneEq.index + 1,
            endLineNumber: i + 1,
            endColumn: noneEq.index + noneEq[0].length + 1,
          });
        }
      }
    }

    // 5D. C++ lint rules
    if (normLang === 'cpp') {
      const hasDelete = /\bdelete\b/.test(code);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const codeOnly = line.replace(/\/\/.*$/, '').trimEnd();
        const trimmed = codeOnly.trim();
        if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('*')) continue;

        if (
          /^(return|int|long|double|float|bool|char|auto|std::|ListNode|TreeNode)\b/.test(trimmed) &&
          !trimmed.endsWith(';') &&
          !trimmed.endsWith('{') &&
          !trimmed.endsWith('}') &&
          !trimmed.endsWith(':') &&
          !trimmed.endsWith(',') &&
          !/\)\s*$/.test(trimmed)
        ) {
          markers.push({
            severity: Sev.Warning,
            code: 'CPP001',
            source: 'CodeArena C++ Lint',
            message: `Possible missing ';' at end of statement.`,
            startLineNumber: i + 1,
            startColumn: Math.max(1, codeOnly.length),
            endLineNumber: i + 1,
            endColumn: codeOnly.length + 1,
          });
        }

        const newMatch = /\bnew\s+[A-Z][\w]*/.exec(codeOnly);
        if (newMatch && !hasDelete) {
          markers.push({
            severity: Sev.Info,
            code: 'CPP002',
            source: 'CodeArena Memory Safety',
            message: `Heap allocation '${newMatch[0]}' has no matching 'delete' — verify ownership to prevent leaks.`,
            startLineNumber: i + 1,
            startColumn: newMatch.index + 1,
            endLineNumber: i + 1,
            endColumn: newMatch.index + newMatch[0].length + 1,
          });
        }

        const nullMatch = /\bNULL\b/.exec(codeOnly);
        if (nullMatch) {
          markers.push({
            severity: Sev.Info,
            code: 'CPP003',
            source: 'CodeArena C++ Lint',
            message: `Prefer 'nullptr' over 'NULL' in modern C++.`,
            startLineNumber: i + 1,
            startColumn: nullMatch.index + 1,
            endLineNumber: i + 1,
            endColumn: nullMatch.index + 5,
          });
        }
      }
    }

    monaco.editor.setModelMarkers(model, LINT_OWNER, markers);
    return markers;
  }

  function registerQuickFixProviders(monaco) {
    for (const lang of SUPPORTED_LANGS) {
      monaco.languages.registerCodeActionProvider(lang, {
        provideCodeActions: (model, _range, context) => {
          const actions = [];
          for (const marker of context.markers || []) {
            const code = typeof marker.code === 'object' ? marker.code.value : marker.code;
            const text = model.getValueInRange(marker);
            const mkFix = (title, range, replacement) => ({
              title,
              kind: 'quickfix',
              diagnostics: [marker],
              isPreferred: true,
              edit: { edits: [{ resource: model.uri, textEdit: { range, text: replacement } }] },
            });

            if (code === 'CA001' && (text === '==' || text === '!=')) {
              actions.push(mkFix(`Replace '${text}' with '${text}='`, marker, `${text}=`));
            } else if (code === 'CA002') {
              actions.push(mkFix(`Convert 'var' to 'let'`, marker, 'let'));
            } else if (code === 'CA003') {
              actions.push(mkFix(`Remove 'debugger' statement`, new monaco.Range(marker.startLineNumber, 1, marker.startLineNumber + 1, 1), ''));
            } else if (code === 'CA004' && text.endsWith('.next.next')) {
              const base = text.replace(/\.next\.next$/, '');
              actions.push(mkFix(`Use optional chaining '${base}.next?.next'`, marker, `${base}.next?.next`));
            } else if (code === 'PY001') {
              const lineLen = model.getLineLength(marker.startLineNumber);
              actions.push(mkFix(`Append missing ':'`, new monaco.Range(marker.startLineNumber, lineLen + 1, marker.startLineNumber, lineLen + 1), ':'));
            } else if (code === 'PY003') {
              const rep = text.startsWith('!=') ? 'is not None' : 'is None';
              actions.push(mkFix(`Replace with '${rep}'`, marker, rep));
            } else if (code === 'CPP001') {
              const lineLen = model.getLineLength(marker.startLineNumber);
              actions.push(mkFix(`Append missing ';'`, new monaco.Range(marker.startLineNumber, lineLen + 1, marker.startLineNumber, lineLen + 1), ';'));
            } else if (code === 'CPP003') {
              actions.push(mkFix(`Replace 'NULL' with 'nullptr'`, marker, 'nullptr'));
            }
          }
          return { actions, dispose: () => {} };
        },
      });
    }
  }

  // --------------------------------------------------------------------------
  // 6. ANTIGRAVITY-STYLE INLINE GHOST-TEXT TAB COMPLETIONS
  // --------------------------------------------------------------------------
  function computeInlineGhostPrediction(model, position, lang) {
    if (!state.prefs.tabCompletions) return null;
    const lineContent = model.getLineContent(position.lineNumber);
    const before = lineContent.slice(0, position.column - 1);
    const after = lineContent.slice(position.column - 1);

    if (after.trim().length > 0 && !/^[)\]}'",;\s]*$/.test(after)) return null;
    const trimmed = before.trimStart();
    if (!trimmed) return null;

    const indent = before.slice(0, before.length - trimmed.length);
    const normLang = normalizeLanguage(lang);
    const fullCode = model.getValue();

    // 6A. Expression-aware member ghost completion via CodeArenaLangEngines
    const E = global.CodeArenaLangEngines;
    if (E) {
      const access = E.extractMemberAccess(before, normLang);
      if (access && !access.isNumericDotFix && access.prefix.length >= 1) {
        const res = E.getCompletions(fullCode, model.getOffsetAt(position), normLang, {
          runtimeShapes: getActiveRuntimeShapes(),
        });
        const top = res?.items?.[0];
        if (top && top.label.toLowerCase().startsWith(access.prefix.toLowerCase()) && top.label.length > access.prefix.length) {
          const suffix = top.kind === 'method' || top.kind === 'function' ? `${top.label}()` : top.label;
          return suffix.slice(access.prefix.length);
        }
      }
    }

    // 6B. Algorithm & Pointer Idiom Ghost Predictions
    if (normLang === 'javascript' || normLang === 'typescript') {
      const patterns = [
        [/^while\s*\(\s*curr$/, ` && curr.next) {\n${indent}  curr = curr.next;\n${indent}}`],
        [/^while\s*\(\s*curr\s*&&$/, ` curr.next) {\n${indent}  curr = curr.next;\n${indent}}`],
        [/^while\s*\(\s*fast$/, ` && fast.next) {\n${indent}  slow = slow.next;\n${indent}  fast = fast.next.next;\n${indent}}`],
        [/^while\s*\(\s*left\s*<$/, ` right) {\n${indent}  const mid = Math.floor((left + right) / 2);\n${indent}}`],
        [/^if\s*\(\s*!head$/, `) return null;`],
        [/^if\s*\(\s*!root$/, `) return null;`],
        [/^let\s+prev\s*=\s*null$/, `;\n${indent}let curr = head;`],
        [/^let\s+slow\s*=\s*head$/, `;\n${indent}let fast = head;`],
        [/^for\s*\(\s*let\s+i\s*=\s*0$/, `; i < arr.length; i++) {\n${indent}  \n${indent}}`],
        [/^const\s+seen\s*=\s*new\s*$/, `Set();`],
        [/^const\s+map\s*=\s*new\s*$/, `Map();`],
        [/^const\s+next\s*=\s*curr\./, `next;\n${indent}curr.next = prev;\n${indent}prev = curr;\n${indent}curr = next;`],
        [/^describe\s*\(\s*['"]Basic['"]\s*$/, `, () => {\n${indent}  it('handles basic case', () => {\n${indent}    \n${indent}  });\n${indent}});`],
        [/^console\.l$/, `og();`],
      ];
      for (const [re, ghost] of patterns) {
        if (re.test(trimmed)) return ghost;
      }
    } else if (normLang === 'python') {
      const patterns = [
        [/^while\s+curr$/, ` and curr.next:\n${indent}    curr = curr.next`],
        [/^while\s+fast$/, ` and fast.next:\n${indent}    slow = slow.next\n${indent}    fast = fast.next.next`],
        [/^if\s+not\s+head$/, `:\n${indent}    return None`],
        [/^prev\s*=\s*None$/, `\n${indent}curr = head`],
        [/^for\s+i\s+in\s+ran$/, `ge(len(nums)):\n${indent}    `],
        [/^seen\s*=\s*se$/, `t()`],
      ];
      for (const [re, ghost] of patterns) {
        if (re.test(trimmed)) return ghost;
      }
    } else if (normLang === 'cpp') {
      const patterns = [
        [/^while\s*\(\s*curr$/, ` != nullptr && curr->next != nullptr) {\n${indent}  curr = curr->next;\n${indent}}`],
        [/^if\s*\(\s*head\s*==\s*null$/, `ptr) return nullptr;`],
        [/^for\s*\(\s*int\s+i\s*=\s*0$/, `; i < (int)nums.size(); ++i) {\n${indent}  \n${indent}}`],
        [/^std::unordered_m$/, `ap<int, int> seen;`],
        [/^std::vec$/, `tor<int> res;`],
      ];
      for (const [re, ghost] of patterns) {
        if (re.test(trimmed)) return ghost;
      }
    }

    return null;
  }

  function registerInlineGhostProviders(monaco) {
    for (const lang of SUPPORTED_LANGS) {
      monaco.languages.registerInlineCompletionsProvider(lang, {
        provideInlineCompletions: (model, position, _context, token) => {
          if (token?.isCancellationRequested || !state.prefs.tabCompletions) {
            setAcceptPillVisible(model, false);
            return { items: [] };
          }
          if (document.querySelector('.monaco-editor .suggest-widget.visible')) {
            setAcceptPillVisible(model, false);
            return { items: [] };
          }
          const ghost = computeInlineGhostPrediction(model, position, lang);
          if (!ghost) {
            setAcceptPillVisible(model, false);
            return { items: [] };
          }
          setAcceptPillVisible(model, true);
          return {
            items: [
              {
                insertText: ghost,
                range: new monaco.Range(position.lineNumber, position.column, position.lineNumber, position.column),
              },
            ],
          };
        },
        freeInlineCompletions: () => {},
      });
    }
  }

  function setAcceptPillVisible(model, visible) {
    if (!model) return;
    const uriStr = model.uri?.toString();
    for (const entry of state.instances.values()) {
      if (entry.model && !entry.model.isDisposed() && entry.model.uri.toString() === uriStr) {
        const pill = entry.statusEl?.querySelector('[data-ca-accept-tab]');
        if (pill) pill.style.display = visible ? 'inline-flex' : 'none';
      }
    }
  }

  // --------------------------------------------------------------------------
  // 7. BREADCRUMBS, OUTLINE DRAWER, PROBLEMS DRAWER & SETTINGS POPOVER
  // --------------------------------------------------------------------------
  function getSymbolBadge(kind) {
    switch (kind) {
      case 'class': return { glyph: 'C', cls: 'ca-sym-class' };
      case 'struct': return { glyph: 'S', cls: 'ca-sym-class' };
      case 'function': return { glyph: 'ƒ', cls: 'ca-sym-fn' };
      case 'method': return { glyph: 'm', cls: 'ca-sym-fn' };
      case 'type': return { glyph: 'T', cls: 'ca-sym-type' };
      case 'module': return { glyph: 'M', cls: 'ca-sym-mod' };
      default: return { glyph: 'v', cls: 'ca-sym-var' };
    }
  }

  function findBreadcrumbPath(symbols, lineNumber) {
    for (const sym of symbols || []) {
      if (sym.range && lineNumber >= sym.range.startLineNumber && lineNumber <= sym.range.endLineNumber) {
        const childPath = findBreadcrumbPath(sym.children, lineNumber);
        return [sym, ...childPath];
      }
    }
    return [];
  }

  function flattenSymbols(symbols, depth = 0, out = []) {
    for (const sym of symbols || []) {
      out.push({ sym, depth });
      if (sym.children && sym.children.length) flattenSymbols(sym.children, depth + 1, out);
    }
    return out;
  }

  function updateBreadcrumbsAndOutline(entry) {
    if (!entry.model || entry.model.isDisposed()) return;
    const E = global.CodeArenaLangEngines;
    const analysis = E ? E.analyzeDocument(entry.model.getValue(), entry.lang) : { symbols: [] };
    entry.lastSymbols = analysis.symbols || [];

    // Update Breadcrumbs bar
    if (entry.breadcrumbsPathEl) {
      const pos = entry.editor?.getPosition();
      const lineNum = pos ? pos.lineNumber : 1;
      const pathNodes = findBreadcrumbPath(entry.lastSymbols, lineNum);
      const segments = [
        `<button type="button" class="ca-crumb-btn" data-ca-crumb-root title="Click to browse symbols in ${escapeHtml(entry.fileName)}"><span class="ca-crumb-file">${escapeHtml(entry.fileName)}</span></button>`,
      ];
      for (const node of pathNodes) {
        const b = getSymbolBadge(node.kind);
        segments.push(`<span class="ca-crumb-sep">›</span>`);
        segments.push(
          `<button type="button" class="ca-crumb-btn" data-ca-crumb-line="${node.selectionRange?.startLineNumber || node.range.startLineNumber}" title="${escapeHtml(node.detail)}"><span class="ca-sym-badge ${b.cls}">${b.glyph}</span><span>${escapeHtml(node.name)}</span></button>`
        );
      }
      entry.breadcrumbsPathEl.innerHTML = segments.join('');
      entry.breadcrumbsPathEl.querySelectorAll('[data-ca-crumb-root]').forEach((btn) => {
        btn.addEventListener('click', () => {
          entry.outlineOpen = !entry.outlineOpen;
          updateBreadcrumbsAndOutline(entry);
        });
      });
      entry.breadcrumbsPathEl.querySelectorAll('[data-ca-crumb-line]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ln = Number(btn.dataset.caCrumbLine || 1);
          entry.editor.revealLineInCenter(ln);
          entry.editor.setPosition({ lineNumber: ln, column: 1 });
          entry.editor.focus();
        });
      });
    }

    // Update Outline Drawer
    if (entry.outlineEl) {
      if (!entry.outlineOpen) {
        entry.outlineEl.style.display = 'none';
        return;
      }
      entry.outlineEl.style.display = 'block';
      const flat = flattenSymbols(entry.lastSymbols);
      if (flat.length === 0) {
        entry.outlineEl.innerHTML = `<div class="ca-problems-empty">No symbols found in ${escapeHtml(entry.fileName)}.</div>`;
        return;
      }
      entry.outlineEl.innerHTML = flat
        .map(({ sym, depth }) => {
          const b = getSymbolBadge(sym.kind);
          const ln = sym.selectionRange?.startLineNumber || sym.range.startLineNumber;
          return `
            <button type="button" class="ca-problem-row ca-outline-row" style="padding-left:${8 + depth * 14}px" data-ca-outline-line="${ln}">
              <span class="ca-sym-badge ${b.cls}">${b.glyph}</span>
              <span class="ca-problem-msg">${escapeHtml(sym.name)}</span>
              <span class="ca-problem-code">${escapeHtml(sym.kind)}</span>
              <span class="ca-problem-loc">Ln ${ln}</span>
            </button>
          `;
        })
        .join('');
      entry.outlineEl.querySelectorAll('[data-ca-outline-line]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ln = Number(btn.dataset.caOutlineLine || 1);
          entry.editor.revealLineInCenter(ln);
          entry.editor.setPosition({ lineNumber: ln, column: 1 });
          entry.editor.focus();
        });
      });
    }
  }

  function updateProblemsUI(monaco, entry) {
    const { model, statusEl, problemsEl } = entry;
    if (!model || model.isDisposed() || !statusEl || !problemsEl) return;
    const markers = monaco.editor.getModelMarkers({ resource: model.uri });
    let errors = 0;
    let warnings = 0;
    for (const m of markers) {
      if (m.severity === monaco.MarkerSeverity.Error) errors++;
      else if (m.severity === monaco.MarkerSeverity.Warning) warnings++;
    }

    const errSpan = statusEl.querySelector('[data-ca-err-count]');
    const warnSpan = statusEl.querySelector('[data-ca-warn-count]');
    const probBtn = statusEl.querySelector('[data-ca-problems-toggle]');
    if (errSpan) errSpan.textContent = String(errors);
    if (warnSpan) warnSpan.textContent = String(warnings);
    if (probBtn) {
      probBtn.classList.toggle('ca-has-errors', errors > 0);
      probBtn.classList.toggle('ca-has-warnings', errors === 0 && warnings > 0);
    }

    if (!entry.problemsOpen) {
      problemsEl.style.display = 'none';
      return;
    }

    problemsEl.style.display = 'block';
    if (markers.length === 0) {
      problemsEl.innerHTML = `<div class="ca-problems-empty">No problems detected in this file.</div>`;
      return;
    }

    problemsEl.innerHTML = markers
      .map((m, idx) => {
        const sev =
          m.severity === monaco.MarkerSeverity.Error
            ? 'error'
            : m.severity === monaco.MarkerSeverity.Warning
            ? 'warning'
            : 'info';
        const icon = sev === 'error' ? '✕' : sev === 'warning' ? '⚠' : 'ℹ';
        const codeStr = typeof m.code === 'object' ? m.code.value : m.code || '';
        return `
          <button type="button" class="ca-problem-row ca-problem-${sev}" data-ca-prob-idx="${idx}">
            <span class="ca-problem-icon">${icon}</span>
            <span class="ca-problem-msg">${escapeHtml(m.message)}</span>
            ${codeStr ? `<span class="ca-problem-code">${escapeHtml(codeStr)}</span>` : ''}
            <span class="ca-problem-loc">[Ln ${m.startLineNumber}, Col ${m.startColumn}]</span>
          </button>
        `;
      })
      .join('');

    problemsEl.querySelectorAll('[data-ca-prob-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = markers[Number(btn.dataset.caProbIdx)];
        if (!m || !entry.editor) return;
        entry.editor.revealPositionInCenter({ lineNumber: m.startLineNumber, column: m.startColumn });
        entry.editor.setPosition({ lineNumber: m.startLineNumber, column: m.startColumn });
        entry.editor.focus();
      });
    });
  }

  function computeMinimapEnabled({ minimapAttr, readOnly, compact, minHeight, paneWidth }) {
    if (minimapAttr === 'off') return false;
    if (minimapAttr === 'on') return true;
    const width = Number(paneWidth) || (typeof window !== 'undefined' ? window.innerWidth : 1024);
    if (width < 620) return false;
    if (state.prefs.minimap === 'off') return false;
    if (state.prefs.minimap === 'on') return true;
    return !readOnly && !compact && minHeight >= 280 && width >= 760;
  }

  function applyPrefsToAllInstances() {
    savePrefs(state.prefs);
    if (state.monaco) applyTsJsCompilerOptions(state.monaco);
    for (const inst of state.instances.values()) {
      if (!inst.editor || inst.model?.isDisposed()) continue;
      const paneWidth = inst.wrapper ? inst.wrapper.getBoundingClientRect().width : window.innerWidth;
      const showMinimap = computeMinimapEnabled({
        minimapAttr: inst.minimapAttr,
        readOnly: inst.readOnly,
        compact: inst.compact,
        minHeight: inst.minHeight,
        paneWidth,
      });
      inst.editor.updateOptions({
        tabSize: state.prefs.tabSize,
        wordWrap: state.prefs.wordWrap,
        minimap: { enabled: showMinimap },
        stickyScroll: { enabled: Boolean(state.prefs.stickyScroll) },
        inlayHints: { enabled: state.prefs.inlayHints ? 'on' : 'off' },
        inlineSuggest: { enabled: Boolean(state.prefs.tabCompletions) && !inst.readOnly },
      });
      inst.model.updateOptions({ tabSize: state.prefs.tabSize });
      const badge = inst.statusEl?.querySelector('[data-ca-tab-toggle]');
      const txt = inst.statusEl?.querySelector('[data-ca-tab-state]');
      const spc = inst.statusEl?.querySelector('[data-ca-spaces]');
      const inl = inst.statusEl?.querySelector('[data-ca-inlay-toggle]');
      if (badge) badge.classList.toggle('is-on', state.prefs.tabCompletions);
      if (txt) txt.textContent = state.prefs.tabCompletions ? 'ON' : 'OFF';
      if (spc) spc.textContent = `Spaces: ${state.prefs.tabSize}`;
      if (inl) inl.classList.toggle('is-on', state.prefs.inlayHints);
    }
  }

  function renderSettingsPopover(entry) {
    if (!entry.settingsEl) return;
    if (!entry.settingsOpen) {
      entry.settingsEl.style.display = 'none';
      return;
    }
    entry.settingsEl.style.display = 'block';
    const p = state.prefs;
    entry.settingsEl.innerHTML = `
      <div class="ca-settings-title">VS Code Editor Settings</div>
      <label class="ca-setting-row">
        <span>Tab Size</span>
        <select data-ca-pref="tabSize">
          <option value="2" ${p.tabSize === 2 ? 'selected' : ''}>2 Spaces</option>
          <option value="4" ${p.tabSize === 4 ? 'selected' : ''}>4 Spaces</option>
        </select>
      </label>
      <label class="ca-setting-row">
        <span>Minimap</span>
        <select data-ca-pref="minimap">
          <option value="auto" ${p.minimap === 'auto' ? 'selected' : ''}>Auto</option>
          <option value="on" ${p.minimap === 'on' ? 'selected' : ''}>On</option>
          <option value="off" ${p.minimap === 'off' ? 'selected' : ''}>Off</option>
        </select>
      </label>
      <label class="ca-setting-row">
        <span>Word Wrap</span>
        <input type="checkbox" data-ca-pref="wordWrap" ${p.wordWrap === 'on' ? 'checked' : ''} />
      </label>
      <label class="ca-setting-row">
        <span>Sticky Scroll</span>
        <input type="checkbox" data-ca-pref="stickyScroll" ${p.stickyScroll ? 'checked' : ''} />
      </label>
      <label class="ca-setting-row">
        <span>Inlay Type Hints</span>
        <input type="checkbox" data-ca-pref="inlayHints" ${p.inlayHints ? 'checked' : ''} />
      </label>
      <label class="ca-setting-row">
        <span>JS Strict Type Check (@ts-check)</span>
        <input type="checkbox" data-ca-pref="checkJs" ${p.checkJs ? 'checked' : ''} />
      </label>
      <label class="ca-setting-row">
        <span>Tab Ghost Completions</span>
        <input type="checkbox" data-ca-pref="tabCompletions" ${p.tabCompletions ? 'checked' : ''} />
      </label>
    `;

    entry.settingsEl.querySelectorAll('[data-ca-pref]').forEach((input) => {
      input.addEventListener('change', () => {
        const key = input.dataset.caPref;
        if (key === 'tabSize') state.prefs.tabSize = Number(input.value) || 2;
        else if (key === 'minimap') state.prefs.minimap = input.value;
        else if (key === 'wordWrap') state.prefs.wordWrap = input.checked ? 'on' : 'off';
        else state.prefs[key] = Boolean(input.checked);
        applyPrefsToAllInstances();
      });
    });
  }

  function applyTraceLineDecoration(monaco, entry, traceLine) {
    if (!entry.editor || !entry.model || entry.model.isDisposed()) return;
    const lineNum = Number(traceLine || 0);
    if (!lineNum || lineNum < 1 || lineNum > entry.model.getLineCount()) {
      entry.traceDecorations = entry.editor.deltaDecorations(entry.traceDecorations || [], []);
      return;
    }
    entry.editor.updateOptions({ glyphMargin: true });
    entry.traceDecorations = entry.editor.deltaDecorations(entry.traceDecorations || [], [
      {
        range: new monaco.Range(lineNum, 1, lineNum, 1),
        options: {
          isWholeLine: true,
          className: 'ca-monaco-trace-line',
          glyphMarginClassName: 'ca-monaco-trace-glyph',
          linesDecorationsClassName: 'ca-monaco-trace-bar',
        },
      },
    ]);
    try {
      entry.editor.revealLineInCenterIfOutsideViewport(lineNum);
    } catch {}
  }

  // Contextual Run (Ctrl+`) and Submit (Ctrl+Shift+`) dispatcher across all editor pages
  let execBusyCount = 0;
  const lockedExecButtons = new Map(); // btn -> prevDisabled

  function getExecActionButtons() {
    return document.querySelectorAll(
      'button[onclick*="handleArenaRun"], button[onclick*="handleArenaSubmit"], button[onclick*="runLessonSimulation"], button[onclick*="studioVerifyCaseSolution"], button[onclick*="studioVerifyModuleCode"], button[onclick*="docsRunPlayground"], button[data-ca-exec-btn="true"]'
    );
  }

  function updateExecutionBars(busy, label) {
    document.querySelectorAll('[data-ca-exec-bar]').forEach((bar) => {
      bar.style.display = busy ? 'flex' : 'none';
      const lbl = bar.querySelector('[data-ca-exec-label]');
      if (lbl && label) lbl.textContent = label;
    });
  }

  function setExecutionBusy(busy, label) {
    if (busy) {
      execBusyCount += 1;
      const msg = label || 'Executing code...';
      updateExecutionBars(true, msg);
      getExecActionButtons().forEach((btn) => {
        if (!lockedExecButtons.has(btn)) {
          lockedExecButtons.set(btn, Boolean(btn.disabled));
        }
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        btn.classList.add('ca-btn-loading');
      });
      const globalBar = document.getElementById('ca-global-loader');
      const globalPill = document.getElementById('ca-global-loader-pill');
      const globalText = document.getElementById('ca-global-loader-text');
      if (globalBar) globalBar.classList.add('is-active');
      if (globalPill) globalPill.classList.add('is-active');
      if (globalText && msg) globalText.textContent = msg;
    } else {
      execBusyCount = Math.max(0, execBusyCount - 1);
      if (execBusyCount > 0) return;
      updateExecutionBars(false, '');
      for (const [btn, prevDisabled] of lockedExecButtons.entries()) {
        if (btn && btn.isConnected) {
          btn.disabled = prevDisabled;
          btn.removeAttribute('aria-busy');
          btn.classList.remove('ca-btn-loading');
        }
      }
      lockedExecButtons.clear();
      if (!global.CodeArenaLoader || !global.CodeArenaLoader.isBusy()) {
        const globalBar = document.getElementById('ca-global-loader');
        const globalPill = document.getElementById('ca-global-loader-pill');
        if (globalBar) globalBar.classList.remove('is-active');
        if (globalPill) globalPill.classList.remove('is-active');
      }
    }
  }

  function updateExecutionLabel(label) {
    if (execBusyCount <= 0 || !label) return;
    updateExecutionBars(true, label);
    const globalText = document.getElementById('ca-global-loader-text');
    if (globalText) globalText.textContent = label;
  }

  function isExecutionBusy() {
    return execBusyCount > 0;
  }

  function refocusEditor(editorId) {
    if (!editorId) return;
    const entry = state.instances.get(editorId);
    const ta = document.getElementById(editorId);
    const active = document.activeElement;
    const isBlurredToBody = !active || active === document.body || active === document.documentElement;
    const isInsideSameEditor = Boolean(
      (entry?.wrapper && active && entry.wrapper.contains(active)) ||
      (ta && active === ta)
    );
    if (!isBlurredToBody && !isInsideSameEditor) return;
    if (entry && entry.editor && entry.wrapper && document.body.contains(entry.wrapper)) {
      try {
        entry.editor.focus();
        return;
      } catch {}
    }
    if (ta && ta.isConnected && typeof ta.focus === 'function') {
      try {
        ta.focus();
      } catch {}
    }
  }

  function invokeShortcutAction(fn, editorId) {
    const res = fn();
    requestAnimationFrame(() => refocusEditor(editorId));
    Promise.resolve(res).finally(() => {
      requestAnimationFrame(() => refocusEditor(editorId));
    });
    return true;
  }

  function executeEditorShortcut(action, editorId) {
    if (isExecutionBusy()) return true;
    const page = document.body?.dataset?.page || global.state?.page || '';
    const isArena = page === 'arena' || String(editorId || '').startsWith('arena-');
    const isLesson = page === 'lesson-display' || String(editorId || '').startsWith('lesson-');
    const isStudioCase = page === 'studio-case-editor' || String(editorId || '').startsWith('studio-case') || editorId === 'studio-test-generator-editor';
    const isStudioLesson = page === 'studio-lesson-editor' || String(editorId || '').startsWith('studio-lesson');

    if (action === 'submit') {
      if (isArena && typeof global.handleArenaSubmit === 'function') return invokeShortcutAction(global.handleArenaSubmit, editorId);
      if (isLesson && typeof global.runLessonSimulation === 'function') return invokeShortcutAction(global.runLessonSimulation, editorId);
      if (isStudioCase && typeof global.studioSaveCaseForm === 'function') return invokeShortcutAction(global.studioSaveCaseForm, editorId);
      if (isStudioLesson && typeof global.studioSaveLessonForm === 'function') return invokeShortcutAction(global.studioSaveLessonForm, editorId);
    } else {
      if (isArena && typeof global.handleArenaRun === 'function') return invokeShortcutAction(global.handleArenaRun, editorId);
      if (isLesson && typeof global.runLessonSimulation === 'function') return invokeShortcutAction(global.runLessonSimulation, editorId);
      if (isStudioCase && typeof global.studioVerifyCaseSolution === 'function') return invokeShortcutAction(global.studioVerifyCaseSolution, editorId);
      if (isStudioLesson && typeof global.studioVerifyModuleCode === 'function') return invokeShortcutAction(global.studioVerifyModuleCode, editorId);
    }
    return false;
  }

  if (!global.__caIdeShortcutBound) {
    global.__caIdeShortcutBound = true;
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.code !== 'Backquote' && e.key !== '`' && e.key !== '~') return;
      const active = document.activeElement;
      const shell = active?.closest?.('.ca-ide-shell');
      const isEditorTa = active?.matches?.('textarea[data-ca-ide="true"]');
      if (!shell && !isEditorTa) return;
      e.preventDefault();
      e.stopPropagation();
      const editorId = shell?.dataset?.caIdeShell || active?.id || '';
      executeEditorShortcut(e.shiftKey ? 'submit' : 'run', editorId);
    }, true);
  }

  // --------------------------------------------------------------------------
  // 8. MOUNT / SYNC / READ-ONLY VIEWER / DISPOSE LIFECYCLE
  // --------------------------------------------------------------------------
  function disposeInstance(id) {
    const entry = state.instances.get(id);
    if (!entry) return;
    try {
      if (entry.editor && !entry.model?.isDisposed()) {
        state.savedViewStates.set(id, {
          viewState: entry.editor.saveViewState(),
          problemsOpen: entry.problemsOpen,
          outlineOpen: entry.outlineOpen,
        });
      }
    } catch {}
    clearTimeout(entry.lintTimer);
    clearTimeout(entry.symbolTimer);
    for (const d of entry.disposables || []) {
      try { d.dispose(); } catch {}
    }
    try { entry.editor?.dispose(); } catch {}
    try { entry.model?.dispose(); } catch {}
    state.instances.delete(id);
  }

  function disposeDetachedInstances() {
    for (const [id, entry] of state.instances.entries()) {
      if (!entry.wrapper || !document.body.contains(entry.wrapper)) {
        disposeInstance(id);
      }
    }
  }

  function mountElement(monaco, el, isViewerOnly = false) {
    if (!el) return;
    if (el.dataset.caIdeMounted === 'true') {
      const existing = el.id ? state.instances.get(el.id) : null;
      if (existing) {
        const nextTraceLine = Number(el.dataset.caTraceLine || 0);
        if (nextTraceLine > 0) applyTraceLineDecoration(monaco, existing, nextTraceLine);
      }
      return;
    }
    const id = el.id || `ca-ide-${Math.random().toString(36).slice(2, 9)}`;
    if (!el.id) el.id = id;
    disposeInstance(id);

    const readOnly = isViewerOnly || el.dataset.caReadonly === 'true' || el.readOnly === true;
    const lang = normalizeLanguage(el.dataset.caLang || 'javascript');
    const initialCode = el.tagName === 'TEXTAREA' ? (el.value || '') : (el.textContent || '');
    const lineCount = Math.max(1, initialCode.split('\n').length);
    const computedViewerHeight = Math.min(440, Math.max(110, lineCount * 20 + 28));
    const minHeight = Number(el.dataset.caMinHeight || (readOnly ? computedViewerHeight : 200));
    const compact = el.dataset.caCompact === 'true' || (!readOnly && minHeight < 210);
    const traceLine = Number(el.dataset.caTraceLine || 0);
    const hideGutterId = el.dataset.caHideGutter || '';
    const fileName = getDefaultFileName(el, lang);

    if (hideGutterId) {
      const legacyGutter = document.getElementById(hideGutterId);
      if (legacyGutter) legacyGutter.style.display = 'none';
    }

    const wrapper = document.createElement('div');
    wrapper.className = `ca-ide-shell ${readOnly ? 'ca-ide-readonly' : ''} ${compact ? 'ca-ide-compact' : ''}`;
    wrapper.dataset.caIdeShell = id;

    // Breadcrumbs bar (shown on primary editors & read-only viewers)
    let breadcrumbsEl = null;
    let breadcrumbsPathEl = null;
    let settingsEl = null;
    if (!compact) {
      breadcrumbsEl = document.createElement('div');
      breadcrumbsEl.className = 'ca-ide-breadcrumbs';
      breadcrumbsEl.innerHTML = `
        <div class="ca-ide-crumbs-path" data-ca-crumbs-path></div>
        <div class="ca-ide-crumbs-actions">
          <button type="button" class="ca-ide-status-btn" data-ca-outline-toggle title="Toggle Symbol Outline (Ctrl+Shift+O)">Outline</button>
          ${readOnly
            ? `<button type="button" class="ca-ide-status-btn" data-ca-copy-code title="Copy code to clipboard">Copy</button>`
            : `<button type="button" class="ca-ide-status-btn" data-ca-format-btn title="Format Document (Shift+Alt+F)">Format</button>`
          }
          <button type="button" class="ca-ide-status-btn" data-ca-settings-toggle title="Editor Settings">⚙</button>
        </div>
      `;
      breadcrumbsPathEl = breadcrumbsEl.querySelector('[data-ca-crumbs-path]');
      settingsEl = document.createElement('div');
      settingsEl.className = 'ca-ide-settings-popover';
      settingsEl.style.display = 'none';
      wrapper.appendChild(breadcrumbsEl);
      wrapper.appendChild(settingsEl);
    }

    const execBarEl = document.createElement('div');
    execBarEl.className = 'ca-ide-exec-bar';
    execBarEl.dataset.caExecBar = 'true';
    execBarEl.style.display = isExecutionBusy() ? 'flex' : 'none';
    execBarEl.innerHTML = `
      <div class="ca-ide-exec-bar-track"><div class="ca-ide-exec-bar-fill"></div></div>
      <span class="ca-btn-spinner" aria-hidden="true"></span>
      <span data-ca-exec-label>Running...</span>
    `;
    wrapper.appendChild(execBarEl);

    const editorHost = document.createElement('div');
    editorHost.className = 'ca-ide-monaco-host';
    editorHost.style.minHeight = `${minHeight}px`;
    if (readOnly) editorHost.style.height = `${minHeight}px`;

    const outlineEl = document.createElement('div');
    outlineEl.className = 'ca-ide-problems-drawer ca-ide-outline-drawer';
    outlineEl.style.display = 'none';

    const problemsEl = document.createElement('div');
    problemsEl.className = 'ca-ide-problems-drawer';
    problemsEl.style.display = 'none';

    const statusEl = document.createElement('div');
    statusEl.className = 'ca-ide-status-bar';
    statusEl.innerHTML = readOnly
      ? `
        <div class="ca-ide-status-left">
          <span class="ca-ide-readonly-pill">READ-ONLY</span>
          <span class="ca-ide-hint-muted">Hover · Ctrl+F Find · Alt+F12 Peek Def</span>
        </div>
        <div class="ca-ide-status-right">
          <span class="ca-ide-cursor-label" data-ca-cursor>Ln 1, Col 1</span>
          <span class="ca-ide-lang-badge">${formatLangLabel(lang)}</span>
        </div>
      `
      : `
        <div class="ca-ide-status-left">
          <button type="button" class="ca-ide-status-btn" data-ca-problems-toggle title="Toggle Problems Panel (Linting & Diagnostics)">
            <span>✕ <strong data-ca-err-count>0</strong></span>
            <span>⚠ <strong data-ca-warn-count>0</strong></span>
          </button>
          <button type="button" class="ca-ide-status-btn ca-ide-tab-badge ${state.prefs.tabCompletions ? 'is-on' : ''}" data-ca-tab-toggle title="Toggle Antigravity Ghost-Text Tab Completions">
            <span>⚡ Tab: <strong data-ca-tab-state>${state.prefs.tabCompletions ? 'ON' : 'OFF'}</strong></span>
          </button>
          <button type="button" class="ca-ide-status-btn ca-ide-accept-pill" data-ca-accept-tab style="display:none;" title="Accept inline Tab completion">
            <span>⇥ Accept</span>
          </button>
        </div>
        <div class="ca-ide-status-right">
          <button type="button" class="ca-ide-status-btn ca-ide-cursor-label" data-ca-cursor title="Go to Line (Ctrl+G)">Ln 1, Col 1</button>
          <button type="button" class="ca-ide-status-btn" data-ca-spaces title="Toggle Indentation (2 / 4 Spaces)">Spaces: ${state.prefs.tabSize}</button>
          <span class="ca-ide-encoding">UTF-8</span>
          <button type="button" class="ca-ide-status-btn ca-ide-inlay-btn ${state.prefs.inlayHints ? 'is-on' : ''}" data-ca-inlay-toggle title="Toggle Inlay Type Hints">Hints</button>
          <span class="ca-ide-lang-badge">${formatLangLabel(lang)}</span>
          <button type="button" class="ca-ide-status-btn" data-ca-cmd-palette title="Open Command Palette (F1)">F1</button>
        </div>
      `;

    wrapper.appendChild(editorHost);
    wrapper.appendChild(outlineEl);
    wrapper.appendChild(problemsEl);
    wrapper.appendChild(statusEl);

    el.dataset.caIdeMounted = 'true';
    el.style.display = 'none';
    el.insertAdjacentElement('afterend', wrapper);

    const ext = getFileExtension(lang);
    const uri = monaco.Uri.parse(`inmemory://codearena/${encodeURIComponent(id)}_${Date.now()}.${ext}`);
    const model = monaco.editor.createModel(initialCode, lang, uri);
    model.updateOptions({ tabSize: state.prefs.tabSize, insertSpaces: true });

    const minimapAttr = el.dataset.caMinimap || '';
    const initialPaneWidth = wrapper.getBoundingClientRect().width || (el.parentElement ? el.parentElement.getBoundingClientRect().width : 0) || window.innerWidth;
    if (initialPaneWidth > 0 && initialPaneWidth < 560) wrapper.classList.add('ca-ide-narrow');
    const showMinimap = computeMinimapEnabled({
      minimapAttr,
      readOnly,
      compact,
      minHeight,
      paneWidth: initialPaneWidth,
    });

    const editor = monaco.editor.create(editorHost, {
      model,
      readOnly,
      domReadOnly: readOnly,
      theme: isDarkMode() ? 'antigravity-dark' : 'antigravity-light',
      fontSize: getEditorFontSize(el),
      fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
      fontLigatures: true,
      tabSize: state.prefs.tabSize,
      insertSpaces: true,
      wordWrap: state.prefs.wordWrap,
      automaticLayout: true,
      fixedOverflowWidgets: true,
      minimap: { enabled: showMinimap },
      stickyScroll: { enabled: Boolean(state.prefs.stickyScroll) && !readOnly },
      inlayHints: { enabled: state.prefs.inlayHints ? 'on' : 'off' },
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      cursorBlinking: 'smooth',
      cursorSmoothCaretAnimation: 'on',
      bracketPairColorization: { enabled: true },
      guides: { bracketPairs: true, indentation: true },
      folding: true,
      foldingHighlight: true,
      showFoldingControls: 'mouseover',
      occurrencesHighlight: 'singleFile',
      selectionHighlight: true,
      parameterHints: { enabled: true, cycle: true },
      inlineSuggest: { enabled: Boolean(state.prefs.tabCompletions) && !readOnly },
      quickSuggestions: readOnly ? false : { other: true, comments: false, strings: false },
      suggestOnTriggerCharacters: !readOnly,
      suggest: {
        showIcons: true,
        showMethods: true,
        showFunctions: true,
        showConstructors: true,
        showFields: true,
        showVariables: true,
        showClasses: true,
        showStructs: true,
        showInterfaces: true,
        showModules: true,
        showProperties: true,
        showKeywords: true,
        showSnippets: true,
        preview: false,
      },
      hover: { enabled: true, delay: 250 },
      lightbulb: { enabled: readOnly ? 'off' : (monaco.editor.ShowLightbulbIconMode?.On || 'on') },
      glyphMargin: traceLine > 0,
      padding: { top: 8, bottom: 8 },
      lineNumbersMinChars: 3,
      renderLineHighlight: readOnly ? 'line' : 'all',
    });

    const saved = state.savedViewStates.get(id);
    if (saved?.viewState) {
      try { editor.restoreViewState(saved.viewState); } catch {}
    }

    const disposables = [];
    const entry = {
      id,
      editor,
      model,
      textarea: el.tagName === 'TEXTAREA' ? el : null,
      sourceEl: el,
      wrapper,
      statusEl,
      problemsEl,
      outlineEl,
      breadcrumbsPathEl,
      settingsEl,
      fileName,
      readOnly,
      compact,
      minimapAttr,
      minHeight,
      problemsOpen: Boolean(saved?.problemsOpen),
      outlineOpen: Boolean(saved?.outlineOpen),
      settingsOpen: false,
      lintTimer: null,
      symbolTimer: null,
      traceDecorations: [],
      disposables,
      lang,
      syncing: false,
      lastSymbols: [],
    };
    state.instances.set(id, entry);

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        const rect = entries[0] && entries[0].contentRect;
        if (!rect || !rect.width) return;
        wrapper.classList.toggle('ca-ide-narrow', rect.width < 560);
        const wantMm = computeMinimapEnabled({
          minimapAttr,
          readOnly,
          compact,
          minHeight,
          paneWidth: rect.width,
        });
        try {
          editor.updateOptions({ minimap: { enabled: wantMm } });
        } catch {}
      });
      ro.observe(wrapper);
      disposables.push({ dispose: () => ro.disconnect() });
    }

    // Sync Monaco edits -> hidden textarea -> CodeArena's existing oninput handlers
    if (!readOnly && entry.textarea) {
      disposables.push(
        editor.onDidChangeModelContent(() => {
          if (entry.syncing) return;
          const val = model.getValue();
          if (entry.textarea.value !== val) {
            entry.textarea.value = val;
            try {
              const pos = editor.getPosition();
              if (pos) {
                const offset = model.getOffsetAt(pos);
                entry.textarea.selectionStart = offset;
                entry.textarea.selectionEnd = offset;
              }
            } catch {}
            entry.textarea.dispatchEvent(new Event('input', { bubbles: true }));
          }
          clearTimeout(entry.lintTimer);
          entry.lintTimer = setTimeout(() => {
            runCustomLint(monaco, model, entry.lang);
            updateProblemsUI(monaco, entry);
            // Live CPython compile() syntax diagnostics via Pyodide once warm
            if (entry.lang === 'python' && typeof global.CodeArenaPyodideLint === 'function') {
              global.CodeArenaPyodideLint(model.getValue()).then((pyDiags) => {
                if (!model || model.isDisposed()) return;
                const pyMarkers = (pyDiags || []).map((d) => ({
                  severity: monaco.MarkerSeverity.Error,
                  code: d.code || 'SyntaxError',
                  source: 'CPython 3.12 (Pyodide)',
                  message: d.message,
                  startLineNumber: d.line || 1,
                  startColumn: d.column || 1,
                  endLineNumber: d.endLine || d.line || 1,
                  endColumn: d.endColumn || (d.column || 1) + 1,
                }));
                monaco.editor.setModelMarkers(model, 'pyodide-cpython', pyMarkers);
                updateProblemsUI(monaco, entry);
              }).catch(() => {});
            }
            // Live Lua 5.4 compiler load() syntax diagnostics via local wasmoon WASM once warm
            if (entry.lang === 'lua' && typeof global.CodeArenaLuaLint === 'function') {
              global.CodeArenaLuaLint(model.getValue()).then((luaDiags) => {
                if (!model || model.isDisposed()) return;
                const luaMarkers = (luaDiags || []).map((d) => ({
                  severity: d.severity === 'warning' ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
                  code: d.code || 'lua-syntax',
                  source: 'Lua 5.4 (wasmoon WASM)',
                  message: d.message,
                  startLineNumber: d.line || 1,
                  startColumn: d.column || 1,
                  endLineNumber: d.endLine || d.line || 1,
                  endColumn: d.endColumn || (d.column || 1) + 2,
                }));
                monaco.editor.setModelMarkers(model, 'lua-wasmoon', luaMarkers);
                updateProblemsUI(monaco, entry);
              }).catch(() => {});
            }
            // Live Clang -fsyntax-only C++17 diagnostics via Clang/LLD WASM once warm
            if (entry.lang === 'cpp' && typeof global.CodeArenaCppLint === 'function') {
              global.CodeArenaCppLint(model.getValue()).then((cppDiags) => {
                if (!model || model.isDisposed()) return;
                const cppMarkers = (cppDiags || []).map((d) => ({
                  severity: d.severity === 'warning' ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
                  code: d.code || 'clang-error',
                  source: 'LLVM Clang (C++17 WASM)',
                  message: d.message,
                  startLineNumber: d.line || 1,
                  startColumn: d.column || 1,
                  endLineNumber: d.endLine || d.line || 1,
                  endColumn: d.endColumn || (d.column || 1) + 2,
                }));
                monaco.editor.setModelMarkers(model, 'clang-wasm', cppMarkers);
                updateProblemsUI(monaco, entry);
              }).catch(() => {});
            }
          }, entry.lang === 'cpp' ? 450 : 180);
          clearTimeout(entry.symbolTimer);
          entry.symbolTimer = setTimeout(() => updateBreadcrumbsAndOutline(entry), 200);
        })
      );
    }

    // Background pre-warm Pyodide or Clang/LLD WASM whenever a Python or C++ editor mounts
    if (!readOnly && lang === 'python' && typeof global.CodeArenaPyodideWarmup === 'function') {
      global.CodeArenaPyodideWarmup();
    }
    if (!readOnly && lang === 'cpp' && typeof global.CodeArenaCppWarmup === 'function') {
      global.CodeArenaCppWarmup();
    }
    if (!readOnly && lang === 'lua' && typeof global.CodeArenaLuaWarmup === 'function') {
      global.CodeArenaLuaWarmup();
    }

    // Cursor position -> Status bar + external cursor label + Breadcrumbs
    const cursorEl = statusEl.querySelector('[data-ca-cursor]');
    const updateCursor = (pos) => {
      if (!pos) return;
      if (cursorEl) cursorEl.textContent = `Ln ${pos.lineNumber}, Col ${pos.column}`;
      const extCursorId = el.dataset.caCursorEl;
      if (extCursorId) {
        const extNode = document.getElementById(extCursorId);
        if (extNode) extNode.textContent = `Ln ${pos.lineNumber}, Col ${pos.column}`;
      }
      updateBreadcrumbsAndOutline(entry);
    };
    disposables.push(editor.onDidChangeCursorPosition((e) => updateCursor(e.position)));
    updateCursor(editor.getPosition());

    // Listen for marker changes (TS Worker + custom linter)
    if (!readOnly) {
      disposables.push(
        monaco.editor.onDidChangeMarkers((uris) => {
          if (uris.some((u) => u.toString() === model.uri.toString())) {
            updateProblemsUI(monaco, entry);
          }
        })
      );
    }

    // Wire Breadcrumbs & Toolbar buttons
    breadcrumbsEl?.querySelector('[data-ca-outline-toggle]')?.addEventListener('click', () => {
      entry.outlineOpen = !entry.outlineOpen;
      if (entry.outlineOpen) entry.problemsOpen = false;
      updateBreadcrumbsAndOutline(entry);
      updateProblemsUI(monaco, entry);
    });

    breadcrumbsEl?.querySelector('[data-ca-format-btn]')?.addEventListener('click', () => {
      editor.focus();
      editor.trigger('codearena', 'editor.action.formatDocument', null);
    });

    breadcrumbsEl?.querySelector('[data-ca-copy-code]')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      navigator.clipboard?.writeText(model.getValue()).then(() => {
        btn.textContent = 'Copied ✓';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1400);
      }).catch(() => {});
    });

    breadcrumbsEl?.querySelector('[data-ca-settings-toggle]')?.addEventListener('click', () => {
      entry.settingsOpen = !entry.settingsOpen;
      renderSettingsPopover(entry);
    });

    // Status bar actions
    statusEl.querySelector('[data-ca-problems-toggle]')?.addEventListener('click', () => {
      entry.problemsOpen = !entry.problemsOpen;
      if (entry.problemsOpen) entry.outlineOpen = false;
      updateBreadcrumbsAndOutline(entry);
      updateProblemsUI(monaco, entry);
    });

    statusEl.querySelector('[data-ca-tab-toggle]')?.addEventListener('click', () => {
      state.prefs.tabCompletions = !state.prefs.tabCompletions;
      applyPrefsToAllInstances();
    });

    statusEl.querySelector('[data-ca-accept-tab]')?.addEventListener('click', () => {
      editor.focus();
      editor.trigger('codearena', 'editor.action.inlineSuggest.commit', null);
      setAcceptPillVisible(model, false);
    });

    statusEl.querySelector('[data-ca-inlay-toggle]')?.addEventListener('click', () => {
      state.prefs.inlayHints = !state.prefs.inlayHints;
      applyPrefsToAllInstances();
    });

    statusEl.querySelector('[data-ca-spaces]')?.addEventListener('click', () => {
      state.prefs.tabSize = state.prefs.tabSize === 2 ? 4 : 2;
      applyPrefsToAllInstances();
    });

    statusEl.querySelector('[data-ca-cursor]')?.addEventListener('click', () => {
      editor.focus();
      editor.trigger('codearena', 'editor.action.gotoLine', null);
    });

    statusEl.querySelector('[data-ca-cmd-palette]')?.addEventListener('click', () => {
      editor.focus();
      editor.trigger('codearena', 'editor.action.quickCommand', null);
    });

    // Standard VS Code & CodeArena keybindings
    if (!readOnly) {
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Backquote, () => executeEditorShortcut('run', id));
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Backquote, () => executeEditorShortcut('submit', id));
      runCustomLint(monaco, model, lang);
      updateProblemsUI(monaco, entry);
    }

    updateBreadcrumbsAndOutline(entry);
    if (traceLine > 0) applyTraceLineDecoration(monaco, entry, traceLine);
  }

  function mountAll() {
    disposeDetachedInstances();
    const editTargets = document.querySelectorAll('textarea[data-ca-ide="true"]');
    const viewerTargets = document.querySelectorAll('[data-ca-ide-viewer="true"]');
    if (!editTargets.length && !viewerTargets.length) return;

    loadMonaco()
      .then((monaco) => {
        disposeDetachedInstances();
        document.querySelectorAll('textarea[data-ca-ide="true"]').forEach((ta) => {
          mountElement(monaco, ta, false);
        });
        document.querySelectorAll('[data-ca-ide-viewer="true"]').forEach((el) => {
          mountElement(monaco, el, true);
        });
      })
      .catch((err) => {
        console.warn('[CodeArenaIDE] Monaco unavailable, keeping native fallback:', err);
      });
  }

  function triggerAction(id, actionName) {
    const entry = state.instances.get(id);
    if (!entry || !entry.editor) return false;
    entry.editor.focus();
    const actionMap = {
      undo: 'undo',
      redo: 'redo',
      suggest: 'editor.action.triggerSuggest',
      inlineSuggest: 'editor.action.inlineSuggest.trigger',
      commandPalette: 'editor.action.quickCommand',
      format: 'editor.action.formatDocument',
      rename: 'editor.action.rename',
      outline: 'editor.action.quickOutline',
      definition: 'editor.action.revealDefinition',
      peekDefinition: 'editor.action.peekDefinition',
      references: 'editor.action.goToReferences',
      find: 'actions.find',
      replace: 'editor.action.startFindReplaceAction',
      gotoLine: 'editor.action.gotoLine',
    };
    const cmd = actionMap[actionName];
    if (!cmd) return false;
    entry.editor.trigger('codearena', cmd, null);
    return true;
  }

  function setValue(id, value) {
    const entry = state.instances.get(id);
    if (!entry || !entry.model || entry.model.isDisposed()) return false;
    if (entry.model.getValue() === value) return true;
    entry.syncing = true;
    try {
      entry.model.setValue(value || '');
      if (entry.textarea) entry.textarea.value = value || '';
    } finally {
      entry.syncing = false;
    }
    if (state.monaco && !entry.readOnly) {
      runCustomLint(state.monaco, entry.model, entry.lang);
      updateProblemsUI(state.monaco, entry);
    }
    updateBreadcrumbsAndOutline(entry);
    return true;
  }

  function setTraceLine(id, lineNum) {
    const entry = state.instances.get(id);
    if (!entry || !state.monaco) return false;
    applyTraceLineDecoration(state.monaco, entry, lineNum);
    return true;
  }

  function focus(id) {
    const entry = state.instances.get(id);
    if (!entry || !entry.editor) return false;
    entry.editor.focus();
    return true;
  }

  function getDiagnostics(id) {
    const entry = state.instances.get(id);
    if (!entry || !state.monaco || !entry.model || entry.model.isDisposed()) return [];
    return state.monaco.editor.getModelMarkers({ resource: entry.model.uri });
  }

  global.CodeArenaIDE = {
    mountAll,
    triggerAction,
    setValue,
    setTraceLine,
    focus,
    getDiagnostics,
    setExecutionBusy,
    updateExecutionLabel,
    isExecutionBusy,
    get prefs() { return { ...state.prefs }; },
    get instances() { return state.instances; },
    isReady: () => Boolean(state.monaco),
  };
})(window);
