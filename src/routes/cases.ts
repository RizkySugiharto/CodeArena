import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { getDb, schema } from '../db/index.js';
import type { SupportedLanguage } from '../db/schema.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';

export const casesRoutes = new Hono<{ Variables: AppVariables }>();

const languageEnum = z.enum(['javascript', 'python', 'typescript', 'cpp']);

function formatRelativeTime(d: Date | string | null | undefined): string | undefined {
  if (!d) return undefined;
  const date = typeof d === 'string' ? new Date(d) : d;
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays} days ago`;
}

function toCaseDto(
  item: typeof schema.cases.$inferSelect,
  userDraftsForCase: Array<typeof schema.caseDrafts.$inferSelect> = []
) {
  const availableLanguages: SupportedLanguage[] =
    Array.isArray(item.availableLanguages) && item.availableLanguages.length > 0
      ? item.availableLanguages
      : ['javascript'];

  const defaultLang = availableLanguages[0];
  const starterCodeByLang: Record<string, string> = {
    [defaultLang]: item.starterCode,
    ...(item.starterCodeByLang || {}),
  };
  const solutionCodeByLang: Record<string, string> = {
    [defaultLang]: item.solutionCode,
    ...(item.solutionCodeByLang || {}),
  };
  const fnSignatureByLang: Record<string, string> = {
    [defaultLang]: item.fnSignature,
    ...(item.fnSignatureByLang || {}),
  };

  const draftsByLang: Record<string, { status: string; draftCode: string; solvedAt?: string; updatedAt: string }> = {};
  for (const d of userDraftsForCase) {
    draftsByLang[d.language] = {
      status: d.status,
      draftCode: d.draftCode,
      solvedAt: formatRelativeTime(d.solvedAt),
      updatedAt: d.updatedAt.toISOString(),
    };
  }

  // Determine the user's active language: prefer active DRAFT, otherwise most recently updated draft, else defaultLang
  const activeDraftRow =
    userDraftsForCase.find((d) => d.status === 'DRAFT') ||
    [...userDraftsForCase].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];

  const activeLanguage =
    activeDraftRow && availableLanguages.includes(activeDraftRow.language as SupportedLanguage)
      ? (activeDraftRow.language as SupportedLanguage)
      : defaultLang;

  const activeDraft = draftsByLang[activeLanguage];

  return {
    id: item.id,
    slug: item.slug,
    title: item.title,
    creatorId: item.creatorId,
    creator: item.creatorHandle,
    difficulty: item.difficulty,
    xp: item.xp,
    points: item.points,
    tags: item.tags,
    availableLanguages,
    activeLanguage,
    draftsByLang,
    crimeScene: item.crimeScene,
    visibility: item.visibility,
    inviteCode: item.inviteCode,
    solversCount: item.solversCount,
    passRate: item.passRate,
    status: activeDraft?.status ?? 'UNSOLVED',
    solvedAt: activeDraft?.solvedAt,
    description: item.description,
    starterCode: starterCodeByLang[activeLanguage] ?? item.starterCode,
    draftCode: activeDraft?.draftCode ?? starterCodeByLang[activeLanguage] ?? item.starterCode,
    solutionCode: solutionCodeByLang[activeLanguage] ?? item.solutionCode,
    fnSignature: fnSignatureByLang[activeLanguage] ?? item.fnSignature,
    starterCodeByLang,
    solutionCodeByLang,
    fnSignatureByLang,
    inputExample: item.inputExample,
    expectedExample: item.expectedExample,
    tests: item.tests,
  };
}

const testSchema = z.object({
  id: z.string().min(1),
  suite: z.enum(['Basic', 'Complex', 'Random']),
  name: z.string().min(1),
  args: z.array(z.unknown()).optional(),
  expected: z.unknown().optional(),
  paramNames: z.array(z.string()).optional(),
  inputValues: z.array(z.number()).optional(),
  treeSpec: z.unknown().optional(),
  treeDepth: z.number().int().optional(),
  cycleValues: z.array(z.number()).optional(),
  sessionId: z.string().optional(),
  dllValues: z.array(z.number()).optional(),
  inputDisplay: z.string(),
  expectedDisplay: z.string(),
  timeLimitMs: z.number().positive().default(50),
});

const upsertCaseSchema = z.object({
  id: z.string().optional(),
  slug: z.string().min(1).max(120).optional(),
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().min(1).max(4000),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD', 'BOSS']),
  xp: z.number().int().min(10).max(2000).default(100),
  points: z.number().int().min(10).max(4000).default(200),
  tags: z.array(z.string().trim().min(1)).default([]),
  availableLanguages: z.array(languageEnum).min(1).default(['javascript']),
  crimeScene: z.boolean().default(true),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).default('PUBLIC'),
  inviteCode: z.string().min(4).max(24).optional(),
  starterCode: z.string().min(1).max(30000),
  solutionCode: z.string().min(1).max(30000),
  fnSignature: z.string().max(200).default('solve(input)'),
  starterCodeByLang: z.record(z.string(), z.string()).optional(),
  solutionCodeByLang: z.record(z.string(), z.string()).optional(),
  fnSignatureByLang: z.record(z.string(), z.string()).optional(),
  inputExample: z.string().max(1000).default(''),
  expectedExample: z.string().max(1000).default(''),
  tests: z.array(testSchema).min(1),
});

const draftSchema = z.object({
  language: languageEnum.default('javascript'),
  draftCode: z.string().max(30000),
  status: z.enum(['UNSOLVED', 'DRAFT', 'SOLVED']).optional(),
});

const selectLanguageSchema = z.object({
  language: languageEnum,
});

const submitSchema = z.object({
  language: languageEnum.default('javascript'),
  code: z.string().min(1).max(30000),
  passedTests: z.number().int().min(0),
  totalTests: z.number().int().min(1),
  executionSteps: z.number().int().min(0).max(5000),
  runtimeMs: z.number().min(0),
  allPassed: z.boolean(),
  partyCode: z.string().optional(),
});

const inviteSchema = z.object({
  handle: z.string().trim().min(2).max(50),
  role: z.enum(['Solver', 'Reviewer']).default('Solver'),
});

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function computeNextStreak(userId: string) {
  const db = getDb();
  const [stats] = await db
    .select()
    .from(schema.userStats)
    .where(eq(schema.userStats.userId, userId))
    .limit(1);
  if (!stats) return { currentStreak: 1, longestStreak: 1 };

  const now = new Date();
  const last = stats.lastActiveDate ? new Date(stats.lastActiveDate) : null;
  if (!last) return { currentStreak: 1, longestStreak: Math.max(1, stats.longestStreak) };

  const dayMs = 24 * 60 * 60 * 1000;
  const startOfToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const startOfLast = Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), last.getUTCDate());
  const diffDays = Math.floor((startOfToday - startOfLast) / dayMs);

  let currentStreak = stats.currentStreak;
  if (diffDays === 1) currentStreak += 1;
  else if (diffDays > 1) currentStreak = 1;

  return {
    currentStreak,
    longestStreak: Math.max(stats.longestStreak, currentStreak),
  };
}

casesRoutes.get('/', async (c) => {
  const db = getDb();
  const user = c.get('user');
  const rows = await db.select().from(schema.cases).orderBy(desc(schema.cases.createdAt));

  const userDrafts = user
    ? await db.select().from(schema.caseDrafts).where(eq(schema.caseDrafts.userId, user.id))
    : [];

  const draftsByCase = new Map<string, Array<typeof schema.caseDrafts.$inferSelect>>();
  for (const d of userDrafts) {
    const list = draftsByCase.get(d.caseId) || [];
    list.push(d);
    draftsByCase.set(d.caseId, list);
  }

  const filtered = rows
    .filter(
      (r) =>
        r.visibility === 'PUBLIC' ||
        (user && (r.creatorId === user.id || r.creatorHandle === user.handle))
    )
    .map((r) => toCaseDto(r, draftsByCase.get(r.id) || []));

  return c.json({ cases: filtered });
});

casesRoutes.get('/invites/mine', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.caseInvites)
    .where(eq(schema.caseInvites.inviterId, user.id))
    .orderBy(desc(schema.caseInvites.createdAt))
    .limit(50);

  return c.json({
    invites: rows.map((inv) => ({
      id: inv.id,
      caseId: inv.caseId,
      handle: inv.inviteeHandle,
      status: inv.status,
      role: inv.role,
    })),
  });
});

casesRoutes.get('/:idOrSlug', async (c) => {
  const idOrSlug = c.req.param('idOrSlug');
  const db = getDb();
  const user = c.get('user');

  const [found] = await db
    .select()
    .from(schema.cases)
    .where(eq(schema.cases.id, idOrSlug))
    .limit(1);

  const row =
    found ??
    (
      await db
        .select()
        .from(schema.cases)
        .where(eq(schema.cases.slug, idOrSlug))
        .limit(1)
    )[0];

  if (!row) return c.json({ error: 'Case not found' }, 404);

  if (row.visibility === 'PRIVATE') {
    const isOwner = user && (row.creatorId === user.id || row.creatorHandle === user.handle);
    if (!isOwner) {
      if (!user) return c.json({ error: 'Private case requires authentication' }, 401);
      const [invite] = await db
        .select()
        .from(schema.caseInvites)
        .where(
          and(
            eq(schema.caseInvites.caseId, row.id),
            eq(schema.caseInvites.inviteeHandle, user.handle)
          )
        )
        .limit(1);
      if (!invite) return c.json({ error: 'Access denied to private case' }, 403);
    }
  }

  const userDrafts = user
    ? await db
        .select()
        .from(schema.caseDrafts)
        .where(and(eq(schema.caseDrafts.userId, user.id), eq(schema.caseDrafts.caseId, row.id)))
    : [];

  return c.json({ case: toCaseDto(row, userDrafts) });
});

// Select programming language on Case Overview:
// - Blocked if user is currently in-progress (DRAFT) on another language for this case
// - If user previously SOLVED this case and selects a different language, resets selected language to UNSOLVED
casesRoutes.post(
  '/:id/select-language',
  requireAuth,
  zValidator('json', selectLanguageSchema),
  async (c) => {
    const user = c.get('user')!;
    const caseId = c.req.param('id');
    const { language } = c.req.valid('json');
    const db = getDb();

    const [caseRow] = await db
      .select()
      .from(schema.cases)
      .where(eq(schema.cases.id, caseId))
      .limit(1);
    if (!caseRow) return c.json({ error: 'Case not found' }, 404);

    const available =
      Array.isArray(caseRow.availableLanguages) && caseRow.availableLanguages.length > 0
        ? caseRow.availableLanguages
        : ['javascript'];
    if (!available.includes(language)) {
      return c.json({ error: `Language '${language}' is not enabled for this case.` }, 400);
    }

    const existingDrafts = await db
      .select()
      .from(schema.caseDrafts)
      .where(and(eq(schema.caseDrafts.userId, user.id), eq(schema.caseDrafts.caseId, caseId)));

    const activeInProgress = existingDrafts.find((d) => d.status === 'DRAFT');
    if (activeInProgress && activeInProgress.language !== language) {
      return c.json(
        {
          error: `Cannot switch language while you have an in-progress draft in ${activeInProgress.language}. Complete or reset your draft first.`,
        },
        409
      );
    }

    const hadSolvedOtherLang = existingDrafts.some(
      (d) => d.status === 'SOLVED' && d.language !== language
    );
    const starterForLang =
      (caseRow.starterCodeByLang && caseRow.starterCodeByLang[language]) || caseRow.starterCode;

    const existingForLang = existingDrafts.find((d) => d.language === language);
    const nextStatus =
      hadSolvedOtherLang && (!existingForLang || existingForLang.status !== 'SOLVED')
        ? 'UNSOLVED'
        : existingForLang?.status ?? 'UNSOLVED';

    await db
      .insert(schema.caseDrafts)
      .values({
        userId: user.id,
        caseId,
        language,
        draftCode: existingForLang?.draftCode ?? starterForLang,
        status: nextStatus,
        solvedAt: nextStatus === 'SOLVED' ? existingForLang?.solvedAt ?? null : null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [schema.caseDrafts.userId, schema.caseDrafts.caseId, schema.caseDrafts.language],
        set: {
          status: nextStatus,
          ...(nextStatus === 'UNSOLVED' ? { draftCode: starterForLang, solvedAt: null } : {}),
          updatedAt: new Date(),
        },
      });

    const refreshedDrafts = await db
      .select()
      .from(schema.caseDrafts)
      .where(and(eq(schema.caseDrafts.userId, user.id), eq(schema.caseDrafts.caseId, caseId)));

    return c.json({
      ok: true,
      resetToUnsolved: hadSolvedOtherLang && nextStatus === 'UNSOLVED',
      case: toCaseDto(caseRow, refreshedDrafts),
    });
  }
);

casesRoutes.get('/:id/solutions', requireAuth, async (c) => {
  const user = c.get('user')!;
  const caseId = c.req.param('id');
  const db = getDb();

  const [caseRow] = await db
    .select()
    .from(schema.cases)
    .where(eq(schema.cases.id, caseId))
    .limit(1);
  if (!caseRow) return c.json({ error: 'Case not found' }, 404);

  const userDrafts = await db
    .select()
    .from(schema.caseDrafts)
    .where(and(eq(schema.caseDrafts.userId, user.id), eq(schema.caseDrafts.caseId, caseId)));
  const hasSolved = userDrafts.some((d) => d.status === 'SOLVED');

  if (!hasSolved && caseRow.creatorId !== user.id) {
    return c.json({ error: 'Solve this case first to unlock community solutions.' }, 403);
  }

  const acceptedRows = await db
    .select({
      id: schema.submissions.id,
      language: schema.submissions.language,
      code: schema.submissions.code,
      runtimeMs: schema.submissions.runtimeMs,
      executionSteps: schema.submissions.executionSteps,
      createdAt: schema.submissions.createdAt,
      authorHandle: schema.user.handle,
    })
    .from(schema.submissions)
    .leftJoin(schema.user, eq(schema.submissions.userId, schema.user.id))
    .where(and(eq(schema.submissions.caseId, caseId), eq(schema.submissions.status, 'ACCEPTED')))
    .orderBy(desc(schema.submissions.createdAt))
    .limit(20);

  return c.json({
    referenceByLang: caseRow.solutionCodeByLang,
    solutions: acceptedRows.map((r) => ({
      id: r.id,
      author: r.authorHandle || '@solver',
      language: r.language,
      runtime: `${Number(r.runtimeMs).toFixed(2)}ms`,
      steps: r.executionSteps,
      code: r.code,
      createdAt: r.createdAt,
    })),
  });
});

casesRoutes.post('/', requireAuth, zValidator('json', upsertCaseSchema), async (c) => {
  const user = c.get('user')!;
  const body = c.req.valid('json');
  const db = getDb();

  const id = body.id && body.id.startsWith('case_') ? body.id : `case_${nanoid(10)}`;
  const slug = body.slug?.trim() || `${slugify(body.title)}-${nanoid(4).toLowerCase()}`;
  const inviteCode = body.inviteCode?.trim() || `CA-${nanoid(4).toUpperCase()}`;
  const defaultLang = body.availableLanguages[0] || 'javascript';

  const starterCodeByLang = {
    [defaultLang]: body.starterCode,
    ...(body.starterCodeByLang || {}),
  };
  const solutionCodeByLang = {
    [defaultLang]: body.solutionCode,
    ...(body.solutionCodeByLang || {}),
  };
  const fnSignatureByLang = {
    [defaultLang]: body.fnSignature,
    ...(body.fnSignatureByLang || {}),
  };

  const [created] = await db
    .insert(schema.cases)
    .values({
      id,
      slug,
      creatorId: user.id,
      creatorHandle: user.handle,
      title: body.title,
      description: body.description,
      difficulty: body.difficulty,
      xp: body.xp,
      points: body.points,
      tags: body.tags,
      availableLanguages: body.availableLanguages,
      crimeScene: body.crimeScene,
      visibility: body.visibility,
      inviteCode,
      starterCode: starterCodeByLang[defaultLang] ?? body.starterCode,
      solutionCode: solutionCodeByLang[defaultLang] ?? body.solutionCode,
      fnSignature: fnSignatureByLang[defaultLang] ?? body.fnSignature,
      starterCodeByLang,
      solutionCodeByLang,
      fnSignatureByLang,
      inputExample: body.inputExample,
      expectedExample: body.expectedExample,
      tests: body.tests,
    })
    .returning();

  await db
    .update(schema.userStats)
    .set({
      casesCreated: sql`${schema.userStats.casesCreated} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(schema.userStats.userId, user.id));

  return c.json({ case: toCaseDto(created, []) }, 201);
});

casesRoutes.patch('/:id', requireAuth, zValidator('json', upsertCaseSchema.partial()), async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const body = c.req.valid('json');
  const db = getDb();

  const [existing] = await db
    .select()
    .from(schema.cases)
    .where(eq(schema.cases.id, id))
    .limit(1);

  if (!existing) return c.json({ error: 'Case not found' }, 404);
  if (!existing.creatorId || existing.creatorId !== user.id) {
    return c.json({ error: 'Only the case creator can edit this case' }, 403);
  }

  const nextLangs = body.availableLanguages ?? existing.availableLanguages;
  const defaultLang = nextLangs[0] || 'javascript';
  const nextStarterByLang = body.starterCodeByLang ?? existing.starterCodeByLang;
  const nextSolutionByLang = body.solutionCodeByLang ?? existing.solutionCodeByLang;
  const nextSigByLang = body.fnSignatureByLang ?? existing.fnSignatureByLang;

  const [updated] = await db
    .update(schema.cases)
    .set({
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.slug !== undefined ? { slug: body.slug } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.difficulty !== undefined ? { difficulty: body.difficulty } : {}),
      ...(body.xp !== undefined ? { xp: body.xp } : {}),
      ...(body.points !== undefined ? { points: body.points } : {}),
      ...(body.tags !== undefined ? { tags: body.tags } : {}),
      ...(body.availableLanguages !== undefined ? { availableLanguages: body.availableLanguages } : {}),
      ...(body.crimeScene !== undefined ? { crimeScene: body.crimeScene } : {}),
      ...(body.visibility !== undefined ? { visibility: body.visibility } : {}),
      ...(body.inviteCode !== undefined ? { inviteCode: body.inviteCode } : {}),
      starterCode: body.starterCode ?? nextStarterByLang[defaultLang] ?? existing.starterCode,
      solutionCode: body.solutionCode ?? nextSolutionByLang[defaultLang] ?? existing.solutionCode,
      fnSignature: body.fnSignature ?? nextSigByLang[defaultLang] ?? existing.fnSignature,
      starterCodeByLang: nextStarterByLang,
      solutionCodeByLang: nextSolutionByLang,
      fnSignatureByLang: nextSigByLang,
      ...(body.inputExample !== undefined ? { inputExample: body.inputExample } : {}),
      ...(body.expectedExample !== undefined ? { expectedExample: body.expectedExample } : {}),
      ...(body.tests !== undefined ? { tests: body.tests } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.cases.id, id))
    .returning();

  return c.json({ case: toCaseDto(updated, []) });
});

casesRoutes.delete('/:id', requireAuth, async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const db = getDb();

  const [existing] = await db
    .select()
    .from(schema.cases)
    .where(eq(schema.cases.id, id))
    .limit(1);

  if (!existing) return c.json({ error: 'Case not found' }, 404);
  if (!existing.creatorId || existing.creatorId !== user.id) {
    return c.json({ error: 'Only the case creator can delete this case' }, 403);
  }

  await db.delete(schema.cases).where(eq(schema.cases.id, id));
  return c.json({ ok: true });
});

casesRoutes.put('/:id/draft', requireAuth, zValidator('json', draftSchema), async (c) => {
  const user = c.get('user')!;
  const caseId = c.req.param('id');
  const body = c.req.valid('json');
  const db = getDb();

  await db
    .insert(schema.caseDrafts)
    .values({
      userId: user.id,
      caseId,
      language: body.language,
      draftCode: body.draftCode,
      status: body.status ?? 'DRAFT',
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [schema.caseDrafts.userId, schema.caseDrafts.caseId, schema.caseDrafts.language],
      set: {
        draftCode: body.draftCode,
        ...(body.status ? { status: body.status } : {}),
        updatedAt: new Date(),
      },
    });

  return c.json({ ok: true });
});

casesRoutes.post('/:id/submit', requireAuth, zValidator('json', submitSchema), async (c) => {
  const user = c.get('user')!;
  const caseId = c.req.param('id');
  const body = c.req.valid('json');
  const db = getDb();

  const [caseRow] = await db
    .select()
    .from(schema.cases)
    .where(eq(schema.cases.id, caseId))
    .limit(1);
  if (!caseRow) return c.json({ error: 'Case not found' }, 404);

  const [existingDraft] = await db
    .select()
    .from(schema.caseDrafts)
    .where(
      and(
        eq(schema.caseDrafts.userId, user.id),
        eq(schema.caseDrafts.caseId, caseId),
        eq(schema.caseDrafts.language, body.language)
      )
    )
    .limit(1);

  const alreadySolved = existingDraft?.status === 'SOLVED';
  const xpAwarded = body.allPassed && !alreadySolved ? caseRow.xp : 0;

  await db.insert(schema.submissions).values({
    id: `sub_${nanoid(12)}`,
    userId: user.id,
    caseId,
    partyCode: body.partyCode ?? null,
    language: body.language,
    code: body.code,
    status: body.allPassed ? 'ACCEPTED' : 'WRONG_ANSWER',
    passedTests: body.passedTests,
    totalTests: body.totalTests,
    executionSteps: body.executionSteps,
    runtimeMs: body.runtimeMs,
    xpAwarded,
  });

  // Update real passRate from submissions table
  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      accepted: sql<number>`count(*) filter (where ${schema.submissions.status} = 'ACCEPTED')::int`,
    })
    .from(schema.submissions)
    .where(eq(schema.submissions.caseId, caseId));

  if (counts && counts.total > 0) {
    const computedPassRate = Math.max(1, Math.min(100, Math.round((counts.accepted / counts.total) * 100)));
    await db
      .update(schema.cases)
      .set({ passRate: computedPassRate })
      .where(eq(schema.cases.id, caseId));
  }

  if (body.allPassed) {
    await db
      .insert(schema.caseDrafts)
      .values({
        userId: user.id,
        caseId,
        language: body.language,
        draftCode: body.code,
        status: 'SOLVED',
        solvedAt: new Date(),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [schema.caseDrafts.userId, schema.caseDrafts.caseId, schema.caseDrafts.language],
        set: {
          draftCode: body.code,
          status: 'SOLVED',
          solvedAt: existingDraft?.solvedAt ?? new Date(),
          updatedAt: new Date(),
        },
      });

    if (!alreadySolved) {
      const streak = await computeNextStreak(user.id);
      await db
        .update(schema.cases)
        .set({ solversCount: sql`${schema.cases.solversCount} + 1` })
        .where(eq(schema.cases.id, caseId));

      await db
        .update(schema.userStats)
        .set({
          xp: sql`${schema.userStats.xp} + ${xpAwarded}`,
          casesSolved: sql`${schema.userStats.casesSolved} + 1`,
          currentStreak: streak.currentStreak,
          longestStreak: streak.longestStreak,
          lastActiveDate: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(schema.userStats.userId, user.id));
    }
  }

  // If submitted during a live Party match, record real member performance in party_members
  if (body.partyCode) {
    const codeUpper = body.partyCode.toUpperCase();
    const [party] = await db
      .select()
      .from(schema.parties)
      .where(eq(schema.parties.code, codeUpper))
      .limit(1);

    const elapsedSec = party?.startedAt
      ? Math.max(1, Math.floor((Date.now() - new Date(party.startedAt).getTime()) / 1000))
      : 1;
    const memberScore = body.allPassed
      ? Math.max(600, Math.round(1000 - elapsedSec * 0.4 - body.executionSteps * 2))
      : Math.round((body.passedTests / Math.max(1, body.totalTests)) * 400);

    await db
      .update(schema.partyMembers)
      .set({
        status: body.allPassed ? 'SOLVED' : 'IN_PROGRESS',
        score: memberScore,
        passedTests: body.passedTests,
        totalTests: body.totalTests,
        solveTimeSec: elapsedSec,
        runtimeMs: body.runtimeMs,
        steps: body.executionSteps,
      })
      .where(
        and(
          eq(schema.partyMembers.partyCode, codeUpper),
          eq(schema.partyMembers.userId, user.id)
        )
      );
  }

  return c.json({
    ok: true,
    accepted: body.allPassed,
    xpAwarded,
    alreadySolved,
    language: body.language,
  });
});

casesRoutes.post('/:id/invite', requireAuth, zValidator('json', inviteSchema), async (c) => {
  const user = c.get('user')!;
  const caseId = c.req.param('id');
  const body = c.req.valid('json');
  const db = getDb();

  const handle = body.handle.startsWith('@') ? body.handle : `@${body.handle}`;
  const [invite] = await db
    .insert(schema.caseInvites)
    .values({
      id: `inv_${nanoid(10)}`,
      caseId,
      inviterId: user.id,
      inviteeHandle: handle,
      role: body.role,
      status: 'PENDING',
    })
    .returning();

  // Notify invitee if their account exists
  const [invitee] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.handle, handle))
    .limit(1);
  if (invitee) {
    const [caseRow] = await db
      .select()
      .from(schema.cases)
      .where(eq(schema.cases.id, caseId))
      .limit(1);
    await db.insert(schema.notifications).values({
      id: `notif_${nanoid(10)}`,
      userId: invitee.id,
      type: 'PRIVATE CASE INVITE',
      color: 'text-cyan-stack',
      border: 'border-indigo-signal',
      text: `${user.handle} invited you to train solo on "${caseRow?.title || 'Private Case'}".`,
      actionLabel: 'View Case',
      targetPage: 'case-overview',
      targetCaseId: caseId,
      unread: true,
    });
  }

  return c.json({ invite }, 201);
});

casesRoutes.delete('/:id/invite/:inviteId', requireAuth, async (c) => {
  const user = c.get('user')!;
  const inviteId = c.req.param('inviteId');
  const db = getDb();

  await db
    .delete(schema.caseInvites)
    .where(and(eq(schema.caseInvites.id, inviteId), eq(schema.caseInvites.inviterId, user.id)));

  return c.json({ ok: true });
});

casesRoutes.post('/join/:code', requireAuth, async (c) => {
  const user = c.get('user')!;
  const code = c.req.param('code').trim().toUpperCase();
  const db = getDb();

  const [found] = await db
    .select()
    .from(schema.cases)
    .where(eq(schema.cases.inviteCode, code))
    .limit(1);

  if (!found) return c.json({ error: 'Invalid invite code' }, 404);

  await db
    .insert(schema.caseInvites)
    .values({
      id: `inv_${nanoid(10)}`,
      caseId: found.id,
      inviterId: found.creatorId,
      inviteeHandle: user.handle,
      role: 'Solver',
      status: 'ACCEPTED',
    })
    .onConflictDoNothing();

  return c.json({ caseId: found.id, title: found.title });
});
