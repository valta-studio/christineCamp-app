// Runs before test files are imported (vitest setupFiles): point the app's
// singleton db client at the dedicated test database.
if (!process.env.TEST_DATABASE_URL || !process.env.TEST_MIGRATE_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL / TEST_MIGRATE_DATABASE_URL must be set (see .env.example)');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.MIGRATE_DATABASE_URL = process.env.TEST_MIGRATE_DATABASE_URL;

// Jobs tests share the compose Redis with the dev worker; Redis logical DB 1
// keeps test jobs (on the real queue names) out of the dev worker's reach.
process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://redis:6379/1';
