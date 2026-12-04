import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { etag } from 'hono/etag';
import { serveStatic } from '@hono/node-server/serve-static';
import { getAuth } from './auth.js';
import {
  createBodyLimitMiddleware,
  createCorsMiddleware,
  createCsrfMiddleware,
  createRateLimiter,
  createSecurityHeaders,
  ensureCsrfCookieMiddleware,
} from './middleware/security.js';
import { attachSession, type AppVariables } from './middleware/auth.js';
import { bootstrapRoutes } from './routes/bootstrap.js';
import { meRoutes } from './routes/me.js';
import { casesRoutes } from './routes/cases.js';
import { lessonsRoutes } from './routes/lessons.js';
import { partiesRoutes } from './routes/parties.js';
import { tracesRoutes } from './routes/traces.js';
import { notificationsRoutes } from './routes/notifications.js';
import { pagesRoutes } from './routes/pages.js';

export const PAGE_ROUTES: Record<string, string> = {
  '/': 'index.html',
  '/login': 'login.html',
  '/cases': 'cases.html',
  '/case-overview': 'case-overview.html',
  '/arena': 'arena.html',
  '/case-results': 'case-results.html',
  '/lessons': 'lessons.html',
  '/lesson-overview': 'lesson-overview.html',
  '/lesson-player': 'lesson-player.html',
  '/party': 'party.html',
  '/party-lobby': 'party-lobby.html',
  '/party-results': 'party-results.html',
  '/studio': 'studio.html',
  '/studio/cases/new': 'studio-case-editor.html',
  '/studio/lessons/new': 'studio-lesson-editor.html',
  '/trace': 'trace.html',
  '/invite': 'invite.html',
  '/stats': 'stats.html',
  '/settings': 'settings.html',
  '/docs': 'docs.html',
  '/404': '404.html',
};

const htmlCache = new Map<string, string>();
const vendorCache = new Map<string, Buffer>();
const isProd = process.env.NODE_ENV === 'production';

async function serveHtmlFile(fileName: string) {
  if (isProd) {
    const cached = htmlCache.get(fileName);
    if (cached) return cached;
  }
  const content = await readFile(join(process.cwd(), 'public', fileName), 'utf-8');
  if (isProd) htmlCache.set(fileName, content);
  return content;
}

export function createApp() {
  const app = new Hono<{ Variables: AppVariables }>();

  // Gzip/Brotli compression for HTML, JS, CSS, and JSON payloads (skip SSE streams)
  app.use('*', async (c, next) => {
    if (c.req.path.endsWith('/stream')) {
      return next();
    }
    return compress()(c, next);
  });

  // Global security headers & double-submit CSRF cookie issuance
  app.use('*', createSecurityHeaders());
  app.use('*', ensureCsrfCookieMiddleware());

  // API security middleware
  app.use('/api/*', createCorsMiddleware());
  app.use('/api/v1/*', createCsrfMiddleware());
  app.use('/api/v1/*', createBodyLimitMiddleware());
  app.use(
    '/api/v1/*',
    createRateLimiter({ windowMs: 60_000, maxRequests: 120, keyPrefix: 'api' })
  );

  // Healthcheck
  app.get('/api/health', (c) =>
    c.json({
      status: 'ok',
      service: 'codearena-hono-fullstack',
      timestamp: new Date().toISOString(),
    })
  );

  // Better Auth Google OAuth 2.0 routes (/api/auth/*)
  app.on(['POST', 'GET'], '/api/auth/*', (c) => {
    const auth = getAuth();
    return auth.handler(c.req.raw);
  });

  // Attach authenticated user session to all /api/v1/* routes
  app.use('/api/v1/*', attachSession);

  // ETag (304 Not Modified) & private SWR Cache-Control on GET /api/v1/* (skip SSE streams)
  const etagMiddleware = etag({ weak: true });
  app.use('/api/v1/*', async (c, next) => {
    if (c.req.method !== 'GET' || c.req.path.endsWith('/stream')) {
      return next();
    }
    await etagMiddleware(c, next);
    const p = c.req.path;
    if (
      !c.res.headers.has('Cache-Control') &&
      (p.startsWith('/api/v1/cases') || p.startsWith('/api/v1/lessons') || p.startsWith('/api/v1/pages'))
    ) {
      c.header('Cache-Control', 'private, max-age=15, stale-while-revalidate=60');
    }
  });

  // Mount /api/v1/* REST & SSE routes
  app.route('/api/v1/bootstrap', bootstrapRoutes);
  app.route('/api/v1', meRoutes);
  app.route('/api/v1/cases', casesRoutes);
  app.route('/api/v1/lessons', lessonsRoutes);
  app.route('/api/v1/parties', partiesRoutes);
  app.route('/api/v1/traces', tracesRoutes);
  app.route('/api/v1/notifications', notificationsRoutes);
  app.route('/api/v1/pages', pagesRoutes);

  // Clean multi-page HTML routes -> dedicated public/*.html pages
  for (const [routePath, htmlFile] of Object.entries(PAGE_ROUTES)) {
    app.get(routePath, async (c) => {
      const html = await serveHtmlFile(htmlFile);
      c.header('Cache-Control', isProd ? 'public, max-age=60, stale-while-revalidate=300' : 'no-cache');
      return c.html(html);
    });
  }

  // Dynamic permalink route for shared traces (/trace/:id)
  app.get('/trace/:id', async (c) => {
    const html = await serveHtmlFile('trace.html');
    return c.html(html);
  });

  // Dynamic routes for dedicated Creator Studio Case & Lesson Editors
  app.get('/studio/cases/:id/edit', async (c) => {
    const html = await serveHtmlFile('studio-case-editor.html');
    c.header('Cache-Control', isProd ? 'public, max-age=60, stale-while-revalidate=300' : 'no-cache');
    return c.html(html);
  });

  app.get('/studio/lessons/:id/edit', async (c) => {
    const html = await serveHtmlFile('studio-lesson-editor.html');
    c.header('Cache-Control', isProd ? 'public, max-age=60, stale-while-revalidate=300' : 'no-cache');
    return c.html(html);
  });


  // Serve real compiler & AST parser browser bundles directly from node_modules
  // Supports npm, pnpm (.pnpm store), and yarn via createRequire + cwd fallback.
  const nodeRequire = createRequire(import.meta.url);
  const resolveVendorBundle = (
    pkgName: string,
    relPaths: string[],
    extFallback?: string
  ): string | null => {
    const candidates: string[] = [];
    const distDirs: string[] = [];
    try {
      const entry = nodeRequire.resolve(pkgName);
      const entryDir = dirname(entry);
      distDirs.push(entryDir, join(entryDir, '..'), join(entryDir, '..', 'dist'));
      for (const relPath of relPaths) {
        candidates.push(join(entryDir, basename(relPath)));
        candidates.push(join(entryDir, relPath));
        candidates.push(join(entryDir, '..', relPath));
      }
      if (!extFallback && entry.endsWith('.js')) {
        candidates.push(entry);
      }
    } catch {
      // package not installed or not resolvable from module graph
    }
    const cwdPkgDir = join(process.cwd(), 'node_modules', pkgName);
    distDirs.push(join(cwdPkgDir, 'dist'), cwdPkgDir);
    for (const relPath of relPaths) {
      candidates.push(join(cwdPkgDir, relPath));
    }
    for (const candidate of candidates) {
      if (existsSync(candidate)) return candidate;
    }
    if (extFallback) {
      for (const dir of distDirs) {
        try {
          if (!existsSync(dir)) continue;
          const match = readdirSync(dir).find((f) => f.endsWith(extFallback));
          if (match) return join(dir, match);
        } catch {
          // ignore unreadable candidate directory
        }
      }
    }
    return null;
  };

  const VENDOR_SPECS: Record<
    string,
    { pkg: string; rels: string[]; contentType: string; extFallback?: string }
  > = {
    'acorn.js': {
      pkg: 'acorn',
      rels: [join('dist', 'acorn.js')],
      contentType: 'application/javascript; charset=utf-8',
    },
    'typescript.js': {
      pkg: 'typescript',
      rels: [join('lib', 'typescript.js')],
      contentType: 'application/javascript; charset=utf-8',
    },
    'wasmoon.js': {
      pkg: 'wasmoon',
      rels: [join('dist', 'index.js'), join('dist', 'wasmoon.js'), 'index.js'],
      contentType: 'application/javascript; charset=utf-8',
    },
    'wasmoon.wasm': {
      pkg: 'wasmoon',
      rels: [join('dist', 'glue.wasm'), join('dist', 'wasmoon.wasm'), 'glue.wasm'],
      contentType: 'application/wasm',
      extFallback: '.wasm',
    },
  };

  app.get('/vendor/:file', async (c) => {
    const file = c.req.param('file');
    const spec = VENDOR_SPECS[file];
    if (!spec) {
      return c.json({ error: 'Vendor asset not found' }, 404);
    }
    const targetPath = resolveVendorBundle(spec.pkg, spec.rels, spec.extFallback);
    if (!targetPath) {
      return c.json(
        { error: `Vendor bundle ${file} unavailable. Run npm install or pnpm install.` },
        404
      );
    }
    try {
      let content = vendorCache.get(file);
      if (!content) {
        content = await readFile(targetPath);
        vendorCache.set(file, content);
      }
      return c.body(new Uint8Array(content), 200, {
        'Content-Type': spec.contentType,
        'Cache-Control': 'public, max-age=604800, immutable',
      });
    } catch {
      return c.json({ error: `Failed to read vendor bundle ${file}.` }, 500);
    }
  });

  // Cache headers for static assets in ./public
  app.use('/*', async (c, next) => {
    await next();
    const p = c.req.path;
    if (p.endsWith('.js') || p.endsWith('.css') || p.endsWith('.svg') || p.endsWith('.png') || p.endsWith('.ico')) {
      if (!c.res.headers.has('Cache-Control')) {
        c.header('Cache-Control', isProd ? 'public, max-age=3600, stale-while-revalidate=86400' : 'no-cache');
      }
    }
  });

  // Serve static assets & direct .html files from ./public
  app.use('/*', serveStatic({ root: './public' }));

  // 404 fallback
  app.get('*', async (c) => {
    if (c.req.path.startsWith('/api/')) {
      return c.json({ error: 'API route not found' }, 404);
    }
    const html = await serveHtmlFile('404.html');
    return c.html(html, 404);
  });

  app.onError((err, c) => {
    console.error('[CodeArena Error]', err);
    const rawMsg = err?.message || 'Internal server error';
    const isSqlError = rawMsg.startsWith('Failed query:');
    const safeMsg = isProd || isSqlError
      ? 'A server database error occurred. Please try again shortly.'
      : rawMsg;
    return c.json({ error: safeMsg }, 500);
  });

  return app;
}

const app = createApp();
export default app;
