// Task 2.7 AC: the time-travelled nightly run deletes exactly the eligible
// rows — nothing else — removes the stored signature image, and writes a
// deletion certificate (no personal data) to the audit log.
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditLog,
  coTravelers,
  guests,
  policeReports,
  retentionJobs,
  taxRecords,
} from '@/db/schema';
import { processRetentionDelete, scanRetention } from '@/jobs/processors/retention';
import { closeQueues, connection, retentionDeleteQueue } from '@/jobs/queues';
import { putSignature, signatureExists, signatureObjectKey } from '@/lib/storage/s3';
import {
  adminDb,
  closeAdmin,
  migrateTestDb,
  resetBaseFixtures,
  TENANT_A,
  TENANT_B,
} from '../rls/helpers';

// Fake clock: 2026-07-17. Same last-entry date, different statutes:
//   A1 AT last entry 2020-06-30 → retained until 2027-06-30 → KEEP
//   A2 AT last entry 2019-06-30 → retained until 2026-06-30 → DELETE
//   B1 CZ last entry 2020-06-30 → retained until 2026-06-30 → DELETE
//   B2 CZ last entry 2020-08-01 → retained until 2026-08-01 → KEEP
const NOW = new Date('2026-07-17T12:00:00Z');

const A1 = '00000000-0000-4000-8000-0000000000a1';
const A2 = '00000000-0000-4000-8000-0000000000a2';
const B1 = '00000000-0000-4000-8000-0000000000b1';
const B2 = '00000000-0000-4000-8000-0000000000b2';

const FIXTURES = [
  { id: A1, tenantId: TENANT_A, departureDate: '2020-06-30' },
  { id: A2, tenantId: TENANT_A, departureDate: '2019-06-30' },
  { id: B1, tenantId: TENANT_B, departureDate: '2020-06-30' },
  { id: B2, tenantId: TENANT_B, departureDate: '2020-08-01' },
];

const A2_SIGNATURE = signatureObjectKey(TENANT_A, A2);

beforeAll(async () => {
  await migrateTestDb();
  await resetBaseFixtures();
  await retentionDeleteQueue.obliterate({ force: true });

  for (const f of FIXTURES) {
    await adminDb.insert(guests).values({
      id: f.id,
      tenantId: f.tenantId,
      documentType: 'P',
      documentNumber: `DOC-${f.id.slice(-2)}`,
      nationality: 'DEU',
      lastName: 'Retention',
      firstName: 'Fixture',
      birthDate: '1985-05-05',
      arrivalDate: '2019-06-20',
      departureDate: f.departureDate,
      signatureObjectKey: f.id === A2 ? A2_SIGNATURE : null,
    });
    await adminDb.insert(coTravelers).values({
      tenantId: f.tenantId,
      guestId: f.id,
      name: 'Kid',
      birthDate: '2012-02-02',
    });
    await adminDb.insert(policeReports).values({ tenantId: f.tenantId, guestId: f.id, method: 'unl' });
    await adminDb.insert(taxRecords).values({ tenantId: f.tenantId, guestId: f.id, amountCents: 100 });
  }
  await putSignature(A2_SIGNATURE, new Uint8Array([137, 80, 78, 71]));
});

afterAll(async () => {
  await retentionDeleteQueue.obliterate({ force: true });
  await closeQueues();
  await connection.quit();
  await closeAdmin();
});

describe('nightly retention run (fake clock 2026-07-17)', () => {
  it('scan schedules the ledger for every guest and enqueues exactly the eligible deletions', async () => {
    await scanRetention(NOW);
    await scanRetention(NOW); // idempotent

    const ledger = await adminDb.select().from(retentionJobs);
    expect(ledger).toHaveLength(4);
    expect(
      ledger.map((l) => [l.entityId, l.deleteAfter, l.status]).sort(),
    ).toEqual([
      [A1, '2027-06-30', 'scheduled'],
      [A2, '2026-06-30', 'scheduled'],
      [B1, '2026-06-30', 'scheduled'],
      [B2, '2026-08-01', 'scheduled'],
    ]);

    const deleteJobs = (await retentionDeleteQueue.getJobs(['waiting', 'delayed'])).filter(
      (j) => j.name === 'delete',
    );
    expect(deleteJobs.map((j) => (j.data as { guestId: string }).guestId).sort()).toEqual([A2, B1]);
  });

  it('delete removes eligible guests with ALL dependent rows and the signature image', async () => {
    await processRetentionDelete({ tenantId: TENANT_A, guestId: A2 }, NOW);
    await processRetentionDelete({ tenantId: TENANT_B, guestId: B1 }, NOW);
    // re-run must be a no-op (job retry semantics)
    await processRetentionDelete({ tenantId: TENANT_A, guestId: A2 }, NOW);

    const remainingGuests = (await adminDb.select({ id: guests.id }).from(guests)).map((g) => g.id);
    expect(remainingGuests.sort()).toEqual([A1, B2]);

    for (const table of [coTravelers, policeReports, taxRecords] as const) {
      const rows = await adminDb.select({ guestId: table.guestId }).from(table);
      expect(rows.map((r) => r.guestId).sort()).toEqual([A1, B2]);
    }

    expect(await signatureExists(A2_SIGNATURE)).toBe(false);

    const ledger = await adminDb.select().from(retentionJobs);
    expect(new Map(ledger.map((l) => [l.entityId, l.status]))).toEqual(
      new Map([
        [A1, 'scheduled'],
        [A2, 'done'],
        [B1, 'done'],
        [B2, 'scheduled'],
      ]),
    );
  });

  it('refuses to delete a guest whose retention has not elapsed, even if asked', async () => {
    await processRetentionDelete({ tenantId: TENANT_A, guestId: A1 }, NOW);
    const [a1] = await adminDb.select({ id: guests.id }).from(guests).where(eq(guests.id, A1));
    expect(a1).toBeDefined();
  });

  it('writes a personal-data-free deletion certificate to the audit log', async () => {
    const certs = await adminDb
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'retention.hard_delete'), eq(auditLog.entityId, A2)));
    expect(certs).toHaveLength(1);
    const cert = certs[0]!;
    expect(cert.actorUserId).toBe('system:worker');
    expect(cert.diff).toEqual({
      certificate: {
        country: 'AT',
        lastEntryDate: '2019-06-30',
        retainedUntil: '2026-06-30',
        deletedAt: NOW.toISOString(),
        deletedRows: { guests: 1, co_travelers: 1, police_reports: 1, tax_records: 1 },
        signatureObjectDeleted: true,
      },
    });
    // certificate must not leak personal data
    expect(JSON.stringify(cert.diff)).not.toMatch(/Retention|Fixture|DOC-/);
  });
});
