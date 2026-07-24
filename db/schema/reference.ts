import { sql } from 'drizzle-orm';
import { boolean, date, pgPolicy, pgTable, text } from 'drizzle-orm/pg-core';
import { appRole } from '../rls';

// Global reference data: not tenant-owned, read-only for the app role.

const referenceSelect = (name: string) =>
  pgPolicy(`${name}_select_all`, {
    for: 'select',
    to: appRole,
    using: sql`true`,
  });

export const nationalities = pgTable(
  'nationalities',
  {
    // ISO 3166-1 alpha-3, which is also the MRZ nationality code space.
    code: text('code').primaryKey(),
    nameEn: text('name_en').notNull(),
    nameDe: text('name_de').notNull(),
    nameCs: text('name_cs').notNull(),
  },
  () => [referenceSelect('nationalities')],
).enableRLS();

export const czHolidays = pgTable(
  'cz_holidays',
  {
    day: date('day').primaryKey(),
    nameCs: text('name_cs').notNull(),
  },
  () => [referenceSelect('cz_holidays')],
).enableRLS();

export const czPurposeCodes = pgTable(
  'cz_purpose_codes',
  {
    code: text('code').primaryKey(),
    nameCs: text('name_cs').notNull(),
    nameEn: text('name_en').notNull(),
    // True until the official číselník lands (blocked task 0.9).
    placeholder: boolean('placeholder').notNull().default(false),
  },
  () => [referenceSelect('cz_purpose_codes')],
).enableRLS();
