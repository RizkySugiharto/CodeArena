import 'dotenv/config';
import { z } from 'zod';

export function parseGeminiModels(raw: string): string[] {
  const models = String(raw || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return Array.from(new Set(models));
}

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  FRONTEND_URL: z.string().url().optional(),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL (Supabase PostgreSQL connection string) is required'),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  BETTER_AUTH_URL: z
    .string()
    .url('BETTER_AUTH_URL must be a valid URL (e.g. http://localhost:3000)'),
  GOOGLE_CLIENT_ID: z
    .string()
    .min(1, 'GOOGLE_CLIENT_ID is required in .env'),
  GOOGLE_CLIENT_SECRET: z
    .string()
    .min(1, 'GOOGLE_CLIENT_SECRET is required in .env'),
  GITHUB_CLIENT_ID: z
    .string()
    .min(1, 'GITHUB_CLIENT_ID is required in .env'),
  GITHUB_CLIENT_SECRET: z
    .string()
    .min(1, 'GITHUB_CLIENT_SECRET is required in .env'),
  GEMINI_API_KEY: z
    .string()
    .min(1, 'GEMINI_API_KEY is required in .env'),
  GEMINI_MODEL: z
    .string()
    .min(1, 'GEMINI_MODEL is required in .env (comma-separated list supported, e.g. gemini-2.5-flash,gemini-2.0-flash)')
    .refine(
      (val) => parseGeminiModels(val).length > 0,
      'GEMINI_MODEL must include at least one non-empty model name'
    ),
});

export type AppEnv = z.infer<typeof envSchema> & {
  GEMINI_MODELS: string[];
};

export function parseEnv(raw: Record<string, string | undefined> = process.env): AppEnv {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(
      `[CodeArena] Invalid or missing required environment variables in .env:\n${details}`
    );
  }
  return {
    ...result.data,
    GEMINI_MODELS: parseGeminiModels(result.data.GEMINI_MODEL),
  };
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}
