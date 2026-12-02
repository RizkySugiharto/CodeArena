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
  const [countRows, rows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, user.id)),
    db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, user.id))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(limit)
      .offset(offset),
  ]);
  const total = countRows[0]?.count ?? 0;
  const page = paginatedEnvelope(rows, total, limit, offset);
  return c.json({ notifications: page.items, ...page });
});

notificationsRoutes.patch('/:id/read', requireAuth, async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  const db = getDb();

  await db
    .update(schema.notifications)
    .set({ unread: false })
    .where(and(eq(schema.notifications.id, id), eq(schema.notifications.userId, user.id)));

  return c.json({ ok: true });
});

notificationsRoutes.post('/read-all', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();

  await db
    .update(schema.notifications)
    .set({ unread: false })
    .where(eq(schema.notifications.userId, user.id));

  return c.json({ ok: true });
});
