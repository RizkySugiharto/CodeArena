# CodeArena — Fullstack Hono v4 Node.js Application

**See Inside Your Code. Crack Every Bug.**

CodeArena is a fullstack visual memory & call-stack debugger, solo training platform, interactive lesson studio, and 1v1–5v5 real-time party arena built on **Hono v4**, **Node.js 24**, **Supabase PostgreSQL (Drizzle ORM)**, **Better Auth (Google OAuth 2.0)**, and **Google Gemini AI (`@google/genai`)**.

## Tech Stack

- **Runtime**: Node.js `24.x` + NPM `11.x`
- **Backend**: Hono v4 (`^4.13.23`) + `@hono/node-server` + `@hono/zod-validator` + Zod v4
- **Database**: Supabase PostgreSQL via `drizzle-orm` + `postgres`
- **Auth**: Better Auth (`^1.7.29`) 1-way Google OAuth 2.0 + PKCE + `HttpOnly` cookie sessions
- **Real-Time Party Lobbies**: Hono native Server-Sent Events (`streamSSE` on `GET /api/v1/parties/:code/stream`)
- **AI Step Explanations**: `@google/genai` with SHA-256 response caching in Supabase PostgreSQL (`ai_explanation_cache`)
- **Security**: Zero server-side code execution (isolated browser Web Worker `public/worker.js` with 3,000ms kill switch), `secureHeaders()`, strict `cors()`, `csrf()`, `bodyLimit(100 KB)`, and rate limiting.

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Required Environment Variables
Copy `.env.example` to `.env` and fill in **every required variable** (the server validates all of them on startup and refuses to boot if any are missing):

```bash
cp .env.example .env
```

Required variables in `.env`:
- `DATABASE_URL` — Your Supabase PostgreSQL URI (PgBouncer Transaction Pooler port `6543` or Direct `5432`)
- `BETTER_AUTH_SECRET` — Random 32+ character secret (`openssl rand -hex 32`)
- `BETTER_AUTH_URL` — `http://localhost:3000`
- `GOOGLE_CLIENT_ID` — Google Cloud OAuth 2.0 Client ID
- `GOOGLE_CLIENT_SECRET` — Google Cloud OAuth 2.0 Client Secret
- `GEMINI_API_KEY` — Google AI Studio Gemini API Key
- `GEMINI_MODEL` — Required model ID (no default value, e.g. `gemini-2.5-flash`)

> **Google OAuth Redirect URI**: Add `http://localhost:3000/api/auth/callback/google` under *Authorized redirect URIs* in Google Cloud Console.

### 3. Initialize Supabase Schema & Seed Demo Data
Either push via Drizzle Kit:
```bash
npm run db:push
```
*(Or paste `supabase/schema.sql` directly into the Supabase SQL Editor.)*

Then seed the curated debugging cases, multi-module lessons, default party lobby, and shared trace:
```bash
npm run db:seed
```

### 4. Run the Server
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

### 5. Typecheck, Build & Test
```bash
npm run typecheck
npm run build
npm test
```

## API Endpoints

- `ALL /api/auth/**` — Better Auth Google OAuth 2.0 & `HttpOnly` session endpoints
- `GET /api/health` — Server healthcheck
- `GET /api/v1/bootstrap` — Initial fullstack hydration (cases, lessons, party, traces, notifications, AI history)
- `GET /api/v1/me`, `GET/PATCH /api/v1/settings`, `GET /api/v1/stats/:handle`, `DELETE /api/v1/account`
- `GET/POST/PATCH/DELETE /api/v1/cases`, `PUT /api/v1/cases/:id/draft`, `POST /api/v1/cases/:id/submit`, `POST /api/v1/cases/:id/invite`, `POST /api/v1/cases/join/:code`
- `GET/POST/PATCH/DELETE /api/v1/lessons`, `POST /api/v1/lessons/:lessonId/modules/:moduleId/complete`
- `POST /api/v1/parties`, `POST /api/v1/parties/join`, `PATCH /api/v1/parties/:code`, `POST /api/v1/parties/:code/team`, `POST /api/v1/parties/:code/ready`, `POST /api/v1/parties/:code/finish`, `GET /api/v1/parties/:code/stream` (SSE)
- `GET/POST /api/v1/traces`
- `GET/PATCH/POST /api/v1/notifications`
- `POST /api/v1/ai/explain-step`, `GET /api/v1/ai/explanations`
