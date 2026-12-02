import 'dotenv/config';
import { sql } from 'drizzle-orm';
import { getDb, closeDb, schema } from './index.js';
import { toCaseInserts, toLessonInserts } from './seeds/types.js';
import { BEGINNER_CASES } from './seeds/cases-beginner.js';
import { INTERMEDIATE_CASES } from './seeds/cases-intermediate.js';
import { ADVANCED_CASES } from './seeds/cases-advanced.js';
import { MASTER_CASES } from './seeds/cases-master.js';
import { EXTRA_CASES } from './seeds/cases-extra.js';
import { ALL_LESSONS } from './seeds/lessons-all.js';

// ============================================================================
// CodeArena Full-Spectrum Seed Script (Zero / Non-Coder -> Master / Machine Engineering)
// - 100+ unique multi-language Cases (JS, Python, TypeScript, C++)
// - 52 unique multi-language Lessons (104 Modules)
// - Starter Shared Traces & Open Party Waiting Rooms
// - Leaves user / account / session / verification tables 100% UNTOUCHED
// ============================================================================

export const ALL_SEED_CASES = [
  ...BEGINNER_CASES,
  ...INTERMEDIATE_CASES,
  ...ADVANCED_CASES,
  ...MASTER_CASES,
  ...EXTRA_CASES,
];

export const ALL_SEED_LESSONS = ALL_LESSONS;

function buildSeedTraces(
  seededCases: Array<typeof schema.cases.$inferInsert>
): Array<typeof schema.sharedTraces.$inferInsert> {
  return seededCases.slice(0, 8).map((c, idx) => ({
    id: idx === 0 ? 'tr_9f2a' : `tr_seed_${idx + 1}`,
    authorHandle: '@codearena',
    language: 'javascript',
    fileName: `${c.slug}.js`,
    caseId: c.id,
    step: 1,
    maxSteps: 4,
    code: c.starterCode,
    isLeaked: false,
  }));
}

function buildSeedParties(
  seededCases: Array<typeof schema.cases.$inferInsert>
): Array<typeof schema.parties.$inferInsert> {
  const presets = [
    { code: 'CA-7K2M', mode: '1v1', timerMinutes: 10 },
    { code: 'CA-BEG1', mode: '1v1', timerMinutes: 10 },
    { code: 'CA-INT2', mode: '2v2', timerMinutes: 15 },
    { code: 'CA-ADV3', mode: '2v2', timerMinutes: 20 },
    { code: 'CA-MST4', mode: '3v3', timerMinutes: 25 },
    { code: 'CA-PRO5', mode: '1v1', timerMinutes: 15 },
  ];

  return presets.map((p, idx) => ({
    code: p.code,
    mode: p.mode,
    timerMinutes: p.timerMinutes,
    caseId: seededCases[idx % seededCases.length].id,
    language: idx % 2 === 0 ? 'javascript' : 'python',
    status: 'WAITING',
  }));
}

async function batchInsert<T>(
  label: string,
  rows: T[],
  fn: (chunk: T[]) => Promise<unknown>,
  chunkSize = 25
) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    await fn(rows.slice(i, i + chunkSize));
  }
  console.log(`[CodeArena Seed] ${label}: ${rows.length} rows ready.`);
}

async function seed() {
  const db = getDb();
  console.log('[CodeArena Seed] Starting full-spectrum seed (Beginner -> Master/Machine Engineering)...');

  const casesData = toCaseInserts(ALL_SEED_CASES);
  await batchInsert('cases', casesData, (chunk) =>
    db
      .insert(schema.cases)
      .values(chunk)
      .onConflictDoUpdate({
        target: schema.cases.id,
        set: {
          testGeneratorCode: sql`excluded.test_generator_code`,
          suiteTimeLimits: sql`excluded.suite_time_limits`,
          tests: sql`excluded.tests`,
          inputExample: sql`excluded.input_example`,
          expectedExample: sql`excluded.expected_example`,
          updatedAt: new Date(),
        },
      })
  );

  const { lessons: lessonsData, modules: modulesData } = toLessonInserts(ALL_SEED_LESSONS);
  await batchInsert('lessons', lessonsData, (chunk) =>
    db.insert(schema.lessons).values(chunk).onConflictDoNothing({ target: schema.lessons.id })
  );
  await batchInsert('lesson_modules', modulesData, (chunk) =>
    db
      .insert(schema.lessonModules)
      .values(chunk)
      .onConflictDoNothing({ target: schema.lessonModules.id })
  );

  const tracesData = buildSeedTraces(casesData);
  await batchInsert('shared_traces', tracesData, (chunk) =>
    db
      .insert(schema.sharedTraces)
      .values(chunk)
      .onConflictDoNothing({ target: schema.sharedTraces.id })
  );

  const partiesData = buildSeedParties(casesData);
  await batchInsert('parties', partiesData, (chunk) =>
    db.insert(schema.parties).values(chunk).onConflictDoNothing({ target: schema.parties.code })
  );

  console.log(
    `[CodeArena Seed] Completed successfully (${casesData.length} cases, ${lessonsData.length} lessons / ${modulesData.length} modules).`
  );
  await closeDb();
}

const isDirectRun =
  process.argv[1] && (process.argv[1].endsWith('seed.ts') || process.argv[1].endsWith('seed.js'));

if (isDirectRun) {
  seed().catch((err) => {
    console.error('[CodeArena Seed] Failed:', err);
    process.exit(1);
  });
}
