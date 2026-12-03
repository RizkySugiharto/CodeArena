import { Hono } from 'hono';
import { desc, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '../db/index.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';
import { formatRelativeTime, jsonWithEtag, parsePagination } from '../lib/http.js';
import {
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
