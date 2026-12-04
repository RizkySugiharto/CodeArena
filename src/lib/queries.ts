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

export type CasesTabKey = 'all' | 'crime-scene' | 'in-progress' | 'invited' | 'created';

export interface CasesTabCounts {
  all: number;
  'crime-scene': number;
  'in-progress': number;
  invited: number;
  created: number;
}

export function normalizeCasesTab(raw?: string | null): CasesTabKey {
  const v = (raw || 'all').trim().toLowerCase();
  if (v === 'crime-scene' || v === 'crime_scene' || v === 'crime scene specials') return 'crime-scene';
  if (v === 'in-progress' || v === 'in_progress' || v.startsWith('in progress')) return 'in-progress';
  if (v === 'invited' || v === 'invited to me') return 'invited';
  if (v === 'created' || v === 'my created') return 'created';
  return 'all';
}

export type PrivateCaseAccessResult =
  | { allowed: true; role: 'PUBLIC' | 'CREATOR' | 'ACCEPTED_INVITE' }
  | {
      allowed: false;
      reason: 'UNAUTHENTICATED' | 'PENDING_INVITE' | 'FORBIDDEN';
      pendingInvite?: { id: string; inviterHandle: string; createdAt: string };
    };

export async function checkPrivateCaseAccess(
  caseRow: Pick<typeof schema.cases.$inferSelect, 'id' | 'visibility' | 'creatorId' | 'creatorHandle'>,
  user: AuthUser | null
): Promise<PrivateCaseAccessResult> {
  if (caseRow.visibility === 'PUBLIC') {
    return { allowed: true, role: 'PUBLIC' };
  }
  if (!user) {
    return { allowed: false, reason: 'UNAUTHENTICATED' };
  }
  if (caseRow.creatorId === user.id || caseRow.creatorHandle === user.handle) {
    return { allowed: true, role: 'CREATOR' };
  }

  const db = getDb();
  const normalizedEmail = user.email.trim().toLowerCase();
  const [invite] = await db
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

  if (!invite || invite.status === 'REVOKED' || invite.status === 'DECLINED') {
    return { allowed: false, reason: 'FORBIDDEN' };
  }
  if (invite.status === 'PENDING') {
    return {
      allowed: false,
      reason: 'PENDING_INVITE',
      pendingInvite: {
        id: invite.id,
        inviterHandle: caseRow.creatorHandle,
        createdAt: invite.createdAt.toISOString(),
      },
    };
  }
  return { allowed: true, role: 'ACCEPTED_INVITE' };
}

export async function queryCasesTabCounts(user: AuthUser | null): Promise<CasesTabCounts> {
  const db = getDb();
  const normalizedEmail = user ? user.email.trim().toLowerCase() : '';

  const [allRow, crimeSceneRow, inProgressRow, invitedRow, createdRow] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.cases)
      .where(eq(schema.cases.visibility, 'PUBLIC')),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.cases)
      .where(and(eq(schema.cases.visibility, 'PUBLIC'), eq(schema.cases.crimeScene, true))),
    user
      ? db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.cases)
          .where(
            and(
              or(
                eq(schema.cases.visibility, 'PUBLIC'),
                eq(schema.cases.creatorId, user.id),
                eq(schema.cases.creatorHandle, user.handle),
                sql`EXISTS (
                  SELECT 1 FROM case_invites ci
                  WHERE ci.case_id = ${schema.cases.id}
                    AND ci.status = 'ACCEPTED'
                    AND (
                      ci.invitee_user_id = ${user.id}
                      OR ci.invitee_handle = ${user.handle}
                      OR lower(ci.invitee_email) = ${normalizedEmail}
                    )
                )`
              )!,
              sql`NOT EXISTS (
                SELECT 1 FROM case_drafts cd_s
                WHERE cd_s.case_id = ${schema.cases.id}
                  AND cd_s.user_id = ${user.id}
                  AND cd_s.status = 'SOLVED'
              )`,
              sql`(
                EXISTS (
                  SELECT 1 FROM case_drafts cd_d
                  WHERE cd_d.case_id = ${schema.cases.id}
                    AND cd_d.user_id = ${user.id}
                    AND cd_d.status = 'DRAFT'
                )
                OR EXISTS (
                  SELECT 1 FROM submissions sub
                  WHERE sub.case_id = ${schema.cases.id}
                    AND sub.user_id = ${user.id}
                    AND sub.status <> 'ACCEPTED'
                )
              )`
            )
          )
      : Promise.resolve([{ count: 0 }]),
    user
      ? db
          .select({ count: sql<number>`count(DISTINCT ${schema.caseInvites.caseId})::int` })
          .from(schema.caseInvites)
          .innerJoin(schema.cases, eq(schema.caseInvites.caseId, schema.cases.id))
          .where(
            and(
              eq(schema.cases.visibility, 'PRIVATE'),
              inArray(schema.caseInvites.status, ['PENDING', 'ACCEPTED']),
              or(
                eq(schema.caseInvites.inviteeUserId, user.id),
                eq(schema.caseInvites.inviteeHandle, user.handle),
                sql`lower(${schema.caseInvites.inviteeEmail}) = ${normalizedEmail}`
              )!
            )
          )
      : Promise.resolve([{ count: 0 }]),
    user
      ? db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.cases)
          .where(or(eq(schema.cases.creatorId, user.id), eq(schema.cases.creatorHandle, user.handle))!)
      : Promise.resolve([{ count: 0 }]),
  ]);

  return {
    all: allRow[0]?.count ?? 0,
    'crime-scene': crimeSceneRow[0]?.count ?? 0,
    'in-progress': inProgressRow[0]?.count ?? 0,
    invited: invitedRow[0]?.count ?? 0,
    created: createdRow[0]?.count ?? 0,
  };
}

export interface LeanCaseQueryOptions {
  user: AuthUser | null;
  limit: number;
  offset: number;
  tab?: CasesTabKey;
  search?: string;
  difficulty?: string;
  status?: string; // SOLVED | DRAFT | UNSOLVED | All
  language?: string; // javascript | python | typescript | cpp | lua | All
  visibility?: string; // PUBLIC | PRIVATE | All
  mine?: boolean;
  sort?: string; // newest | xp | solvers | passRate | title | Most Popular | Recommended
}

export type LeanCaseQueryResult = PaginatedResult<Record<string, unknown>> & {
  authRequired?: boolean;
};

// SQL-projected catalog summary (omits heavy starterCodeByLang, solutionCodeByLang, tests, testGeneratorCode)
export async function queryLeanCases(opts: LeanCaseQueryOptions): Promise<LeanCaseQueryResult> {
  const db = getDb();
  const tab: CasesTabKey = opts.mine ? 'created' : opts.tab || 'all';

  if (!opts.user && (tab === 'in-progress' || tab === 'invited' || tab === 'created')) {
    return {
      ...paginatedEnvelope([], 0, opts.limit, opts.offset),
      authRequired: true,
    };
  }

  const conditions: SQL[] = [];
  const normalizedEmail = opts.user ? opts.user.email.trim().toLowerCase() : '';

  if (tab === 'all') {
    conditions.push(eq(schema.cases.visibility, 'PUBLIC'));
  } else if (tab === 'crime-scene') {
    conditions.push(eq(schema.cases.visibility, 'PUBLIC'));
    conditions.push(eq(schema.cases.crimeScene, true));
  } else if (tab === 'in-progress' && opts.user) {
    conditions.push(
      or(
        eq(schema.cases.visibility, 'PUBLIC'),
        eq(schema.cases.creatorId, opts.user.id),
        eq(schema.cases.creatorHandle, opts.user.handle),
        sql`EXISTS (
          SELECT 1 FROM case_invites ci
          WHERE ci.case_id = ${schema.cases.id}
            AND ci.status = 'ACCEPTED'
            AND (
              ci.invitee_user_id = ${opts.user.id}
              OR ci.invitee_handle = ${opts.user.handle}
              OR lower(ci.invitee_email) = ${normalizedEmail}
            )
        )`
      )!
    );
    conditions.push(
      sql`NOT EXISTS (
        SELECT 1 FROM case_drafts cd_s
        WHERE cd_s.case_id = ${schema.cases.id}
          AND cd_s.user_id = ${opts.user.id}
          AND cd_s.status = 'SOLVED'
      )`
    );
    conditions.push(
      sql`(
        EXISTS (
          SELECT 1 FROM case_drafts cd_d
          WHERE cd_d.case_id = ${schema.cases.id}
            AND cd_d.user_id = ${opts.user.id}
            AND cd_d.status = 'DRAFT'
        )
        OR EXISTS (
          SELECT 1 FROM submissions sub
          WHERE sub.case_id = ${schema.cases.id}
            AND sub.user_id = ${opts.user.id}
            AND sub.status <> 'ACCEPTED'
        )
      )`
    );
  } else if (tab === 'invited' && opts.user) {
    conditions.push(eq(schema.cases.visibility, 'PRIVATE'));
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM case_invites ci
        WHERE ci.case_id = ${schema.cases.id}
          AND ci.status IN ('PENDING', 'ACCEPTED')
          AND (
            ci.invitee_user_id = ${opts.user.id}
            OR ci.invitee_handle = ${opts.user.handle}
            OR lower(ci.invitee_email) = ${normalizedEmail}
          )
      )`
    );
  } else if (tab === 'created' && opts.user) {
    conditions.push(
      or(eq(schema.cases.creatorId, opts.user.id), eq(schema.cases.creatorHandle, opts.user.handle))!
    );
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

  const langFilter = opts.language?.trim().toLowerCase();
  if (langFilter && ['javascript', 'python', 'typescript', 'cpp', 'lua'].includes(langFilter)) {
    conditions.push(
      sql`${schema.cases.availableLanguages} @> ${JSON.stringify([langFilter])}::jsonb`
    );
  }

  const q = opts.search?.trim();
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        ilike(schema.cases.title, pattern),
        ilike(schema.cases.slug, pattern),
        ilike(schema.cases.description, pattern),
        ilike(schema.cases.creatorHandle, pattern),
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
    case 'Most Popular':
      orderByExpr = [desc(schema.cases.solversCount), asc(schema.cases.title)];
      break;
    case 'passRate':
    case 'Pass Rate':
      orderByExpr = [desc(schema.cases.passRate), asc(schema.cases.title)];
      break;
    case 'title':
      orderByExpr = [asc(schema.cases.title)];
      break;
    case 'Newest':
    case 'newest':
      orderByExpr = [desc(schema.cases.createdAt), asc(schema.cases.id)];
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
        inviteExpiresAt: schema.cases.inviteExpiresAt,
        inviteMaxUses: schema.cases.inviteMaxUses,
        inviteUsesCount: schema.cases.inviteUsesCount,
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

  // Fetch user drafts and (when tab === 'invited') matching case_invites ONLY for returned pageIds
  const [pageDrafts, pageInvites] = await Promise.all([
    opts.user && pageIds.length > 0
      ? db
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
      : Promise.resolve([]),
    opts.user && tab === 'invited' && pageIds.length > 0
      ? db
          .select({
            id: schema.caseInvites.id,
            caseId: schema.caseInvites.caseId,
            status: schema.caseInvites.status,
            role: schema.caseInvites.role,
            source: schema.caseInvites.source,
            createdAt: schema.caseInvites.createdAt,
            inviterHandle: schema.user.handle,
            inviterName: schema.user.name,
          })
          .from(schema.caseInvites)
          .leftJoin(schema.user, eq(schema.caseInvites.inviterId, schema.user.id))
          .where(
            and(
              inArray(schema.caseInvites.caseId, pageIds),
              inArray(schema.caseInvites.status, ['PENDING', 'ACCEPTED']),
              or(
                eq(schema.caseInvites.inviteeUserId, opts.user.id),
                eq(schema.caseInvites.inviteeHandle, opts.user.handle),
                sql`lower(${schema.caseInvites.inviteeEmail}) = ${normalizedEmail}`
              )!
            )
          )
      : Promise.resolve([]),
  ]);

  const draftsByCase = new Map<string, typeof pageDrafts>();
  for (const d of pageDrafts) {
    const arr = draftsByCase.get(d.caseId) || [];
    arr.push(d);
    draftsByCase.set(d.caseId, arr);
  }

  const inviteByCase = new Map<string, (typeof pageInvites)[number]>();
  for (const inv of pageInvites) {
    inviteByCase.set(inv.caseId, inv);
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
    const isCreator = Boolean(
      opts.user && (item.creatorId === opts.user.id || item.creatorHandle === opts.user.handle)
    );
    const inv = inviteByCase.get(item.id);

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
      inviteCode: isCreator ? item.inviteCode : undefined,
      inviteExpiresAt: isCreator && item.inviteExpiresAt ? item.inviteExpiresAt.toISOString() : undefined,
      inviteMaxUses: isCreator ? (item.inviteMaxUses ?? null) : undefined,
      inviteUsesCount: isCreator ? item.inviteUsesCount : undefined,
      solversCount: item.solversCount,
      passRate: item.passRate,
      status: activeDraft?.status ?? 'UNSOLVED',
      solvedAt: activeDraft?.solvedAt,
      description: item.description,
      fnSignature: item.fnSignature,
      suiteTimeLimits: normalizeSuiteLimits(item.suiteTimeLimits),
      ...(inv
        ? {
            invite: {
              id: inv.id,
              status: inv.status,
              role: inv.role,
              source: inv.source,
              inviterHandle: inv.inviterHandle || item.creatorHandle,
              inviterName: inv.inviterName || item.creatorHandle,
              invitedAt: formatRelativeTime(inv.createdAt),
            },
          }
        : {}),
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
