import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/db/client';
import { organizations, tenantInvitations, tenantMemberships, tenants } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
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
  // one pending invitation per tenant so the isolation spec has data to probe
  await adminDb.insert(tenantInvitations).values([
    {
      tenantId: TENANT_A,
      email: 'invitee-a@rls.test',
      role: 'reception',
      tokenHash: 'hash-a',
      invitedBy: USER_A,
      expiresAt: new Date(Date.now() + 3_600_000),
    },
    {
      tenantId: TENANT_B,
      email: 'invitee-b@rls.test',
      role: 'reception',
      tokenHash: 'hash-b',
      invitedBy: USER_B,
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  ]);
});

afterAll(async () => {
  await closeAdmin();
});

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

describe('tenant_invitations table', () => {
  it('passes the standard tenant-isolation spec', async () => {
    const spec = tenantIsolationSpec({ tableName: 'tenant_invitations' }, (tenantId) => ({
      tenant_id: tenantId,
      email: 'spec@rls.test',
      role: 'readonly',
      token_hash: `spec-${tenantId}`,
      invited_by: tenantId === TENANT_A ? USER_A : USER_B,
      // raw-SQL spec: timestamps must travel as ISO strings, not Date instances
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    }));
    await spec.seesOnlyOwnRows();
    await spec.rejectsCrossTenantInsert();
    await spec.crossTenantUpdateAffectsNothing();
    await spec.crossTenantDeleteAffectsNothing();
    await spec.deniedOutsideWithTenant();
  });
});

describe('tenant self-registration bootstrap', () => {
  it('withTenant(newId) may create org + exactly that tenant + owner membership', async () => {
    const tenantId = randomUUID();
    const orgId = randomUUID();
    await withTenant(tenantId, async (tx) => {
      await tx.insert(organizations).values({ id: orgId, name: 'Bootstrap Org' });
      await tx.insert(tenants).values({
        id: tenantId,
        orgId,
        slug: `bootstrap-${tenantId.slice(0, 8)}`,
        name: 'Bootstrap Camp',
        country: 'AT',
        timezone: 'Europe/Vienna',
      });
      await tx.insert(tenantMemberships).values({ tenantId, userId: USER_A, role: 'owner' });
    });

    const [created] = await adminDb.select().from(tenants).where(sql`id = ${tenantId}`);
    expect(created?.slug).toBe(`bootstrap-${tenantId.slice(0, 8)}`);
  });

  it('the declared context only admits its own tenant id', async () => {
    const declared = randomUUID();
    const smuggled = randomUUID();
    const orgId = randomUUID();
    await expectRlsViolation(
      withTenant(declared, async (tx) => {
        await tx.insert(organizations).values({ id: orgId, name: 'Smuggle Org' });
        await tx.insert(tenants).values({
          id: smuggled,
          orgId,
          slug: 'smuggled-tenant',
          name: 'Smuggled',
          country: 'AT',
          timezone: 'Europe/Vienna',
        });
      }),
    );
  });

  it('organizations stay invisible to the app role after insert', async () => {
    const rows = await db.execute(sql`select id from organizations`);
    expect(rows.length).toBe(0);
  });

  it('membership bootstrap cannot reach into an existing foreign tenant', async () => {
    const declared = randomUUID();
    await expectRlsViolation(
      withTenant(declared, (tx) =>
        tx.insert(tenantMemberships).values({ tenantId: TENANT_B, userId: USER_A, role: 'owner' }),
      ),
    );
  });
});
