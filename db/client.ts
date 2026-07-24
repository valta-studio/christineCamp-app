import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

// The ONLY raw handle to the database, connected as the RLS-restricted app
// role. Do not import this outside db/ — tenant tables must be queried through
// withTenant() (Hard Rule 1); an eslint no-restricted-imports rule enforces it.
const client = postgres(process.env.DATABASE_URL!, {
  max: 10,
  // Keeps transaction-pooling (PgBouncer) viable in prod; harmless in dev.
  prepare: false,
});

export const db = drizzle(client, { schema });
export type Db = typeof db;
