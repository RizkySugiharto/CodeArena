import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { getCookie, setCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import { bodyLimit } from 'hono/body-limit';
import { getEnv } from '../env.js';

export const CSRF_COOKIE_NAME = 'ca_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const LEAKY_HEADERS = [
  'x-powered-by',
  'server',
  'x-aspnet-version',
  'x-aspnetmvc-version',
  'x-generator',
  'via',
];

export function getAllowedOrigins(): Set<string> {
  const env = getEnv();
  const origins = new Set<string>();
  const addOrigin = (raw?: string) => {
    if (!raw) return;
    try {
      origins.add(new URL(raw).origin);
    } catch {
      // ignore malformed
    }
  };
  addOrigin(env.BETTER_AUTH_URL);
  addOrigin(env.FRONTEND_URL);
  if (process.env.VERCEL_URL) {
    addOrigin(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    addOrigin(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  return origins;
}

export function createSecurityHeaders(): MiddlewareHandler {
  const baseSecure = secureHeaders({
    xFrameOptions: 'DENY',
    xContentTypeOptions: 'nosniff',
    referrerPolicy: 'strict-origin-when-cross-origin',
    crossOriginOpenerPolicy: 'same-origin-allow-popups',
    crossOriginResourcePolicy: 'same-origin',
    strictTransportSecurity: 'max-age=31536000; includeSubDomains; preload',
    xDownloadOptions: 'noopen',
    xPermittedCrossDomainPolicies: 'none',
    permissionsPolicy: {
      camera: [],
      microphone: [],
      geolocation: [],
      payment: [],
      usb: [],
    },
  });

  return async (c, next) => {
    await baseSecure(c, next);
    // Strip framework/server/provider fingerprinting headers
    for (const h of LEAKY_HEADERS) {
      c.res.headers.delete(h);
    }
  };
}

export function createCorsMiddleware(): MiddlewareHandler {
  const allowedOrigins = getAllowedOrigins();

  return async (c, next) => {
    c.header('Vary', 'Origin');
    return cors({
      origin: (origin) => {
        if (!origin) return '';
        return allowedOrigins.has(origin) ? origin : '';
      },
      allowHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-CSRF-Token'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      credentials: true,
      maxAge: 600,
    })(c, next);
  };
}

export function ensureCsrfCookieMiddleware(): MiddlewareHandler {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  return async (c, next) => {
    const existing = getCookie(c, CSRF_COOKIE_NAME);
    if (!existing || existing.length < 32) {
      const token = randomBytes(32).toString('hex');
      setCookie(c, CSRF_COOKIE_NAME, token, {
        path: '/',
        httpOnly: false, // readable by same-origin JS for double-submit X-CSRF-Token header
        sameSite: 'Lax',
        secure: isProd,
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    await next();
  };
}

function timingSafeEqualsStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function verifyCsrfRequest(input: {
  method: string;
  origin?: string | null;
  referer?: string | null;
  secFetchSite?: string | null;
  csrfCookie?: string | null;
  csrfHeader?: string | null;
  allowedOrigins: Set<string>;
}): { ok: boolean; reason?: string } {
  const method = input.method.toUpperCase();
  if (SAFE_METHODS.has(method)) return { ok: true };

  // 1. Block explicit cross-site fetches
  if (input.secFetchSite && input.secFetchSite.toLowerCase() === 'cross-site') {
    return { ok: false, reason: 'Cross-site request blocked by CSRF protection.' };
  }

  // 2. Verify Origin (or Referer origin fallback) against strict allowlist
  let reqOrigin: string | null = null;
  if (input.origin) {
    try {
      reqOrigin = new URL(input.origin).origin;
    } catch {
      return { ok: false, reason: 'Invalid Origin header.' };
    }
  } else if (input.referer) {
    try {
      reqOrigin = new URL(input.referer).origin;
    } catch {
      return { ok: false, reason: 'Invalid Referer header.' };
    }
  }

  if (!reqOrigin || !input.allowedOrigins.has(reqOrigin)) {
    return { ok: false, reason: 'Origin not allowed by CSRF policy.' };
  }

  // 3. Double-submit CSRF cookie/header verification
  const cookieToken = (input.csrfCookie || '').trim();
  const headerToken = (input.csrfHeader || '').trim();
  if (!cookieToken || !headerToken || !timingSafeEqualsStr(cookieToken, headerToken)) {
    return { ok: false, reason: 'Missing or invalid CSRF token.' };
  }

  return { ok: true };
}

export function createCsrfMiddleware(): MiddlewareHandler {
  const allowedOrigins = getAllowedOrigins();

  return async (c, next) => {
    const check = verifyCsrfRequest({
      method: c.req.method,
      origin: c.req.header('origin'),
      referer: c.req.header('referer'),
      secFetchSite: c.req.header('sec-fetch-site'),
      csrfCookie: getCookie(c, CSRF_COOKIE_NAME),
      csrfHeader: c.req.header(CSRF_HEADER_NAME),
      allowedOrigins,
    });

    if (!check.ok) {
      return c.json({ error: check.reason || 'CSRF validation failed.' }, 403);
    }

    await next();
  };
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
