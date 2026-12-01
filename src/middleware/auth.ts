import type { MiddlewareHandler } from 'hono';
import { eq } from 'drizzle-orm';
import { getAuth } from '../auth.js';
import { getDb, schema } from '../db/index.js';

export interface AuthUserContext {
  id: string;
  email: string;
  name: string;
  handle: string;
  image: string | null;
  bio: string;
}

export type AppVariables = {
  user: AuthUserContext | null;
};

export const attachSession: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  try {
    const auth = getAuth();
    const result = await auth.api.getSession({ headers: c.req.raw.headers });
    if (result?.user) {
      const db = getDb();
      const [row] = await db
        .select()
        .from(schema.user)
        .where(eq(schema.user.id, result.user.id))
        .limit(1);

      if (row) {
        c.set('user', {
          id: row.id,
          email: row.email,
          name: row.name,
          handle: row.handle || `@${row.email.split('@')[0]}`,
          image: row.image,
          bio: row.bio,
        });
      } else {
        c.set('user', null);
      }
    } else {
      c.set('user', null);
    }
  } catch {
    c.set('user', null);
  }
  await next();
};

export const requireAuth: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Authentication required. Please sign in with Google.' }, 401);
  }
  await next();
};
