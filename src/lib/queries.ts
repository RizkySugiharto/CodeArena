import { and, asc, desc, eq, gte, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { getDb, schema } from '../db/index.js';
import type { SupportedLanguage } from '../db/schema.js';
import type { AppVariables } from '../middleware/auth.js';
type AuthUser = NonNullable<AppVariables['user']>;
import { formatRelativeTime, paginatedEnvelope, type PaginatedResult } from './http.js';
import { normalizeSuiteLimits } from './testkit.js';

// ============================================================================
// Shared SQL-Projected, Paginated, Filtered Query Layer for CodeArena
// Eliminates SELECT * over-fetching and client-side filtering across all pages.
// ============================================================================

export async function loadSessionBundle(user: AuthUser | null) {
  if (!user) {
    return {
      signedIn: false as const,
      user: null,
      stats: null,
      settings: null,
      activeParty: null,
      unreadNotifications: 0,
    };
  }
  const db = getDb();
  const [statsRows, settingsRows, activePartyRows, unreadRows] = await Promise.all([
    db.select().from(schema.userStats).where(eq(schema.userStats.userId, user.id)).limit(1),
    db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, user.id)).limit(1),
    db
      .select({
        code: schema.parties.code,
        status: schema.parties.status,
        mode: schema.parties.mode,
        caseId: schema.parties.caseId,
        language: schema.parties.language,
        startedAt: schema.parties.startedAt,
        endsAt: schema.parties.endsAt,
      })
      .from(schema.partyMembers)
      .innerJoin(schema.parties, eq(schema.partyMembers.partyCode, schema.parties.code))
      .where(
        and(
          eq(schema.partyMembers.userId, user.id),
          inArray(schema.parties.status, ['WAITING', 'IN_PROGRESS'])
        )
      )
      .orderBy(desc(schema.partyMembers.joinedAt))
      .limit(1),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.notifications)
      .where(and(eq(schema.notifications.userId, user.id), eq(schema.notifications.unread, true))),
  ]);

  const ap = activePartyRows[0];
  return {
    signedIn: true as const,
    user,
    stats: statsRows[0] ?? null,
    settings: settingsRows[0] ?? null,
    activeParty: ap
      ? {
          ...ap,
          startedAt: ap.startedAt ? ap.startedAt.toISOString() : null,
          endsAt: ap.endsAt ? ap.endsAt.toISOString() : null,
        }
      : null,
    unreadNotifications: unreadRows[0]?.count ?? 0,
  };
}

export interface LeanCaseQueryOptions {
  user: AuthUser | null;
  limit: number;
  offset: number;
  search?: string;
  difficulty?: string;
  status?: string; // SOLVED | DRAFT | UNSOLVED | All
  visibility?: string; // PUBLIC | PRIVATE | All
  mine?: boolean;
  sort?: string; // newest | xp | solvers | passRate | title
}

// SQL-projected catalog summary (omits heavy starterCodeByLang, solutionCodeByLang, tests, testGeneratorCode)
export async function queryLeanCases(opts: LeanCaseQueryOptions): Promise<PaginatedResult<Record<string, unknown>>> {
  const db = getDb();
  const conditions: SQL[] = [];

  if (opts.mine && opts.user) {
    conditions.push(
      or(eq(schema.cases.creatorId, opts.user.id), eq(schema.cases.creatorHandle, opts.user.handle))!
    );
  } else if (opts.user) {
    conditions.push(
      or(
        eq(schema.cases.visibility, 'PUBLIC'),
        eq(schema.cases.creatorId, opts.user.id),
        eq(schema.cases.creatorHandle, opts.user.handle)
      )!
    );
  } else {
    conditions.push(eq(schema.cases.visibility, 'PUBLIC'));
  }

  if (opts.visibility && (opts.visibility === 'PUBLIC' || opts.visibility === 'PRIVATE')) {
    conditions.push(eq(schema.cases.visibility, opts.visibility));
  }

  if (
    opts.difficulty &&
    ['EASY', 'MEDIUM', 'HARD', 'BOSS'].includes(opts.difficulty.toUpperCase())
  ) {
    conditions.push(eq(schema.cases.difficulty, opts.difficulty.toUpperCase()));
  }

  const q = opts.search?.trim();
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        ilike(schema.cases.title, pattern),
        ilike(schema.cases.slug, pattern),
        ilike(schema.cases.description, pattern),
        sql`${schema.cases.tags}::text ILIKE ${pattern}`
      )!
    );
  }

  // Optional status filter (SOLVED / DRAFT / UNSOLVED) pushed into SQL via EXISTS
  const statusFilter = opts.status?.toUpperCase();
  if (opts.user && statusFilter && ['SOLVED', 'DRAFT', 'UNSOLVED'].includes(statusFilter)) {
    if (statusFilter === 'SOLVED') {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM case_drafts cd WHERE cd.case_id = ${schema.cases.id} AND cd.user_id = ${opts.user.id} AND cd.status = 'SOLVED')`
      );
    } else if (statusFilter === 'DRAFT') {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM case_drafts cd WHERE cd.case_id = ${schema.cases.id} AND cd.user_id = ${opts.user.id} AND cd.status = 'DRAFT')`
      );
    } else if (statusFilter === 'UNSOLVED') {
      conditions.push(
        sql`NOT EXISTS (SELECT 1 FROM case_drafts cd WHERE cd.case_id = ${schema.cases.id} AND cd.user_id = ${opts.user.id} AND cd.status IN ('SOLVED', 'DRAFT'))`
      );
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  let orderByExpr;
  switch (opts.sort) {
    case 'xp':
    case 'XP':
      orderByExpr = [desc(schema.cases.xp), asc(schema.cases.title)];
      break;
    case 'solvers':
    case 'Most Solved':
      orderByExpr = [desc(schema.cases.solversCount), asc(schema.cases.title)];
      break;
    case 'passRate':
    case 'Pass Rate':
      orderByExpr = [desc(schema.cases.passRate), asc(schema.cases.title)];
      break;
    case 'title':
      orderByExpr = [asc(schema.cases.title)];
      break;
    default:
      orderByExpr = [desc(schema.cases.createdAt), asc(schema.cases.id)];
      break;
  }

  const [countRows, rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.cases)
      .where(whereClause),
    db
      .select({
        id: schema.cases.id,
        slug: schema.cases.slug,
        creatorId: schema.cases.creatorId,
        creatorHandle: schema.cases.creatorHandle,
        title: schema.cases.title,
        description: schema.cases.description,
        difficulty: schema.cases.difficulty,
        xp: schema.cases.xp,
        points: schema.cases.points,
        tags: schema.cases.tags,
        availableLanguages: schema.cases.availableLanguages,
        crimeScene: schema.cases.crimeScene,
        visibility: schema.cases.visibility,
        inviteCode: schema.cases.inviteCode,
        solversCount: schema.cases.solversCount,
        passRate: schema.cases.passRate,
        fnSignature: schema.cases.fnSignature,
        suiteTimeLimits: schema.cases.suiteTimeLimits,
        createdAt: schema.cases.createdAt,
      })
      .from(schema.cases)
      .where(whereClause)
      .orderBy(...orderByExpr)
      .limit(opts.limit)
      .offset(opts.offset),
  ]);

  const total = countRows[0]?.count ?? 0;
  const pageIds = rows.map((r) => r.id);

  // Fetch user drafts ONLY for the returned page of case IDs (not all 130!)
  const pageDrafts =
    opts.user && pageIds.length > 0
      ? await db
          .select({
            caseId: schema.caseDrafts.caseId,
            language: schema.caseDrafts.language,
            status: schema.caseDrafts.status,
            solvedAt: schema.caseDrafts.solvedAt,
            updatedAt: schema.caseDrafts.updatedAt,
          })
          .from(schema.caseDrafts)
          .where(
            and(
              eq(schema.caseDrafts.userId, opts.user.id),
              inArray(schema.caseDrafts.caseId, pageIds)
            )
          )
      : [];

  const draftsByCase = new Map<string, typeof pageDrafts>();
  for (const d of pageDrafts) {
    const arr = draftsByCase.get(d.caseId) || [];
    arr.push(d);
    draftsByCase.set(d.caseId, arr);
  }

  const items = rows.map((item) => {
    const cDrafts = draftsByCase.get(item.id) || [];
    const avail: SupportedLanguage[] =
      Array.isArray(item.availableLanguages) && item.availableLanguages.length > 0
        ? item.availableLanguages
        : ['javascript'];
    const activeRow =
      cDrafts.find((d) => d.status === 'DRAFT') ||
      [...cDrafts].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
    const activeLanguage =
      activeRow && avail.includes(activeRow.language as SupportedLanguage)
        ? (activeRow.language as SupportedLanguage)
        : avail[0];

    const draftsByLang: Record<string, { status: string; solvedAt?: string }> = {};
    for (const d of cDrafts) {
      draftsByLang[d.language] = {
        status: d.status,
        solvedAt: d.solvedAt ? formatRelativeTime(d.solvedAt) : undefined,
      };
    }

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
      availableLanguages: avail,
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
      fnSignature: item.fnSignature,
      suiteTimeLimits: normalizeSuiteLimits(item.suiteTimeLimits),
      isSummary: true,
    };
  });

  return paginatedEnvelope(items, total, opts.limit, opts.offset);
}

export interface LeanLessonQueryOptions {
  user: AuthUser | null;
  limit: number;
  offset: number;
  search?: string;
  difficulty?: string;
  mine?: boolean;
}

// SQL-projected lesson catalog (omits module markdown, starterCodeByLang, solutionCodeByLang)
export async function queryLeanLessons(opts: LeanLessonQueryOptions): Promise<PaginatedResult<Record<string, unknown>>> {
  const db = getDb();
  const conditions: SQL[] = [];

  if (opts.mine && opts.user) {
    conditions.push(
      or(eq(schema.lessons.creatorId, opts.user.id), eq(schema.lessons.author, opts.user.handle))!
    );
  }
  if (
    opts.difficulty &&
    ['EASY', 'MEDIUM', 'HARD', 'BOSS'].includes(opts.difficulty.toUpperCase())
  ) {
    conditions.push(eq(schema.lessons.difficulty, opts.difficulty.toUpperCase()));
  }
  const q = opts.search?.trim();
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        ilike(schema.lessons.title, pattern),
        ilike(schema.lessons.subtitle, pattern),
        ilike(schema.lessons.author, pattern),
        sql`${schema.lessons.tags}::text ILIKE ${pattern}`
      )!
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countRows, lessonRows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.lessons)
      .where(whereClause),
    db
      .select({
        id: schema.lessons.id,
        creatorId: schema.lessons.creatorId,
        title: schema.lessons.title,
        subtitle: schema.lessons.subtitle,
        author: schema.lessons.author,
        difficulty: schema.lessons.difficulty,
        xpReward: schema.lessons.xpReward,
        estimatedMinutes: schema.lessons.estimatedMinutes,
        tags: schema.lessons.tags,
        availableLanguages: schema.lessons.availableLanguages,
        overview: schema.lessons.overview,
        objectives: schema.lessons.objectives,
      })
      .from(schema.lessons)
      .where(whereClause)
      .orderBy(asc(schema.lessons.createdAt), asc(schema.lessons.id))
      .limit(opts.limit)
      .offset(opts.offset),
  ]);

  const total = countRows[0]?.count ?? 0;
  const lessonIds = lessonRows.map((l) => l.id);

  // Fetch ONLY lean module metadata for the current page of lessons (zero code/markdown!)
  const modRows =
    lessonIds.length > 0
      ? await db
          .select({
            id: schema.lessonModules.id,
            lessonId: schema.lessonModules.lessonId,
            orderIndex: schema.lessonModules.orderIndex,
            codeLabel: schema.lessonModules.codeLabel,
            shortLabel: schema.lessonModules.shortLabel,
            title: schema.lessonModules.title,
            duration: schema.lessonModules.duration,
            xp: schema.lessonModules.xp,
            availableLanguages: schema.lessonModules.availableLanguages,
          })
          .from(schema.lessonModules)
          .where(inArray(schema.lessonModules.lessonId, lessonIds))
          .orderBy(asc(schema.lessonModules.orderIndex))
      : [];

  const modIds = modRows.map((m) => m.id);
  const progressRows =
    opts.user && modIds.length > 0
      ? await db
          .select({
            moduleId: schema.lessonProgress.moduleId,
            completed: schema.lessonProgress.completed,
            language: schema.lessonProgress.language,
          })
          .from(schema.lessonProgress)
          .where(
            and(
              eq(schema.lessonProgress.userId, opts.user.id),
              inArray(schema.lessonProgress.moduleId, modIds)
            )
          )
      : [];

  const progMap = new Map(progressRows.map((p) => [p.moduleId, p]));
  const modsByLesson = new Map<string, typeof modRows>();
  for (const m of modRows) {
    const arr = modsByLesson.get(m.lessonId) || [];
    arr.push(m);
    modsByLesson.set(m.lessonId, arr);
  }

  const items = lessonRows.map((l) => {
    const lLangs: SupportedLanguage[] =
      Array.isArray(l.availableLanguages) && l.availableLanguages.length > 0
        ? l.availableLanguages
        : ['javascript'];
    const mods = (modsByLesson.get(l.id) || []).map((m) => {
      const prog = progMap.get(m.id);
      return {
        id: m.id,
        order: m.orderIndex,
        codeLabel: m.codeLabel,
        shortLabel: m.shortLabel,
        title: m.title,
        duration: m.duration,
        xp: m.xp,
        completed: prog?.completed ?? false,
        availableLanguages: m.availableLanguages?.length ? m.availableLanguages : lLangs,
      };
    });
    return {
      ...l,
      availableLanguages: lLangs,
      modules: mods,
      isSummary: true,
    };
  });

  return paginatedEnvelope(items, total, opts.limit, opts.offset);
}

// SQL-filtered paginated solved cases for Profile Stats page & "See More" popup
export async function queryUserSolvedCases(opts: {
  userId: string;
  limit: number;
  offset: number;
}): Promise<PaginatedResult<Record<string, unknown>>> {
  const db = getDb();
  const whereClause = and(
    eq(schema.caseDrafts.userId, opts.userId),
    eq(schema.caseDrafts.status, 'SOLVED')
  );

  const [countRows, rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.caseDrafts)
      .where(whereClause),
    db
      .select({
        id: schema.cases.id,
        slug: schema.cases.slug,
        title: schema.cases.title,
        difficulty: schema.cases.difficulty,
        xp: schema.cases.xp,
        points: schema.cases.points,
        language: schema.caseDrafts.language,
        solvedAt: schema.caseDrafts.solvedAt,
        updatedAt: schema.caseDrafts.updatedAt,
      })
      .from(schema.caseDrafts)
      .innerJoin(schema.cases, eq(schema.caseDrafts.caseId, schema.cases.id))
      .where(whereClause)
      .orderBy(desc(schema.caseDrafts.solvedAt), desc(schema.caseDrafts.updatedAt))
      .limit(opts.limit)
      .offset(opts.offset),
  ]);

  const total = countRows[0]?.count ?? 0;
  const items = rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    difficulty: r.difficulty,
    xp: r.xp,
    points: r.points,
    language: r.language,
    status: 'SOLVED',
    solvedAt: formatRelativeTime(r.solvedAt ?? r.updatedAt),
  }));

  return paginatedEnvelope(items, total, opts.limit, opts.offset);
}

// SQL-paginated Party Battle History for Party Hub & Profile Stats "See More" popup
export async function queryUserPartyHistory(opts: {
  userId: string;
  limit: number;
  offset: number;
}): Promise<PaginatedResult<Record<string, unknown>>> {
  const db = getDb();
  const whereClause = eq(schema.partyHistory.userId, opts.userId);

  const [countRows, rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.partyHistory)
      .where(whereClause),
    db
      .select()
      .from(schema.partyHistory)
      .where(whereClause)
      .orderBy(desc(schema.partyHistory.createdAt))
      .limit(opts.limit)
      .offset(opts.offset),
  ]);

  const total = countRows[0]?.count ?? 0;
  const items = rows.map((h) => ({
    id: h.id,
    partyCode: h.partyCode,
    result: h.result,
    mode: h.mode,
    language: h.language,
    caseTitle: h.caseTitle,
    team: h.team,
    duration: h.duration,
    when: formatRelativeTime(h.createdAt),
    delta: h.delta,
  }));

  return paginatedEnvelope(items, total, opts.limit, opts.offset);
}

export async function computeUserHeatmap(userId: string) {
  const db = getDb();
  const DAYS = 182;
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  const startUtc = new Date(todayUtc);
  startUtc.setUTCDate(startUtc.getUTCDate() - (DAYS - 1));
  const toDateKey = (d: Date) => d.toISOString().slice(0, 10);

  const [acceptedSubs, completedLessons, partyRows] = await Promise.all([
    db
      .select({ createdAt: schema.submissions.createdAt })
      .from(schema.submissions)
      .where(
        and(
          eq(schema.submissions.userId, userId),
          eq(schema.submissions.status, 'ACCEPTED'),
          gte(schema.submissions.createdAt, startUtc)
        )
      ),
    db
      .select({
        completedAt: schema.lessonProgress.completedAt,
        updatedAt: schema.lessonProgress.updatedAt,
      })
      .from(schema.lessonProgress)
      .where(
        and(
          eq(schema.lessonProgress.userId, userId),
          eq(schema.lessonProgress.completed, true)
        )
      ),
    db
      .select({ createdAt: schema.partyHistory.createdAt })
      .from(schema.partyHistory)
      .where(
        and(
          eq(schema.partyHistory.userId, userId),
          gte(schema.partyHistory.createdAt, startUtc)
        )
      ),
  ]);

  const bucket = new Map<string, { solves: number; lessons: number; parties: number }>();
  const ensureBucket = (key: string) => {
    let entry = bucket.get(key);
    if (!entry) {
      entry = { solves: 0, lessons: 0, parties: 0 };
      bucket.set(key, entry);
    }
    return entry;
  };

  for (const row of acceptedSubs) {
    if (!row.createdAt) continue;
    ensureBucket(toDateKey(new Date(row.createdAt))).solves += 1;
  }
  for (const row of completedLessons) {
    const dt = row.completedAt ?? row.updatedAt;
    if (!dt) continue;
    const d = new Date(dt);
    if (d < startUtc) continue;
    ensureBucket(toDateKey(d)).lessons += 1;
  }
  for (const row of partyRows) {
    if (!row.createdAt) continue;
    ensureBucket(toDateKey(new Date(row.createdAt))).parties += 1;
  }

  const days: Array<{
    date: string;
    solves: number;
    lessons: number;
    parties: number;
    total: number;
    level: number;
  }> = [];

  let totalContributions = 0;
  let activeDays = 0;
  let totalSolves = 0;
  let totalLessons = 0;
  let totalParties = 0;
  let peakDay: { date: string; total: number } | null = null;
  let longestStreak = 0;
  let runningStreak = 0;

  for (let i = 0; i < DAYS; i++) {
    const d = new Date(startUtc);
    d.setUTCDate(startUtc.getUTCDate() + i);
    const dateKey = toDateKey(d);
    const counts = bucket.get(dateKey) ?? { solves: 0, lessons: 0, parties: 0 };
    const total = counts.solves + counts.lessons + counts.parties;
    const level = total === 0 ? 0 : total === 1 ? 1 : total === 2 ? 2 : total <= 4 ? 3 : 4;

    days.push({
      date: dateKey,
      solves: counts.solves,
      lessons: counts.lessons,
      parties: counts.parties,
      total,
      level,
    });

    totalContributions += total;
    totalSolves += counts.solves;
    totalLessons += counts.lessons;
    totalParties += counts.parties;

    if (total > 0) {
      activeDays += 1;
      runningStreak += 1;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
      if (!peakDay || total >= peakDay.total) {
        peakDay = { date: dateKey, total };
      }
    } else {
      runningStreak = 0;
    }
  }

  let currentStreak = 0;
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].total === 0) idx -= 1;
  while (idx >= 0 && days[idx].total > 0) {
    currentStreak += 1;
    idx -= 1;
  }

  return {
    days,
    summary: {
      totalContributions,
      activeDays,
      totalDays: DAYS,
      currentStreak,
      longestStreak,
      peakDay,
      totals: {
        solves: totalSolves,
        lessons: totalLessons,
        parties: totalParties,
      },
    },
  };
}

// Lightweight SQL-projected case stats breakdown for Profile Stats page
export async function queryUserCaseStatsSummary(user: AuthUser) {
  const db = getDb();
  const visibleWhere = or(
    eq(schema.cases.visibility, 'PUBLIC'),
    eq(schema.cases.creatorId, user.id),
    eq(schema.cases.creatorHandle, user.handle)
  );

  const [visibleCases, solvedRows] = await Promise.all([
    db
      .select({
        id: schema.cases.id,
        difficulty: schema.cases.difficulty,
        tags: schema.cases.tags,
        creatorId: schema.cases.creatorId,
        creatorHandle: schema.cases.creatorHandle,
        solversCount: schema.cases.solversCount,
        passRate: schema.cases.passRate,
      })
      .from(schema.cases)
      .where(visibleWhere),
    db
      .selectDistinct({ caseId: schema.caseDrafts.caseId })
      .from(schema.caseDrafts)
      .where(and(eq(schema.caseDrafts.userId, user.id), eq(schema.caseDrafts.status, 'SOLVED'))),
  ]);

  const solvedIds = new Set(solvedRows.map((r) => r.caseId));
  const difficulties = ['EASY', 'MEDIUM', 'HARD', 'BOSS'] as const;
  const difficulty = difficulties.map((diff) => {
    const allInDiff = visibleCases.filter((c) => c.difficulty === diff);
    const solvedInDiff = allInDiff.filter((c) => solvedIds.has(c.id));
    const pct = allInDiff.length ? Math.round((solvedInDiff.length / allInDiff.length) * 100) : 0;
    return { diff, solved: solvedInDiff.length, total: allInDiff.length, pct };
  });

  const categoryList = ['Pointers', 'Recursion', 'Graphs', 'Closures', 'MemoryLeak'] as const;
  const categories = categoryList.map((cat) => {
    const allInCat = visibleCases.filter((c) => Array.isArray(c.tags) && c.tags.includes(cat));
    const solvedInCat = allInCat.filter((c) => solvedIds.has(c.id));
    const pct = allInCat.length ? Math.round((solvedInCat.length / allInCat.length) * 100) : 0;
    return { cat, solved: solvedInCat.length, total: allInCat.length, pct };
  });

  const authoredCases = visibleCases.filter(
    (c) => c.creatorId === user.id || c.creatorHandle === user.handle
  );
  const totalSolvers = authoredCases.reduce((sum, c) => sum + (Number(c.solversCount) || 0), 0);
  const avgPassRate = authoredCases.length
    ? Math.round(authoredCases.reduce((sum, c) => sum + (Number(c.passRate) || 0), 0) / authoredCases.length)
    : 0;

  return {
    totalCases: visibleCases.length,
    solvedCases: solvedIds.size,
    difficulty,
    categories,
    authored: {
      count: authoredCases.length,
      totalSolvers,
      avgPassRate,
    },
  };
}
