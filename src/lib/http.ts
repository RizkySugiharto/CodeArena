import { createHash } from 'node:crypto';
import type { Context } from 'hono';

export interface PaginationParams {
  limit: number;
  offset: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  hasMore: boolean;
  nextOffset: number;
}

export function parsePagination(
  c: Context,
  defaultLimit = 20,
  maxLimit = 100
): PaginationParams {
  const rawLimit = Number(c.req.query('limit'));
  const rawOffset = Number(c.req.query('offset'));
  const limit = Number.isFinite(rawLimit) && rawLimit > 0
    ? Math.min(maxLimit, Math.floor(rawLimit))
    : defaultLimit;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0
    ? Math.floor(rawOffset)
    : 0;
  return { limit, offset };
}

export function paginatedEnvelope<T>(
  items: T[],
  total: number,
  limit: number,
  offset: number
): PaginatedResult<T> {
  const nextOffset = offset + items.length;
  return {
    items,
    total,
    hasMore: nextOffset < total,
    nextOffset,
  };
}

export function jsonWithEtag(
  c: Context,
  payload: unknown,
  options: { cacheControl?: string; status?: 200 | 201 } = {}
) {
  const body = JSON.stringify(payload);
  const hash = createHash('sha1').update(body).digest('hex').slice(0, 16);
  const etag = `W/"${hash}"`;

  if (options.cacheControl) {
    c.header('Cache-Control', options.cacheControl);
  }
  c.header('ETag', etag);

  const ifNoneMatch = c.req.header('if-none-match');
  if (ifNoneMatch && ifNoneMatch === etag) {
    return c.body(null, 304);
  }

  return c.body(body, options.status ?? 200, {
    'Content-Type': 'application/json; charset=utf-8',
  });
}

export function formatRelativeTime(d: Date | string | null | undefined): string {
  if (!d) return 'Just now';
  const date = typeof d === 'string' ? new Date(d) : d;
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays} days ago`;
}
