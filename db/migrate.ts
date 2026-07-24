import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

// One-shot migration runner (docker compose run --rm migrate). Runs as the
// owner role; never wired into app boot (Hard Rule 8).
async function main() {
  const url = process.env.MIGRATE_DATABASE_URL;
  if (!url) throw new Error('MIGRATE_DATABASE_URL is not set');

  const client = postgres(url, { max: 1 });
  await migrate(drizzle(client), { migrationsFolder: './db/migrations' });
  await client.end();
  console.log('[migrate] migrations applied');
}

main().catch((err) => {
  console.error('[migrate] failed:', err);
  process.exit(1);
});
