import { asc } from 'drizzle-orm';
import { db } from './client';
import { czHolidays, czPurposeCodes, nationalities } from './schema';

// Global reference tables (SELECT-open policy, no tenant data) — the only
// tables legitimately read outside withTenant().

export async function getPurposeCodes() {
  return db.select().from(czPurposeCodes).orderBy(asc(czPurposeCodes.code));
}

export async function getNationalities() {
  return db.select().from(nationalities).orderBy(asc(nationalities.code));
}

/**
 * CZ public holidays as an ISO-date set for the compliance engine's
 * working-day math (`ctx.holidays`). The seeded table is the source of truth;
 * callers that skip it silently fall back to the engine's built-in constant,
 * which is pinned to 2024–2030.
 */
export async function getCzHolidays(): Promise<ReadonlySet<string>> {
  const rows = await db.select({ day: czHolidays.day }).from(czHolidays);
  return new Set(rows.map((r) => r.day));
}
