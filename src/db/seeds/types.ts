import type { CaseTestJson, SuiteTimeLimitsJson, SupportedLanguage } from '../schema.js';
import type { schema } from '../index.js';
import { buildSeedTestGeneratorCode, suiteLimitsForDifficulty } from './test-generators.js';
import { dryRunWithReferenceSolution, executeTestGenerator } from '../../lib/testkit.js';
import { LUA_CASE_CATALOG } from './lua-catalog.js';

export const ALL_LANGS: SupportedLanguage[] = ['javascript', 'python', 'typescript', 'cpp', 'lua'];

export interface CaseSeedInput {
  id: string;
  slug: string;
  title: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'BOSS';
  xp: number;
  tags: string[];
  description: string;
  jsStarter: string;
  jsSolution: string;
  pyStarter: string;
  pySolution: string;
  tsStarter: string;
  tsSolution: string;
  cppStarter: string;
  cppSolution: string;
  jsSig: string;
  pySig: string;
  tsSig: string;
  cppSig: string;
  luaStarter?: string;
  luaSolution?: string;
  luaSig?: string;
  inputExample: string;
  expectedExample: string;
  tests: CaseTestJson[];
  testGeneratorCode?: string;
  suiteTimeLimits?: SuiteTimeLimitsJson;
}

export interface LessonModuleSeedInput {
  id: string;
  codeLabel: string;
  shortLabel: string;
  title: string;
  duration: string;
  xp: number;
  p1: string;
  p2: string;
  jsCode: string;
  pyCode: string;
  tsCode: string;
  cppCode: string;
  jsSig: string;
  pySig: string;
  tsSig: string;
  cppSig: string;
  luaCode: string;
  luaSig: string;
  inputNodes: number[];
}

export interface LessonSeedInput {
  id: string;
  title: string;
  subtitle: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'BOSS';
  xpReward: number;
  estimatedMinutes: number;
  tags: string[];
  overview: string;
  objectives: string[];
  modules: [LessonModuleSeedInput, LessonModuleSeedInput];
}

export function mkTest(
  id: string,
  suite: 'Basic' | 'Complex' | 'Random',
  name: string,
  paramNames: string[],
  args: unknown[],
  expected: unknown
): CaseTestJson {
  const inputDisplay = paramNames.map((p, i) => `${p} = ${JSON.stringify(args[i])}`).join(', ');
  return {
    id,
    suite,
    name,
    args,
    expected,
    paramNames,
    inputDisplay,
    expectedDisplay: JSON.stringify(expected),
    timeLimitMs: suite === 'Complex' ? 50 : 25,
  };
}

export function toCaseInserts(
  items: CaseSeedInput[],
  startIndex = 0
): Array<typeof schema.cases.$inferInsert> {
  return items.map((c, idx) => {
    const n = startIndex + idx;
    const basePass =
      c.difficulty === 'EASY' ? 88 : c.difficulty === 'MEDIUM' ? 74 : c.difficulty === 'HARD' ? 58 : 42;
    const suiteTimeLimits = c.suiteTimeLimits || suiteLimitsForDifficulty(c.difficulty);
    const testGeneratorCode = c.testGeneratorCode || buildSeedTestGeneratorCode(c);
    const execOut = executeTestGenerator(testGeneratorCode, {
      fnSignature: c.tsSig || c.jsSig,
      suiteTimeLimits,
      seed: `seed-${c.id}`,
    });
    const dryRun = dryRunWithReferenceSolution(execOut.tests, c.jsSolution, {
      fnSignature: c.tsSig || c.jsSig,
    });
    const compiledTests = dryRun.resolvedTests.length > 0 ? dryRun.resolvedTests : c.tests;
    const firstBasic = compiledTests.find((t) => t.suite === 'Basic') || compiledTests[0];

    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      creatorHandle: '@codearena',
      difficulty: c.difficulty,
      xp: c.xp,
      points: c.xp,
      tags: c.tags,
      crimeScene: false,
      visibility: 'PUBLIC',
      inviteCode: `CA-${String(n + 1).padStart(3, '0')}`,
      solversCount: 40 + ((n * 17) % 320),
      passRate: Math.max(25, basePass - (idx % 12)),
      description: c.description,
      availableLanguages: ALL_LANGS,
      starterCode: c.jsStarter,
      solutionCode: c.jsSolution,
      fnSignature: c.jsSig,
      starterCodeByLang: {
        javascript: c.jsStarter,
        python: c.pyStarter,
        typescript: c.tsStarter,
        cpp: c.cppStarter,
        lua: c.luaStarter ?? LUA_CASE_CATALOG[c.id]?.starter ?? c.pyStarter,
      },
      solutionCodeByLang: {
        javascript: c.jsSolution,
        python: c.pySolution,
        typescript: c.tsSolution,
        cpp: c.cppSolution,
        lua: c.luaSolution ?? LUA_CASE_CATALOG[c.id]?.solution ?? c.pySolution,
      },
      fnSignatureByLang: {
        javascript: c.jsSig,
        python: c.pySig,
        typescript: c.tsSig,
        cpp: c.cppSig,
        lua: c.luaSig ?? LUA_CASE_CATALOG[c.id]?.sig ?? c.pySig,
      },
      inputExample: firstBasic?.inputDisplay || c.inputExample,
      expectedExample: firstBasic?.expectedDisplay || c.expectedExample,
      tests: compiledTests,
      testGeneratorCode,
      suiteTimeLimits,
    };
  });
}

export function toLessonInserts(items: LessonSeedInput[]): {
  lessons: Array<typeof schema.lessons.$inferInsert>;
  modules: Array<typeof schema.lessonModules.$inferInsert>;
} {
  const lessons: Array<typeof schema.lessons.$inferInsert> = [];
  const modules: Array<typeof schema.lessonModules.$inferInsert> = [];

  for (const l of items) {
    lessons.push({
      id: l.id,
      title: l.title,
      subtitle: l.subtitle,
      author: '@codearena',
      difficulty: l.difficulty,
      xpReward: l.xpReward,
      estimatedMinutes: l.estimatedMinutes,
      tags: l.tags,
      availableLanguages: ALL_LANGS,
      overview: l.overview,
      objectives: l.objectives,
    });

    l.modules.forEach((m, idx) => {
      modules.push({
        id: m.id,
        lessonId: l.id,
        orderIndex: idx + 1,
        codeLabel: m.codeLabel,
        shortLabel: m.shortLabel,
        title: m.title,
        duration: m.duration,
        xp: m.xp,
        p1: m.p1,
        p2: m.p2,
        markdown: `# ${m.title}\n\n${m.p1}\n\n${m.p2}`,
        availableLanguages: ALL_LANGS,
        starterCode: m.jsCode,
        solutionCode: m.jsCode,
        fnSignature: m.jsSig,
        starterCodeByLang: {
          javascript: m.jsCode,
          python: m.pyCode,
          typescript: m.tsCode,
          cpp: m.cppCode,
          lua: m.luaCode,
        },
        solutionCodeByLang: {
          javascript: m.jsCode,
          python: m.pyCode,
          typescript: m.tsCode,
          cpp: m.cppCode,
          lua: m.luaCode,
        },
        fnSignatureByLang: {
          javascript: m.jsSig,
          python: m.pySig,
          typescript: m.tsSig,
          cpp: m.cppSig,
          lua: m.luaSig,
        },
        inputNodes: m.inputNodes,
        inputJson: JSON.stringify(m.inputNodes),
      });
    });
  }

  return { lessons, modules };
}
