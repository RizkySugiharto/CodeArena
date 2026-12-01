import { serve } from '@hono/node-server';
import { getEnv } from './env.js';
import { createApp } from './app.js';

// Strictly validate all required .env variables on boot:
// DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL,
// GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GEMINI_API_KEY, GEMINI_MODEL
const env = getEnv();
const app = createApp();

serve(
  {
    fetch: app.fetch,
    port: env.PORT,
  },
  (info) => {
    console.log(`[CodeArena] Hono v4 Fullstack Server running at http://localhost:${info.port}`);
    console.log(`[CodeArena] Gemini Model: ${env.GEMINI_MODEL} | Google OAuth: Enabled | DB: Supabase PostgreSQL`);
  }
);
