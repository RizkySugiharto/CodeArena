import { Hono } from 'hono';
import { and, asc, desc, eq, or, sql } from 'drizzle-orm';
import { getDb, schema } from '../db/index.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';
import { formatRelativeTime, jsonWithEtag, parsePagination } from '../lib/http.js';
import {
  checkPrivateCaseAccess,
  computeUserHeatmap,
  loadSessionBundle,
  normalizeCasesTab,
  queryCasesTabCounts,
  queryLeanCases,
  queryLeanLessons,
  queryUserCaseStatsSummary,
  queryUserPartyHistory,
  queryUserSolvedCases,
} from '../lib/queries.js';
import { toCaseDto } from './cases.js';
import { formatLessonDto } from './lessons.js';
import { canAccessPartyLobby, loadPartySnapshot } from './parties.js';

// ============================================================================
// Page-Scoped BFF Endpoints (/api/v1/pages/*)
// Each page hydrates session + unreadNotifications + SQL-filtered page data
// in ONE HTTP round-trip instead of 3-5 unfiltered requests.
// ============================================================================
export const pagesRoutes = new Hono<{ Variables: AppVariables }>();

// 1. Landing Page
pagesRoutes.get('/landing', async (c) => {
  const user = c.get('user');
  const db = getDb();
  const [session, casesPage, lessonsPage, casesCount, lessonsCount] = await Promise.all([
    loadSessionBundle(user),
    queryLeanCases({ user, limit: 6, offset: 0, sort: 'solvers' }),
    queryLeanLessons({ user, limit: 4, offset: 0 }),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.cases)
      .where(eq(schema.cases.visibility, 'PUBLIC')),
    db.select({ count: sql<number>`count(*)::int` }).from(schema.lessons),
  ]);

  const payload = {
    session,
    cases: casesPage.items,
    lessons: lessonsPage.items,
    counts: {
      cases: casesCount[0]?.count ?? casesPage.total,
      lessons: lessonsCount[0]?.count ?? lessonsPage.total,
    },
  };

  if (!user) {
    return jsonWithEtag(c, payload, {
      cacheControl: 'public, max-age=30, stale-while-revalidate=60',
    });
  }
  return c.json(payload);
});

// 2. Cases Catalog Page (initial 20 lean items + SQL tab/language filters + tabCounts)
pagesRoutes.get('/cases', async (c) => {
  const user = c.get('user');
  const { limit, offset } = parsePagination(c, 20, 100);
  const tab = normalizeCasesTab(c.req.query('tab'));
  const [session, page, tabCounts] = await Promise.all([
    loadSessionBundle(user),
    queryLeanCases({
      user,
      tab,
      limit,
      offset,
      search: c.req.query('q') ?? c.req.query('search'),
      difficulty: c.req.query('difficulty'),
      status: c.req.query('status'),
      language: c.req.query('language'),
      sort: c.req.query('sort'),
    }),
    queryCasesTabCounts(user),
  ]);

  const payload = { session, cases: page.items, tab, tabCounts, ...page };
  if (!user) {
    return jsonWithEtag(c, payload, {
      cacheControl: 'public, max-age=30, stale-while-revalidate=60',
    });
  }
  return c.json(payload);
});

// 3. Lessons Catalog Page (initial 20 lean items + SQL filters)
pagesRoutes.get('/lessons', async (c) => {
  const user = c.get('user');
  const { limit, offset } = parsePagination(c, 20, 100);
  const [session, page] = await Promise.all([
    loadSessionBundle(user),
    queryLeanLessons({
      user,
      limit,
      offset,
      search: c.req.query('search'),
      difficulty: c.req.query('difficulty'),
    }),
  ]);

  const payload = { session, lessons: page.items, ...page };
  if (!user) {
    return jsonWithEtag(c, payload, {
      cacheControl: 'public, max-age=30, stale-while-revalidate=60',
    });
  }
  return c.json(payload);
});

// 4. Profile / Stats Page (1 single request: session + heatmap + top 5 solved + top 5 party battles + case breakdown)
pagesRoutes.get('/stats', requireAuth, async (c) => {
  const user = c.get('user')!;
  const [session, heatmap, solvedCases, partyHistory, caseStats] = await Promise.all([
    loadSessionBundle(user),
    computeUserHeatmap(user.id),
    queryUserSolvedCases({ userId: user.id, limit: 5, offset: 0 }),
    queryUserPartyHistory({ userId: user.id, limit: 5, offset: 0 }),
    queryUserCaseStatsSummary(user),
  ]);

  return c.json({
    session,
    heatmap,
    solvedCases,
    partyHistory,
    caseStats,
  });
});

// 5. Creator Studio Overview (SQL-filtered WHERE creator_id = user.id, capped to 10 cases & 10 lessons)
pagesRoutes.get('/studio', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();

  const [session, myCases, myLessons, inviteRows] = await Promise.all([
    loadSessionBundle(user),
    queryLeanCases({ user, mine: true, limit: 10, offset: 0 }),
    queryLeanLessons({ user, mine: true, limit: 10, offset: 0 }),
    db
      .select()
      .from(schema.caseInvites)
      .where(eq(schema.caseInvites.inviterId, user.id))
      .orderBy(desc(schema.caseInvites.createdAt))
      .limit(50),
  ]);

  return c.json({
    session,
    cases: myCases,
    lessons: myLessons,
    invites: inviteRows.map((inv) => ({
      id: inv.id,
      caseId: inv.caseId,
      userId: inv.inviteeUserId,
      handle: inv.inviteeHandle || inv.inviteeEmail || '(pending email)',
      email: inv.inviteeEmail,
      source: inv.source,
      status: inv.status,
      role: inv.role,
      respondedAt: inv.respondedAt ? inv.respondedAt.toISOString() : null,
      createdAt: inv.createdAt.toISOString(),
    })),
  });
});

// 6. Party Hub Page (NO cases loaded until Case Selector popup opens! Returns active/open party + first 10 history)
pagesRoutes.get('/party-hub', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();

  const [session, partyHistory, memberships] = await Promise.all([
    loadSessionBundle(user),
    queryUserPartyHistory({ userId: user.id, limit: 10, offset: 0 }),
    db
      .select({
        partyCode: schema.partyMembers.partyCode,
        status: schema.parties.status,
      })
      .from(schema.partyMembers)
      .innerJoin(schema.parties, eq(schema.partyMembers.partyCode, schema.parties.code))
      .where(eq(schema.partyMembers.userId, user.id))
      .orderBy(desc(schema.partyMembers.joinedAt))
      .limit(5),
  ]);

  const activeMem = memberships.find((m) => m.status === 'WAITING' || m.status === 'IN_PROGRESS');
  let targetCode = activeMem?.partyCode;
  if (!targetCode) {
    const [latest] = await db
      .select({ code: schema.parties.code })
      .from(schema.parties)
      .where(eq(schema.parties.status, 'WAITING'))
      .orderBy(desc(schema.parties.updatedAt))
      .limit(1);
    targetCode = latest?.code;
  }

  const party = targetCode
    ? await loadPartySnapshot(targetCode, user.id, user.handle, {
        includeMessages: false,
        includeHistory: false,
      })
    : null;

  let activeCase: Record<string, unknown> | null = null;
  if (party?.caseId) {
    const [cRow] = await db
      .select({
        id: schema.cases.id,
        slug: schema.cases.slug,
        title: schema.cases.title,
        difficulty: schema.cases.difficulty,
        xp: schema.cases.xp,
        tags: schema.cases.tags,
        creator: schema.cases.creatorHandle,
        availableLanguages: schema.cases.availableLanguages,
      })
      .from(schema.cases)
      .where(eq(schema.cases.id, party.caseId))
      .limit(1);
    if (cRow) activeCase = cRow;
  }

  return c.json({
    session,
    party,
    activeCase,
    partyHistory,
  });
});

// 7. Party Lobby Page (1 request: session + party members & messages + single activeCase summary)
pagesRoutes.get('/party-lobby/:code', requireAuth, async (c) => {
  const user = c.get('user')!;
  const code = c.req.param('code').toUpperCase();
  const db = getDb();

  const [session, party] = await Promise.all([
    loadSessionBundle(user),
    loadPartySnapshot(code, user.id, user.handle, {
      includeMessages: true,
      includeHistory: false,
    }),
  ]);

  if (!party) return c.json({ error: `Party room ${code} not found` }, 404);

  const isMember = party.alpha.some((m) => m.isYou) || party.bravo.some((m) => m.isYou);
  const access = canAccessPartyLobby(party.status, isMember);
  if (!access.ok) {
    return c.json({ error: access.reason, locked: true, status: party.status }, 409);
  }

  let activeCase: Record<string, unknown> | null = null;
  if (party.caseId) {
    const [cRow] = await db
      .select({
        id: schema.cases.id,
        slug: schema.cases.slug,
        title: schema.cases.title,
        difficulty: schema.cases.difficulty,
        xp: schema.cases.xp,
        passRate: schema.cases.passRate,
        tags: schema.cases.tags,
        creator: schema.cases.creatorHandle,
        availableLanguages: schema.cases.availableLanguages,
        testCount: sql<number>`coalesce(jsonb_array_length(${schema.cases.tests}), 0)::int`,
      })
      .from(schema.cases)
      .where(eq(schema.cases.id, party.caseId))
      .limit(1);
    if (cRow) activeCase = cRow;
  }

  return c.json({
    session,
    party,
    activeCase,
    lobbyAction: access.action,
  });
});

// 7b. Party Results Page (1 request: session + live party members/scores + activeCase summary)
pagesRoutes.get('/party-results/:code', requireAuth, async (c) => {
  const user = c.get('user')!;
  const code = c.req.param('code').toUpperCase();
  const db = getDb();

  const [session, party] = await Promise.all([
    loadSessionBundle(user),
    loadPartySnapshot(code, user.id, user.handle, {
      includeMessages: false,
      includeHistory: false,
    }),
  ]);

  if (!party) return c.json({ error: `Party room ${code} not found` }, 404);

  let activeCase: Record<string, unknown> | null = null;
  if (party.caseId) {
    const [cRow] = await db
      .select({
        id: schema.cases.id,
        slug: schema.cases.slug,
        title: schema.cases.title,
        difficulty: schema.cases.difficulty,
        xp: schema.cases.xp,
        passRate: schema.cases.passRate,
        tags: schema.cases.tags,
        creator: schema.cases.creatorHandle,
        availableLanguages: schema.cases.availableLanguages,
        testCount: sql<number>`coalesce(jsonb_array_length(${schema.cases.tests}), 0)::int`,
      })
      .from(schema.cases)
      .where(eq(schema.cases.id, party.caseId))
      .limit(1);
    if (cRow) activeCase = cRow;
  }

  return c.json({
    session,
    party,
    activeCase,
  });
});

// 8. Shared Trace Page (1 request: session + trace + single linked case summary, NO 130-case dump)
pagesRoutes.get('/trace/:id', async (c) => {
  const user = c.get('user');
  const traceId = c.req.param('id');
  const db = getDb();

  const [session, traceRows] = await Promise.all([
    loadSessionBundle(user),
    db.select().from(schema.sharedTraces).where(eq(schema.sharedTraces.id, traceId)).limit(1),
  ]);

  const row = traceRows[0];
  if (!row) return c.json({ error: 'Shared trace not found' }, 404);

  const [linkedCase] = await db
    .select({
      id: schema.cases.id,
      slug: schema.cases.slug,
      title: schema.cases.title,
      difficulty: schema.cases.difficulty,
      description: schema.cases.description,
      fnSignature: schema.cases.fnSignature,
      availableLanguages: schema.cases.availableLanguages,
      starterCode: schema.cases.starterCode,
      tests: schema.cases.tests,
    })
    .from(schema.cases)
    .where(eq(schema.cases.id, row.caseId))
    .limit(1);

  return c.json({
    session,
    trace: {
      id: row.id,
      author: row.authorHandle,
      language: row.language,
      when: formatRelativeTime(row.createdAt),
      fileName: row.fileName,
      caseId: row.caseId,
      step: row.step,
      maxSteps: row.maxSteps,
      code: row.code,
      isLeaked: row.isLeaked,
    },
    linkedCase: linkedCase ?? null,
  });
});

// 9. Settings Page (1 single request instead of getMe + getSettings)
pagesRoutes.get('/settings', requireAuth, async (c) => {
  const user = c.get('user')!;
  const session = await loadSessionBundle(user);
  return c.json({ session });
});

// Helper: resolve a case by id, slug, or fallback to top public case
async function resolveCaseRow(idOrSlug?: string | null) {
  const db = getDb();
  if (idOrSlug) {
    const [byId] = await db
      .select()
      .from(schema.cases)
      .where(eq(schema.cases.id, idOrSlug))
      .limit(1);
    if (byId) return byId;
    const [bySlug] = await db
      .select()
      .from(schema.cases)
      .where(eq(schema.cases.slug, idOrSlug))
      .limit(1);
    return bySlug ?? null;
  }
  const [firstPublic] = await db
    .select()
    .from(schema.cases)
    .where(eq(schema.cases.visibility, 'PUBLIC'))
    .orderBy(desc(schema.cases.solversCount))
    .limit(1);
  return firstPublic ?? null;
}

// 10. Case Results Page (1 call: session + case + latestSubmission + server-gated solutions & referenceByLang)
pagesRoutes.get('/case-results', async (c) => {
  const user = c.get('user');
  const db = getDb();
  const idOrSlug = c.req.query('case') || c.req.query('id');

  const [session, row] = await Promise.all([loadSessionBundle(user), resolveCaseRow(idOrSlug)]);
  if (!row) return c.json({ session, error: 'Case not found' }, 404);

  const access = await checkPrivateCaseAccess(row, user);
  if (!access.allowed) {
    if (access.reason === 'UNAUTHENTICATED') {
      return c.json(
        { session, error: 'Sign in required to access this private case.', code: 'PRIVATE_AUTH_REQUIRED' },
        401
      );
    }
    return c.json(
      {
        session,
        error:
          access.reason === 'PENDING_INVITE'
            ? 'You have a pending invite for this private case. Accept it to unlock access.'
            : 'Access restricted to invited solvers.',
        code: access.reason === 'PENDING_INVITE' ? 'PENDING_INVITE' : 'PRIVATE_FORBIDDEN',
        pendingInvite: access.pendingInvite ?? null,
      },
      403
    );
  }

  const isCreator = Boolean(user && (row.creatorId === user.id || row.creatorHandle === user.handle));

  const [userDrafts, latestSubRows] = await Promise.all([
    user
      ? db
          .select()
          .from(schema.caseDrafts)
          .where(and(eq(schema.caseDrafts.userId, user.id), eq(schema.caseDrafts.caseId, row.id)))
      : Promise.resolve([]),
    user
      ? db
          .select()
          .from(schema.submissions)
          .where(and(eq(schema.submissions.userId, user.id), eq(schema.submissions.caseId, row.id)))
          .orderBy(desc(schema.submissions.createdAt))
          .limit(1)
      : Promise.resolve([]),
  ]);

  const hasSolved = userDrafts.some((d) => d.status === 'SOLVED');
  const canViewSolutions = Boolean(user && (hasSolved || isCreator));

  let solutions: Array<Record<string, unknown>> = [];
  let referenceByLang: Record<string, string> = {};

  if (canViewSolutions) {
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
      .where(and(eq(schema.submissions.caseId, row.id), eq(schema.submissions.status, 'ACCEPTED')))
      .orderBy(desc(schema.submissions.createdAt))
      .limit(20);

    referenceByLang = (row.solutionCodeByLang || {}) as Record<string, string>;
    solutions = acceptedRows.map((r) => ({
      id: r.id,
      author: r.authorHandle || '@solver',
      language: r.language,
      runtime: `${Number(r.runtimeMs).toFixed(2)}ms`,
      steps: r.executionSteps,
      code: r.code,
      createdAt: r.createdAt,
    }));
  }

  const latestSub = latestSubRows[0] ?? null;
  const caseDto = toCaseDto(row, userDrafts, isCreator);
  if (!canViewSolutions) {
    caseDto.solutionCode = '';
    caseDto.solutionCodeByLang = {};
  }

  return c.json({
    session,
    case: caseDto,
    latestSubmission: latestSub
      ? {
          id: latestSub.id,
          caseId: latestSub.caseId,
          language: latestSub.language,
          status: latestSub.status,
          submittedCode: latestSub.code,
          testsPassed: latestSub.passedTests,
          passedTests: latestSub.passedTests,
          totalTests: latestSub.totalTests,
          totalMs: Number(latestSub.runtimeMs).toFixed(2),
          runtimeMs: latestSub.runtimeMs,
          executionSteps: latestSub.executionSteps,
          xpAwarded: latestSub.xpAwarded,
          createdAt: latestSub.createdAt.toISOString(),
        }
      : null,
    solutions,
    referenceByLang,
    solutionsLocked: !canViewSolutions,
  });
});

// 11. Case Overview Page (1 call: session + case)
pagesRoutes.get('/case-overview', async (c) => {
  const user = c.get('user');
  const db = getDb();
  const idOrSlug = c.req.query('id') || c.req.query('case');

  const [session, row] = await Promise.all([loadSessionBundle(user), resolveCaseRow(idOrSlug)]);
  if (!row) return c.json({ session, error: 'Case not found' }, 404);

  const access = await checkPrivateCaseAccess(row, user);
  if (!access.allowed) {
    if (access.reason === 'UNAUTHENTICATED') {
      return c.json(
        { session, error: 'Sign in required to access this private case.', code: 'PRIVATE_AUTH_REQUIRED' },
        401
      );
    }
    return c.json(
      {
        session,
        error:
          access.reason === 'PENDING_INVITE'
            ? 'You have a pending invite for this private case. Accept it to unlock access.'
            : 'Access restricted to invited solvers.',
        code: access.reason === 'PENDING_INVITE' ? 'PENDING_INVITE' : 'PRIVATE_FORBIDDEN',
        pendingInvite: access.pendingInvite ?? null,
        preview: {
          id: row.id,
          slug: row.slug,
          title: row.title,
          creator: row.creatorHandle,
          difficulty: row.difficulty,
          xp: row.xp,
          availableLanguages: row.availableLanguages,
        },
      },
      403
    );
  }

  const userDrafts = user
    ? await db
        .select()
        .from(schema.caseDrafts)
        .where(and(eq(schema.caseDrafts.userId, user.id), eq(schema.caseDrafts.caseId, row.id)))
    : [];
  const isCreator = Boolean(user && (row.creatorId === user.id || row.creatorHandle === user.handle));

  return c.json({ session, case: toCaseDto(row, userDrafts, isCreator) });
});

// 12. Arena Page (1 call: session + case + latestSubmission + optional party snapshot; solutions lazy-loaded)
pagesRoutes.get('/arena', async (c) => {
  const user = c.get('user');
  const db = getDb();
  const caseId = c.req.query('case') || c.req.query('id');
  const partyCode = c.req.query('code')?.trim().toUpperCase();

  const [session, row, party] = await Promise.all([
    loadSessionBundle(user),
    resolveCaseRow(caseId),
    partyCode && user
      ? loadPartySnapshot(partyCode, user.id, user.handle, {
          includeMessages: false,
          includeHistory: false,
        })
      : Promise.resolve(null),
  ]);

  if (!row) return c.json({ session, error: 'Case not found' }, 404);

  const access = await checkPrivateCaseAccess(row, user);
  if (!access.allowed) {
    if (access.reason === 'UNAUTHENTICATED') {
      return c.json(
        { session, error: 'Sign in required to access this private case.', code: 'PRIVATE_AUTH_REQUIRED' },
        401
      );
    }
    return c.json(
      {
        session,
        error:
          access.reason === 'PENDING_INVITE'
            ? 'You have a pending invite for this private case. Accept it to unlock access.'
            : 'Access restricted to invited solvers.',
        code: access.reason === 'PENDING_INVITE' ? 'PENDING_INVITE' : 'PRIVATE_FORBIDDEN',
        pendingInvite: access.pendingInvite ?? null,
      },
      403
    );
  }

  const [userDrafts, latestSubRows] = await Promise.all([
    user
      ? db
          .select()
          .from(schema.caseDrafts)
          .where(and(eq(schema.caseDrafts.userId, user.id), eq(schema.caseDrafts.caseId, row.id)))
      : Promise.resolve([]),
    user
      ? db
          .select()
          .from(schema.submissions)
          .where(and(eq(schema.submissions.userId, user.id), eq(schema.submissions.caseId, row.id)))
          .orderBy(desc(schema.submissions.createdAt))
          .limit(1)
      : Promise.resolve([]),
  ]);

  const isCreator = Boolean(user && (row.creatorId === user.id || row.creatorHandle === user.handle));
  const latestSub = latestSubRows[0] ?? null;

  return c.json({
    session,
    case: toCaseDto(row, userDrafts, isCreator),
    latestSubmission: latestSub
      ? {
          id: latestSub.id,
          caseId: latestSub.caseId,
          language: latestSub.language,
          status: latestSub.status,
          submittedCode: latestSub.code,
          testsPassed: latestSub.passedTests,
          passedTests: latestSub.passedTests,
          totalTests: latestSub.totalTests,
          totalMs: Number(latestSub.runtimeMs).toFixed(2),
          runtimeMs: latestSub.runtimeMs,
          executionSteps: latestSub.executionSteps,
          xpAwarded: latestSub.xpAwarded,
          createdAt: latestSub.createdAt.toISOString(),
        }
      : null,
    party,
  });
});

// 13. Lesson Overview & Lesson Player Page (1 call: session + lesson + modules + user progress)
pagesRoutes.get('/lesson', async (c) => {
  const user = c.get('user');
  const db = getDb();
  const lessonId = c.req.query('id') || c.req.query('lesson');

  const [session, lessonRows] = await Promise.all([
    loadSessionBundle(user),
    lessonId
      ? db.select().from(schema.lessons).where(eq(schema.lessons.id, lessonId)).limit(1)
      : db.select().from(schema.lessons).orderBy(desc(schema.lessons.createdAt)).limit(1),
  ]);

  const lesson = lessonRows[0];
  if (!lesson) return c.json({ session, error: 'Lesson not found' }, 404);

  const [mods, userProgress] = await Promise.all([
    db
      .select()
      .from(schema.lessonModules)
      .where(eq(schema.lessonModules.lessonId, lesson.id))
      .orderBy(asc(schema.lessonModules.orderIndex)),
    user
      ? db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.userId, user.id))
      : Promise.resolve([]),
  ]);

  const progressMap = new Map(userProgress.map((p) => [p.moduleId, p]));
  return c.json({ session, lesson: formatLessonDto(lesson, mods, progressMap) });
});

// 14. Studio Case Editor (New & Edit — 1 call)
pagesRoutes.get('/studio-case', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();
  const editId = c.req.query('id');

  const [session, row] = await Promise.all([
    loadSessionBundle(user),
    editId ? resolveCaseRow(editId) : Promise.resolve(null),
  ]);

  if (editId && !row) return c.json({ session, error: 'Case not found' }, 404);
  if (row && row.creatorId !== user.id && row.creatorHandle !== user.handle) {
    return c.json({ session, error: 'Only the case creator can edit this case.' }, 403);
  }

  const userDrafts = row
    ? await db
        .select()
        .from(schema.caseDrafts)
        .where(and(eq(schema.caseDrafts.userId, user.id), eq(schema.caseDrafts.caseId, row.id)))
    : [];

  return c.json({ session, case: row ? toCaseDto(row, userDrafts, true) : null });
});

// 15. Studio Lesson Editor (New & Edit — 1 call)
pagesRoutes.get('/studio-lesson', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();
  const editId = c.req.query('id');

  const [session, lessonRows] = await Promise.all([
    loadSessionBundle(user),
    editId
      ? db.select().from(schema.lessons).where(eq(schema.lessons.id, editId)).limit(1)
      : Promise.resolve([]),
  ]);

  const lesson = lessonRows[0] ?? null;
  if (editId && !lesson) return c.json({ session, error: 'Lesson not found' }, 404);
  if (lesson && lesson.creatorId !== user.id && lesson.author !== user.handle) {
    return c.json({ session, error: 'Only the lesson author can edit this lesson.' }, 403);
  }

  if (!lesson) return c.json({ session, lesson: null });

  const [mods, userProgress] = await Promise.all([
    db
      .select()
      .from(schema.lessonModules)
      .where(eq(schema.lessonModules.lessonId, lesson.id))
      .orderBy(asc(schema.lessonModules.orderIndex)),
    db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.userId, user.id)),
  ]);
  const progressMap = new Map(userProgress.map((p) => [p.moduleId, p]));
  return c.json({ session, lesson: formatLessonDto(lesson, mods, progressMap) });
});

// 16. Invite Gate Page (1 call: session + invite preview)
pagesRoutes.get('/invite', async (c) => {
  const user = c.get('user');
  const db = getDb();
  const code = (c.req.query('code') || '').trim().toUpperCase();

  const session = await loadSessionBundle(user);
  if (!code) {
    return c.json({
      session,
      invite: { valid: false, status: 'IDLE', requiresAuth: !user, preview: null, error: '' },
    });
  }

  const [caseRow] = await db
    .select()
    .from(schema.cases)
    .where(eq(schema.cases.inviteCode, code))
    .limit(1);

  if (!caseRow || caseRow.visibility !== 'PRIVATE') {
    return c.json({
      session,
      invite: {
        valid: false,
        status: 'INVALID',
        requiresAuth: !user,
        error: 'Invite code not found or no longer active.',
        preview: null,
      },
    });
  }

  const isCreator = Boolean(
    user && (caseRow.creatorId === user.id || caseRow.creatorHandle === user.handle)
  );

  let existingInvite: typeof schema.caseInvites.$inferSelect | undefined;
  if (user && !isCreator) {
    const normalizedEmail = user.email.trim().toLowerCase();
    [existingInvite] = await db
      .select()
      .from(schema.caseInvites)
      .where(
        and(
          eq(schema.caseInvites.caseId, caseRow.id),
          or(
            eq(schema.caseInvites.inviteeUserId, user.id),
            eq(schema.caseInvites.inviteeHandle, user.handle),
            sql`lower(${schema.caseInvites.inviteeEmail}) = ${normalizedEmail}`
          )!
        )
      )
      .limit(1);
  }

  const expired = Boolean(
    caseRow.inviteExpiresAt && new Date(caseRow.inviteExpiresAt).getTime() <= Date.now()
  );
  const maxReached = Boolean(
    caseRow.inviteMaxUses !== null &&
      caseRow.inviteMaxUses !== undefined &&
      caseRow.inviteUsesCount >= caseRow.inviteMaxUses
  );

  let status: 'VALID' | 'EXPIRED' | 'MAX_USES_REACHED' | 'REVOKED' | 'ALREADY_JOINED' = 'VALID';
  if (isCreator || existingInvite?.status === 'ACCEPTED') status = 'ALREADY_JOINED';
  else if (existingInvite?.status === 'REVOKED') status = 'REVOKED';
  else if (expired) status = 'EXPIRED';
  else if (maxReached) status = 'MAX_USES_REACHED';

  return c.json({
    session,
    invite: {
      valid: status === 'VALID' || status === 'ALREADY_JOINED',
      status,
      requiresAuth: !user,
      error: '',
      preview: {
        caseId: caseRow.id,
        slug: caseRow.slug,
        title: caseRow.title,
        description: caseRow.description,
        creator: caseRow.creatorHandle,
        difficulty: caseRow.difficulty,
        xp: caseRow.xp,
        solversCount: caseRow.solversCount,
        availableLanguages: caseRow.availableLanguages,
        inviteCode: caseRow.inviteCode,
        expiresAt: caseRow.inviteExpiresAt ? caseRow.inviteExpiresAt.toISOString() : null,
        maxUses: caseRow.inviteMaxUses ?? null,
        usesCount: caseRow.inviteUsesCount,
      },
    },
  });
});
