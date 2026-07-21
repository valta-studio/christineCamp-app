// Lives in the rls project because it exercises the real database through the
// app role — proving mutation + audit commit atomically under RLS (task 0.5 AC).
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { apiKeys, auditLog, tenants } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import type { TenantContext } from '@/lib/auth/context';
import { mutateAsApiActor, mutateWithContext } from '@/lib/mutate';
import { adminDb, closeAdmin, migrateTestDb, resetBaseFixtures, TENANT_A, USER_A } from './helpers';

const ctxA: TenantContext = {
  userId: USER_A,
  userEmail: 'a@rls.test',
  tenantId: TENANT_A,
  tenantSlug: 'rls-tenant-a',
  tenantName: 'Tenant A',
  role: 'manager',
  country: 'AT',
  timezone: 'Europe/Vienna',
  settings: {},
};

const renameSpec = {
  minRole: 'manager' as const,
  schema: z.object({ name: z.string().min(1) }),
  action: 'tenant.rename',
  entity: 'tenant',
  work: async (tx: Parameters<Parameters<typeof withTenant>[1]>[0], input: { name: string }) => {
    const [before] = await tx
      .select({ name: tenants.name })
      .from(tenants)
      .where(eq(tenants.id, TENANT_A));
    await tx.update(tenants).set({ name: input.name }).where(eq(tenants.id, TENANT_A));
    return {
      result: input.name,
      entityId: TENANT_A,
      before: before as Record<string, unknown>,
      after: { name: input.name },
    };
  },
};

beforeAll(async () => {
  await migrateTestDb();
  await resetBaseFixtures();
});

afterAll(async () => {
  await closeAdmin();
});

describe('mutateWithContext', () => {
  it('runs work and writes an audit row with the diff atomically', async () => {
    const result = await mutateWithContext(ctxA, renameSpec, { name: 'Tenant A v2' });
    expect(result.ok).toBe(true);

    const rows = await withTenant(TENANT_A, (tx) =>
      tx.select().from(auditLog).where(eq(auditLog.action, 'tenant.rename')),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actorUserId).toBe(USER_A);
    expect(rows[0]?.entityId).toBe(TENANT_A);
    expect(rows[0]?.diff).toEqual({ name: { from: 'Tenant A', to: 'Tenant A v2' } });
  });

  it('rejects invalid input before touching the database', async () => {
    const result = await mutateWithContext(ctxA, renameSpec, { name: '' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('validation');
  });

  it('rejects insufficient role', async () => {
    const result = await mutateWithContext(
      { ...ctxA, role: 'readonly' },
      renameSpec,
      { name: 'Nope' },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('forbidden');
  });

  it('rolls back the mutation when audit/work fails (atomicity)', async () => {
    const failingSpec = {
      ...renameSpec,
      action: 'tenant.rename-fail',
      work: async (tx: Parameters<typeof renameSpec.work>[0], input: { name: string }) => {
        await tx.update(tenants).set({ name: input.name }).where(eq(tenants.id, TENANT_A));
        throw new Error('boom after write');
      },
    };
    await expect(mutateWithContext(ctxA, failingSpec, { name: 'Ghost write' })).rejects.toThrow(
      'boom after write',
    );

    const [tenant] = await adminDb.execute(
      sql`select name from tenants where id = ${TENANT_A}`,
    );
    expect(tenant?.name).not.toBe('Ghost write');

    const audits = await withTenant(TENANT_A, (tx) =>
      tx.select().from(auditLog).where(eq(auditLog.action, 'tenant.rename-fail')),
    );
    expect(audits).toHaveLength(0);
  });
});

describe('mutateAsApiActor', () => {
  it('writes an audit row attributed to the API key, not a user', async () => {
    const [key] = await adminDb
      .insert(apiKeys)
      .values({
        tenantId: TENANT_A,
        name: 'Mutate test key',
        secretHash: 'mutate-test-hash',
        keyPrefix: 'mutate-t',
        createdByUserId: USER_A,
      })
      .returning({ id: apiKeys.id });

    const result = await mutateAsApiActor(
      { tenantId: TENANT_A, apiKeyId: key!.id },
      {
        schema: renameSpec.schema,
        action: 'tenant.rename-api',
        entity: 'tenant',
        work: (tx, input) => renameSpec.work(tx, input),
      },
      { name: 'Tenant A via API' },
    );
    expect(result.ok).toBe(true);

    const rows = await withTenant(TENANT_A, (tx) =>
      tx.select().from(auditLog).where(eq(auditLog.action, 'tenant.rename-api')),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actorUserId).toBeNull();
    expect(rows[0]?.actorApiKeyId).toBe(key!.id);
  });

  it('rejects invalid input before touching the database', async () => {
    const result = await mutateAsApiActor(
      { tenantId: TENANT_A, apiKeyId: '00000000-0000-4000-8000-0000000000ff' },
      {
        schema: renameSpec.schema,
        action: 'tenant.rename-api',
        entity: 'tenant',
        work: (tx, input) => renameSpec.work(tx, input),
      },
      { name: '' },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('validation');
  });

  it('the actor CHECK constraint rejects an audit row with no actor at all', async () => {
    let caught: unknown;
    try {
      await withTenant(TENANT_A, (tx) =>
        tx.insert(auditLog).values({
          tenantId: TENANT_A,
          actorUserId: null,
          actorApiKeyId: null,
          action: 'no.actor',
          entity: 'tenant',
          entityId: TENANT_A,
          diff: {},
        }),
      );
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeDefined();
    const messages: string[] = [];
    for (let e = caught; e instanceof Error; e = e.cause) messages.push(e.message);
    expect(messages.join(' | ')).toMatch(/audit_log_actor_present/);
  });
});
