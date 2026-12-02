import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { getDb, schema } from '../db/index.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';
import { parsePagination } from '../lib/http.js';
import { computeUserHeatmap, queryUserSolvedCases } from '../lib/queries.js';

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
  const [statsRows, settingsRows, activePartyRows] = await Promise.all([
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
  ]);

  const activeParty = activePartyRows[0]
    ? {
        ...activePartyRows[0],
        startedAt: activePartyRows[0].startedAt ? activePartyRows[0].startedAt.toISOString() : null,
        endsAt: activePartyRows[0].endsAt ? activePartyRows[0].endsAt.toISOString() : null,
      }
    : null;

  return c.json({
    user,
    stats: statsRows[0],
    settings: settingsRows[0],
    activeParty,
  });
});

meRoutes.get('/me/heatmap', requireAuth, async (c) => {
  const user = c.get('user')!;
  const heatmap = await computeUserHeatmap(user.id);
  return c.json({ heatmap });
});

meRoutes.get('/me/solved-cases', requireAuth, async (c) => {
  const user = c.get('user')!;
  const { limit, offset } = parsePagination(c, 20, 100);
  const page = await queryUserSolvedCases({ userId: user.id, limit, offset });
  return c.json({ cases: page.items, ...page });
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
