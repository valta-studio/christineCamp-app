// Task 2.6: tax_rates passes the standard isolation spec (schema touched → RLS test).
import { afterAll, beforeAll, describe, it } from 'vitest';
import { taxRates } from '@/db/schema';
import {
  adminDb,
  assertTenantIsolation,
  closeAdmin,
  migrateTestDb,
  resetBaseFixtures,
  TENANT_A,
  TENANT_B,
} from './helpers';

beforeAll(async () => {
  await migrateTestDb();
  await resetBaseFixtures();
  for (const tenantId of [TENANT_A, TENANT_B]) {
    await adminDb.insert(taxRates).values({
      tenantId,
      validFrom: '2026-01-01',
      amountCents: 200,
    });
  }
});

afterAll(async () => {
  await closeAdmin();
});

describe('tax_rates tenant isolation', () => {
  it('passes the standard isolation spec', async () => {
    await assertTenantIsolation({ tableName: 'tax_rates' }, (tenantId) => ({
      tenant_id: tenantId,
      valid_from: '2026-07-01',
      amount_cents: 300,
    }));
  });
});
