// ============================================================================
// CodeArena Production-Grade Documentation Hub (/docs)
// Role-based guides (Creator, Solver, Party Competitor, General User & Reviewer),
// instant full-text search, copyable snippets & live @code-arena/testkit playground.
// ============================================================================
(function () {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showDocsToast(msg) {
    const el = document.getElementById('ca-toast');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(showDocsToast._t);
    showDocsToast._t = setTimeout(() => {
      el.style.display = 'none';
    }, 2600);
  }

  // Copy code snippet helper
  window.docsCopySnippet = async function (btn, encodedText) {
    const text = decodeURIComponent(encodedText);
    try {
      await navigator.clipboard.writeText(text);
      const prev = btn.innerHTML;
      btn.innerHTML = '<span class="material-symbols-outlined text-[14px]">check</span><span>Copied</span>';
      showDocsToast('Copied snippet to clipboard ✓');
      setTimeout(() => {
        btn.innerHTML = prev;
      }, 1500);
    } catch {
      showDocsToast('Copy failed — select text manually');
    }
  };

  const DOCS_KEYWORDS = {
    control: new Set([
      'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue',
      'return', 'try', 'catch', 'finally', 'throw', 'import', 'export', 'from', 'as', 'await',
      'yield', 'of', 'in', 'new', 'typeof', 'instanceof', 'extends', 'implements', 'keyof',
      'infer', 'and', 'or', 'not', 'then', 'end', 'elseif', 'until', 'elif', 'with', 'pass', 'raise',
    ]),
    storage: new Set([
      'const', 'let', 'var', 'function', 'class', 'interface', 'type', 'enum', 'declare',
      'namespace', 'readonly', 'public', 'private', 'protected', 'async', 'static', 'module',
      'def', 'local', 'struct', 'template', 'typename', 'auto', 'void', 'true', 'false',
      'null', 'undefined', 'None', 'True', 'False', 'nil', 'nullptr',
    ]),
    types: new Set([
      'string', 'number', 'boolean', 'unknown', 'any', 'never', 'object', 'Array', 'ReadonlyArray',
      'Record', 'ReturnType', 'Promise', 'SuiteName', 'ExpectCaseSpec', 'ArrayGenOptions',
      'StringArrayGenOptions', 'GraphEdgeOptions', 'TestKitGen', 'TestKitAssert', 'DryRunResult',
      'DryRunCaseOptions', 'SuiteTimeLimits', 'GeneratedTestCase', 'int', 'long', 'double',
      'float', 'bool', 'size_t', 'vector', 'ListNode', 'TreeNode', 'SafeBuffer',
    ]),
  };

  function highlightDocsCode(code, lang) {
    const l = String(lang || 'typescript').trim().toLowerCase();
    const src = String(code || '');

    if (l === 'bash' || l === 'sh' || l === 'shell' || l === 'cli') {
      return src
        .split('\n')
        .map((line) => {
          if (/^\s*#/.test(line)) return `<span class="ca-tok-comment">${esc(line)}</span>`;
          return esc(line)
            .replace(/^(\s*)(npm|pnpm|yarn|bun|npx|node|tsx|git|cd|mkdir)\b/, '$1<span class="ca-tok-cmd">$2</span>')
            .replace(/(\s)(--?[a-zA-Z0-9-]+)/g, '$1<span class="ca-tok-flag">$2</span>')
            .replace(/(@[a-z0-9-]+\/[a-z0-9.-]+)/g, '<span class="ca-tok-string">$1</span>');
        })
        .join('\n');
    }

    if (l === 'json') {
      const jsonRe = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|\b(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b/g;
      let out = '';
      let last = 0;
      let m;
      while ((m = jsonRe.exec(src)) !== null) {
        if (m.index > last) out += esc(src.slice(last, m.index));
        const [full, str, colon, kw, num] = m;
        if (str) {
          out += colon
            ? `<span class="ca-tok-key">${esc(str)}</span>${esc(colon)}`
            : `<span class="ca-tok-string">${esc(str)}</span>`;
        } else if (kw) {
          out += `<span class="ca-tok-storage">${esc(kw)}</span>`;
        } else if (num) {
          out += `<span class="ca-tok-number">${esc(num)}</span>`;
        } else {
          out += esc(full);
        }
        last = jsonRe.lastIndex;
      }
      if (last < src.length) out += esc(src.slice(last));
      return out;
    }

    const tokenRe =
      l === 'python' || l === 'py'
        ? /(#[^\n]*)|('{3}[\s\S]*?'{3}|"{3}[\s\S]*?"{3}|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|\b(\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)\b(?=\s*\()|\b([A-Za-z_][A-Za-z0-9_]*)\b/g
        : l === 'lua'
        ? /(--\[\[[\s\S]*?\]\]|--[^\n]*)|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|\b(\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)\b(?=\s*\()|\b([A-Za-z_][A-Za-z0-9_]*)\b/g
        : /(\/\*\*[\s\S]*?\*\/|\/\*[\s\S]*?\*\/|\/\/[^\n]*)|(`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|\b(\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b|\b([A-Za-z_$][A-Za-z0-9_$]*)\b(?=\s*\()|\b([A-Za-z_$][A-Za-z0-9_$]*)\b/g;

    let out = '';
    let last = 0;
    let m;
    while ((m = tokenRe.exec(src)) !== null) {
      if (m.index > last) out += esc(src.slice(last, m.index));
      const [full, comment, str, num, fnCall, ident] = m;
      if (comment) {
        out += `<span class="ca-tok-comment">${esc(comment)}</span>`;
      } else if (str) {
        out += `<span class="ca-tok-string">${esc(str)}</span>`;
      } else if (num) {
        out += `<span class="ca-tok-number">${esc(num)}</span>`;
      } else if (fnCall) {
        const cls = DOCS_KEYWORDS.control.has(fnCall)
          ? 'ca-tok-keyword'
          : DOCS_KEYWORDS.storage.has(fnCall)
          ? 'ca-tok-storage'
          : 'ca-tok-fn';
        out += `<span class="${cls}">${esc(fnCall)}</span>`;
      } else if (ident) {
        if (DOCS_KEYWORDS.control.has(ident)) out += `<span class="ca-tok-keyword">${esc(ident)}</span>`;
        else if (DOCS_KEYWORDS.storage.has(ident)) out += `<span class="ca-tok-storage">${esc(ident)}</span>`;
        else if (DOCS_KEYWORDS.types.has(ident) || /^[A-Z][A-Za-z0-9_]+$/.test(ident)) out += `<span class="ca-tok-type">${esc(ident)}</span>`;
        else out += `<span class="ca-tok-prop">${esc(ident)}</span>`;
      } else {
        out += esc(full);
      }
      last = tokenRe.lastIndex;
    }
    if (last < src.length) out += esc(src.slice(last));
    return out;
  }

  function codeBlock(title, lang, code) {
    const raw = String(code || '').trim();
    const encoded = encodeURIComponent(raw);
    const lines = raw.split('\n');
    const isCli = ['bash', 'sh', 'shell', 'cli'].includes(String(lang || '').trim().toLowerCase());
    const showLineNumbers = lines.length >= 4 && !isCli;
    const highlightedLines = highlightDocsCode(raw, lang).split('\n');
    const bodyHtml = showLineNumbers
      ? highlightedLines
          .map(
            (hl, i) =>
              `<div class="ca-code-line"><span class="ca-code-ln">${i + 1}</span><span class="ca-code-text">${hl || ' '}</span></div>`
          )
          .join('')
      : highlightedLines.join('\n');

    return `
      <div class="rounded-md border border-light-outline dark:border-dark-outline bg-[#0b101b] overflow-hidden my-3 shadow-sm">
        <div class="px-3 py-1.5 bg-light-surface-container-high dark:bg-dark-surface-container-high border-b border-light-outline dark:border-dark-outline flex items-center justify-between gap-2 font-mono text-[11px]">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-cyan-stack font-semibold truncate">${esc(title)}</span>
            <span class="px-1.5 py-0.5 rounded bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase text-[10px] shrink-0">${esc(lang)}</span>
          </div>
          <button type="button" onclick="docsCopySnippet(this, '${encoded}')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-light-outline dark:border-dark-outline hover:border-cyan-stack text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-cyan-stack shrink-0">
            <span class="material-symbols-outlined text-[14px]">content_copy</span>
            <span>Copy</span>
          </button>
        </div>
        <pre class="ca-code-pre"><code>${bodyHtml}</code></pre>
      </div>
    `;
  }

  const DOCS_INSTALL_MANAGERS = [
    { id: 'npm', label: 'npm', cmd: 'npm install --save-dev @code-arena/testkit' },
    { id: 'pnpm', label: 'pnpm', cmd: 'pnpm add -D @code-arena/testkit' },
    { id: 'yarn', label: 'yarn', cmd: 'yarn add -D @code-arena/testkit' },
    { id: 'bun', label: 'bun', cmd: 'bun add -d @code-arena/testkit' },
  ];

  window.docsSelectPkgManager = function (pmId) {
    docState.pkgManager = pmId;
    renderDocs();
  };

  function callout(tone, icon, title, bodyHtml) {
    const styles = {
      info: 'border-cyan-stack/50 bg-cyan-stack/5 text-cyan-stack',
      success: 'border-emerald-heap/50 bg-emerald-heap/5 text-emerald-heap',
      warn: 'border-amber-ai/50 bg-amber-ai/5 text-amber-ai',
      danger: 'border-crimson-leak/60 bg-crimson-leak/5 text-crimson-leak',
    };
    return `
      <div class="rounded-md border ${styles[tone] || styles.info} p-3.5 my-3 flex items-start gap-2.5">
        <span class="material-symbols-outlined text-[20px] shrink-0 mt-0.5">${icon}</span>
        <div class="text-body-sm text-light-on-surface dark:text-dark-on-surface flex-1">
          <div class="font-title font-semibold mb-0.5">${esc(title)}</div>
          <div class="text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">${bodyHtml}</div>
        </div>
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // Interactive Playground Presets for @code-arena/testkit
  // --------------------------------------------------------------------------
  const PLAYGROUND_PRESETS = {
    valid: {
      label: 'Valid Full Suite',
      fnSignature: 'twoSumSorted(nums: number[], target: number): number[]',
      solutionCode: `function twoSumSorted(nums, target) {\n  let l = 0, r = nums.length - 1;\n  while (l < r) {\n    const sum = nums[l] + nums[r];\n    if (sum === target) return [l, r];\n    if (sum < target) l++;\n    else r--;\n  }\n  return [-1, -1];\n}`,
      limits: { basic: 50, complex: 120, random: 100 },
      code: `import { describe, it, expectCase, repeat, gen } from '@code-arena/testkit';

describe('Basic', () => {\n  it('finds pair at start', () => {\n    expectCase({ args: [[2, 7, 11, 15], 9], expected: [0, 1] });\n  });\n  it('finds pair in middle', () => {\n    expectCase({ args: [[1, 3, 4, 8, 12], 12], expected: [2, 3] });\n  });\n});\n\ndescribe('Complex', () => {\n  it('returns [-1, -1] when no pair exists', () => {\n    expectCase({ args: [[1, 2, 3, 4], 99], expected: [-1, -1], tags: ['no-match'] });\n  });\n  it('handles negative values', () => {\n    expectCase({ args: [[-10, -3, 0, 5, 9], -5], expected: [0, 3], tags: ['negative'] });\n  });\n});\n\ndescribe('Random', () => {\n  repeat(8, (i) => {\n    const nums: number[] = gen.uniqueInts(gen.int(4, 14), -50, 50, { sorted: true });\n    const a = gen.int(0, nums.length - 2);\n    const b = gen.int(a + 1, nums.length - 1);\n    const target: number = nums[a] + nums[b];\n    it(\`random sorted pair #\${i + 1}\`, () => {\n      // Omit expected -> auto-computed from Reference Solution!\n      expectCase({ args: [nums, target] });\n    });\n  });\n});`,
    },
    missingSuite: {
      label: 'Missing Random Suite',
      fnSignature: 'add(a: number, b: number): number',
      solutionCode: 'function add(a, b) { return a + b; }',
      limits: { basic: 50, complex: 100, random: 80 },
      code: `describe('Basic', () => {\n  it('adds 2 + 3', () => {\n    expectCase({ args: [2, 3], expected: 5 });\n  });\n});\n\ndescribe('Complex', () => {\n  it('adds negatives', () => {\n    expectCase({ args: [-5, 5], expected: 0 });\n  });\n});\n// Missing describe('Random', ...) -> blocked by strict structure validator!`,
    },
    typeError: {
      label: 'TypeScript Type Error',
      fnSignature: 'double(n: number): number',
      solutionCode: 'function double(n) { return n * 2; }',
      limits: { basic: 50, complex: 100, random: 80 },
      code: `describe('Basic', () => {\n  it('doubles 4', () => {\n    expectCase({ args: [4], expected: 8 });\n  });\n});\n\ndescribe('Complex', () => {\n  it('doubles 0', () => {\n    expectCase({ args: [0], expected: 0 });\n  });\n});\n\ndescribe('Random', () => {\n  repeat(5, (i) => {\n    // Intentional typo: gen.integer does not exist in TestKitGen\n    const x = gen.integer(1, 50);\n    it(\`random #\${i + 1}\`, () => {\n      expectCase({ args: [x] });\n    });\n  });\n});`,
    },
    securityError: {
      label: 'Blocked Unsafe Global',
      fnSignature: 'id(n: number): number',
      solutionCode: 'function id(n) { return n; }',
      limits: { basic: 50, complex: 100, random: 80 },
      code: `describe('Basic', () => {\n  it('returns input', () => {\n    fetch('https://evil.example'); // Blocked by both TS sandbox & Acorn AST!\n    expectCase({ args: [1], expected: 1 });\n  });\n});\ndescribe('Complex', () => {\n  it('zero', () => expectCase({ args: [0], expected: 0 }));\n});\ndescribe('Random', () => {\n  repeat(3, (i) => it(\`r#\${i}\`, () => expectCase({ args: [gen.int(1, 10)] })));\n});`,
    },
  };

  // --------------------------------------------------------------------------
  // Documentation Content Catalog by Role
  // --------------------------------------------------------------------------
  const ROLES = [
    {
      id: 'creator',
      label: 'Creator',
      icon: 'edit_note',
      accent: 'text-cyan-stack',
      badge: 'Studio & TestKit SDK',
      tagline: 'Author multi-language challenges, write typed test suite generators, enforce performance limits, and publish interactive lessons.',
      sections: [
        {
          id: 'testkit-install',
          title: 'Installation & Local Setup (@code-arena/testkit)',
          badge: 'Package Setup',
          keywords: 'install npm pnpm yarn bun package testkit local dryRunCase setup vscode ide import',
          render: () => {
            const activePm = DOCS_INSTALL_MANAGERS.find((m) => m.id === (docState.pkgManager || 'npm')) || DOCS_INSTALL_MANAGERS[0];
            return `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Install <code class="font-mono text-cyan-stack">@code-arena/testkit</code> locally in your TypeScript/Node.js project to get full VS Code IntelliSense, strict typechecking, and local <code class="font-mono text-emerald-heap">dryRunCase()</code> execution before pasting your test suite into Creator Studio.
            </p>
            <div class="my-4 rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
              <div class="px-3 py-2 border-b border-light-outline dark:border-dark-outline flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 font-mono text-[11px]">
                  ${DOCS_INSTALL_MANAGERS.map(
                    (pm) => `
                    <button type="button" onclick="docsSelectPkgManager('${pm.id}')" class="px-2.5 py-1 rounded border transition-colors ${
                      activePm.id === pm.id
                        ? 'bg-light-primary-container dark:bg-dark-primary-container border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container font-semibold'
                        : 'bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-cyan-stack'
                    }">${pm.label}</button>
                  `
                  ).join('')}
                </div>
                <button type="button" onclick="docsCopySnippet(this, '${encodeURIComponent(activePm.cmd)}')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-light-outline dark:border-dark-outline hover:border-cyan-stack font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-cyan-stack">
                  <span class="material-symbols-outlined text-[14px]">content_copy</span>
                  <span>Copy</span>
                </button>
              </div>
              <pre class="ca-code-pre"><code>${highlightDocsCode(activePm.cmd, 'bash')}</code></pre>
            </div>

            <h3 class="font-title text-title-md mt-5 mb-2">Dual Authoring: Explicit Imports or Ambient Globals</h3>
            <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
              CodeArena editors (<code class="font-mono">/docs</code>, New Case, and Edit Case) automatically load both ambient globals and <code class="font-mono text-cyan-stack">@code-arena/testkit</code> module declarations — plus curated pure built-ins (<code class="font-mono">assert</code>, <code class="font-mono">util</code>, <code class="font-mono">path</code>, <code class="font-mono">url</code>, <code class="font-mono">buffer</code>, <code class="font-mono">crypto</code>, with or without <code class="font-mono">node:</code>).
            </p>
            ${codeBlock(
              'local-verify.ts — Author & Dry-Run Locally with @code-arena/testkit',
              'typescript',
              `import {
  describe,
  it,
  expectCase,
  repeat,
  gen,
  dryRunCase,
  formatDryRunReport,
} from '@code-arena/testkit';

function twoSumSorted(nums: number[], target: number): [number, number] {
  let l = 0, r = nums.length - 1;
  while (l < r) {
    const sum = nums[l] + nums[r];
    if (sum === target) return [l, r];
    if (sum < target) l++;
    else r--;
  }
  return [-1, -1];
}

const report = dryRunCase({
  fnSignature: 'twoSumSorted(nums: number[], target: number): [number, number]',
  referenceSolution: twoSumSorted,
  suite: () => {
    describe('Basic', () => {
      it('finds pair at start', () => {
        expectCase({ args: [[2, 7, 11, 15], 9], expected: [0, 1] });
      });
    });

    describe('Complex', () => {
      it('returns [-1, -1] when no pair exists', () => {
        expectCase({ args: [[1, 2, 3, 4], 99], expected: [-1, -1] });
      });
    });

    describe('Random', () => {
      repeat(8, (i) => {
        const nums = gen.intArray(4, 12, -25, 25, { sorted: 'asc', unique: true });
        const a = gen.int(0, nums.length - 2);
        const b = gen.int(a + 1, nums.length - 1);
        it(\`random sorted pair #\${i + 1}\`, () => {
          expectCase({ args: [nums, nums[a] + nums[b]] });
        });
      });
    });
  },
});

console.log(formatDryRunReport(report));
if (!report.ok) process.exit(1);`
            )}
            ${callout(
              'info',
              'security',
              'Allowed Pure Built-In Modules in Sandbox',
              'Inside Creator Studio and the Playground, you may import from <code>@code-arena/testkit</code> as well as pure built-ins: <code>assert</code>, <code>util</code>, <code>path</code>, <code>url</code>, <code>buffer</code>, and <code>crypto</code> (bare or <code>node:</code> prefixed). Host/IO modules like <code>fs</code>, <code>child_process</code>, <code>net</code>, <code>http</code>, <code>os</code>, and <code>vm</code> remain strictly blocked.'
            )}
            `;
          },
        },
        {
          id: 'testkit-reference',
          title: '@code-arena/testkit: Typechecking & Suite Structure',
          badge: 'Core Library',
          keywords: 'testkit typecheck ast acorn typescript describe it repeat expectCase validation diagnostics error codes structure security',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Every CodeArena challenge uses a single universal TypeScript/JavaScript <strong>Test Suite Generator</strong> powered by <code class="font-mono text-cyan-stack">@code-arena/testkit</code>. Instead of manually typing static JSON rows, you write clean Codewars-style BDD code that generates <strong>Basic</strong>, <strong>Complex</strong>, and <strong>Random</strong> test suites — and CodeArena automatically runs those generated test cases across <strong>JavaScript, TypeScript, Python, and C++</strong>.
            </p>
            ${callout(
              'info',
              'verified_user',
              'Strict 4-Layer Save Gate',
              'Before a case can be saved or published in Creator Studio, CodeArena runs: (1) <strong>TypeScript 5.9 Semantic Typechecking</strong> against the sandbox <code>.d.ts</code>, (2) <strong>Acorn AST Structure &amp; Security Analysis</strong>, (3) <strong>Sandboxed Generator Execution &amp; Arity Verification</strong> against your <code>fnSignature</code>, and (4) a <strong>100% Reference Solution Dry-Run</strong> within your per-suite performance budgets.'
            )}
            <h3 class="font-title text-title-md mt-5 mb-2">Required Suite Structure</h3>
            <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
              Every generator must declare all three suites using <code class="font-mono text-cyan-stack">describe('Basic' | 'Complex' | 'Random', fn)</code>, with at least one <code class="font-mono text-cyan-stack">it(name, fn)</code> calling <code class="font-mono text-cyan-stack">expectCase({ args, expected? })</code> in each suite:
            </p>
            ${codeBlock(
              'Minimal Valid Test Suite Generator',
              'typescript',
              `describe('Basic', () => {
  it('adds two positive numbers', () => {
    expectCase({ args: [2, 3], expected: 5 });
  });
});

describe('Complex', () => {
  it('handles negative cancellation & large integers', () => {
    expectCase({ args: [-100000, 100000], expected: 0, tags: ['edge', 'negative'] });
  });
});

describe('Random', () => {
  repeat(10, (i) => {
    const a: number = gen.int(-500, 500);
    const b: number = gen.int(-500, 500);
    it(\`random pair #\${i + 1}\`, () => {
      // Omit expected to auto-compute from your Reference Solution!
      expectCase({ args: [a, b] });
    });
  });
});`
            )}

            <h3 class="font-title text-title-md mt-6 mb-2">Official TypeScript Declarations (<code class="font-mono text-cyan-stack text-sm">@code-arena/testkit</code>)</h3>
            <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
              These exact ambient declarations are loaded into the TypeScript 5.9 checker whenever you click <em>Typecheck &amp; Dry-Run</em> or save a case:
            </p>
            ${codeBlock(
              '@code-arena/testkit.d.ts',
              'typescript',
              window.CodeArenaTestKit ? window.CodeArenaTestKit.TESTKIT_DTS : '// Load /testkit.js to inspect full declarations'
            )}

            <h3 class="font-title text-title-md mt-6 mb-2">Validation &amp; Diagnostic Error Codes</h3>
            <div class="overflow-x-auto rounded-md border border-light-outline dark:border-dark-outline">
              <table class="w-full text-left font-mono text-[12px]">
                <thead class="bg-light-surface-container-high dark:bg-dark-surface-container-high border-b border-light-outline dark:border-dark-outline text-[11px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <tr><th class="py-2 px-3">Code</th><th class="py-2 px-3">Layer</th><th class="py-2 px-3">Cause &amp; Fix</th></tr>
                </thead>
                <tbody class="divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50">
                  <tr><td class="py-2 px-3 text-crimson-leak">TS2339 / TS2345</td><td class="py-2 px-3 text-cyan-stack">typecheck</td><td class="py-2 px-3 font-body text-body-sm">Invalid <code class="font-mono">gen.*</code> method, wrong argument type, or unknown property on <code class="font-mono">expectCase</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-crimson-leak">STRUCT_MISSING_BASIC / COMPLEX / RANDOM</td><td class="py-2 px-3 text-amber-ai">structure</td><td class="py-2 px-3 font-body text-body-sm">All three suites (<code class="font-mono">Basic</code>, <code class="font-mono">Complex</code>, <code class="font-mono">Random</code>) are required on every case.</td></tr>
                  <tr><td class="py-2 px-3 text-crimson-leak">STRUCT_INVALID_SUITE</td><td class="py-2 px-3 text-amber-ai">structure</td><td class="py-2 px-3 font-body text-body-sm"><code class="font-mono">describe(...)</code> received a name other than <code class="font-mono">'Basic'</code>, <code class="font-mono">'Complex'</code>, or <code class="font-mono">'Random'</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-crimson-leak">STRUCT_REPEAT_BOUNDS</td><td class="py-2 px-3 text-amber-ai">structure</td><td class="py-2 px-3 font-body text-body-sm"><code class="font-mono">repeat(count, fn)</code> must use a count between <code class="font-mono">1</code> and <code class="font-mono">50</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-crimson-leak">STRUCT_INFINITE_LOOP</td><td class="py-2 px-3 text-amber-ai">structure</td><td class="py-2 px-3 font-body text-body-sm">Detected <code class="font-mono">while(true)</code> or <code class="font-mono">for(;;)</code> with no <code class="font-mono">break</code> or <code class="font-mono">return</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-crimson-leak">SEC_GLOBAL / SEC_PROTO / SEC_MODULE</td><td class="py-2 px-3 text-crimson-leak">security</td><td class="py-2 px-3 font-body text-body-sm">Blocked access to <code class="font-mono">fetch</code>, <code class="font-mono">window</code>, <code class="font-mono">eval</code>, <code class="font-mono">process</code>, <code class="font-mono">__proto__</code>, or <code class="font-mono">import/export</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-crimson-leak">TYPE_ARITY_MISMATCH</td><td class="py-2 px-3 text-cyan-stack">typecheck</td><td class="py-2 px-3 font-body text-body-sm">Length of <code class="font-mono">args: [...]</code> does not match parameter count declared in <code class="font-mono">fnSignature</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-amber-ai">TIME_LIMIT_EXCEEDED</td><td class="py-2 px-3 text-emerald-heap">dry-run</td><td class="py-2 px-3 font-body text-body-sm">Reference solution exceeded the configured max performance time (ms) for that suite.</td></tr>
                </tbody>
              </table>
            </div>
          `,
        },
        {
          id: 'testkit-gen-api',
          title: 'Typed Random Generators (gen.*) & Auto-Display',
          badge: 'API Reference',
          keywords: 'gen int float bool string word sentence array intArray uniqueInts stringArray matrix record tuple graphEdges display typing expected',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              The injected <code class="font-mono text-cyan-stack">gen</code> object uses a deterministic seeded PRNG during validation (so dry-runs are reproducible) and a <strong>fresh unpredictable seed</strong> every time a solver clicks <strong>Run</strong> or <strong>Submit</strong> in the Arena (preventing hardcoded answers).
            </p>
            <div class="overflow-x-auto rounded-md border border-light-outline dark:border-dark-outline my-4">
              <table class="w-full text-left font-mono text-[12px]">
                <thead class="bg-light-surface-container-high dark:bg-dark-surface-container-high border-b border-light-outline dark:border-dark-outline text-[11px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <tr><th class="py-2 px-3">Method</th><th class="py-2 px-3">Return Type</th><th class="py-2 px-3">Description</th></tr>
                </thead>
                <tbody class="divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50">
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.int(min, max)</td><td class="py-2 px-3 text-cyan-stack">number</td><td class="py-2 px-3 font-body text-body-sm">Inclusive random integer in <code class="font-mono">[min, max]</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.float(min, max, decimals?)</td><td class="py-2 px-3 text-cyan-stack">number</td><td class="py-2 px-3 font-body text-body-sm">Rounded float in <code class="font-mono">[min, max]</code> (default 2 decimal places).</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.bool(probability?)</td><td class="py-2 px-3 text-cyan-stack">boolean</td><td class="py-2 px-3 font-body text-body-sm">Boolean returning <code class="font-mono">true</code> with probability <code class="font-mono">p</code> (default 0.5).</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.string(minLen, maxLen, charset?)</td><td class="py-2 px-3 text-cyan-stack">string</td><td class="py-2 px-3 font-body text-body-sm">Random string of length <code class="font-mono">[minLen, maxLen]</code> (default lowercase a–z).</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.word(minLen?, maxLen?)</td><td class="py-2 px-3 text-cyan-stack">string</td><td class="py-2 px-3 font-body text-body-sm">Realistic vocabulary word or custom-length lowercase word.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.sentence(minWords?, maxWords?)</td><td class="py-2 px-3 text-cyan-stack">string</td><td class="py-2 px-3 font-body text-body-sm">Space-separated sentence of random words.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.char(charset?) / gen.binaryString(a, b)</td><td class="py-2 px-3 text-cyan-stack">string</td><td class="py-2 px-3 font-body text-body-sm">Single character or binary <code class="font-mono">'0'/'1'</code> string; also <code class="font-mono">gen.alphaNumeric(a, b)</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.choice(items) / gen.shuffle(items)</td><td class="py-2 px-3 text-cyan-stack">T / T[]</td><td class="py-2 px-3 font-body text-body-sm">Pick one item or return a Fisher–Yates shuffled copy.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.intArray(minL, maxL, minV, maxV, opts?)</td><td class="py-2 px-3 text-cyan-stack">number[]</td><td class="py-2 px-3 font-body text-body-sm">Integer array supporting <code class="font-mono">{ unique: true, sorted: true | 'desc' }</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.uniqueInts(count, minV, maxV, opts?)</td><td class="py-2 px-3 text-cyan-stack">number[]</td><td class="py-2 px-3 font-body text-body-sm">Exact-length array of distinct integers.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.stringArray(minL, maxL, opts?)</td><td class="py-2 px-3 text-cyan-stack">string[]</td><td class="py-2 px-3 font-body text-body-sm">Array of strings with optional <code class="font-mono">unique</code>, <code class="font-mono">sorted</code>, <code class="font-mono">charset</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.array(factory, minL, maxL, opts?)</td><td class="py-2 px-3 text-cyan-stack">T[]</td><td class="py-2 px-3 font-body text-body-sm">Generic typed array builder from any callback <code class="font-mono">(i) =&gt; T</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.matrix(rows, cols, factory)</td><td class="py-2 px-3 text-cyan-stack">T[][]</td><td class="py-2 px-3 font-body text-body-sm">2D grid builder calling <code class="font-mono">factory(r, c)</code>.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.record(shape) / gen.tuple(...fns)</td><td class="py-2 px-3 text-cyan-stack">Record / Tuple</td><td class="py-2 px-3 font-body text-body-sm">Structured JSON objects and typed fixed-length tuples.</td></tr>
                  <tr><td class="py-2 px-3 text-emerald-heap">gen.sortedPair(min, max) / gen.graphEdges(n, e)</td><td class="py-2 px-3 text-cyan-stack">[n, n] / number[][]</td><td class="py-2 px-3 font-body text-body-sm">Sorted interval pairs <code class="font-mono">[lo, hi]</code> and directed/weighted graph edge lists.</td></tr>
                </tbody>
              </table>
            </div>
            ${callout(
              'success',
              'auto_awesome',
              'Auto-Generated Displays & Optional Expected Values',
              'CodeArena parses your case\'s <code>fnSignature</code> (e.g. <code>twoSum(nums: number[], target: number): number[]</code>) plus runtime value types to format inputs automatically (truncating long arrays and displaying type badges). When you omit <code>expected</code> inside <code>expectCase({ args })</code>, CodeArena automatically runs your Reference Solution to compute the expected answer!'
            )}
          `,
        },
        {
          id: 'testkit-playground',
          title: 'Interactive Live Validator Playground',
          badge: 'Try It Live',
          keywords: 'playground test try validate sandbox dry-run live editor preview',
          render: () => `<div id="docs-playground-mount"></div>`,
        },
        {
          id: 'creator-cases',
          title: 'Adding & Editing Cases in Creator Studio',
          badge: 'Studio Guide',
          keywords: 'studio add edit case visibility public private invite code performance time limits multi-language starter reference solution',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Navigate to <a href="/studio/cases/new" class="text-cyan-stack hover:underline font-mono">/studio/cases/new</a> (or open <strong>Creator Studio → My Cases</strong>) to author or edit challenges.
            </p>
            <ol class="list-decimal pl-5 space-y-2.5 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant my-3 leading-relaxed">
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">01 Core Metadata:</strong> Set Title, URL Slug, Difficulty (<code class="font-mono">EASY</code>, <code class="font-mono">MEDIUM</code>, <code class="font-mono">HARD</code>, <code class="font-mono">BOSS</code>), XP &amp; Arena Points, Topic Tags, and Visibility (<code class="font-mono">PUBLIC</code> or <code class="font-mono">PRIVATE</code> with an invite code).</li>
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">02 Problem Brief &amp; Function Contract:</strong> Write a crisp Markdown problem description and a typed <code class="font-mono">fnSignature</code> (e.g., <code class="font-mono text-cyan-stack">sumList(nums: number[]): number</code>). The TestKit display engine uses this signature to label every parameter and return type!</li>
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">03 Multi-Language Starter &amp; Reference Solutions:</strong> Enable any combination of JavaScript, TypeScript, Python, and C++. Provide the buggy starter code solvers will debug and your clean reference solution.</li>
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">04 Test Generator &amp; Per-Suite Performance Limits:</strong> Set max performance time (in milliseconds) independently for <strong>Basic</strong>, <strong>Complex</strong>, and <strong>Random</strong> suites. Write your <code class="font-mono">@code-arena/testkit</code> code and click <strong>Typecheck &amp; Dry-Run Reference Solution</strong>.</li>
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Publish:</strong> Click <strong>Validate &amp; Save Case</strong>. Once all 5 Save Gate checks turn green, your case is live immediately!</li>
            </ol>
            ${callout(
              'warn',
              'timer',
              'Choosing Fair Performance Limits',
              'Tests run client-side inside each solver\'s browser Web Worker. Recommended defaults: <strong>Basic: 30–60ms</strong>, <strong>Complex: 100–250ms</strong>, <strong>Random: 60–150ms</strong>. Always leave headroom above your Reference Solution\'s peak dry-run time so slower devices aren\'t unfairly flagged with <code>TIME_LIMIT_EXCEEDED</code>.'
            )}
          `,
        },
        {
          id: 'manage-lessons',
          title: 'Managing Interactive Lessons & Nested Modules',
          badge: 'Studio Guide',
          keywords: 'lessons modules creator studio manage markdown heap visualizer objectives xp duration',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Interactive Lessons let creators teach concepts step-by-step before solvers tackle full Arena cases. Open <a href="/studio?sub=lessons-list" class="text-cyan-stack hover:underline font-mono">Creator Studio → Lessons</a> or click <strong>Create New Lesson</strong> (<code class="font-mono">/studio/lessons/new</code>).
            </p>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 my-4">
              <div class="rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-4">
                <div class="font-title font-semibold text-cyan-stack mb-1">1. Track Metadata &amp; Objectives</div>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Configure title, subtitle, difficulty tier, estimated reading minutes, XP reward, topic tags, and bulleted learning objectives displayed on <code class="font-mono">/lesson-overview</code>.</p>
              </div>
              <div class="rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-4">
                <div class="font-title font-semibold text-emerald-heap mb-1">2. Ordered Nested Modules</div>
                <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Add, reorder, or edit modules inside a lesson. Each module contains Markdown narrative content, per-language runnable code (JS, TS, Python, C++), and initial input data for the live step-by-step Heap &amp; Call Stack Visualizer.</p>
              </div>
            </div>
            <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <strong>Ownership &amp; Permissions:</strong> Only the lesson's original creator can edit or delete a lesson via <code class="font-mono">PATCH/DELETE /api/v1/lessons/:id</code>. Built-in curriculum lessons remain read-only for everyone else.
            </p>
          `,
        },
      ],
    },
    {
      id: 'solver',
      label: 'Solver',
      icon: 'terminal',
      accent: 'text-emerald-heap',
      badge: 'Arena & Debugger',
      tagline: 'Master the Code Arena IDE, pass Basic/Complex/Random suites within time limits, and inspect live memory traces.',
      sections: [
        {
          id: 'solver-workflow',
          title: 'Solving Challenges in the Code Arena',
          badge: 'Getting Started',
          keywords: 'solver practice arena languages draft lock submit solutions xp streak',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Browse 130+ multi-language challenges on <a href="/cases" class="text-emerald-heap hover:underline font-mono">/cases</a> ranging from <strong>EASY</strong> fundamentals to <strong>BOSS</strong> systems &amp; machine engineering problems.
            </p>
            <ol class="list-decimal pl-5 space-y-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant my-3 leading-relaxed">
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Pick Your Language on Case Overview:</strong> Choose JavaScript, TypeScript, Python, or C++ before launching the Arena. Note that once you have an active <code class="font-mono">DRAFT</code> in one language, language switching is locked until you solve or reset that draft.</li>
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Edit &amp; Auto-Save:</strong> Your code auto-saves per language as you type. Use IntelliSense completions (<span class="hidden md:inline"><code class="font-mono">Ctrl+Space</code></span><span class="md:hidden">the <strong>Suggest</strong> button</span>) and click <strong>Run</strong> to execute tests + update the visual trace.</li>
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Submit &amp; Unlock Solutions:</strong> Click <strong>Submit Fix</strong> to run the full test suite (including freshly generated Random tests). Passing 100% awards XP, updates your daily streak, and unlocks the <strong>Solutions</strong> tab with the official reference implementation and community submissions!</li>
            </ol>
          `,
        },
        {
          id: 'solver-tests-perf',
          title: 'Test Suites, Random Generation & TIME_LIMIT_EXCEEDED',
          badge: 'Execution Model',
          keywords: 'basic complex random time limit exceeded tle performance ms worker sandbox',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Every challenge validates your solution against three distinct suites inside an isolated browser Web Worker:
            </p>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3 my-4 font-mono text-[12px]">
              <div class="rounded-md border border-emerald-heap/40 bg-emerald-heap/5 p-3.5">
                <div class="text-emerald-heap font-semibold mb-1">Basic Suite</div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Core examples matching the problem brief. Fast sanity checks with tight time limits.</p>
              </div>
              <div class="rounded-md border border-cyan-stack/40 bg-cyan-stack/5 p-3.5">
                <div class="text-cyan-stack font-semibold mb-1">Complex Suite</div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Edge cases: empty inputs, negatives, duplicates, boundary values, and larger stress inputs.</p>
              </div>
              <div class="rounded-md border border-amber-ai/40 bg-amber-ai/5 p-3.5">
                <div class="text-amber-ai font-semibold mb-1">Random Suite</div>
                <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Dynamically generated with a fresh seed on every Run/Submit to ensure genuine algorithmic correctness.</p>
              </div>
            </div>
            ${callout(
              'warn',
              'schedule',
              'Why did my correct answer fail with TIME_LIMIT_EXCEEDED?',
              'Even if your output matches <code>expected</code>, each suite enforces a per-test performance ceiling (e.g. <code>≤ 50ms</code> for Basic, <code>≤ 150ms</code> for Complex). If you see <strong>TIME_LIMIT_EXCEEDED</strong>, reduce time complexity (e.g. replace nested O(n²) loops with a hash map or two-pointer O(n) pass).'
            )}
          `,
        },
        {
          id: 'solver-visualizer',
          title: 'Step-by-Step Memory, Heap & Call Stack Visualizer',
          badge: 'Debugger',
          keywords: 'visualizer trace heap call stack pointers leaks cycle share permalink',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              CodeArena instruments your code at the AST level (up to <code class="font-mono">2,000</code> steps with a <code class="font-mono">3,000ms</code> safety kill-switch) so you can scrub forward and backward through every statement:
            </p>
            <ul class="list-disc pl-5 space-y-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant my-3 leading-relaxed">
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Inspect Any Test Case:</strong> Click <strong>Viz</strong> on any Basic, Complex, or Random test card to trace that exact input on the Heap &amp; Call Stack canvas.</li>
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Leak &amp; Cycle Detection:</strong> Unreachable orphaned heap nodes and cyclic back-edges are highlighted automatically so you can spot pointer bugs immediately.</li>
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Shareable Trace Permalinks:</strong> Click <strong>Share Trace</strong> to mint a permanent <code class="font-mono text-cyan-stack">/trace/:id</code> link for mentors, teammates, or code reviews.</li>
            </ul>
          `,
        },
        {
          id: 'solver-lessons',
          title: 'Interactive Lessons, XP & Stats Heatmap',
          badge: 'Progression',
          keywords: 'lessons player complete xp stats heatmap streak profile',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              New to a topic or programming language? Start on <a href="/lessons" class="text-emerald-heap hover:underline font-mono">/lessons</a> (52 multi-language tracks / 104 modules). Run code right beside the explanation, step through the memory graph, and click <strong>Mark Complete</strong> to earn XP and build your streak on <a href="/stats" class="text-emerald-heap hover:underline font-mono">/stats</a>.
            </p>
          `,
        },
      ],
    },
    {
      id: 'party',
      label: 'Party & Competitive',
      icon: 'groups',
      accent: 'text-amber-ai',
      badge: '1v1 – 5v5 Battles',
      tagline: 'Compete head-to-head or in squads with real-time SSE lobbies, team chat, live scoring, and ELO ratings.',
      sections: [
        {
          id: 'party-modes',
          title: 'Creating & Joining Party Battles (1v1 – 5v5)',
          badge: 'Multiplayer',
          keywords: 'party battle 1v1 2v2 3v3 4v4 5v5 host code join sse',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Open <a href="/party" class="text-amber-ai hover:underline font-mono">/party</a> to create a new room or join an existing match with a room code (e.g. <code class="font-mono text-amber-ai">CA-7K2M</code>).
            </p>
            <ul class="list-disc pl-5 space-y-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant my-3 leading-relaxed">
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Host Controls:</strong> The host picks the match mode (<code class="font-mono">1v1</code> up to <code class="font-mono">5v5</code>), countdown timer, challenge case, and programming language.</li>
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Real-Time Sync:</strong> Lobbies stream roster changes, team switches, ready toggles, and waiting-room chat instantaneously over Server-Sent Events (SSE).</li>
            </ul>
          `,
        },
        {
          id: 'party-lobby',
          title: 'Teams, Ready Gate & Access Rules',
          badge: 'Lobby Rules',
          keywords: 'team alpha bravo ready start match lock access',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Before the host can start a Party match, CodeArena enforces fair competitive readiness:
            </p>
            ${callout(
              'info',
              'gavel',
              'Match Start & Mid-Game Lock Rules',
              'Both <strong>Team Alpha</strong> and <strong>Team Bravo</strong> must have at least 1 player, and <strong>100% of players in the room must be Ready</strong>. Once a match enters <code>IN_PROGRESS</code>, non-members cannot enter the lobby, and active participants are routed directly into the timed Arena.'
            )}
          `,
        },
        {
          id: 'party-scoring',
          title: 'Scoring Formula, ELO & Match Results',
          badge: 'Ranking',
          keywords: 'score elo rating delta win loss draw results history',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Submissions during a live Party match record your real passed test count, solve time, runtime (ms), and execution steps:
            </p>
            ${codeBlock(
              'Party Match Member Score Calculation',
              'text',
              `If ALL tests pass (including Random suite within time limits):
  score = max(600, round(1000 - elapsedSeconds * 0.4 - executionSteps * 2))

If partial tests pass:
  score = round((passedTests / totalTests) * 400)`
            )}
            <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              When the match finishes, team scores determine the winning squad (<code class="font-mono">ALPHA</code>, <code class="font-mono">BRAVO</code>, or <code class="font-mono">DRAW</code>), updating player ELO, Win/Loss records, and Party History.
            </p>
          `,
        },
      ],
    },
    {
      id: 'general',
      label: 'General User & Reviewer',
      icon: 'person',
      accent: 'text-indigo-signal',
      badge: 'Account, Invites & Security',
      tagline: 'Account setup, Guest vs Signed-In capabilities, private case invitations, Reviewer access, and platform security.',
      sections: [
        {
          id: 'general-getting-started',
          title: 'Guest Browsing vs Signed-In Account',
          badge: 'Access Guide',
          keywords: 'guest login oauth google github account handle onboarding',
          render: () => `
            <div class="overflow-x-auto rounded-md border border-light-outline dark:border-dark-outline my-3">
              <table class="w-full text-left text-body-sm">
                <thead class="bg-light-surface-container-high dark:bg-dark-surface-container-high border-b border-light-outline dark:border-dark-outline font-mono text-[11px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <tr><th class="py-2 px-3">Feature</th><th class="py-2 px-3">Guest</th><th class="py-2 px-3">Signed-In User</th></tr>
                </thead>
                <tbody class="divide-y divide-light-outline-variant/50 dark:divide-dark-outline-variant/50">
                  <tr><td class="py-2 px-3">Browse public Cases, Lessons, Shared Traces &amp; Docs</td><td class="py-2 px-3 text-emerald-heap font-mono">✓ Full Access</td><td class="py-2 px-3 text-emerald-heap font-mono">✓ Full Access</td></tr>
                  <tr><td class="py-2 px-3">Interactive TestKit Docs Playground</td><td class="py-2 px-3 text-emerald-heap font-mono">✓ Full Access</td><td class="py-2 px-3 text-emerald-heap font-mono">✓ Full Access</td></tr>
                  <tr><td class="py-2 px-3">Run &amp; Submit in Arena, Save Per-Language Drafts, Earn XP</td><td class="py-2 px-3 text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono">Sign in required</td><td class="py-2 px-3 text-emerald-heap font-mono">✓ Enabled</td></tr>
                  <tr><td class="py-2 px-3">Join/Host Party Battles &amp; Creator Studio</td><td class="py-2 px-3 text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono">Sign in required</td><td class="py-2 px-3 text-emerald-heap font-mono">✓ Enabled</td></tr>
                </tbody>
              </table>
            </div>
            <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Sign in via <strong>Google</strong> or <strong>GitHub OAuth 2.0</strong> on <a href="/login" class="text-cyan-stack hover:underline font-mono">/login</a>. Your unique <code class="font-mono">@handle</code> is used for Party rosters, Shared Traces, and Private Case invitations.
            </p>
          `,
        },
        {
          id: 'general-invites',
          title: 'Private Cases, Invite Codes & Reviewer Role',
          badge: 'Collaboration',
          keywords: 'invite private case reviewer solver code notification',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Creators can mark cases as <code class="font-mono text-amber-ai">PRIVATE</code> for interviews, classrooms, or peer review. There are two ways to gain access:
            </p>
            <ul class="list-disc pl-5 space-y-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant my-3 leading-relaxed">
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Direct Handle Invitation:</strong> When invited by <code class="font-mono">@handle</code> as a <strong>Solver</strong> or <strong>Reviewer</strong>, a notification appears in your top-right bell drawer with an instant <em>Accept</em> link.</li>
              <li><strong class="text-light-on-surface dark:text-dark-on-surface">Private Invite Code:</strong> Enter the case's invite code (e.g., <code class="font-mono">CA-9X2F</code>) on <a href="/invite" class="text-cyan-stack hover:underline font-mono">/invite</a> to unlock access immediately.</li>
            </ul>
          `,
        },
        {
          id: 'general-account',
          title: 'Settings, Preferences & Sandbox Security',
          badge: 'Safety & Prefs',
          keywords: 'settings theme dark light font size trace speed privacy csrf sandbox security web worker',
          render: () => `
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Customize your workspace on <a href="/settings" class="text-cyan-stack hover:underline font-mono">/settings</a>: toggle Dark/Light theme, set IDE font size, default trace playback speed (<code class="font-mono">0.5x</code>–<code class="font-mono">4x</code>), inline variable annotations, leak highlighting, invite permissions, and public profile visibility.
            </p>
            ${callout(
              'success',
              'shield',
              'Zero Server-Side RCE & Defense-in-Depth',
              'All solver code executes 100% client-side inside an isolated Web Worker with locked-down globals, step caps (<code>MAX_STEPS = 2000</code>), and an external timeout kill-switch. API mutations are guarded by Same-Origin checks, Double-Submit CSRF tokens, Zod validation, and rate limiting.'
            )}
          `,
        },
      ],
    },
  ];

  // --------------------------------------------------------------------------
  // State & URL Sync
  // --------------------------------------------------------------------------
  const params = new URLSearchParams(window.location.search);
  const initialRole = ROLES.some((r) => r.id === params.get('role')) ? params.get('role') : 'creator';

  const docState = {
    role: initialRole,
    search: '',
    mobileSidebarOpen: false,
    theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
    pkgManager: 'npm',
    pgPreset: 'valid',
    pgFnSignature: PLAYGROUND_PRESETS.valid.fnSignature,
    pgSolutionCode: PLAYGROUND_PRESETS.valid.solutionCode,
    pgCode: PLAYGROUND_PRESETS.valid.code,
    pgLimits: { ...PLAYGROUND_PRESETS.valid.limits },
    pgRunning: false,
    pgResult: null,
  };

  window.docsSelectRole = function (roleId, targetHash) {
    if (!ROLES.some((r) => r.id === roleId)) return;
    docState.role = roleId;
    docState.mobileSidebarOpen = false;
    const url = new URL(window.location.href);
    url.searchParams.set('role', roleId);
    if (targetHash) url.hash = targetHash;
    else url.hash = '';
    window.history.replaceState({}, '', url.toString());
    renderDocs();
    if (targetHash) {
      setTimeout(() => {
        const el = document.getElementById(targetHash);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  window.docsToggleTheme = function () {
    docState.theme = docState.theme === 'dark' ? 'light' : 'dark';
    if (docState.theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    renderDocs();
  };

  window.docsSetSearch = function (val) {
    docState.search = val;
    renderDocs();
    const inp = document.getElementById('docs-search-input');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(val.length, val.length);
    }
  };

  window.docsLoadPlaygroundPreset = function (key) {
    const p = PLAYGROUND_PRESETS[key];
    if (!p) return;
    docState.pgPreset = key;
    docState.pgFnSignature = p.fnSignature;
    docState.pgSolutionCode = p.solutionCode;
    docState.pgCode = p.code;
    docState.pgLimits = { ...p.limits };
    docState.pgResult = null;
    renderPlayground();
  };

  window.docsRunPlayground = async function () {
    docState.pgRunning = true;
    renderPlayground();
    try {
      const res = await window.CodeArenaAPI.validateCaseTests({
        testGeneratorCode: docState.pgCode,
        fnSignature: docState.pgFnSignature,
        suiteTimeLimits: docState.pgLimits,
        solutionCode: docState.pgSolutionCode,
        seed: 'docs-playground-seed',
      });
      docState.pgResult = res;
    } catch (err) {
      docState.pgResult = {
        ok: false,
        error: (err && err.message) || 'Validation request failed.',
        validation: null,
        dryRun: null,
        compiledTests: [],
      };
    } finally {
      docState.pgRunning = false;
      renderPlayground();
    }
  };

  function renderPlayground() {
    const mount = document.getElementById('docs-playground-mount');
    if (!mount) return;

    const r = docState.pgResult;
    const diags = (r && r.validation && r.validation.diagnostics) || [];
    const tests = (r && Array.isArray(r.compiledTests) && r.compiledTests) || [];
    const dryMap = new Map(((r && r.dryRun && r.dryRun.results) || []).map((x) => [x.id, x]));

    mount.innerHTML = `
      <div class="rounded-md border border-indigo-signal/60 bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
        <div class="px-4 py-3 bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline dark:border-dark-outline flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            <span class="text-cyan-stack font-semibold mr-1">Presets:</span>
            ${Object.entries(PLAYGROUND_PRESETS)
              .map(
                ([k, p]) => `
                <button type="button" onclick="docsLoadPlaygroundPreset('${k}')" class="px-2.5 py-1 rounded border ${
                  docState.pgPreset === k
                    ? 'bg-light-primary-container dark:bg-dark-primary-container border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container font-semibold'
                    : 'bg-light-surface dark:bg-dark-surface border-light-outline dark:border-dark-outline hover:border-cyan-stack'
                }">${esc(p.label)}</button>
              `
              )
              .join('')}
          </div>
          <button type="button" onclick="docsRunPlayground()" ${docState.pgRunning ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-emerald-heap/15 border border-emerald-heap text-emerald-heap font-mono text-[12px] font-semibold hover:bg-emerald-heap/25 disabled:opacity-50">
            <span class="material-symbols-outlined text-[16px]">${docState.pgRunning ? 'hourglass_top' : 'play_arrow'}</span>
            <span>${docState.pgRunning ? 'Validating...' : 'Run Typecheck & Dry-Run'}</span>
          </button>
        </div>

        <div class="p-4 flex flex-col gap-3">
          <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 font-mono text-[12px]">
            <label class="md:col-span-6 flex flex-col gap-1">
              <span class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">Function Signature</span>
              <input type="text" value="${esc(docState.pgFnSignature)}" oninput="window._docsUpdatePg('pgFnSignature', this.value)" class="rounded px-2.5 py-1.5 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline text-cyan-stack" />
            </label>
            <label class="md:col-span-2 flex flex-col gap-1">
              <span class="text-[11px] text-emerald-heap">Basic Max (ms)</span>
              <input type="number" min="5" max="5000" value="${docState.pgLimits.basic}" oninput="window._docsUpdatePgLimit('basic', this.value)" class="rounded px-2.5 py-1.5 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline" />
            </label>
            <label class="md:col-span-2 flex flex-col gap-1">
              <span class="text-[11px] text-cyan-stack">Complex Max (ms)</span>
              <input type="number" min="5" max="5000" value="${docState.pgLimits.complex}" oninput="window._docsUpdatePgLimit('complex', this.value)" class="rounded px-2.5 py-1.5 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline" />
            </label>
            <label class="md:col-span-2 flex flex-col gap-1">
              <span class="text-[11px] text-amber-ai">Random Max (ms)</span>
              <input type="number" min="5" max="5000" value="${docState.pgLimits.random}" oninput="window._docsUpdatePgLimit('random', this.value)" class="rounded px-2.5 py-1.5 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline" />
            </label>
          </div>

          <div class="flex flex-col gap-4">
            <div class="flex flex-col gap-1.5 w-full min-w-0">
              <span class="font-mono text-[11px] text-cyan-stack">test-suite.generator.ts</span>
              <textarea id="docs-pg-generator" data-ca-ide="true" data-ca-lang="typescript" data-ca-filename="test-suite.generator.ts" data-ca-min-height="340" data-ca-minimap="off" rows="16" spellcheck="false" wrap="off" oninput="window._docsUpdatePg('pgCode', this.value)" class="w-full rounded p-3 bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline font-mono text-[12px] leading-5 whitespace-pre overflow-x-auto">${esc(docState.pgCode)}</textarea>
            </div>
            <div class="flex flex-col gap-1.5 w-full min-w-0">
              <span class="font-mono text-[11px] text-emerald-heap">reference-solution.js</span>
              <textarea id="docs-pg-solution" data-ca-ide="true" data-ca-lang="javascript" data-ca-filename="reference-solution.js" data-ca-min-height="240" data-ca-minimap="off" rows="12" spellcheck="false" wrap="off" oninput="window._docsUpdatePg('pgSolutionCode', this.value)" class="w-full rounded p-3 bg-light-surface dark:bg-dark-surface border border-emerald-heap/40 font-mono text-[12px] leading-5 text-emerald-heap whitespace-pre overflow-x-auto">${esc(docState.pgSolutionCode)}</textarea>
            </div>
          </div>

          ${r ? `
            <div class="rounded-md border ${r.ok ? 'border-emerald-heap/60 bg-emerald-heap/5' : 'border-crimson-leak/70 bg-crimson-leak/5'} p-3.5 flex flex-col gap-2.5 font-mono text-[12px]">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-semibold inline-flex items-center gap-1.5 ${r.ok ? 'text-emerald-heap' : 'text-crimson-leak'}">
                  <span class="material-symbols-outlined text-[18px]">${r.ok ? 'check_circle' : 'error'}</span>
                  <span>${r.ok ? `PASSED · TypeScript & AST Valid · ${r.dryRun ? `${r.dryRun.passedCount}/${r.dryRun.totalCount} tests passed (peak ${r.dryRun.maxElapsedMs}ms)` : `${tests.length} tests generated`}` : esc(r.error || 'Validation Failed')}</span>
                </span>
                ${r.validation && r.validation.summary ? `
                  <span class="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Basic: ${r.validation.summary.counts.Basic} · Complex: ${r.validation.summary.counts.Complex} · Random: ${r.validation.summary.counts.Random}
                  </span>
                ` : ''}
              </div>

              ${diags.length > 0 ? `
                <ul class="flex flex-col gap-1.5">
                  ${diags
                    .map(
                      (d) => `
                    <li class="px-2.5 py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-crimson-leak/40 flex flex-wrap items-start gap-2">
                      <span class="px-1.5 py-0.5 rounded bg-crimson-leak/15 text-crimson-leak text-[10px] uppercase">${esc(d.source)} · ${esc(d.code)}</span>
                      <span class="text-amber-ai">L${d.line}:${d.column}</span>
                      <span class="text-light-on-surface dark:text-dark-on-surface flex-1">${esc(d.message)}</span>
                    </li>
                  `
                    )
                    .join('')}
                </ul>
              ` : ''}

              ${tests.length > 0 ? `
                <div class="overflow-x-auto rounded border border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
                  <table class="w-full text-left text-[11px]">
                    <thead class="border-b border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">
                      <tr><th class="py-1.5 px-2.5">Suite</th><th class="py-1.5 px-2.5">Name</th><th class="py-1.5 px-2.5">Typed Input Display</th><th class="py-1.5 px-2.5">Expected</th><th class="py-1.5 px-2.5 text-right">Status</th></tr>
                    </thead>
                    <tbody class="divide-y divide-light-outline-variant/40 dark:divide-dark-outline-variant/40">
                      ${tests
                        .slice(0, 12)
                        .map((t) => {
                          const dr = dryMap.get(t.id);
                          return `
                          <tr>
                            <td class="py-1.5 px-2.5 text-cyan-stack">${esc(t.suite)}</td>
                            <td class="py-1.5 px-2.5">${esc(t.name)}</td>
                            <td class="py-1.5 px-2.5 break-all">${esc(t.inputDisplay)}</td>
                            <td class="py-1.5 px-2.5 text-emerald-heap break-all">${esc(t.expectedDisplay)}</td>
                            <td class="py-1.5 px-2.5 text-right whitespace-nowrap ${dr && !dr.passed ? 'text-crimson-leak' : 'text-emerald-heap'}">${dr ? (dr.passed ? `PASS (${dr.elapsedMs}ms)` : dr.timeLimitExceeded ? 'TLE' : 'FAIL') : `≤${t.timeLimitMs}ms`}</td>
                          </tr>
                        `;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>
              ` : ''}
            </div>
          ` : `
            <p class="text-[12px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Click <strong>Run Typecheck &amp; Dry-Run</strong> to execute the live server-side TypeScript 5.9 + Acorn AST validator against this snippet.
            </p>
          `}
        </div>
      </div>
    `;
    if (window.CodeArenaIDE) window.CodeArenaIDE.mountAll();
  }

  window._docsUpdatePg = function (field, value) {
    docState[field] = value;
  };
  window._docsUpdatePgLimit = function (suite, value) {
    docState.pgLimits[suite] = Math.max(5, Math.min(5000, Number(value) || 50));
  };

  function getSearchMatches(query) {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const hits = [];
    for (const role of ROLES) {
      for (const sec of role.sections) {
        const hay = `${role.label} ${sec.title} ${sec.badge} ${sec.keywords}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({ roleId: role.id, roleLabel: role.label, section: sec });
        }
      }
    }
    return hits;
  }

  function renderDocs() {
    const root = document.getElementById('docs-root');
    if (!root) return;

    const activeRole = ROLES.find((r) => r.id === docState.role) || ROLES[0];
    const searchHits = getSearchMatches(docState.search);

    root.innerHTML = `
      <!-- Top Navigation Header -->
      <header class="sticky top-0 z-30 border-b border-light-outline dark:border-dark-outline bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-sm">
        <div class="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <a href="/" class="flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface shrink-0">
              <img src="/favicon.svg" alt="" width="32" height="32" class="w-8 h-8 shrink-0 drop-shadow-[0_0_8px_rgba(34,211,238,0.28)]" aria-hidden="true" />
              <span class="font-title text-title-md font-semibold tracking-tight">CodeArena</span>
            </a>
            <span class="text-light-outline dark:text-dark-outline">/</span>
            <span class="px-2 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container font-mono text-[11px] text-light-on-primary-container dark:text-dark-on-primary-container font-semibold">DOCS</span>
            <nav class="hidden md:flex items-center gap-1 ml-3 text-body-sm">
              <a href="/lessons" class="px-2.5 py-1 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">Lessons</a>
              <a href="/cases" class="px-2.5 py-1 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">Practice</a>
              <a href="/party" class="px-2.5 py-1 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">Party</a>
              <a href="/studio" class="px-2.5 py-1 rounded text-cyan-stack hover:underline font-mono text-[12px]">Creator Studio</a>
            </nav>
          </div>

          <div class="flex items-center gap-2">
            <div class="relative hidden sm:block w-56 md:w-64">
              <span class="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant">search</span>
              <input id="docs-search-input" type="search" value="${esc(docState.search)}" oninput="docsSetSearch(this.value)" placeholder="Search docs &amp; error codes..." class="w-full pl-8 pr-3 py-1.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[12px]" />
            </div>
            <button type="button" onclick="docsToggleTheme()" title="Toggle Theme" class="w-9 h-9 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline inline-flex items-center justify-center">
              <span class="material-symbols-outlined text-[19px]">${docState.theme === 'dark' ? 'light_mode' : 'dark_mode'}</span>
            </button>
          </div>
        </div>

        <!-- Role Switcher Tabs -->
        <div class="border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
          <div class="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto">
            <span class="font-mono text-[11px] uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 mr-1">Role Guide:</span>
            ${ROLES.map((r) => {
              const active = r.id === activeRole.id;
              return `
                <button type="button" onclick="docsSelectRole('${r.id}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-label text-label-sm whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-light-primary-container dark:bg-dark-primary-container border-indigo-signal text-light-on-primary-container dark:text-dark-on-primary-container font-semibold'
                    : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-cyan-stack'
                }">
                  <span class="material-symbols-outlined text-[17px] ${active ? '' : r.accent}">${r.icon}</span>
                  <span>${esc(r.label)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      </header>

      <!-- Global Search Results Banner -->
      ${docState.search.trim() ? `
        <div class="max-w-7xl w-full mx-auto px-3 sm:px-6 pt-4">
          <div class="rounded-md border border-cyan-stack/50 bg-light-surface-container dark:bg-dark-surface-container p-4 flex flex-col gap-2">
            <div class="flex items-center justify-between font-mono text-[12px]">
              <span class="text-cyan-stack font-semibold">Search Results for "${esc(docState.search)}" (${searchHits.length})</span>
              <button type="button" onclick="docsSetSearch('')" class="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-crimson-leak">Clear ✕</button>
            </div>
            ${searchHits.length === 0 ? `
              <p class="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No matching sections found. Try searching for <code class="font-mono">testkit</code>, <code class="font-mono">gen.intArray</code>, <code class="font-mono">TIME_LIMIT_EXCEEDED</code>, <code class="font-mono">lessons</code>, or <code class="font-mono">party</code>.</p>
            ` : `
              <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                ${searchHits
                  .map(
                    (h) => `
                  <button type="button" onclick="docsSetSearch(''); docsSelectRole('${h.roleId}', '${h.section.id}')" class="text-left p-2.5 rounded border border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low hover:border-cyan-stack flex items-center justify-between gap-2">
                    <div>
                      <div class="font-mono text-[10px] uppercase text-cyan-stack">${esc(h.roleLabel)} · ${esc(h.section.badge)}</div>
                      <div class="font-title text-body-sm font-semibold">${esc(h.section.title)}</div>
                    </div>
                    <span class="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant">arrow_forward</span>
                  </button>
                `
                  )
                  .join('')}
              </div>
            `}
          </div>
        </div>
      ` : ''}

      <!-- Main 3-Column Documentation Layout -->
      <div class="max-w-7xl w-full mx-auto px-3 sm:px-6 py-6 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Left Sidebar: Role Sections Navigation -->
        <aside class="lg:col-span-3 lg:sticky lg:top-32 flex flex-col gap-4">
          <div class="rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container p-4 flex flex-col gap-3">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-[22px] ${activeRole.accent}">${activeRole.icon}</span>
              <div>
                <div class="font-title font-semibold text-title-sm">${esc(activeRole.label)} Docs</div>
                <div class="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">${esc(activeRole.badge)}</div>
              </div>
            </div>
            <nav aria-label="Role sections" class="flex flex-col gap-1 border-t border-light-outline-variant dark:border-dark-outline-variant pt-2.5">
              ${activeRole.sections
                .map(
                  (s, idx) => `
                <a href="#${s.id}" class="px-2.5 py-2 rounded text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface flex items-center justify-between gap-2">
                  <span class="truncate"><span class="font-mono text-[11px] text-cyan-stack mr-1.5">0${idx + 1}</span>${esc(s.title)}</span>
                </a>
              `
                )
                .join('')}
            </nav>
          </div>

          <div class="rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 flex flex-col gap-2 font-mono text-[12px]">
            <div class="text-cyan-stack font-semibold uppercase text-[11px]">Quick Links</div>
            <a href="/studio/cases/new" class="hover:text-cyan-stack flex items-center gap-1.5"><span class="material-symbols-outlined text-[15px]">add_box</span>Create New Case</a>
            <a href="/studio/lessons/new" class="hover:text-cyan-stack flex items-center gap-1.5"><span class="material-symbols-outlined text-[15px]">school</span>Create New Lesson</a>
            <a href="/cases" class="hover:text-emerald-heap flex items-center gap-1.5"><span class="material-symbols-outlined text-[15px]">terminal</span>Open Practice Catalog</a>
            <a href="/party" class="hover:text-amber-ai flex items-center gap-1.5"><span class="material-symbols-outlined text-[15px]">groups</span>Enter Party Battles</a>
          </div>
        </aside>

        <!-- Main Article Column -->
        <main class="lg:col-span-9 flex flex-col gap-6 min-w-0">
          <!-- Role Hero Card -->
          <section class="rounded-md border border-indigo-signal/50 bg-light-surface-container dark:bg-dark-surface-container p-6 flex flex-col gap-2">
            <div class="flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span class="px-2 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container uppercase font-semibold">${esc(activeRole.label)} Documentation</span>
              <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">${esc(activeRole.badge)}</span>
            </div>
            <h1 class="font-headline text-headline-lg font-bold tracking-tight">${esc(activeRole.label)} Guide</h1>
            <p class="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">${esc(activeRole.tagline)}</p>
          </section>

          <!-- Role Sections -->
          ${activeRole.sections
            .map(
              (sec, idx) => `
            <article id="${sec.id}" class="scroll-mt-36 rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container p-6 flex flex-col gap-3">
              <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div class="flex items-center gap-2.5">
                  <span class="font-mono text-mono-sm text-cyan-stack font-semibold">0${idx + 1}</span>
                  <h2 class="font-title text-title-lg font-semibold">${esc(sec.title)}</h2>
                </div>
                <span class="px-2 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[11px] text-cyan-stack">${esc(sec.badge)}</span>
              </div>
              <div class="flex flex-col gap-1">
                ${sec.render()}
              </div>
            </article>
          `
            )
            .join('')}
        </main>
      </div>

      <footer class="border-t border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container mt-8">
        <div class="max-w-7xl mx-auto px-3 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span>CodeArena Documentation Hub · @code-arena/testkit v1.0</span>
          <div class="flex items-center gap-4">
            <a href="/" class="hover:text-cyan-stack">Home</a>
            <a href="/cases" class="hover:text-cyan-stack">Practice</a>
            <a href="/studio" class="hover:text-cyan-stack">Creator Studio</a>
          </div>
        </div>
      </footer>
    `;

    // Mount live playground if active role is Creator
    if (activeRole.id === 'creator') {
      renderPlayground();
    }
    if (window.CodeArenaIDE) window.CodeArenaIDE.mountAll();
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderDocs();
    if (window.location.hash) {
      const targetId = window.location.hash.slice(1);
      setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  });
})();
