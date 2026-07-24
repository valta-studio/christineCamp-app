import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { auth } from '@/lib/auth/auth';
import * as schema from '../schema';
import { CZ_HOLIDAYS } from './data/cz-holidays';
import { ALPHA3_TO_ALPHA2, SPECIAL_NATIONALITIES } from './data/iso-3166-alpha3';

// Idempotent demo/reference seed (task 0.6). Runs as the migrator role — the
// trusted fixture path deliberately bypasses RLS. Demo users are created via
// Better Auth's server API so password hashing matches production sign-in.

const ORG_ID = '11111111-1111-4111-8111-111111111111';
export const TENANT_AT_ID = '11111111-1111-4111-8111-2222222222aa';
export const TENANT_CZ_ID = '11111111-1111-4111-8111-2222222222cc';
export const DEMO_PASSWORD = 'campreg-demo-1234';

const DEMO_TENANTS = [
  {
    id: TENANT_AT_ID,
    slug: 'camping-wachau',
    name: 'Camping Wachau',
    country: 'AT' as const,
    timezone: 'Europe/Vienna',
    // insert-only (not in the conflict set) so re-seeding never clobbers edits
    settings: { accommodationTypes: ['Zelt', 'Wohnwagen', 'Kastenwagen', 'Hütte', 'Auto'] },
  },
  {
    id: TENANT_CZ_ID,
    slug: 'kemp-vltava',
    name: 'Kemp Vltava',
    country: 'CZ' as const,
    timezone: 'Europe/Prague',
    settings: { accommodationTypes: ['Stan', 'Karavan', 'Obytná dodávka', 'Chatka', 'Auto'] },
  },
];

const ROLES = ['owner', 'manager', 'reception', 'readonly'] as const;

async function main() {
  const url = process.env.MIGRATE_DATABASE_URL;
  if (!url) throw new Error('MIGRATE_DATABASE_URL is not set');
  const client = postgres(url, { max: 1 });
  const db = drizzle(client, { schema });

  // --- org + tenants -------------------------------------------------------
  await db
    .insert(schema.organizations)
    .values({ id: ORG_ID, name: 'CampReg Demo Org' })
    .onConflictDoNothing();

  for (const tenant of DEMO_TENANTS) {
    await db
      .insert(schema.tenants)
      .values({ ...tenant, orgId: ORG_ID })
      .onConflictDoUpdate({
        target: schema.tenants.slug,
        set: { name: tenant.name, country: tenant.country, timezone: tenant.timezone },
      });
    // Backfill defaults only while the key was never set — a deliberately
    // emptied list ([]) or any edited list survives re-seeding.
    await db
      .update(schema.tenants)
      .set({
        settings: sql`${schema.tenants.settings} || ${JSON.stringify(tenant.settings)}::jsonb`,
      })
      .where(
        and(
          eq(schema.tenants.slug, tenant.slug),
          sql`not (${schema.tenants.settings} ? 'accommodationTypes')`,
        ),
      );
  }

  // --- demo users + memberships -------------------------------------------
  for (const tenant of DEMO_TENANTS) {
    const domain = tenant.slug === 'camping-wachau' ? 'wachau.demo' : 'vltava.demo';
    for (const role of ROLES) {
      const email = `${role}@${domain}`;
      let [existing] = await db.select().from(schema.user).where(eq(schema.user.email, email));
      if (!existing) {
        await auth.api.signUpEmail({
          body: { email, password: DEMO_PASSWORD, name: `${tenant.name} ${role}` },
        });
        [existing] = await db.select().from(schema.user).where(eq(schema.user.email, email));
      }
      if (!existing) throw new Error(`failed to create demo user ${email}`);
      await db
        .insert(schema.tenantMemberships)
        .values({ tenantId: tenant.id, userId: existing.id, role })
        .onConflictDoNothing();
    }
  }

  // --- reference: nationalities (names via ICU, alpha-3 keys = MRZ space) ---
  const displayNames = {
    en: new Intl.DisplayNames(['en'], { type: 'region' }),
    de: new Intl.DisplayNames(['de'], { type: 'region' }),
    cs: new Intl.DisplayNames(['cs'], { type: 'region' }),
  };
  const nationalityRows = [
    ...Object.entries(ALPHA3_TO_ALPHA2).map(([alpha3, alpha2]) => ({
      code: alpha3,
      nameEn: displayNames.en.of(alpha2) ?? alpha3,
      nameDe: displayNames.de.of(alpha2) ?? alpha3,
      nameCs: displayNames.cs.of(alpha2) ?? alpha3,
    })),
    // ICAO MRZ-only codes (stateless, refugee, …) — no ISO region behind them
    ...Object.entries(SPECIAL_NATIONALITIES).map(([code, names]) => ({ code, ...names })),
  ];
  for (const row of nationalityRows) {
    await db
      .insert(schema.nationalities)
      .values(row)
      .onConflictDoUpdate({
        target: schema.nationalities.code,
        set: { nameEn: row.nameEn, nameDe: row.nameDe, nameCs: row.nameCs },
      });
  }

  // --- reference: CZ public holidays 2024–2030 ------------------------------
  for (const holiday of CZ_HOLIDAYS) {
    await db
      .insert(schema.czHolidays)
      .values(holiday)
      .onConflictDoUpdate({ target: schema.czHolidays.day, set: { nameCs: holiday.nameCs } });
  }

  // --- reference: purpose-of-stay placeholders (official číselník: task 0.9 ⛔) ---
  const placeholderPurposes = [
    { code: 'ZZZ-1', nameCs: 'Zástupný kód 1 — čeká na oficiální číselník', nameEn: 'Placeholder 1 — awaiting official code list' },
    { code: 'ZZZ-2', nameCs: 'Zástupný kód 2 — čeká na oficiální číselník', nameEn: 'Placeholder 2 — awaiting official code list' },
    { code: 'ZZZ-3', nameCs: 'Zástupný kód 3 — čeká na oficiální číselník', nameEn: 'Placeholder 3 — awaiting official code list' },
  ];
  for (const purpose of placeholderPurposes) {
    await db
      .insert(schema.czPurposeCodes)
      .values({ ...purpose, placeholder: true })
      .onConflictDoUpdate({
        target: schema.czPurposeCodes.code,
        set: { nameCs: purpose.nameCs, nameEn: purpose.nameEn, placeholder: true },
      });
  }

  const counts = {
    tenants: DEMO_TENANTS.length,
    users: DEMO_TENANTS.length * ROLES.length,
    nationalities: nationalityRows.length,
    czHolidays: CZ_HOLIDAYS.length,
    purposeCodes: placeholderPurposes.length,
  };
  console.log('[seed] done:', counts);
  await client.end();
}

main().catch((err) => {
  console.error('[seed] failed:', err);
  process.exit(1);
});
