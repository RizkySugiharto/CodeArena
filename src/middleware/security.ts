import type { MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { csrf } from 'hono/csrf';
import { secureHeaders } from 'hono/secure-headers';
import { bodyLimit } from 'hono/body-limit';
import { getEnv } from '../env.js';

export function createSecurityHeaders() {
  return secureHeaders({
    xFrameOptions: 'DENY',
    xContentTypeOptions: 'nosniff',
    referrerPolicy: 'strict-origin-when-cross-origin',
    crossOriginOpenerPolicy: 'same-origin-allow-popups',
  });
}

export function createCorsMiddleware() {
  const env = getEnv();
  const allowedOrigins = new Set<string>([env.BETTER_AUTH_URL]);
  if (env.FRONTEND_URL) allowedOrigins.add(env.FRONTEND_URL);

  return cors({
    origin: (origin) => {
      if (!origin) return env.BETTER_AUTH_URL;
      return allowedOrigins.has(origin) ? origin : '';
    },
    allowHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
    maxAge: 600,
  });
}

export function createCsrfMiddleware() {
  const env = getEnv();
  const allowedOrigins = [env.BETTER_AUTH_URL, ...(env.FRONTEND_URL ? [env.FRONTEND_URL] : [])];
  return csrf({
    origin: allowedOrigins,
  });
}

export function createBodyLimitMiddleware() {
  return bodyLimit({
    maxSize: 100 * 1024, // 100 KB max JSON body
    onError: (c) => c.json({ error: 'Payload too large (max 100 KB)' }, 413),
  });
}

interface RateBucket {
  timestamps: number[];
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
}): MiddlewareHandler {
  const buckets = new Map<string, RateBucket>();

  return async (c, next) => {
    const now = Date.now();
    const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
    const ip = forwarded || c.req.header('x-real-ip') || 'local';
    const key = `${options.keyPrefix ?? 'rl'}:${ip}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { timestamps: [] };
      buckets.set(key, bucket);
    }

    bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < options.windowMs);

    if (bucket.timestamps.length >= options.maxRequests) {
      return c.json(
        {
          error: 'Too many requests. Please slow down and try again shortly.',
          retryAfterMs: options.windowMs,
        },
        429
      );
    }

    bucket.timestamps.push(now);
    await next();
  };
}
