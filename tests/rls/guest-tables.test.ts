// Task 1.3 AC: every guest-domain table passes the standard isolation spec.
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bookings,
  coTravelers,
  guests,
  policeReports,
  retentionJobs,
  sentAlerts,
  taxRecords,
} from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { hashCheckinSecret } from '@/lib/checkin-token';
import {
  adminDb,
  assertTenantIsolation,
  closeAdmin,
  migrateTestDb,
  resetBaseFixtures,
  TENANT_A,
  TENANT_B,
} from './helpers';

const GUEST_A = '00000000-0000-4000-8000-0000000000a1';
const GUEST_B = '00000000-0000-4000-8000-0000000000b1';

beforeAll(async () => {
  await migrateTestDb();
  await resetBaseFixtures();

  for (const [tenantId, guestId] of [
    [TENANT_A, GUEST_A],
    [TENANT_B, GUEST_B],
  ] as const) {
    await adminDb.insert(bookings).values({
      tenantId,
      label: 'Fixture booking',
      arrivalDate: '2026-07-01',
    });
    await adminDb.insert(guests).values({
      id: guestId,
      tenantId,
      documentType: 'P',
      documentNumber: 'X123456',
      nationality: 'DEU',
      lastName: 'Fixture',
      firstName: 'Guest',
      birthDate: '1990-01-01',
      arrivalDate: '2026-07-01',
    });
    await adminDb.insert(coTravelers).values({
      tenantId,
      guestId,
      name: 'Kid Fixture',
      birthDate: '2015-05-05',
    });
    await adminDb.insert(policeReports).values({ tenantId, guestId, method: 'unl' });
    await adminDb.insert(taxRecords).values({ tenantId, guestId, amountCents: 250 });
    await adminDb.insert(retentionJobs).values({
      tenantId,
      entity: 'guest',
      entityId: guestId,
      deleteAfter: '2033-07-01',
    });
    await adminDb.insert(sentAlerts).values({
      tenantId,
      kind: 'at-missing-register',
      entityId: guestId,
    });
  }
});

afterAll(async () => {
  await closeAdmin();
});

describe('guest-domain tenant isolation', () => {
  it('bookings', async () => {
    await assertTenantIsolation({ tableName: 'bookings' }, (tenantId) => ({
      tenant_id: tenantId,
      label: 'spec',
      arrival_date: '2026-07-02',
    }));
  });

  it('guests', async () => {
    await assertTenantIsolation({ tableName: 'guests' }, (tenantId) => ({
      tenant_id: tenantId,
      document_type: 'P',
      document_number: 'SPEC1',
      nationality: 'AUT',
      last_name: 'Spec',
      first_name: 'Spec',
      birth_date: '1990-01-01',
      arrival_date: '2026-07-02',
    }));
  });

  it('co_travelers', async () => {
    await assertTenantIsolation({ tableName: 'co_travelers' }, (tenantId) => ({
      tenant_id: tenantId,
      guest_id: tenantId === TENANT_A ? GUEST_A : GUEST_B,
      name: 'Spec kid',
      birth_date: '2016-06-06',
    }));
  });

  it('police_reports', async () => {
    await assertTenantIsolation({ tableName: 'police_reports' }, (tenantId) => ({
      tenant_id: tenantId,
      guest_id: tenantId === TENANT_A ? GUEST_A : GUEST_B,
      method: 'unl',
    }));
  });

  it('tax_records', async () => {
    await assertTenantIsolation({ tableName: 'tax_records' }, (tenantId) => ({
      tenant_id: tenantId,
      guest_id: tenantId === TENANT_A ? GUEST_A : GUEST_B,
      amount_cents: 100,
    }));
  });

  it('retention_jobs', async () => {
    await assertTenantIsolation({ tableName: 'retention_jobs' }, (tenantId) => ({
      tenant_id: tenantId,
      entity: 'guest',
      entity_id: tenantId === TENANT_A ? GUEST_A : GUEST_B,
      delete_after: '2033-01-01',
    }));
  });

  it('sent_alerts', async () => {
    await assertTenantIsolation({ tableName: 'sent_alerts' }, (tenantId) => ({
      tenant_id: tenantId,
      kind: 'cz-escalation',
      entity_id: tenantId === TENANT_A ? GUEST_A : GUEST_B,
    }));
  });

  // Task 2.5: the guest route resolves pre-arrival tokens by hash inside the
  // tenant context embedded in the token — a token replayed under another
  // tenant's context must find nothing, with only the standard policy.
  it('checkin token hash lookup cannot cross tenants', async () => {
    const hash = hashCheckinSecret('rls-replay-spec-secret');
    await adminDb.insert(bookings).values({
      tenantId: TENANT_B,
      label: 'Token replay fixture',
      arrivalDate: '2026-07-03',
      checkinTokenHash: hash,
    });

    const lookup = (tenantId: string) =>
      withTenant(tenantId, (tx) =>
        tx
          .select({ id: bookings.id })
          .from(bookings)
          .where(eq(bookings.checkinTokenHash, hash)),
      );

    expect(await lookup(TENANT_A)).toHaveLength(0);
    expect(await lookup(TENANT_B)).toHaveLength(1);
  });
});
