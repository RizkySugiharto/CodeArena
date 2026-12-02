import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';
import type { CaseTestJson, SuiteTimeLimitsJson } from '../db/schema.js';

const require = createRequire(import.meta.url);
let acorn: unknown = null;
try {
  // Optional Acorn fallback when installed; TypeScript 5.9 AST is used as primary analyzer.
  acorn = require('acorn');
} catch {
  acorn = null;
}

// Load UMD public/testkit.js without triggering Node.js ERR_REQUIRE_ESM under "type": "module"
function loadRawTestKit() {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), 'public', 'testkit.js'),
    resolve(__dirname, '../../public/testkit.js'),
    resolve(__dirname, '../../../public/testkit.js'),
  ];
  const filePath = candidates.find((p) => existsSync(p));
  if (!filePath) {
    throw new Error(`Unable to locate public/testkit.js. Checked: ${candidates.join(', ')}`);
  }
  const source = readFileSync(filePath, 'utf-8');
  const mod = { exports: {} as Record<string, any> };
  const loader = new Function('module', 'exports', source);
  loader(mod, mod.exports);
  return mod.exports;
}

const rawTestKit = loadRawTestKit();

export interface TestKitDiagnostic {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  line: number;
  column: number;
  source: 'typecheck' | 'structure' | 'security' | 'runtime';
}

export interface ParsedFnSignature {
  fnName: string;
  params: Array<{ name: string; type: string }>;
  returnType: string;
}

export interface TestKitValidationResult {
  ok: boolean;
  diagnostics: TestKitDiagnostic[];
  summary: {
    hasBasic: boolean;
    hasComplex: boolean;
    hasRandom: boolean;
    counts: { Basic: number; Complex: number; Random: number; total: number };
    signature: ParsedFnSignature;
    suiteTimeLimits: SuiteTimeLimitsJson;
    usedTypeScript: boolean;
  };
  generatedTests: CaseTestJson[];
}

export interface DryRunTestResult {
  id: string;
  suite: 'Basic' | 'Complex' | 'Random';
  name: string;
  passed: boolean;
  timeLimitExceeded: boolean;
  elapsedMs: number;
  timeLimitMs: number;
  actual?: unknown;
  actualDisplay: string;
  expectedDisplay: string;
  error: string | null;
}

export interface DryRunEvaluationResult {
  ok: boolean;
  allPassed: boolean;
  error: string | null;
  passedCount: number;
  totalCount: number;
  maxElapsedMs: number;
  results: DryRunTestResult[];
  resolvedTests: CaseTestJson[];
}

export const DEFAULT_SUITE_TIME_LIMITS: SuiteTimeLimitsJson = rawTestKit.DEFAULT_SUITE_TIME_LIMITS;
export const TESTKIT_DTS: string = rawTestKit.TESTKIT_DTS;

export function parseFnSignature(fnSignature: string): ParsedFnSignature {
  return rawTestKit.parseFnSignature(fnSignature);
}

export function normalizeSuiteLimits(limits?: Partial<SuiteTimeLimitsJson> | null): SuiteTimeLimitsJson {
  return rawTestKit.normalizeSuiteLimits(limits);
}

export function validateTestGenerator(
  code: string,
  options: {
    fnSignature?: string;
    suiteTimeLimits?: Partial<SuiteTimeLimitsJson> | null;
    seed?: string;
  } = {}
): TestKitValidationResult {
  return rawTestKit.validateTestGenerator(code, {
    ...options,
    ts,
    acorn,
  });
}

export function executeTestGenerator(
  code: string,
  options: {
    fnSignature?: string;
    suiteTimeLimits?: Partial<SuiteTimeLimitsJson> | null;
    seed?: string;
  } = {}
): {
  tests: CaseTestJson[];
  counts: { Basic: number; Complex: number; Random: number; total: number };
  signature: ParsedFnSignature;
  suiteTimeLimits: SuiteTimeLimitsJson;
} {
  return rawTestKit.executeTestGenerator(code, {
    ...options,
    ts,
  });
}

export function dryRunWithReferenceSolution(
  generatedTests: CaseTestJson[],
  solutionCode: string,
  options: { fnSignature?: string } = {}
): DryRunEvaluationResult {
  return rawTestKit.dryRunWithReferenceSolution(generatedTests, solutionCode, {
    ...options,
    ts,
  });
}

export function validateAndCompileCaseTests(input: {
  testGeneratorCode: string;
  solutionCode: string;
  fnSignature?: string;
  suiteTimeLimits?: Partial<SuiteTimeLimitsJson> | null;
  seed?: string;
}): {
  ok: boolean;
  validation: TestKitValidationResult;
  dryRun: DryRunEvaluationResult | null;
  compiledTests: CaseTestJson[];
  error: string | null;
} {
  const validation = validateTestGenerator(input.testGeneratorCode, {
    fnSignature: input.fnSignature,
    suiteTimeLimits: input.suiteTimeLimits,
    seed: input.seed || 'codearena-compile-seed',
  });

  if (!validation.ok) {
    const firstErr = validation.diagnostics.find((d) => d.severity === 'error');
    return {
      ok: false,
      validation,
      dryRun: null,
      compiledTests: [],
      error: firstErr
        ? `[${firstErr.code}] Line ${firstErr.line}: ${firstErr.message}`
        : 'Test generator validation failed.',
    };
  }

  const dryRun = dryRunWithReferenceSolution(validation.generatedTests, input.solutionCode, {
    fnSignature: input.fnSignature,
  });

  if (!dryRun.allPassed) {
    return {
      ok: false,
      validation,
      dryRun,
      compiledTests: dryRun.resolvedTests,
      error: dryRun.error || 'Reference solution failed generated tests.',
    };
  }

  return {
    ok: true,
    validation,
    dryRun,
    compiledTests: dryRun.resolvedTests,
    error: null,
  };
}
