import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/db/client';
import { auditLog, tenantMemberships, tenants } from '@/db/schema';
import { withTenant, withUser } from '@/db/with-tenant';
import {
  adminDb,
  closeAdmin,
  migrateTestDb,
  resetBaseFixtures,
  tenantIsolationSpec,
  TENANT_A,
  TENANT_B,
  USER_A,
  USER_B,
} from './helpers';

beforeAll(async () => {
  await migrateTestDb();
  await resetBaseFixtures();
  // one audit row per tenant so the isolation spec has data to probe
  await adminDb.insert(auditLog).values([
    { tenantId: TENANT_A, actorUserId: USER_A, action: 'test', entity: 'x', entityId: '1' },
    { tenantId: TENANT_B, actorUserId: USER_B, action: 'test', entity: 'x', entityId: '2' },
  ]);
});

afterAll(async () => {
  await closeAdmin();
});

describe('connection sanity', () => {
  it('app connects as the RLS-restricted role', async () => {
    const [who] = await db.execute(
      sql`select current_user, rolbypassrls, rolsuper from pg_roles where rolname = current_user`,
    );
    expect(who?.current_user).toBe('campreg_app');
    expect(who?.rolbypassrls).toBe(false);
    expect(who?.rolsuper).toBe(false);
  });
});

describe('tenants table', () => {
  it('slug lookup works without tenant context (bootstrap path)', async () => {
    const rows = await db.select({ slug: tenants.slug }).from(tenants);
    expect(rows.map((r) => r.slug).sort()).toEqual(['rls-tenant-a', 'rls-tenant-b']);
  });

  it('updates are limited to the active tenant', async () => {
    const updated = await withTenant(TENANT_A, (tx) =>
      tx
        .update(tenants)
        .set({ name: 'Tenant A renamed' })
        .where(sql`true`)
        .returning({ id: tenants.id }),
    );
    expect(updated.map((r) => r.id)).toEqual([TENANT_A]);
  });

  // the signup bootstrap policy only admits id = declared context (tests/rls/team.test.ts)
  it('inserts with a foreign/random id are denied to the app role', async () => {
    await expect(
      withTenant(TENANT_A, (tx) =>
        tx.execute(
          sql`insert into tenants (org_id, slug, name, country, timezone)
              values ((select id from organizations limit 1), 'nope', 'Nope', 'AT', 'Europe/Vienna')`,
        ),
      ),
    ).rejects.toThrow();
  });
});

describe('organizations table', () => {
  it('is fully invisible to the app role (RLS enabled, no policies)', async () => {
    const rows = await db.execute(sql`select id from organizations`);
    expect(rows.length).toBe(0);
  });
});

describe('tenant_memberships table', () => {
  it('a user resolves only their own memberships via withUser', async () => {
    const rowsA = await withUser(USER_A, (tx) => tx.select().from(tenantMemberships));
    expect(rowsA).toHaveLength(1);
    expect(rowsA[0]?.tenantId).toBe(TENANT_A);
  });

  it('tenant context sees the tenant roster, not other tenants', async () => {
    const rows = await withTenant(TENANT_A, (tx) => tx.select().from(tenantMemberships));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.userId).toBe(USER_A);
  });

  it('no context → no rows', async () => {
    const rows = await db.select().from(tenantMemberships);
    expect(rows).toHaveLength(0);
  });
});

describe('audit_log table', () => {
  it('passes the standard tenant-isolation spec', async () => {
    const spec = tenantIsolationSpec({ tableName: 'audit_log' }, (tenantId) => ({
      tenant_id: tenantId,
      actor_user_id: 'spec',
      action: 'spec',
      entity: 'spec',
      entity_id: 'spec',
    }));
    await spec.seesOnlyOwnRows();
    await spec.rejectsCrossTenantInsert();
    await spec.crossTenantUpdateAffectsNothing();
    await spec.crossTenantDeleteAffectsNothing();
    await spec.deniedOutsideWithTenant();
  });

  it('is append-only even within the own tenant (Hard Rule 7)', async () => {
    const updated = await withTenant(TENANT_A, (tx) =>
      tx.execute(sql`update audit_log set action = 'tampered' returning id`),
    );
    expect(updated.length).toBe(0);

    const deleted = await withTenant(TENANT_A, (tx) =>
      tx.execute(sql`delete from audit_log returning id`),
    );
    expect(deleted.length).toBe(0);
  });
});

describe('pool safety', () => {
  it('concurrent interleaved tenant transactions never leak context', async () => {
    const runs = Array.from({ length: 10 }, (_, i) =>
      (i % 2 === 0 ? TENANT_A : TENANT_B) as string,
    );
    await Promise.all(
      runs.map(async (tenantId) => {
        const rows = await withTenant(tenantId, async (tx) => {
          const first = await tx.execute(sql`select tenant_id from audit_log`);
          // widen the interleaving window
          await new Promise((r) => setTimeout(r, 10));
          const second = await tx.execute(sql`select tenant_id from audit_log`);
          return [...first, ...second];
        });
        for (const row of rows) expect(row.tenant_id).toBe(tenantId);
      }),
    );
  });
});
