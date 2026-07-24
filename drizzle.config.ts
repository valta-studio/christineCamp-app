import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './db/schema',
  out: './db/migrations',
  dbCredentials: {
    // Migrations always run as the owner role, never the RLS-restricted app role.
    url: process.env.MIGRATE_DATABASE_URL!,
  },
  entities: {
    roles: true,
  },
});
