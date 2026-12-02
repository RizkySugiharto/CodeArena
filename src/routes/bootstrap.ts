import { Hono } from 'hono';
import { asc, desc, eq } from 'drizzle-orm';
import { getDb, schema } from '../db/index.js';
import type { AppVariables } from '../middleware/auth.js';

export const bootstrapRoutes = new Hono<{ Variables: AppVariables }>();

function formatRelativeTime(d: Date | string | null | undefined): string {
  if (!d) return 'Just now';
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

bootstrapRoutes.get('/', async (c) => {
  const db = getDb();
  const authUser = c.get('user');

  const [stats, settings] = authUser
    ? await Promise.all([
        db
          .select()
          .from(schema.userStats)
          .where(eq(schema.userStats.userId, authUser.id))
          .limit(1)
          .then((r) => r[0]),
        db
          .select()
          .from(schema.userSettings)
          .where(eq(schema.userSettings.userId, authUser.id))
          .limit(1)
          .then((r) => r[0]),
      ])
    : [undefined, undefined];

  const sessionPayload = authUser
    ? {
        signedIn: true,
        user: {
          id: authUser.id,
          name: authUser.name,
          handle: authUser.handle,
          email: authUser.email,
          bio: authUser.bio,
          xp: stats?.xp ?? 0,
          rating: stats?.rating ?? 1400,
          streak: stats?.currentStreak ?? 1,
          partyWins: stats?.partyWins ?? 0,
          partyLosses: stats?.partyLosses ?? 0,
          theme: settings?.theme ?? 'dark',
          editorFontSize: settings?.editorFontSize ?? 14,
          traceSpeed: settings?.traceSpeed ?? '1x',
          highlightLeaks: settings?.highlightLeaks ?? true,
          inlineVars: settings?.inlineVars ?? true,
          allowInvites: settings?.allowInvites ?? 'EVERYONE',
          publicProfile: settings?.publicProfile ?? true,
        },
      }
    : {
        signedIn: false,
        user: {
          id: 'guest',
          name: 'Guest Solver',
          handle: '@guest',
          email: '',
          bio: 'Sign in with Google to save progress and join Party Battles.',
          xp: 0,
          rating: 1400,
          streak: 0,
          partyWins: 0,
          partyLosses: 0,
          theme: 'dark',
          editorFontSize: 14,
          traceSpeed: '1x',
          highlightLeaks: true,
          inlineVars: true,
          allowInvites: 'EVERYONE',
          publicProfile: true,
        },
      };

  const [allCases, allLessons, allModules, traceRows, userDrafts, userProgress] = await Promise.all([
    db.select().from(schema.cases).orderBy(desc(schema.cases.createdAt)),
    db.select().from(schema.lessons).orderBy(asc(schema.lessons.createdAt)),
    db.select().from(schema.lessonModules).orderBy(asc(schema.lessonModules.orderIndex)),
    db.select().from(schema.sharedTraces).orderBy(desc(schema.sharedTraces.createdAt)).limit(25),
    authUser
      ? db.select().from(schema.caseDrafts).where(eq(schema.caseDrafts.userId, authUser.id))
      : Promise.resolve([]),
    authUser
      ? db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.userId, authUser.id))
      : Promise.resolve([]),
  ]);

  const draftsByCase = new Map<string, Array<typeof schema.caseDrafts.$inferSelect>>();
  for (const d of userDrafts) {
    const arr = draftsByCase.get(d.caseId) || [];
    arr.push(d);
    draftsByCase.set(d.caseId, arr);
  }
  const modulesByLesson = new Map<string, Array<typeof schema.lessonModules.$inferSelect>>();
  for (const m of allModules) {
    const arr = modulesByLesson.get(m.lessonId) || [];
    arr.push(m);
    modulesByLesson.set(m.lessonId, arr);
  }

  const visibleCases = allCases
    .filter(
      (item) =>
        item.visibility === 'PUBLIC' ||
        (authUser && (item.creatorId === authUser.id || item.creatorHandle === authUser.handle))
    )
    .map((item) => {
      const cDrafts = draftsByCase.get(item.id) || [];
      const avail =
        Array.isArray(item.availableLanguages) && item.availableLanguages.length > 0
          ? item.availableLanguages
          : ['javascript'];
      const activeRow =
        cDrafts.find((d) => d.status === 'DRAFT') ||
        [...cDrafts].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
      const activeLang = activeRow?.language || avail[0];
      const draftsMap: Record<string, { status: string; draftCode: string; solvedAt?: string }> = {};
      for (const d of cDrafts) {
        draftsMap[d.language] = {
          status: d.status,
          draftCode: d.draftCode,
          solvedAt: d.solvedAt ? formatRelativeTime(d.solvedAt) : undefined,
        };
      }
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
        activeLanguage: activeLang,
        draftsByLang: draftsMap,
        crimeScene: item.crimeScene,
        visibility: item.visibility,
        inviteCode: item.inviteCode,
        solversCount: item.solversCount,
        passRate: item.passRate,
        status: draftsMap[activeLang]?.status ?? 'UNSOLVED',
        solvedAt: draftsMap[activeLang]?.solvedAt,
        description: item.description,
        starterCode: item.starterCodeByLang?.[activeLang] ?? item.starterCode,
        draftCode: draftsMap[activeLang]?.draftCode ?? item.starterCodeByLang?.[activeLang] ?? item.starterCode,
        solutionCode: item.solutionCodeByLang?.[activeLang] ?? item.solutionCode,
        fnSignature: item.fnSignatureByLang?.[activeLang] ?? item.fnSignature,
        starterCodeByLang: item.starterCodeByLang,
        solutionCodeByLang: item.solutionCodeByLang,
        fnSignatureByLang: item.fnSignatureByLang,
        inputExample: item.inputExample,
        expectedExample: item.expectedExample,
        tests: item.tests,
        randomTestConfig: item.randomTestConfig ?? null,
      };
    });

  const progressMap = new Map(userProgress.map((p) => [p.moduleId, p]));

  const lessonsPayload = allLessons.map((l) => {
    const lLangs =
      Array.isArray(l.availableLanguages) && l.availableLanguages.length > 0
        ? l.availableLanguages
        : ['javascript'];
    const mods = (modulesByLesson.get(l.id) || [])
      .map((m) => {
        const prog = progressMap.get(m.id);
        const mLangs =
          Array.isArray(m.availableLanguages) && m.availableLanguages.length > 0
            ? m.availableLanguages
            : lLangs;
        const activeLang = prog?.language || mLangs[0];
        return {
          id: m.id,
          order: m.orderIndex,
          codeLabel: m.codeLabel,
          shortLabel: m.shortLabel,
          title: m.title,
          duration: m.duration,
          xp: m.xp,
          completed: prog?.completed ?? false,
          p1: m.p1,
          p2: m.p2,
          markdown: m.markdown,
          availableLanguages: mLangs,
          activeLanguage: activeLang,
          code: prog?.draftCode ?? m.starterCodeByLang?.[activeLang] ?? m.starterCode,
          starterCode: m.starterCodeByLang?.[activeLang] ?? m.starterCode,
          solutionCode: m.solutionCodeByLang?.[activeLang] ?? m.solutionCode,
          fnSignature: m.fnSignatureByLang?.[activeLang] ?? m.fnSignature,
          starterCodeByLang: m.starterCodeByLang,
          solutionCodeByLang: m.solutionCodeByLang,
          fnSignatureByLang: m.fnSignatureByLang,
          inputNodes: m.inputNodes,
          inputJson: m.inputJson,
        };
      });
    return {
      id: l.id,
      title: l.title,
      subtitle: l.subtitle,
      creatorId: l.creatorId,
      author: l.author,
      difficulty: l.difficulty,
      xpReward: l.xpReward,
      estimatedMinutes: l.estimatedMinutes,
      tags: l.tags,
      availableLanguages: lLangs,
      overview: l.overview,
      objectives: l.objectives,
      modules: mods,
    };
  });

  const sharedTracesPayload: Record<string, unknown> = {};
  for (const t of traceRows) {
    sharedTracesPayload[t.id] = {
      id: t.id,
      author: t.authorHandle,
      language: t.language,
      when: formatRelativeTime(t.createdAt),
      fileName: t.fileName,
      caseId: t.caseId,
      step: t.step,
      maxSteps: t.maxSteps,
      code: t.code,
      isLeaked: t.isLeaked,
    };
  }

  return c.json({
    session: sessionPayload,
    cases: visibleCases,
    lessons: lessonsPayload,
    sharedTraces: sharedTracesPayload,
  });
});
