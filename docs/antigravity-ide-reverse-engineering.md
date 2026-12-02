# Antigravity IDE — Code Editor, IntelliSense, Type Resolution & Language Engines Reverse-Engineering Evidence Report

> **Target Application:** Antigravity IDE (`2.9.0`, based on VS Code `1.107.0`, Electron/Node `22.20.0`)
> **Install Path:** `C:\Users\rizky\AppData\Local\Programs\Antigravity IDE\resources\app`
> **Installed Language Extensions Inspected:** `extensions/typescript-language-features`, `extensions/node_modules/typescript/lib/`, `ms-python.vscode-pylance-2026.3.1`, `ms-vscode.cpptools-1.32.2-win32-x64`
> **Method:** REA (`analyze_javascript_application` Evidence ID `ev_7b3f8a6f15eada3aa78bebde9846fb75d07ae1015a7665ddb05e8a6474022c0b`) + static artifact SHA-256 verification, manifest inspection, and symbol/byte-offset extraction across the shipped workbench and language engines.

---

## 1. Shipped Artifact Inventory & Cryptographic Digests

| Artifact | Size (bytes) | SHA-256 | Role |
| --- | ---: | --- | --- |
| `resources/app/package.json` | 9,591 | `55a0f63d0fbb1022faf98afb31c62678d192f10073d5aa9f2637fc9ca63e3daa` | Electron/VS Code host manifest (`version: "1.107.0"`, `@vscode/tree-sitter-wasm`) |
| `resources/app/product.json` | 44,752 | `3805c6b5278b9732c0800cdae6f1ba1ba7eba05e86c43d6d0bf3b7b7d0469ebb` | Product branding (`ideVersion: "2.9.0"`, `applicationName: "antigravity-ide"`) |
| `resources/app/out/vs/workbench/workbench.desktop.main.js` | 27,232,619 | `361ed0b756820588...` | VS Code / Monaco desktop workbench, `ILanguageFeaturesService`, `SuggestController`, `IMarkerService`, and Antigravity controllers |
| `resources/app/extensions/typescript-language-features` (REA dir) | 6 relevant files | `d011d50447bfb4706eb4b6f481e5adbdd1469e03a215debdfe38aaa29a0b68f3` | Built-in TypeScript/JavaScript LSP client (`ev_7b3f8a6f15eada3aa78bebde9846fb75d07ae1015a7665ddb05e8a6474022c0b`) |
| `resources/app/extensions/typescript-language-features/dist/extension.js` | 592,751 | `32ddd9cee44aa8e610ec0dc278fc0edf4d668d84b12b29ea519c109d3f0d4130` | Registers VS Code completion, definition, hover, signature help, document symbols, references, rename, inlay hints, and diagnostics |
| `resources/app/extensions/node_modules/typescript/lib/typescript.js` | 9,112,572 | `3ae902c92cc44dace175c0e69e13a4b0899f6983c6121d76b9ab8dd5795e7675` | `tsserver` compiler & TypeChecker (`getCompletionsAtPosition`, `getApparentType`, `getPropertiesOfType`, `getSymbolsInScope`, `getDefinitionAtPosition`) |
| `resources/app/extensions/node_modules/typescript/lib/lib.es5.d.ts` | 218,439 | `c430d44666289dae81f30fa7b2edebf186ecc91a2d4c71266ea6ae76388792e1` | Core ECMAScript global types & built-in members (`Number.toString`, `String.trim`, `parseInt`, etc.; 1 of 99 bundled `lib.*.d.ts` files) |
| `resources/app/extensions/node_modules/typescript/lib/lib.es2016.array.include.d.ts` | 5,204 | `d15bea3d62cbbdb9797079416b8ac375ae99162a7fba5de2c6c505446486ac0a` | `Array<T>.includes(searchElement: T, fromIndex?: number): boolean` declaration |
| `resources/app/extensions/agy/dist/extension.js` | 1,463,505 | `206fcf7b4a33ae3a597370cb7568cf82c21e48d158617fbac9fe216e2f4b9f4b` | Bundled Antigravity extension runtime (Inline Completions, Supercomplete, Tab-to-Jump) |
| `ms-python.vscode-pylance-2026.3.1/dist/typeshed-fallback/stdlib/builtins.pyi` | 103,079 | `99fb665c5b7cce778d99c9f2fcfb41f21e0a6a11c3ce8292ee657d273dc4d5e3` | Typeshed Python built-in stubs (`str.strip`, `list.append`, `int.bit_length`, global `len`, etc.) |
| `ms-vscode.cpptools-1.32.2-win32-x64/bin/cpptools-srv.exe` | 13,553,040 | Native PE x64 | C/C++ IntelliSense parser & STL header indexer (paired with `cpptools.exe`, 19,159,456 bytes) |

---

## 2. How VS Code / Antigravity IDE Lists Definitions, Types, Variables, Functions, Globals & Expression Members (`[].includes`, `''.strip`, `(1).toString`)

```mermaid
flowchart LR
  subgraph Renderer["Renderer Process (workbench.desktop.main.js)"]
    Monaco["Monaco Editor Core\n(PieceTree, ViewLines, TextMate/Tree-sitter)"]
    LFS["ILanguageFeaturesService\n(Completion, Definition, Hover, SignatureHelp,\nDocumentSymbol, Reference, Rename, InlayHints)"]
    Suggest["SuggestController\n(Trigger Chars + Fuzzy Rank + Word Fallback)"]
    Markers["IMarkerService\n(Squigglies + Problems View)"]
  end

  subgraph ExtHost["Extension Host Process"]
    TSExt["typescript-language-features\n(dist/extension.js)"]
    PyExt["Pylance / Pyright\n(Python LSP)"]
    CppExt["ms-vscode.cpptools\n(C/C++ LSP)"]
    AgyExt["google-antigravity\n(Inline Ghost Text)"]
  end

  subgraph Engines["Language & Type Engines"]
    TSServer["tsserver / typescript.js\n+ 99 lib.*.d.ts"]
    Typeshed["Pyright TypeChecker\n+ Typeshed builtins.pyi / stdlib"]
    CppSrv["cpptools-srv.exe\n+ System STL Headers"]
  end

  Monaco <--> LFS
  LFS <--> Suggest
  LFS <--> TSExt
  LFS <--> PyExt
  LFS <--> CppExt
  TSExt <--> TSServer
  PyExt <--> Typeshed
  CppExt <--> CppSrv
  TSExt --> Markers
  PyExt --> Markers
  CppExt --> Markers
```

### 2.1 Workbench Provider Registry (`workbench.desktop.main.js`)
Every IntelliSense and navigation feature in VS Code / Antigravity IDE flows through `ILanguageFeaturesService`, which maintains independent scored provider registries:
- `completionProvider`, `definitionProvider`, `documentSymbolProvider`, `signatureHelpProvider` (@ byte `18794684`), `hoverProvider`, `documentHighlightProvider`, `inlayHintsProvider` (@ byte `18794322`), `codeLensProvider`, `documentFormattingEditProvider`, `referenceProvider`, and `renameProvider`.
- `SuggestController` (`editor.contrib.suggestController` @ byte `7186207`) invokes completion providers on trigger characters (`.`, `->`, `::`, `"`, `'`, `/`, `@`, `(`) and merges results with `WordBasedCompletionItemProvider` (@ byte `15185224`) when no semantic provider overrides word suggestions.

### 2.2 JavaScript & TypeScript: `[].includes`, `''.trim`, `(1).toString`, Globals & Definitions
1. **Extension Registration (`extensions/typescript-language-features/dist/extension.js`)**:
   - `registerCompletionItemProvider` (@ byte `82747`)
   - `registerHoverProvider` (@ byte `52102`)
   - `registerSignatureHelpProvider` (@ byte `208035`)
   - `registerDefinitionProvider` (@ byte `492134`)
   - Plus DocumentSymbol, Reference, Rename, InlayHints, CodeActions, and `DiagnosticCollection`.
2. **Expression-Type Resolution Pipeline (`extensions/node_modules/typescript/lib/typescript.js`)**:
   - **Entrypoint**: `getCompletionsAtPosition` (@ byte `7686876`) delegates to `getCompletionData` (@ byte `7768131`).
   - **Member Completion (after `.`)**:
     - Parses the full expression AST immediately left of `.` (including literals like `[]`, `""`, `(1)`, index expressions `arr[0]`, and chained calls `s.trim().split(" ").`).
     - Computes the expression's static type (`Array<never>`, `string`, `number`).
     - Boxes primitive/literal types to their apparent object interfaces via `getApparentType` (@ byte `3165961`) (`string → String`, `number → Number`, `boolean → Boolean`).
     - Enumerates properties and methods via `getPropertiesOfType` (@ byte `3149413`), walking all 99 bundled `lib.*.d.ts` declaration files:
       - `[].includes` → `lib.es2016.array.include.d.ts` @ byte `1150`: `includes(searchElement: T, fromIndex?: number): boolean;`
       - `(1).toString` → `lib.es5.d.ts` @ byte `22384`: `interface Number { toString(radix?: number): string; }`
       - `"".trim` → `lib.es5.d.ts` @ byte `21094`: `trim(): string;`
   - **Global & Lexical Scope Completion (not after `.`)**:
     - `getSymbolsInScope(location, meaning)` (@ byte `4501472`) walks lexical AST scopes outward (block locals → parameters → function/class/interface declarations → module imports → global `lib.*.d.ts` functions like `declare function parseInt` @ `lib.es5.d.ts` byte `1554`, `Math`, `JSON`, `Array`, `Map`, `Set`, etc.).
   - **Go-to / Peek Definition**:
     - `getDefinitionAtPosition` (@ byte `8022974`) resolves both local user declarations and `.d.ts` standard library declarations.

### 2.3 Python: `''.strip`, `[].append`, `(1).bit_length`, Builtin Globals & Stdlib
- Built-in `resources/app/extensions/python` ships only TextMate grammars (`MagicPython.tmLanguage.json`) and bracket/indentation rules (`language-configuration.json`).
- Semantic intelligence comes from **Pylance / Pyright**, which parses Python ASTs and resolves expressions against **Typeshed `.pyi` stub files** (`typeshed-fallback/stdlib/builtins.pyi`):
  - `''.strip` → `class str` → `def strip(self, chars: str | None = None, /) -> str` (@ byte `25748`)
  - `[].append` → `class list` → `def append(...) -> None` (@ byte `35001`)
  - `(1).bit_length` → `class int` → `def bit_length(self) -> int` (@ byte `10197`)
  - Global `len` → `def len(obj: Sized, /) -> int` (@ byte `76319`), alongside all Python 3.12 builtins and stdlib modules (`collections`, `heapq`, `math`, `itertools`, `bisect`, `functools`, `re`, etc.).

### 2.4 C++: `std::vector`, `std::string`, `ptr->next`, `std::` Namespaces & STL
- Built-in `resources/app/extensions/cpp` ships only TextMate grammars and `language-configuration.json`.
- Semantic intelligence comes from `ms-vscode.cpptools` (`cpptools.exe` + `cpptools-srv.exe`), which indexes system STL headers (`<vector>`, `<string>`, `<unordered_map>`, `<algorithm>`, `<cmath>`, etc.) and distinguishes `.` (value/reference/temporary member access), `->` (pointer/smart-pointer dereference), and `::` (namespace/static scope resolution).

---

## 3. Replicating the Full VS Code Experience in CodeArena

| Antigravity IDE / VS Code Mechanism | CodeArena Implementation |
| --- | --- |
| Monaco Editor Core (`PieceTree`, TextMate/Monarch, Bracket Colorization, Minimap, Folding, Multi-cursor, Command Palette `F1`) | [public/ide-editor.js](file:///D:/DIR-Rizky/Projects/Node%20JS/CodeArena/public/ide-editor.js) with multi-CDN Monaco loader (`jsdelivr` + `unpkg` fallback), Antigravity Dark/Light themes, persistent `localStorage` editor settings |
| `tsserver` + 99 `lib.*.d.ts` (JS/TS `getCompletionsAtPosition`, `getApparentType`, `getPropertiesOfType`, `getSymbolsInScope`, `getDefinitionAtPosition`) | Monaco's real **TypeScript Compiler Web Worker** (`lib: ['es2022', 'dom']`, `eagerModelSync: true`, VS Code-standard `checkJs: false` default with toggleable strict mode & `// @ts-check`, `codearena-globals.d.ts` extraLib) + smart `1.` numeric literal completion + live trace heap enrichment |
| Pylance / Pyright + Typeshed `builtins.pyi` & stdlib | Dedicated **`PythonEngine`** in [public/lang-engines.js](file:///D:/DIR-Rizky/Projects/Node%20JS/CodeArena/public/lang-engines.js): AST/scope parser, expression-type evaluator (`''.strip`, `[].append`, `(1).bit_length`, chained calls, indexing, `import`/`from ... import`), full Python 3.12 builtins + stdlib modules + virtual `builtins.pyi` Peek Definition |
| `cpptools-srv.exe` + C++20 STL Headers | Dedicated **`CppEngine`** in [public/lang-engines.js](file:///D:/DIR-Rizky/Projects/Node%20JS/CodeArena/public/lang-engines.js): struct/class/function/variable/pointer/template parser, `.` vs `->` vs `::` operator-aware evaluator (`std::vector<int>{}.size()`, `std::string("").substr()`, `curr->next`, `std::`), full C++20 STL & `<algorithm>` catalog + virtual `<stl>` Peek Definition |
| Full `ILanguageFeaturesService` Provider Suite | All VS Code providers registered in [public/ide-editor.js](file:///D:/DIR-Rizky/Projects/Node%20JS/CodeArena/public/ide-editor.js): Completion, Hover, Signature Help, Go-to/Peek Definition (`F12`/`Alt+F12`), Find References (`Shift+F12`), Document Highlight, Document Symbols (`Ctrl+Shift+O`), Rename (`F2`), Inlay Hints, Formatting (`Shift+Alt+F`), Folding, Code Actions (`Ctrl+.`), and Inline Ghost-Text Tab Completions |
| VS Code Workbench Chrome (Breadcrumbs, Outline, Problems, Status Bar, Settings) | Breadcrumbs bar with clickable symbol dropdown, collapsible Outline & Problems drawers, Editor Settings popover (font size, tab size, minimap, word wrap, sticky scroll, inlay hints, `checkJs`), full Status Bar (`Ln/Col`, `Spaces`, `UTF-8`, Language, `F1`), and Read-Only VS Code Viewer mode across Trace, Results, Overview, and Docs pages |

---

## 4. Scope & Limitations Note

- Static analysis inspected the unpacked Electron/VS Code JavaScript bundles, TypeScript compiler libraries, Typeshed `.pyi` stubs, and extension manifests directly on disk without executing target binaries.
- Because CodeArena deploys to Vercel Serverless, all four language engines run 100% in the browser (Monaco TS Compiler Worker + modular JS AST/type/stdlib engines) for zero-latency offline-capable execution without persistent server daemons.
