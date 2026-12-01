import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { and, eq, gte } from 'drizzle-orm';
import { getDb, schema } from '../db/index.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';

export const meRoutes = new Hono<{ Variables: AppVariables }>();

const updateSettingsSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  bio: z.string().trim().max(300).optional(),
  theme: z.enum(['dark', 'light']).optional(),
  editorFontSize: z.number().int().min(11).max(24).optional(),
  traceSpeed: z.enum(['0.5x', '1x', '1.5x', '2x']).optional(),
  highlightLeaks: z.boolean().optional(),
  inlineVars: z.boolean().optional(),
  allowInvites: z.enum(['EVERYONE', 'NONE']).optional(),
  publicProfile: z.boolean().optional(),
});

meRoutes.get('/me', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();
  const [stats] = await db
    .select()
    .from(schema.userStats)
    .where(eq(schema.userStats.userId, user.id))
    .limit(1);
  const [settings] = await db
    .select()
    .from(schema.userSettings)
    .where(eq(schema.userSettings.userId, user.id))
    .limit(1);

  return c.json({ user, stats, settings });
});

meRoutes.get('/me/heatmap', requireAuth, async (c) => {
  const user = c.get('user')!;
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
          eq(schema.submissions.userId, user.id),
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
          eq(schema.lessonProgress.userId, user.id),
          eq(schema.lessonProgress.completed, true)
        )
      ),
    db
      .select({ createdAt: schema.partyHistory.createdAt })
      .from(schema.partyHistory)
      .where(
        and(
          eq(schema.partyHistory.userId, user.id),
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

  // Current streak: consecutive active days ending today, or ending yesterday if today has 0
  let currentStreak = 0;
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].total === 0) idx -= 1;
  while (idx >= 0 && days[idx].total > 0) {
    currentStreak += 1;
    idx -= 1;
  }

  return c.json({
    heatmap: {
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
    },
  });
});

meRoutes.get('/settings', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();
  const [settings] = await db
    .select()
    .from(schema.userSettings)
    .where(eq(schema.userSettings.userId, user.id))
    .limit(1);
  return c.json({ settings });
});

meRoutes.patch('/settings', requireAuth, zValidator('json', updateSettingsSchema), async (c) => {
  const user = c.get('user')!;
  const body = c.req.valid('json');
  const db = getDb();

  if (body.name !== undefined || body.bio !== undefined) {
    await db
      .update(schema.user)
      .set({
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.bio !== undefined ? { bio: body.bio } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.user.id, user.id));
  }

  const settingsUpdates = {
    ...(body.theme !== undefined ? { theme: body.theme } : {}),
    ...(body.editorFontSize !== undefined ? { editorFontSize: body.editorFontSize } : {}),
    ...(body.traceSpeed !== undefined ? { traceSpeed: body.traceSpeed } : {}),
    ...(body.highlightLeaks !== undefined ? { highlightLeaks: body.highlightLeaks } : {}),
    ...(body.inlineVars !== undefined ? { inlineVars: body.inlineVars } : {}),
    ...(body.allowInvites !== undefined ? { allowInvites: body.allowInvites } : {}),
    ...(body.publicProfile !== undefined ? { publicProfile: body.publicProfile } : {}),
    updatedAt: new Date(),
  };

  await db
    .insert(schema.userSettings)
    .values({ userId: user.id, ...settingsUpdates })
    .onConflictDoUpdate({
      target: schema.userSettings.userId,
      set: settingsUpdates,
    });

  return c.json({ ok: true });
});

meRoutes.get('/stats/:handle', async (c) => {
  const handleParam = decodeURIComponent(c.req.param('handle'));
  const normalized = handleParam.startsWith('@') ? handleParam : `@${handleParam}`;
  const db = getDb();

  const [target] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.handle, normalized))
    .limit(1);

  if (!target) {
    return c.json({ error: 'User not found' }, 404);
  }

  const [stats] = await db
    .select()
    .from(schema.userStats)
    .where(eq(schema.userStats.userId, target.id))
    .limit(1);

  return c.json({
    profile: {
      name: target.name,
      handle: target.handle,
      bio: target.bio,
    },
    stats,
  });
});

meRoutes.delete('/account', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();
  await db.delete(schema.user).where(eq(schema.user.id, user.id));
  return c.json({ ok: true });
});
