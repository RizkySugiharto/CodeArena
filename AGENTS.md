# AGENTS.md — CodeArena Engineering Guide

This document is the authoritative operating manual for AI coding agents and engineers working on **CodeArena** (*Horizon 2026 — Interactive Digital Learning Platform via Visualization & Simulation*). Follow every architectural invariant, security boundary, and workflow rule below.

---

## 1. Project Overview & Tech Stack

**CodeArena** is a visual memory/call-stack debugger, solo training dojo (Codewars-style), interactive lesson player, Creator Studio, and real-time 1v1–5v5 Party Battle platform.

* **Backend:** Hono v4 (`hono@^4.13.23`) on Node.js (`>=22.0.0`, ESM, TypeScript `^5.9.3`), served via `@hono/node-server` locally and deployable to Vercel (`vercel.json`).
* **Database:** PostgreSQL (Supabase / Neon) via Drizzle ORM (`drizzle-orm@^0.45.4`) and `postgres` driver (`prepare: false` for PgBouncer transaction pooler compatibility).
* **Auth & Security:** Better Auth (`better-auth@^1.7.29`) with Google & GitHub OAuth 2.0, HttpOnly session cookies, CSRF double-submit token (`ca_csrf` cookie + `X-CSRF-Token` header), Zod v4 validation (`@hono/zod-validator`), rate limiting, and `secureHeaders()`.
* **Realtime:** Hono `streamSSE` (`src/realtime/partyBus.ts`) for live Party Waiting Room sync (team swaps, readiness, match start, and text/emoji chat).
* **Frontend:** Multi-page application (`public/*.html`) powered by vanilla JS (`public/app.js`, `public/api-bridge.js`, `public/assets/api.js`), Tailwind CSS, Monaco Editor (`public/ide-editor.js`), and page-aware Hacker Terminal skeletons (`public/skeleton.js`).
* **Client-Side Execution & Visual Debugger (Zero Server-Side RCE):**
  * **JavaScript:** Acorn ES2022 AST instrumenter (`public/worker.js`)
  * **TypeScript:** TypeScript 5.9 `transpileModule` + Acorn AST (`public/worker.js`)
  * **Python:** CPython 3.12 WASM (Pyodide) + `sys.settrace` (`public/worker.js`)
  * **C++17:** Real LLVM Clang (`-cc1`) + LLD (`wasm-ld`) WASM + precompiled `prelude.pch` + token/scope-aware source instrumenter (`public/cpp-worker.js`)
  * **Lua 5.4:** Real C Lua 5.4 WebAssembly (`wasmoon` served strictly from local `/vendor/wasmoon.js` + `/vendor/wasmoon.wasm` with `application/wasm` MIME and zero CDN fallback) + native `debug.sethook("cl")` + line-preserving `return`/tail-call instrumenter + 1-based sequence/matrix visualizer & BFS leak / DFS cycle detection (`public/lua-worker.js`)

---

## 2. Repository Map

```text
├── src/
│   ├── index.ts                 # Local Node.js server entrypoint
│   ├── app.ts                   # Hono app, global security middleware, /vendor/* & static serving
│   ├── env.ts                   # Zod-validated environment config (incl. comma-separated GEMINI_MODEL)
│   ├── auth.ts                  # Better Auth setup + first-login auto-bind for pending email invites
│   ├── db/
│   │   ├── index.ts             # Pure PostgreSQL / Drizzle connection (getDb, closeDb)
│   │   ├── schema.ts            # Drizzle PostgreSQL schema (users, cases, case_invites, drafts, etc.)
│   │   ├── push.ts              # Idempotent SQL migration runner for supabase/schema.sql
│   │   ├── seed.ts              # Production-scale seeder (cases, lessons, traces, parties)
│   │   └── reset.ts             # Database reset utility
│   ├── lib/
│   │   ├── queries.ts           # SQL queries: tab-filtered cases, tabCounts, checkPrivateCaseAccess
│   │   ├── http.ts              # Pagination, ETag caching, response helpers
│   │   ├── pointerPatcher.ts    # Crime Scene surgical pointer patching logic
│   │   └── testkit.ts           # @code-arena/testkit server-side helpers
│   ├── middleware/
│   │   ├── auth.ts              # Session extraction & requireAuth guard
│   │   └── security.ts          # Rate limiters, CSRF, security headers
│   ├── realtime/
│   │   └── partyBus.ts          # In-memory SSE pub/sub bus per party room code
│   └── routes/
│       ├── cases.ts             # /api/v1/cases/* (1-call bootstrap, tabs, private invites, submit)
│       ├── lessons.ts           # /api/v1/lessons/*
│       ├── parties.ts           # /api/v1/parties/* (CRUD, ready check, SSE stream, chat)
│       ├── notifications.ts     # /api/v1/notifications (enriched with live inviteStatus)
│       ├── traces.ts            # /api/v1/traces/* (shared read-only trace permalinks)
│       ├── me.ts                # /api/v1/me/* (profile, stats, 26-week heatmap, settings)
│       ├── bootstrap.ts         # Session bundle loader
│       └── pages.ts             # Clean URL MPA HTML route mapping
├── public/
│   ├── *.html                   # MPA entrypoints (index, cases, arena, lessons, party, studio, invite, etc.)
│   ├── app.js                   # View renderers, UI state, modals, drawers, IDE & playback handlers
│   ├── api-bridge.js            # Page bootloaders, API wiring, worker orchestration, SSE client
│   ├── assets/api.js            # Fetch client (CSRF, AbortSignal, GET coalescing)
│   ├── worker.js                # Isolated Web Worker for JS, TS, Python (Pyodide), & TestKit validation
│   ├── cpp-worker.js            # Isolated Web Worker for C++17 (Clang/LLD WASM + source instrumenter)
│   ├── visualizer.js            # SVG Heap/Pointer Graph (renderHeapSvg), Variable Debugger, Call Stack
│   ├── ide-editor.js            # Monaco Editor wrapper, live trace-line decorations, diagnostics
│   ├── intellisense.js          # 3-source real completion engine (prototype + AST + live trace shapes)
│   ├── pointer-patcher.js       # Client-side Crime Scene drag-to-patch helper
│   ├── testkit.js               # Codewars-style Basic/Complex/Random test generator runtime
│   └── skeleton.js              # Instant page-aware Hacker Terminal loading skeletons
├── supabase/schema.sql          # Canonical idempotent PostgreSQL DDL
├── drizzle.config.ts            # Drizzle config (schemaFilter: ['public'])
└── tests/app.test.ts            # Node native test runner regression suite
```

---

## 3. Development & Verification Commands

```bash
npm install          # Install dependencies
npm run db:push      # Apply supabase/schema.sql idempotently via src/db/push.ts
npm run db:seed      # Seed cases, lessons, traces, and parties
npm run typecheck    # Strict TypeScript check (tsc --noEmit)
npm test             # Run Node test suite (tests/app.test.ts)
npm run dev          # Start local dev server (tsx watch)
npm run build        # Compile TypeScript to dist/
```

### Required Environment Variables (`.env`)
* `DATABASE_URL` — PostgreSQL connection string (works with Supabase Direct `:5432` and PgBouncer `:6543`).
* `BETTER_AUTH_SECRET` — 32+ byte random secret.
* `BETTER_AUTH_URL` — Base URL (e.g., `http://localhost:3000` or Vercel production URL).
* `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` — Google OAuth 2.0 credentials.
* `GITHUB_CLIENT_ID` & `GITHUB_CLIENT_SECRET` — GitHub OAuth credentials.
* `GEMINI_API_KEY` *(optional)* & `GEMINI_MODEL` *(optional, comma-separated left-to-right fallback list)*.

---

## 4. Non-Negotiable Engineering Invariants

### A. Security & Access Control
1. **Zero Server-Side Code Execution (No RCE):** NEVER execute untrusted user code with `eval()`, `new Function()`, or `node:vm` inside `src/`. All user code compilation, test execution, and step tracing MUST remain strictly client-side inside `public/worker.js` and `public/cpp-worker.js` with `importScripts` locked down.
2. **Zero-IDOR Private Case Enforcement:** Every case read/write endpoint (`GET /:idOrSlug`, `select-language`, `draft`, `submit`, `solutions`, `traces`) MUST enforce `PUBLIC || creator || ACCEPTED invite` via `checkPrivateCaseAccess()` in `src/lib/queries.ts`.
   * A `PENDING` invite MUST NOT grant access to `starterCode`, `solutionCode`, or `tests`—return `403` with `code: 'PENDING_INVITE'` and non-sensitive preview metadata only.
   * Strip `inviteCode` from `PRIVATE` cases in list responses unless `creatorId === user.id`.
   * Rate-limit `/api/v1/cases/invites/preview/:code` and `/api/v1/cases/join/:code`.
3. **Zero-Leak Error Responses:** Never return raw SQL queries, bind parameters, stack traces, upstream Gemini JSON, or `.env` hints in HTTP responses. Log full errors server-side and return clean, generic messages to the client.
4. **No Runtime DDL Migrations:** Do not run `ALTER TABLE` or `CREATE INDEX` inside API request handlers. Keep `src/db/schema.ts` and `supabase/schema.sql` in sync and apply changes strictly via `npm run db:push`.
   * *Note:* `npm run db:push` uses `src/db/push.ts` intentionally to bypass a known `drizzle-kit` Supabase `pg_constraint` introspection crash.

### B. API & Data-Fetching Contracts
1. **`/cases` Single-Request Load:** Initial load of `public/cases.html` MUST issue **1 single API call**: `GET /api/v1/cases?tab=<tab>&include=bootstrap&...` returning `{ cases, total, tabCounts, recommendedCase, session, viewer, unreadNotificationCount }`.
   * Subsequent tab/filter changes call `GET /api/v1/cases?tab=<tab>&q=...&difficulty=...&language=...` (without `include=bootstrap`) using `AbortController` to cancel stale requests and `history.replaceState` to sync `?tab=`.
   * **NEVER** re-introduce `GET /api/v1/cases/invites/received` or `listReceivedInvites`. Embedded `invite` metadata is returned directly by `GET /api/v1/cases?tab=invited` and `GET /api/v1/notifications`.
   * **NEVER** add a "Create Case" button to `/cases`. Case authoring lives exclusively in `/studio`.
2. **Private Invite Lifecycle:**
   * Direct invites (`POST /api/v1/cases/:id/invite`) support `@handle` (404 if unknown) and email (pre-invite stored with `invitee_user_id = null` and auto-bound on first OAuth sign-in in `src/auth.ts`). Enforce `user_settings.allow_invites !== 'NONE'` (`403`), block self-invites (`400`), cap active invites at `100`, and cleanly upsert `DECLINED`/`REVOKED` rows back to `PENDING` on re-invite.
   * Shareable code redemption (`POST /api/v1/cases/join/:code`) MUST run in a row-locked (`FOR UPDATE`) transaction validating `visibility = 'PRIVATE'`, `invite_expires_at`, and `invite_uses_count < invite_max_uses`, incrementing `invite_uses_count`, and upserting a durable `ACCEPTED` grant (`source = 'CODE'`).
   * Code rotation (`PATCH /api/v1/cases/:id/invite-settings` with `rotateCode: true`) resets `invite_uses_count = 0` while preserving `invite_expires_at`, `invite_max_uses`, and all existing `ACCEPTED` grants.
   * Invitee response (`POST /api/v1/cases/invites/:inviteId/respond`) atomically updates `case_invites.status` and marks the matching notification `unread = false`.
3. **Notification Drawer Reload:** The Refresh icon button in `renderDrawer()` MUST fetch **only** `GET /api/v1/notifications?limit=20&offset=0` with an in-flight lock (`notificationsRefreshing`), updating both the drawer list and navbar unread badge in place.
4. **Party Room Business Rules:**
   * Only `PUBLIC` cases may be selected or launched in Party rooms (enforced in `POST /api/v1/parties`, `PATCH /api/v1/parties/:code`, and the Party Case Explorer modal).
   * Starting a match (`POST /api/v1/parties/:code/start`) requires **at least 1 player on both Team Alpha and Team Bravo** AND **100% of joined players ready**.
   * Sending a chat message via Enter or Send MUST clear the input field and `state.partyChatDraft` synchronously before the async POST.

### C. Multi-Language Compiler, Stepper & Visualizer Invariants
1. **Unified `TraceStep[]` Contract:** All 4 languages (JS, TS, Python, C++) MUST emit the exact same `TraceStep` shape consumed by `public/visualizer.js`:
   * `variables[]`: `{ name, kind: 'primitive' | 'array' | 'matrix' | 'map' | 'set' | 'pointer' | 'object', type, value, rawValue, prevValue, mutated, scope, items?, rows?, entries?, setItems?, refId? }`
   * `callStack[]`: active frames (top-of-stack first) with `locals` and `typedLocals`
   * `heap[]` & `edges[]`: live `ListNode` (`next`/`prev`), `TreeNode` (`left`/`right`), and freed nodes with real reachability `isLeaked`, `leakedAddresses`, and `cycleAddresses`
   * **Return Value & Top-Level Variable Tracking:** Every `return` statement in JS, TS, Python, and C++ MUST record `return: <value>` inside the active function's Call Stack frame and Variable Debugger before exiting, and top-level/module-level variables declared in the editor MUST be tracked (`scope: 'outer'`).
2. **C++17 WASM (`public/cpp-worker.js`) Pitfalls — DO NOT REGRESS:**
   * `wasm-clang` invokes `clang -cc1` directly (not the `clang` driver) and ships `libc++` without C++ exceptions. **NEVER** pass `-fexceptions`, `-fcxx-exceptions`, or `-fno-exceptions` to `-cc1`, and **NEVER** emit `try`/`catch`/`throw` in `CA_CPP_PRELUDE` or generated `main()`. Use the WASI-safe `std::cout << "__CA_ERR__..." << std::flush; std::exit(0);` step-limit guard (`MAX_STEPS = 1000`).
   * `wasm-clang/shared.js` does not implement `wasi_unstable.clock_time_get`. **NEVER** emit `std::clock()` or `<chrono>` in the generated test harness—time tests host-side in `hostWrite` via `__CA_TSTART__` / `__CA_TEST__` + `performance.now()`, and keep the `App.prototype.clock_time_get` / `clock_res_get` polyfill installed for user code.
3. **Visualizer Exports (`public/visualizer.js`):**
   * Exported functions are `renderVariableDebugger`, `renderStackAndVars`, and `renderHeapSvg` (NEVER call `renderHeapGraph`).
   * Object/Map/Pointer entries in `renderVariableDebugger` must stay compact (`inline-flex w-fit` chips), not stretched across full-width grid columns.
4. **IDE & Page Sync (`public/ide-editor.js`, `public/app.js`, `public/api-bridge.js`):**
   * Pass `data-ca-trace-line` on inline and expanded Monaco editors so `CodeArenaIDE.mountAll()` updates active-line decorations smoothly on step changes.
   * Never overwrite real worker traces (C++/Python/TS/JS) with legacy synchronous `generateExecutionTrace()` mockups.

### D. Frontend UI/UX Guardrails
1. **Zero-Mockup Error States:** Always clear `db.cases`, `db.lessons`, `db.notifications`, and `db.invites` before live page fetches in `public/api-bridge.js`. If an API fails, render a clean **Sorry / Unable to Load** card with a **Retry** button—never silently display `DEFAULT_DB` mockup records.
2. **Template Literal & Escaping Safety:** Always escape user/API strings with `escapeHtml()`. When writing ternary HTML strings inside `public/app.js` that contain `onclick="fn('arg')"`, wrap the branch in backtick template literals (`` `...` ``), never single quotes (`'...'`).
3. **No Focus-Stealing Re-Renders:** `renderApp()` and `renderModal()` replace `innerHTML`. For search inputs like Lessons List or Command Palette, buffer typing in a draft state and trigger search on Enter / Search button (or debounced lazy reload) so keyboard focus is never lost.

---

## 5. Pre-Commit / Delivery Checklist for Agents

Before finalizing any change:
1. Run `npm run typecheck` — must pass with 0 TypeScript errors.
2. Run `npm test` — all tests in `tests/app.test.ts` must pass.
3. If editing `public/*.js`, run `node --check <file>` on every modified JS file to guarantee zero syntax errors.
4. If editing `public/cpp-worker.js`, verify the generated C++17 prelude/instrumenter output compiles cleanly with `-std=c++17 -fno-exceptions`.
5. If modifying database tables/columns, update **both** `src/db/schema.ts` and `supabase/schema.sql` with idempotent DDL.