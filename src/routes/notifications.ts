import { Hono } from 'hono';
import { and, desc, eq } from 'drizzle-orm';
import { getDb, schema } from '../db/index.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';

export const notificationsRoutes = new Hono<{ Variables: AppVariables }>();

notificationsRoutes.get('/', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, user.id))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(25);
  return c.json({ notifications: rows });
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
