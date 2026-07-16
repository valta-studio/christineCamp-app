import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { expect } from 'vitest';
import * as schema from '@/db/schema';
import { withTenant } from '@/db/with-tenant';

// Owner-role handle: sets up fixtures, bypasses RLS by design (trusted path).
const adminClient = postgres(process.env.TEST_MIGRATE_DATABASE_URL!, { max: 1 });
export const adminDb = drizzle(adminClient, { schema });

export const TENANT_A = '00000000-0000-4000-8000-00000000000a';
export const TENANT_B = '00000000-0000-4000-8000-00000000000b';
export const ORG_ID = '00000000-0000-4000-8000-000000000001';
export const USER_A = 'rls-test-user-a';
export const USER_B = 'rls-test-user-b';

export async function migrateTestDb() {
  await migrate(adminDb, { migrationsFolder: './db/migrations' });
}

/** Wipe all data and insert the two-tenant baseline every suite builds on. */
export async function resetBaseFixtures() {
  await adminDb.execute(sql`
    truncate table audit_log, tenant_memberships, tenants, organizations, "user",
      session, account, verification restart identity cascade
  `);
  await adminDb.insert(schema.organizations).values({ id: ORG_ID, name: 'RLS Test Org' });
  await adminDb.insert(schema.tenants).values([
    {
      id: TENANT_A,
      orgId: ORG_ID,
      slug: 'rls-tenant-a',
      name: 'Tenant A',
      country: 'AT',
      timezone: 'Europe/Vienna',
    },
    {
      id: TENANT_B,
      orgId: ORG_ID,
      slug: 'rls-tenant-b',
      name: 'Tenant B',
      country: 'CZ',
      timezone: 'Europe/Prague',
    },
  ]);
  await adminDb.insert(schema.user).values([
    { id: USER_A, name: 'User A', email: 'a@rls.test' },
    { id: USER_B, name: 'User B', email: 'b@rls.test' },
  ]);
  await adminDb.insert(schema.tenantMemberships).values([
    { tenantId: TENANT_A, userId: USER_A, role: 'owner' },
    { tenantId: TENANT_B, userId: USER_B, role: 'owner' },
  ]);
}

export async function closeAdmin() {
  await adminClient.end();
}

type TenantTable = { tableName: string; idColumn?: string };

/** Drizzle wraps driver errors; the RLS violation lives in the cause chain. */
async function expectRlsViolation(promise: Promise<unknown>) {
  let caught: unknown;
  try {
    await promise;
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeDefined();
  const messages: string[] = [];
  for (let e = caught; e instanceof Error; e = e.cause) {
    messages.push(e.message);
  }
  expect(messages.join(' | ')).toMatch(/row-level security/i);
}

/**
 * Standard isolation proof for a tenant-owned table (Hard Rule 1). Requires a
 * row per tenant to already exist (inserted via adminDb by the caller).
 * `makeRow` returns a full INSERT-able record for the given tenant id.
 */
export function tenantIsolationSpec(
  { tableName }: TenantTable,
  makeRow: (tenantId: string) => Record<string, unknown>,
) {
  const t = sql.raw(`"${tableName}"`);

  return {
    async seesOnlyOwnRows() {
      const rowsA = await withTenant(TENANT_A, async (tx) =>
        tx.execute(sql`select tenant_id from ${t}`),
      );
      expect(rowsA.length).toBeGreaterThan(0);
      for (const row of rowsA) expect(row.tenant_id).toBe(TENANT_A);

      const rowsB = await withTenant(TENANT_B, async (tx) =>
        tx.execute(sql`select tenant_id from ${t}`),
      );
      expect(rowsB.length).toBeGreaterThan(0);
      for (const row of rowsB) expect(row.tenant_id).toBe(TENANT_B);
    },

    async rejectsCrossTenantInsert() {
      const row = makeRow(TENANT_B);
      const cols = Object.keys(row).map((c) => `"${c}"`);
      const vals = Object.values(row);
      await expectRlsViolation(
        withTenant(TENANT_A, async (tx) =>
          tx.execute(
            sql`insert into ${t} (${sql.raw(cols.join(', '))}) values ${sql`(${sql.join(
              vals.map((v) => sql`${v}`),
              sql`, `,
            )})`}`,
          ),
        ),
      );
    },

    async crossTenantUpdateAffectsNothing() {
      const updated = await withTenant(TENANT_A, async (tx) =>
        tx.execute(
          sql`update ${t} set tenant_id = tenant_id where tenant_id = ${TENANT_B} returning tenant_id`,
        ),
      );
      expect(updated.length).toBe(0);
    },

    async crossTenantDeleteAffectsNothing() {
      const deleted = await withTenant(TENANT_A, async (tx) =>
        tx.execute(sql`delete from ${t} where tenant_id = ${TENANT_B} returning tenant_id`),
      );
      expect(deleted.length).toBe(0);
    },

    async deniedOutsideWithTenant() {
      // Deny-by-default policy: no GUC → SELECT yields nothing, INSERT fails.
      const { db } = await import('@/db/client');
      const rows = await db.execute(sql`select tenant_id from ${t}`);
      expect(rows.length).toBe(0);

      const row = makeRow(TENANT_A);
      const cols = Object.keys(row).map((c) => `"${c}"`);
      await expectRlsViolation(
        db.execute(
          sql`insert into ${t} (${sql.raw(cols.join(', '))}) values ${sql`(${sql.join(
            Object.values(row).map((v) => sql`${v}`),
            sql`, `,
          )})`}`,
        ),
      );
    },
  };
}

/** Runs the full standard spec as individual assertions. */
export async function assertTenantIsolation(
  table: TenantTable,
  makeRow: (tenantId: string) => Record<string, unknown>,
) {
  const spec = tenantIsolationSpec(table, makeRow);
  await spec.seesOnlyOwnRows();
  await spec.rejectsCrossTenantInsert();
  await spec.crossTenantUpdateAffectsNothing();
  await spec.crossTenantDeleteAffectsNothing();
  await spec.deniedOutsideWithTenant();
}
