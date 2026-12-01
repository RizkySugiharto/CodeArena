import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { desc, eq, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { getEnv, parseGeminiModels } from '../env.js';
import { getDb, schema } from '../db/index.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';

export const aiRoutes = new Hono<{ Variables: AppVariables }>();

export const explainStepSchema = z.object({
  caseId: z.string().min(1),
  caseTitle: z.string().min(1),
  stepNumber: z.number().int().min(1),
  totalSteps: z.number().int().min(1),
  line: z.number().int().min(1),
  activeCodeLine: z.string().default(''),
  code: z.string().min(1).max(30000),
  callStack: z.array(
    z.object({
      fnName: z.string(),
      locals: z.record(z.string(), z.string()),
    })
  ),
  heap: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      val: z.string(),
      next: z.string(),
      status: z.string(),
    })
  ),
  isLeaked: z.boolean().default(false),
});

export function buildAiCacheKey(
  model: string,
  payload: z.infer<typeof explainStepSchema>
): string {
  const canonical = JSON.stringify({
    model,
    caseId: payload.caseId,
    stepNumber: payload.stepNumber,
    line: payload.line,
    code: payload.code.trim(),
    callStack: payload.callStack,
    heap: payload.heap,
    isLeaked: payload.isLeaked,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export function classifyPublicAiError(err: unknown): { status: 429 | 503; message: string } {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted')
  ) {
    return {
      status: 429,
      message: 'AI step analysis is temporarily busy due to high demand. Please try again in a moment.',
    };
  }
  return {
    status: 503,
    message: 'AI step analysis is temporarily unavailable. Please try again shortly.',
  };
}

let genaiClient: GoogleGenAI | null = null;

function getGenAiClient(): GoogleGenAI {
  if (!genaiClient) {
    const env = getEnv();
    genaiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return genaiClient;
}

aiRoutes.get('/explanations', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.aiStepExplanations)
    .where(eq(schema.aiStepExplanations.userId, user.id))
    .orderBy(desc(schema.aiStepExplanations.createdAt))
    .limit(20);
  return c.json({
    explanations: rows.map((r) => ({
      id: r.id,
      caseId: r.caseId,
      caseTitle: r.caseTitle,
      stepNumber: r.stepNumber,
      totalSteps: r.totalSteps,
      line: r.line,
      isLeaked: r.isLeaked,
      cached: r.cached,
      markdown: r.markdown,
      createdAt: r.createdAt,
    })),
  });
});

aiRoutes.post('/explain-step', requireAuth, zValidator('json', explainStepSchema), async (c) => {
  const user = c.get('user')!;
  const body = c.req.valid('json');
  const env = getEnv();
  const db = getDb();
  const models = env.GEMINI_MODELS.length > 0 ? env.GEMINI_MODELS : parseGeminiModels(env.GEMINI_MODEL);

  // 1. Check PostgreSQL cache across configured models in left-to-right priority order
  for (const candidateModel of models) {
    const cacheKey = buildAiCacheKey(candidateModel, body);
    const [cachedRow] = await db
      .select()
      .from(schema.aiExplanationCache)
      .where(eq(schema.aiExplanationCache.cacheKey, cacheKey))
      .limit(1);

    if (cachedRow) {
      await db
        .update(schema.aiExplanationCache)
        .set({
          hitCount: sql`${schema.aiExplanationCache.hitCount} + 1`,
          lastAccessedAt: new Date(),
        })
        .where(eq(schema.aiExplanationCache.cacheKey, cacheKey));

      const historyId = `ai_exp_${nanoid(10)}`;
      await db.insert(schema.aiStepExplanations).values({
        id: historyId,
        userId: user.id,
        caseId: body.caseId,
        caseTitle: body.caseTitle,
        stepNumber: body.stepNumber,
        totalSteps: body.totalSteps,
        line: body.line,
        isLeaked: body.isLeaked,
        model: candidateModel,
        cached: true,
        markdown: cachedRow.markdown,
      });

      return c.json({
        id: historyId,
        caseId: body.caseId,
        caseTitle: body.caseTitle,
        stepNumber: body.stepNumber,
        totalSteps: body.totalSteps,
        line: body.line,
        isLeaked: body.isLeaked,
        cached: true,
        markdown: cachedRow.markdown,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      });
    }
  }

  // 2. Live generation: iterate through comma-separated GEMINI_MODEL strictly left-to-right
  const prompt = [
    `You are CodeArena's concise Forensic Memory & Algorithm Debugger AI.`,
    `Explain ONLY what is happening at Execution Step ${body.stepNumber} of ${body.totalSteps} (Line ${body.line}) for case "${body.caseTitle}".`,
    `Do NOT give away the full final solution code. Guide the learner by explaining the exact variable/pointer mutation, Call Stack state, and Heap reachability.`,
    ``,
    `### Active Line (${body.line})`,
    `\`\`\`javascript\n${body.activeCodeLine}\n\`\`\``,
    ``,
    `### Full Code`,
    `\`\`\`javascript\n${body.code}\n\`\`\``,
    ``,
    `### Call Stack`,
    JSON.stringify(body.callStack, null, 2),
    ``,
    `### Heap Memory Graph`,
    JSON.stringify(body.heap, null, 2),
    ``,
    `### Leak Detected: ${body.isLeaked ? 'YES' : 'NO'}`,
    ``,
    `Respond in clean Markdown with short headings (## Forensic Step Analysis, ### Call Stack & Variables, ### Heap & Memory Status, ### Next Debugging Hint).`,
  ].join('\n');

  const ai = getGenAiClient();
  let lastErr: unknown = null;
  let generatedMarkdown = '';
  let usedModel = models[0];

  for (const candidateModel of models) {
    try {
      const response = await ai.models.generateContent({
        model: candidateModel,
        contents: prompt,
      });
      const text = (response.text || '').trim();
      if (text) {
        generatedMarkdown = text;
        usedModel = candidateModel;
        break;
      }
      lastErr = new Error('Empty upstream AI response');
    } catch (err) {
      lastErr = err;
      // Log full diagnostic internally on server; never leak upstream JSON or model names to client
      console.error(
        `[CodeArena AI] Model attempt failed (${candidateModel}):`,
        err instanceof Error ? err.message : 'unknown error'
      );
    }
  }

  if (!generatedMarkdown) {
    const safeError = classifyPublicAiError(lastErr);
    return c.json({ error: safeError.message }, safeError.status);
  }

  const cacheKey = buildAiCacheKey(usedModel, body);

  // 3. Persist in shared cache + user history
  await db
    .insert(schema.aiExplanationCache)
    .values({
      cacheKey,
      model: usedModel,
      caseId: body.caseId,
      stepNumber: body.stepNumber,
      lineNumber: body.line,
      markdown: generatedMarkdown,
      hitCount: 1,
    })
    .onConflictDoUpdate({
      target: schema.aiExplanationCache.cacheKey,
      set: {
        markdown: generatedMarkdown,
        lastAccessedAt: new Date(),
      },
    });

  const historyId = `ai_exp_${nanoid(10)}`;
  await db.insert(schema.aiStepExplanations).values({
    id: historyId,
    userId: user.id,
    caseId: body.caseId,
    caseTitle: body.caseTitle,
    stepNumber: body.stepNumber,
    totalSteps: body.totalSteps,
    line: body.line,
    isLeaked: body.isLeaked,
    model: usedModel,
    cached: false,
    markdown: generatedMarkdown,
  });

  return c.json({
    id: historyId,
    caseId: body.caseId,
    caseTitle: body.caseTitle,
    stepNumber: body.stepNumber,
    totalSteps: body.totalSteps,
    line: body.line,
    isLeaked: body.isLeaked,
    cached: false,
    markdown: generatedMarkdown,
    timestamp: new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  });
});
