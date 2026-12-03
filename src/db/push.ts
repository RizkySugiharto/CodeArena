import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import postgres from 'postgres';
import { getEnv } from '../env.js';

async function pushSchema() {
  const env = getEnv();
  const schemaPath = join(process.cwd(), 'supabase', 'schema.sql');
  const ddl = await readFile(schemaPath, 'utf-8');

  // prepare: false ensures compatibility with Supabase PgBouncer Transaction Pooler (port 6543)
  const sql = postgres(env.DATABASE_URL, {
    prepare: false,
    max: 1,
    connect_timeout: 15,
  });

  try {
    console.log('[CodeArena db:push] Applying idempotent schema from supabase/schema.sql...');
    await sql.unsafe(ddl);

    const tables = await sql<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name
    `;
    console.log(
      `[CodeArena db:push] Schema synced successfully (${tables.length} public tables verified).`
    );
  } finally {
    await sql.end();
  }
}

pushSchema().catch((err) => {
  console.error('[CodeArena db:push] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
