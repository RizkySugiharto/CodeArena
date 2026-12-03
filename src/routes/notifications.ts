import { Hono } from 'hono';
import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '../db/index.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';
import { paginatedEnvelope, parsePagination } from '../lib/http.js';

export const notificationsRoutes = new Hono<{ Variables: AppVariables }>();



notificationsRoutes.get('/', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();
  const { limit, offset } = parsePagination(c, 20, 50);

  const [countRows, unreadRows, rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, user.id)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.notifications)
      .where(and(eq(schema.notifications.userId, user.id), eq(schema.notifications.unread, true))),
    db
      .select({
        id: schema.notifications.id,
        userId: schema.notifications.userId,
        type: schema.notifications.type,
        color: schema.notifications.color,
        border: schema.notifications.border,
        text: schema.notifications.text,
        actionLabel: schema.notifications.actionLabel,
        targetPage: schema.notifications.targetPage,
        targetCaseId: schema.notifications.targetCaseId,
        inviteId: schema.notifications.inviteId,
        unread: schema.notifications.unread,
        createdAt: schema.notifications.createdAt,
        inviteStatus: schema.caseInvites.status,
      })
      .from(schema.notifications)
      .leftJoin(schema.caseInvites, eq(schema.notifications.inviteId, schema.caseInvites.id))
      .where(eq(schema.notifications.userId, user.id))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(limit)
      .offset(offset),
  ]);

  const total = countRows[0]?.count ?? 0;
  const unreadCount = unreadRows[0]?.count ?? 0;
  const page = paginatedEnvelope(rows, total, limit, offset);
  return c.json({ notifications: page.items, unreadCount, ...page });
});

notificationsRoutes.patch('/:id/read', requireAuth, async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const db = getDb();

  await db
    .update(schema.notifications)
    .set({ unread: false })
    .where(and(eq(schema.notifications.id, id), eq(schema.notifications.userId, user.id)));

  const [unreadRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, user.id), eq(schema.notifications.unread, true)));

  return c.json({ ok: true, unreadCount: unreadRow?.count ?? 0 });
});

notificationsRoutes.post('/read-all', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();

  await db
    .update(schema.notifications)
    .set({ unread: false })
    .where(eq(schema.notifications.userId, user.id));

  return c.json({ ok: true, unreadCount: 0 });
});
