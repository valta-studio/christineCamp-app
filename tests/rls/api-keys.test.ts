// Tenant isolation for api_keys, plus the API-auth lookup path: a key hash is
// only findable inside its own tenant's RLS context (foreign tenant id → 0 rows → 401).
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiKeys } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { hashApiKeySecret } from '@/lib/api-key-token';
import {
  adminDb,
  assertTenantIsolation,
  closeAdmin,
  migrateTestDb,
  resetBaseFixtures,
  TENANT_A,
  TENANT_B,
  USER_A,
  USER_B,
} from './helpers';

const HASH_A = hashApiKeySecret('rls-secret-a');
const HASH_B = hashApiKeySecret('rls-secret-b');

beforeAll(async () => {
  await migrateTestDb();
  await resetBaseFixtures();
  // one key per tenant so the isolation spec has data to probe
  await adminDb.insert(apiKeys).values([
    {
      tenantId: TENANT_A,
      name: 'Website A',
      secretHash: HASH_A,
      keyPrefix: 'prefix-a',
      createdByUserId: USER_A,
    },
    {
      tenantId: TENANT_B,
      name: 'Website B',
      secretHash: HASH_B,
      keyPrefix: 'prefix-b',
      createdByUserId: USER_B,
    },
  ]);
});

afterAll(async () => {
  await closeAdmin();
});

describe('api_keys RLS', () => {
  it('enforces the standard tenant isolation policy', async () => {
    await assertTenantIsolation({ tableName: 'api_keys' }, (tenantId) => ({
      tenant_id: tenantId,
      name: 'probe',
      secret_hash: `probe-${tenantId}`,
      key_prefix: 'probe',
      created_by_user_id: tenantId === TENANT_A ? USER_A : USER_B,
    }));
  });

  it('the auth lookup cannot match a key of another tenant', async () => {
    // simulates a stolen secret presented with a foreign tenant id in the token
    const rows = await withTenant(TENANT_A, (tx) =>
      tx
        .select({ id: apiKeys.id })
        .from(apiKeys)
        .where(and(eq(apiKeys.secretHash, HASH_B), isNull(apiKeys.revokedAt))),
    );
    expect(rows).toHaveLength(0);
  });

  it('the auth lookup finds the key inside its own tenant context', async () => {
    const rows = await withTenant(TENANT_A, (tx) =>
      tx
        .select({ id: apiKeys.id })
        .from(apiKeys)
        .where(and(eq(apiKeys.secretHash, HASH_A), isNull(apiKeys.revokedAt))),
    );
    expect(rows).toHaveLength(1);
  });
});
