// Runs before test files are imported (vitest setupFiles): point the app's
// singleton db client at the dedicated test database.
if (!process.env.TEST_DATABASE_URL || !process.env.TEST_MIGRATE_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL / TEST_MIGRATE_DATABASE_URL must be set (see .env.example)');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.MIGRATE_DATABASE_URL = process.env.TEST_MIGRATE_DATABASE_URL;
