import { asc } from 'drizzle-orm';
import { db } from './client';
import { czPurposeCodes, nationalities } from './schema';

// Global reference tables (SELECT-open policy, no tenant data) — the only
// tables legitimately read outside withTenant().

export async function getPurposeCodes() {
  return db.select().from(czPurposeCodes).orderBy(asc(czPurposeCodes.code));
}

export async function getNationalities() {
  return db.select().from(nationalities).orderBy(asc(nationalities.code));
}
