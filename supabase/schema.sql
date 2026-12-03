-- ============================================================================
-- CodeArena Fullstack — Production Supabase PostgreSQL Schema
-- Run this in Supabase SQL Editor OR run `npm run db:push`
-- ============================================================================

CREATE TABLE IF NOT EXISTS "user" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "email_verified" BOOLEAN NOT NULL DEFAULT FALSE,
  "image" TEXT,
  "handle" TEXT UNIQUE,
  "bio" TEXT NOT NULL DEFAULT 'Systems & pointer forensics enthusiast',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" TEXT PRIMARY KEY,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "ip_address" TEXT,
  "user_agent" TEXT,
  "user_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "account" (
  "id" TEXT PRIMARY KEY,
  "account_id" TEXT NOT NULL,
  "provider_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "access_token" TEXT,
  "refresh_token" TEXT,
  "id_token" TEXT,
  "access_token_expires_at" TIMESTAMPTZ,
  "refresh_token_expires_at" TIMESTAMPTZ,
  "scope" TEXT,
  "password" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "verification" (
  "id" TEXT PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "user_stats" (
  "user_id" TEXT PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE,
  "rating" INTEGER NOT NULL DEFAULT 1400,
  "xp" INTEGER NOT NULL DEFAULT 0,
  "cases_solved" INTEGER NOT NULL DEFAULT 0,
  "cases_created" INTEGER NOT NULL DEFAULT 0,
  "party_wins" INTEGER NOT NULL DEFAULT 0,
  "party_losses" INTEGER NOT NULL DEFAULT 0,
  "current_streak" INTEGER NOT NULL DEFAULT 1,
  "longest_streak" INTEGER NOT NULL DEFAULT 1,
  "last_active_date" TIMESTAMPTZ DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "user_settings" (
  "user_id" TEXT PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE,
  "theme" TEXT NOT NULL DEFAULT 'dark',
  "editor_font_size" INTEGER NOT NULL DEFAULT 14,
  "trace_speed" TEXT NOT NULL DEFAULT '1x',
  "highlight_leaks" BOOLEAN NOT NULL DEFAULT TRUE,
  "inline_vars" BOOLEAN NOT NULL DEFAULT TRUE,
  "allow_invites" TEXT NOT NULL DEFAULT 'EVERYONE',
  "public_profile" BOOLEAN NOT NULL DEFAULT TRUE,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "cases" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "creator_id" TEXT REFERENCES "user"("id") ON DELETE SET NULL,
  "creator_handle" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "difficulty" TEXT NOT NULL,
  "xp" INTEGER NOT NULL DEFAULT 50,
  "points" INTEGER NOT NULL DEFAULT 100,
  "tags" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "available_languages" JSONB NOT NULL DEFAULT '["javascript"]'::jsonb,
  "crime_scene" BOOLEAN NOT NULL DEFAULT TRUE,
  "visibility" TEXT NOT NULL DEFAULT 'PUBLIC',
  "invite_code" TEXT NOT NULL UNIQUE,
  "solvers_count" INTEGER NOT NULL DEFAULT 0,
  "pass_rate" INTEGER NOT NULL DEFAULT 100,
  "starter_code" TEXT NOT NULL,
  "solution_code" TEXT NOT NULL,
  "fn_signature" TEXT NOT NULL DEFAULT 'solve(input)',
  "starter_code_by_lang" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "solution_code_by_lang" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "fn_signature_by_lang" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "input_example" TEXT NOT NULL DEFAULT '',
  "expected_example" TEXT NOT NULL DEFAULT '',
  "tests" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "test_generator_code" TEXT NOT NULL DEFAULT '',
  "suite_time_limits" JSONB NOT NULL DEFAULT '{"basic":50,"complex":150,"random":100}'::jsonb,
  "random_test_config" JSONB,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_cases_visibility" ON "cases"("visibility");
CREATE INDEX IF NOT EXISTS "idx_cases_difficulty" ON "cases"("difficulty");
CREATE INDEX IF NOT EXISTS "idx_cases_creator_created" ON "cases"("creator_id", "created_at");

CREATE TABLE IF NOT EXISTS "case_drafts" (
  "user_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "case_id" TEXT NOT NULL REFERENCES "cases"("id") ON DELETE CASCADE,
  "language" TEXT NOT NULL DEFAULT 'javascript',
  "draft_code" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'UNSOLVED',
  "solved_at" TIMESTAMPTZ,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("user_id", "case_id", "language")
);

CREATE TABLE IF NOT EXISTS "case_invites" (
  "id" TEXT PRIMARY KEY,
  "case_id" TEXT NOT NULL REFERENCES "cases"("id") ON DELETE CASCADE,
  "inviter_id" TEXT REFERENCES "user"("id") ON DELETE SET NULL,
  "invitee_handle" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'Solver',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_case_invites_case" ON "case_invites"("case_id");

CREATE TABLE IF NOT EXISTS "submissions" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "case_id" TEXT NOT NULL REFERENCES "cases"("id") ON DELETE CASCADE,
  "party_code" TEXT,
  "language" TEXT NOT NULL DEFAULT 'javascript',
  "code" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "passed_tests" INTEGER NOT NULL DEFAULT 0,
  "total_tests" INTEGER NOT NULL DEFAULT 0,
  "execution_steps" INTEGER NOT NULL DEFAULT 0,
  "runtime_ms" REAL NOT NULL DEFAULT 0,
  "xp_awarded" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_submissions_user" ON "submissions"("user_id");
CREATE INDEX IF NOT EXISTS "idx_submissions_case" ON "submissions"("case_id");

CREATE TABLE IF NOT EXISTS "lessons" (
  "id" TEXT PRIMARY KEY,
  "creator_id" TEXT REFERENCES "user"("id") ON DELETE SET NULL,
  "title" TEXT NOT NULL,
  "subtitle" TEXT NOT NULL,
  "author" TEXT NOT NULL,
  "difficulty" TEXT NOT NULL,
  "xp_reward" INTEGER NOT NULL DEFAULT 75,
  "estimated_minutes" INTEGER NOT NULL DEFAULT 12,
  "tags" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "available_languages" JSONB NOT NULL DEFAULT '["javascript"]'::jsonb,
  "overview" TEXT NOT NULL,
  "objectives" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "lesson_modules" (
  "id" TEXT PRIMARY KEY,
  "lesson_id" TEXT NOT NULL REFERENCES "lessons"("id") ON DELETE CASCADE,
  "order_index" INTEGER NOT NULL DEFAULT 1,
  "code_label" TEXT NOT NULL,
  "short_label" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "duration" TEXT NOT NULL DEFAULT '5m',
  "xp" INTEGER NOT NULL DEFAULT 25,
  "p1" TEXT NOT NULL DEFAULT '',
  "p2" TEXT NOT NULL DEFAULT '',
  "markdown" TEXT NOT NULL DEFAULT '',
  "available_languages" JSONB NOT NULL DEFAULT '["javascript"]'::jsonb,
  "starter_code" TEXT NOT NULL,
  "solution_code" TEXT NOT NULL,
  "fn_signature" TEXT NOT NULL DEFAULT 'solve(input)',
  "starter_code_by_lang" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "solution_code_by_lang" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "fn_signature_by_lang" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "input_nodes" JSONB NOT NULL DEFAULT '[10,20,30]'::jsonb,
  "input_json" TEXT NOT NULL DEFAULT '[10, 20, 30]'
);

CREATE INDEX IF NOT EXISTS "idx_lesson_modules_lesson" ON "lesson_modules"("lesson_id");

CREATE TABLE IF NOT EXISTS "lesson_progress" (
  "user_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "module_id" TEXT NOT NULL REFERENCES "lesson_modules"("id") ON DELETE CASCADE,
  "language" TEXT NOT NULL DEFAULT 'javascript',
  "completed" BOOLEAN NOT NULL DEFAULT FALSE,
  "draft_code" TEXT,
  "completed_at" TIMESTAMPTZ,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("user_id", "module_id")
);

CREATE TABLE IF NOT EXISTS "parties" (
  "code" TEXT PRIMARY KEY,
  "host_id" TEXT REFERENCES "user"("id") ON DELETE SET NULL,
  "mode" TEXT NOT NULL DEFAULT '3v3',
  "timer_minutes" INTEGER NOT NULL DEFAULT 20,
  "case_id" TEXT REFERENCES "cases"("id") ON DELETE SET NULL,
  "language" TEXT NOT NULL DEFAULT 'javascript',
  "status" TEXT NOT NULL DEFAULT 'WAITING',
  "winner_team" TEXT,
  "started_at" TIMESTAMPTZ,
  "ends_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "party_members" (
  "id" TEXT PRIMARY KEY,
  "party_code" TEXT NOT NULL REFERENCES "parties"("code") ON DELETE CASCADE,
  "user_id" TEXT REFERENCES "user"("id") ON DELETE CASCADE,
  "handle" TEXT NOT NULL,
  "team" TEXT NOT NULL DEFAULT 'ALPHA',
  "role" TEXT NOT NULL DEFAULT 'Member',
  "elo" INTEGER NOT NULL DEFAULT 1400,
  "ready" BOOLEAN NOT NULL DEFAULT FALSE,
  "status" TEXT NOT NULL DEFAULT 'WAITING',
  "score" INTEGER NOT NULL DEFAULT 0,
  "passed_tests" INTEGER NOT NULL DEFAULT 0,
  "total_tests" INTEGER NOT NULL DEFAULT 0,
  "solve_time_sec" INTEGER,
  "runtime_ms" REAL,
  "steps" INTEGER,
  "elo_delta" INTEGER NOT NULL DEFAULT 0,
  "joined_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_party_members_code" ON "party_members"("party_code");

CREATE TABLE IF NOT EXISTS "party_messages" (
  "id" TEXT PRIMARY KEY,
  "party_code" TEXT NOT NULL REFERENCES "parties"("code") ON DELETE CASCADE,
  "user_id" TEXT REFERENCES "user"("id") ON DELETE SET NULL,
  "sender_handle" TEXT NOT NULL,
  "sender_team" TEXT NOT NULL DEFAULT 'ALPHA',
  "content" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_party_messages_code_created" ON "party_messages"("party_code", "created_at");

CREATE TABLE IF NOT EXISTS "party_history" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "party_code" TEXT,
  "result" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "language" TEXT NOT NULL DEFAULT 'javascript',
  "case_title" TEXT NOT NULL,
  "team" TEXT NOT NULL,
  "duration" TEXT NOT NULL,
  "delta" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_party_history_user" ON "party_history"("user_id");

CREATE TABLE IF NOT EXISTS "shared_traces" (
  "id" TEXT PRIMARY KEY,
  "author_handle" TEXT NOT NULL,
  "language" TEXT NOT NULL DEFAULT 'javascript',
  "file_name" TEXT NOT NULL,
  "case_id" TEXT NOT NULL,
  "step" INTEGER NOT NULL DEFAULT 0,
  "max_steps" INTEGER NOT NULL DEFAULT 1,
  "code" TEXT NOT NULL,
  "is_leaked" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "notifications" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT REFERENCES "user"("id") ON DELETE CASCADE,
  "type" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT 'text-cyan-stack',
  "border" TEXT NOT NULL DEFAULT 'border-indigo-signal',
  "text" TEXT NOT NULL,
  "action_label" TEXT NOT NULL DEFAULT 'Accept',
  "target_page" TEXT NOT NULL DEFAULT 'cases',
  "target_case_id" TEXT,
  "unread" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_notifications_user" ON "notifications"("user_id");

CREATE TABLE IF NOT EXISTS "ai_explanation_cache" (
  "cache_key" TEXT PRIMARY KEY,
  "model" TEXT NOT NULL,
  "case_id" TEXT NOT NULL,
  "step_number" INTEGER NOT NULL,
  "line_number" INTEGER NOT NULL,
  "markdown" TEXT NOT NULL,
  "hit_count" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "last_accessed_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_ai_cache_key" ON "ai_explanation_cache"("cache_key");

CREATE TABLE IF NOT EXISTS "ai_step_explanations" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "case_id" TEXT NOT NULL,
  "case_title" TEXT NOT NULL,
  "step_number" INTEGER NOT NULL,
  "total_steps" INTEGER NOT NULL,
  "line" INTEGER NOT NULL,
  "is_leaked" BOOLEAN NOT NULL DEFAULT FALSE,
  "model" TEXT NOT NULL,
  "cached" BOOLEAN NOT NULL DEFAULT FALSE,
  "markdown" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_ai_explanations_user" ON "ai_step_explanations"("user_id");

-- ============================================================================
-- Private Case Invite Lifecycle & Expiration / Usage Caps (Additive Migration)
-- ============================================================================
ALTER TABLE "cases"
  ADD COLUMN IF NOT EXISTS "invite_expires_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "invite_max_uses" INTEGER,
  ADD COLUMN IF NOT EXISTS "invite_uses_count" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "case_invites"
  ADD COLUMN IF NOT EXISTS "invitee_user_id" TEXT REFERENCES "user"("id") ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS "invitee_email" TEXT,
  ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'DIRECT',
  ADD COLUMN IF NOT EXISTS "responded_at" TIMESTAMPTZ;

ALTER TABLE "case_invites"
  ALTER COLUMN "invitee_handle" DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_case_invites_case_user"
  ON "case_invites"("case_id", "invitee_user_id")
  WHERE "invitee_user_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_case_invites_case_email"
  ON "case_invites"("case_id", lower("invitee_email"))
  WHERE "invitee_email" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_case_invites_invitee_user"
  ON "case_invites"("invitee_user_id", "status");

CREATE INDEX IF NOT EXISTS "idx_case_invites_invitee_email"
  ON "case_invites"(lower("invitee_email"), "status");

ALTER TABLE "notifications"
  ADD COLUMN IF NOT EXISTS "invite_id" TEXT REFERENCES "case_invites"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "idx_notifications_invite"
  ON "notifications"("invite_id");

-- Composite performance indexes (placed after all table definitions)
CREATE INDEX IF NOT EXISTS "idx_case_drafts_user_status" ON "case_drafts"("user_id", "status", "updated_at");
CREATE INDEX IF NOT EXISTS "idx_submissions_user_status_created" ON "submissions"("user_id", "status", "created_at");
CREATE INDEX IF NOT EXISTS "idx_lessons_creator_created" ON "lessons"("creator_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_party_members_user_joined" ON "party_members"("user_id", "joined_at");
CREATE INDEX IF NOT EXISTS "idx_notifications_user_unread" ON "notifications"("user_id", "unread", "created_at");
