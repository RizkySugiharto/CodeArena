import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { and, asc, eq, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { getDb, schema } from '../db/index.js';
import type { SupportedLanguage } from '../db/schema.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';
import { jsonWithEtag, parsePagination } from '../lib/http.js';
import { queryLeanLessons } from '../lib/queries.js';

export const lessonsRoutes = new Hono<{ Variables: AppVariables }>();

const languageEnum = z.enum(['javascript', 'python', 'typescript', 'cpp', 'lua']);

const moduleInputSchema = z.object({
  id: z.string().optional(),
  order: z.number().int().min(1).default(1),
  codeLabel: z.string().min(1),
  shortLabel: z.string().min(1),
  title: z.string().min(1),
  duration: z.string().default('5m'),
  xp: z.number().int().min(5).max(1000).default(25),
  p1: z.string().default(''),
  p2: z.string().default(''),
  markdown: z.string().default(''),
  availableLanguages: z.array(languageEnum).min(1).optional(),
  starterCode: z.string().min(1),
  solutionCode: z.string().min(1),
  fnSignature: z.string().default('solve(input)'),
  starterCodeByLang: z.record(z.string(), z.string()).optional(),
  solutionCodeByLang: z.record(z.string(), z.string()).optional(),
  fnSignatureByLang: z.record(z.string(), z.string()).optional(),
  inputNodes: z.array(z.number()).default([10, 20, 30]),
  inputJson: z.string().default('[10, 20, 30]'),
});

const upsertLessonSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1).max(160),
  subtitle: z.string().trim().max(300).default(''),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD', 'BOSS']).default('EASY'),
  xpReward: z.number().int().min(10).max(5000).default(75),
  estimatedMinutes: z.number().int().min(1).max(300).default(12),
  tags: z.array(z.string()).default([]),
  availableLanguages: z.array(languageEnum).min(1).default(['javascript']),
  overview: z.string().default(''),
  objectives: z.array(z.string()).default([]),
  modules: z.array(moduleInputSchema).min(1),
});

export function formatLessonDto(
  l: typeof schema.lessons.$inferSelect,
  mods: Array<typeof schema.lessonModules.$inferSelect>,
  progressMap: Map<string, typeof schema.lessonProgress.$inferSelect>
) {
  const lessonLangs: SupportedLanguage[] =
    Array.isArray(l.availableLanguages) && l.availableLanguages.length > 0
      ? l.availableLanguages
      : ['javascript'];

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
    availableLanguages: lessonLangs,
    overview: l.overview,
    objectives: l.objectives,
    modules: mods.map((m) => {
      const prog = progressMap.get(m.id);
      const modLangs: SupportedLanguage[] =
        Array.isArray(m.availableLanguages) && m.availableLanguages.length > 0
          ? m.availableLanguages
          : lessonLangs;
      const defaultLang = modLangs[0];
      const activeLang =
        prog?.language && modLangs.includes(prog.language as SupportedLanguage)
          ? (prog.language as SupportedLanguage)
          : defaultLang;

      const starterCodeByLang: Record<string, string> = {
        [defaultLang]: m.starterCode,
        ...(m.starterCodeByLang || {}),
      };
      const solutionCodeByLang: Record<string, string> = {
        [defaultLang]: m.solutionCode,
        ...(m.solutionCodeByLang || {}),
      };
      const fnSignatureByLang: Record<string, string> = {
        [defaultLang]: m.fnSignature,
        ...(m.fnSignatureByLang || {}),
      };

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
        availableLanguages: modLangs,
        activeLanguage: activeLang,
        code: prog?.draftCode ?? starterCodeByLang[activeLang] ?? m.starterCode,
        starterCode: starterCodeByLang[activeLang] ?? m.starterCode,
        solutionCode: solutionCodeByLang[activeLang] ?? m.solutionCode,
        fnSignature: fnSignatureByLang[activeLang] ?? m.fnSignature,
        starterCodeByLang,
        solutionCodeByLang,
        fnSignatureByLang,
        inputNodes: m.inputNodes,
        inputJson: m.inputJson,
      };
    }),
  };
}

lessonsRoutes.get('/', async (c) => {
  const user = c.get('user');
  const { limit, offset } = parsePagination(c, 20, 100);
  const page = await queryLeanLessons({
    user,
    limit,
    offset,
    search: c.req.query('search'),
    difficulty: c.req.query('difficulty'),
    mine: c.req.query('mine') === '1' || c.req.query('mine') === 'true',
  });

  const payload = { lessons: page.items, ...page };
  if (!user) {
    return jsonWithEtag(c, payload, {
      cacheControl: 'public, max-age=30, stale-while-revalidate=60',
    });
  }
  return c.json(payload);
});

lessonsRoutes.get('/:id', async (c) => {
  const lessonId = c.req.param('id');
  const db = getDb();
  const user = c.get('user');

  const [lessonRows, mods, userProgress] = await Promise.all([
    db.select().from(schema.lessons).where(eq(schema.lessons.id, lessonId)).limit(1),
    db
      .select()
      .from(schema.lessonModules)
      .where(eq(schema.lessonModules.lessonId, lessonId))
      .orderBy(asc(schema.lessonModules.orderIndex)),
    user
      ? db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.userId, user.id))
      : Promise.resolve([]),
  ]);
  const lesson = lessonRows[0];
  if (!lesson) return c.json({ error: 'Lesson not found' }, 404);

  const progressMap = new Map(userProgress.map((p) => [p.moduleId, p]));
  if (!user) {
    c.header('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
  }
  return c.json({ lesson: formatLessonDto(lesson, mods, progressMap) });
});

lessonsRoutes.post('/', requireAuth, zValidator('json', upsertLessonSchema), async (c) => {
  const user = c.get('user')!;
  const body = c.req.valid('json');
  const db = getDb();

  const lessonId = body.id?.startsWith('lesson_') ? body.id : `lesson_${nanoid(10)}`;
  const [created] = await db
    .insert(schema.lessons)
    .values({
      id: lessonId,
      creatorId: user.id,
      title: body.title,
      subtitle: body.subtitle || body.overview.slice(0, 120),
      author: user.handle,
      difficulty: body.difficulty,
      xpReward: body.xpReward,
      estimatedMinutes: body.estimatedMinutes,
      tags: body.tags,
      availableLanguages: body.availableLanguages,
      overview: body.overview || body.subtitle,
      objectives: body.objectives,
    })
    .returning();

  for (let i = 0; i < body.modules.length; i++) {
    const m = body.modules[i];
    const modLangs = m.availableLanguages && m.availableLanguages.length > 0 ? m.availableLanguages : body.availableLanguages;
    const defaultLang = modLangs[0] || 'javascript';
    const starterByLang = { [defaultLang]: m.starterCode, ...(m.starterCodeByLang || {}) };
    const solutionByLang = { [defaultLang]: m.solutionCode, ...(m.solutionCodeByLang || {}) };
    const sigByLang = { [defaultLang]: m.fnSignature, ...(m.fnSignatureByLang || {}) };

    await db.insert(schema.lessonModules).values({
      id: m.id || `m_${nanoid(8)}`,
      lessonId,
      orderIndex: i + 1,
      codeLabel: m.codeLabel,
      shortLabel: m.shortLabel,
      title: m.title,
      duration: m.duration,
      xp: m.xp,
      p1: m.p1,
      p2: m.p2,
      markdown: m.markdown,
      availableLanguages: modLangs,
      starterCode: starterByLang[defaultLang] ?? m.starterCode,
      solutionCode: solutionByLang[defaultLang] ?? m.solutionCode,
      fnSignature: sigByLang[defaultLang] ?? m.fnSignature,
      starterCodeByLang: starterByLang,
      solutionCodeByLang: solutionByLang,
      fnSignatureByLang: sigByLang,
      inputNodes: m.inputNodes,
      inputJson: m.inputJson,
    });
  }

  return c.json({ lesson: created }, 201);
});

lessonsRoutes.patch('/:id', requireAuth, zValidator('json', upsertLessonSchema), async (c) => {
  const user = c.get('user')!;
  const lessonId = c.req.param('id');
  const body = c.req.valid('json');
  const db = getDb();

  const [existing] = await db
    .select()
    .from(schema.lessons)
    .where(eq(schema.lessons.id, lessonId))
    .limit(1);

  if (!existing) return c.json({ error: 'Lesson not found' }, 404);
  if (!existing.creatorId || existing.creatorId !== user.id) {
    return c.json({ error: 'Only the lesson creator can edit this lesson' }, 403);
  }

  await db
    .update(schema.lessons)
    .set({
      title: body.title,
      subtitle: body.subtitle,
      difficulty: body.difficulty,
      xpReward: body.xpReward,
      estimatedMinutes: body.estimatedMinutes,
      tags: body.tags,
      availableLanguages: body.availableLanguages,
      overview: body.overview,
      objectives: body.objectives,
      updatedAt: new Date(),
    })
    .where(eq(schema.lessons.id, lessonId));

  await db.delete(schema.lessonModules).where(eq(schema.lessonModules.lessonId, lessonId));

  for (let i = 0; i < body.modules.length; i++) {
    const m = body.modules[i];
    const modLangs = m.availableLanguages && m.availableLanguages.length > 0 ? m.availableLanguages : body.availableLanguages;
    const defaultLang = modLangs[0] || 'javascript';
    const starterByLang = { [defaultLang]: m.starterCode, ...(m.starterCodeByLang || {}) };
    const solutionByLang = { [defaultLang]: m.solutionCode, ...(m.solutionCodeByLang || {}) };
    const sigByLang = { [defaultLang]: m.fnSignature, ...(m.fnSignatureByLang || {}) };

    await db.insert(schema.lessonModules).values({
      id: m.id || `m_${nanoid(8)}`,
      lessonId,
      orderIndex: i + 1,
      codeLabel: m.codeLabel,
      shortLabel: m.shortLabel,
      title: m.title,
      duration: m.duration,
      xp: m.xp,
      p1: m.p1,
      p2: m.p2,
      markdown: m.markdown,
      availableLanguages: modLangs,
      starterCode: starterByLang[defaultLang] ?? m.starterCode,
      solutionCode: solutionByLang[defaultLang] ?? m.solutionCode,
      fnSignature: sigByLang[defaultLang] ?? m.fnSignature,
      starterCodeByLang: starterByLang,
      solutionCodeByLang: solutionByLang,
      fnSignatureByLang: sigByLang,
      inputNodes: m.inputNodes,
      inputJson: m.inputJson,
    });
  }

  return c.json({ ok: true });
});

lessonsRoutes.delete('/:id', requireAuth, async (c) => {
  const user = c.get('user')!;
  const lessonId = c.req.param('id');
  const db = getDb();

  const [existing] = await db
    .select()
    .from(schema.lessons)
    .where(eq(schema.lessons.id, lessonId))
    .limit(1);
  if (!existing) return c.json({ error: 'Lesson not found' }, 404);
  if (!existing.creatorId || existing.creatorId !== user.id) {
    return c.json({ error: 'Only the lesson creator can delete this lesson' }, 403);
  }

  await db.delete(schema.lessons).where(eq(schema.lessons.id, lessonId));
  return c.json({ ok: true });
});

lessonsRoutes.post('/:lessonId/modules/:moduleId/complete', requireAuth, async (c) => {
  const user = c.get('user')!;
  const moduleId = c.req.param('moduleId');
  const db = getDb();

  let language: SupportedLanguage = 'javascript';
  try {
    const body = await c.req.json();
    if (body?.language && ['javascript', 'python', 'typescript', 'cpp', 'lua'].includes(body.language)) {
      language = body.language;
    }
  } catch {}

  const [mod] = await db
    .select()
    .from(schema.lessonModules)
    .where(eq(schema.lessonModules.id, moduleId))
    .limit(1);
  if (!mod) return c.json({ error: 'Module not found' }, 404);

  const [existing] = await db
    .select()
    .from(schema.lessonProgress)
    .where(and(eq(schema.lessonProgress.userId, user.id), eq(schema.lessonProgress.moduleId, moduleId)))
    .limit(1);

  const alreadyCompleted = !!existing?.completed;
  const xpAwarded = alreadyCompleted ? 0 : mod.xp;

  await db
    .insert(schema.lessonProgress)
    .values({
      userId: user.id,
      moduleId,
      language,
      completed: true,
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [schema.lessonProgress.userId, schema.lessonProgress.moduleId],
      set: {
        language,
        completed: true,
        completedAt: existing?.completedAt ?? new Date(),
        updatedAt: new Date(),
      },
    });

  if (xpAwarded > 0) {
    await db
      .update(schema.userStats)
      .set({
        xp: sql`${schema.userStats.xp} + ${xpAwarded}`,
        lastActiveDate: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.userStats.userId, user.id));
  }

  return c.json({ ok: true, xpAwarded, alreadyCompleted });
});
