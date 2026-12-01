import { sql } from 'drizzle-orm';
import { getDb, closeDb } from './index.js';

async function reset() {
  const db = getDb();

  console.log('Fetching all tables in public schema...');
  const tables = await db.execute<{ tablename: string }>(
    sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
  );

  if (tables.length === 0) {
    console.log('No tables found in public schema.');
    return;
  }

  const tableNames = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  console.log(`Dropping ${tables.length} table(s): ${tables.map((t) => t.tablename).join(', ')}`);

  await db.execute(sql.raw(`DROP TABLE IF EXISTS ${tableNames} CASCADE`));
  console.log('All tables dropped successfully.');
}

reset()
  .catch((err) => {
    console.error('Failed to reset database:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
