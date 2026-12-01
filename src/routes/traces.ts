import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { getDb, schema } from '../db/index.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';

export const tracesRoutes = new Hono<{ Variables: AppVariables }>();

const createTraceSchema = z.object({
  fileName: z.string().min(1).max(120),
  caseId: z.string().min(1),
  language: z.string().default('JavaScript'),
  step: z.number().int().min(0),
  maxSteps: z.number().int().min(1),
  code: z.string().min(1).max(30000),
  isLeaked: z.boolean().default(false),
});

tracesRoutes.get('/:id', async (c) => {
  const id = c.req.param('id');
  const db = getDb();
  const [trace] = await db
    .select()
    .from(schema.sharedTraces)
    .where(eq(schema.sharedTraces.id, id))
    .limit(1);

  if (!trace) return c.json({ error: 'Trace snapshot not found' }, 404);
  return c.json({ trace });
});

tracesRoutes.post('/', requireAuth, zValidator('json', createTraceSchema), async (c) => {
  const user = c.get('user')!;
  const body = c.req.valid('json');
  const db = getDb();
  const id = `tr_${nanoid(6).toLowerCase()}`;

  const [created] = await db
    .insert(schema.sharedTraces)
    .values({
      id,
      authorHandle: user.handle,
      language: body.language,
      fileName: body.fileName,
      caseId: body.caseId,
      step: body.step,
      maxSteps: body.maxSteps,
      code: body.code,
      isLeaked: body.isLeaked,
    })
    .returning();

  return c.json({ trace: created }, 201);
});
