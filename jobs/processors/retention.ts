/**
 * Task 2.7 — statutory retention worker.
 *
 * Nightly `scan`: for every tenant it computes each guest's retention date
 * from the compliance engine (7y AT / 6y CZ from the last register entry,
 * Hard Rule 4), keeps the `retention_jobs` ledger up to date, and enqueues an
 * idempotent `delete` job per guest whose retention has elapsed. `delete`
 * hard-deletes the guest with all dependent rows AND the stored signature
 * image, then writes a personal-data-free deletion certificate to the audit
 * log — record and certificate commit atomically.
 */
import { and, eq } from 'drizzle-orm';
import { coTravelers, guests, policeReports, retentionJobs, taxRecords, tenants } from '@/db/schema';
import type { TenantTx } from '@/db/with-tenant';
import { withTenant } from '@/db/with-tenant';
import { audit } from '@/lib/audit';
import type { Country } from '@/lib/compliance';
import { engineFor } from '@/lib/compliance';
import { SYSTEM_ACTOR } from '@/lib/ops-tasks';
import { deleteSignature } from '@/lib/storage/s3';
import { toDateISO } from '@/lib/time';
import type { JobMeta } from '../queues';
import { retentionDeleteQueue } from '../queues';

export type RetentionDeleteJob = JobMeta & { guestId: string };

/** The stay dates that constitute register entries for a guest row. */
export type GuestStayDates = {
  arrivalDate: string;
  departureDate: string | null;
  actualDepartureDate: string | null;
};

/** Last register-entry date: the most recent stay date recorded for the guest. */
export function lastEntryDateISO(guest: GuestStayDates): string {
  // ISO date strings compare correctly as strings
  return [guest.arrivalDate, guest.departureDate, guest.actualDepartureDate]
    .filter((d): d is string => d !== null)
    .sort()
    .at(-1)!;
}

export type RetentionState = GuestStayDates & { guestId: string };

export type RetentionPlan = {
  /** Every guest with its computed delete-after date (ledger upsert). */
  schedule: { guestId: string; deleteAfter: string }[];
  /** Guests whose retention has elapsed — strictly past deleteAfter. */
  deleteNow: string[];
};

/** Pure retention decision — injected `todayISO` for the AC's time-travel test. */
export function planRetention(
  guestStates: RetentionState[],
  country: Country,
  todayISO: string,
): RetentionPlan {
  const engine = engineFor(country);
  const plan: RetentionPlan = { schedule: [], deleteNow: [] };
  for (const g of guestStates) {
    const deleteAfter = engine.retentionDate(lastEntryDateISO(g));
    plan.schedule.push({ guestId: g.guestId, deleteAfter });
    if (todayISO > deleteAfter) plan.deleteNow.push(g.guestId);
  }
  return plan;
}

async function upsertLedger(
  tx: TenantTx,
  tenantId: string,
  entry: { guestId: string; deleteAfter: string },
): Promise<void> {
  const [existing] = await tx
    .select({ id: retentionJobs.id, deleteAfter: retentionJobs.deleteAfter })
    .from(retentionJobs)
    .where(
      and(
        eq(retentionJobs.tenantId, tenantId),
        eq(retentionJobs.entity, 'guest'),
        eq(retentionJobs.entityId, entry.guestId),
        eq(retentionJobs.status, 'scheduled'),
      ),
    );
  if (!existing) {
    await tx.insert(retentionJobs).values({
      tenantId,
      entity: 'guest',
      entityId: entry.guestId,
      deleteAfter: entry.deleteAfter,
    });
  } else if (existing.deleteAfter !== entry.deleteAfter) {
    // stay dates changed since scheduling — keep the ledger authoritative
    await tx
      .update(retentionJobs)
      .set({ deleteAfter: entry.deleteAfter })
      .where(eq(retentionJobs.id, existing.id));
  }
}

/** The nightly scan across all tenants. */
export async function scanRetention(now: Date = new Date()): Promise<void> {
  const { db } = await import('@/db/client');
  const allTenants = await db
    .select({ id: tenants.id, country: tenants.country, timezone: tenants.timezone })
    .from(tenants);

  for (const tenant of allTenants) {
    const todayISO = toDateISO(now, tenant.timezone);
    const plan = await withTenant(tenant.id, async (tx) => {
      const states = await tx
        .select({
          guestId: guests.id,
          arrivalDate: guests.arrivalDate,
          departureDate: guests.departureDate,
          actualDepartureDate: guests.actualDepartureDate,
        })
        .from(guests);
      const p = planRetention(states, tenant.country, todayISO);
      for (const entry of p.schedule) await upsertLedger(tx, tenant.id, entry);
      return p;
    });

    for (const guestId of plan.deleteNow) {
      const payload: RetentionDeleteJob = { tenantId: tenant.id, guestId };
      await retentionDeleteQueue.add('delete', payload, {
        jobId: `retention-delete_${tenant.id}_${guestId}`,
      });
    }
  }
}

/** Hard-deletes one guest whose retention has elapsed. Idempotent, re-verifies eligibility. */
export async function processRetentionDelete(
  data: RetentionDeleteJob,
  now: Date = new Date(),
): Promise<void> {
  const { db } = await import('@/db/client');
  const [tenant] = await db
    .select({ country: tenants.country, timezone: tenants.timezone })
    .from(tenants)
    .where(eq(tenants.id, data.tenantId));
  if (!tenant) throw new Error(`tenant ${data.tenantId} not found`);

  await withTenant(data.tenantId, async (tx) => {
    const [guest] = await tx
      .select({
        arrivalDate: guests.arrivalDate,
        departureDate: guests.departureDate,
        actualDepartureDate: guests.actualDepartureDate,
        signatureObjectKey: guests.signatureObjectKey,
      })
      .from(guests)
      .where(eq(guests.id, data.guestId));
    if (!guest) return; // already deleted (job retry / duplicate)

    // re-verify at delete time — never trust a stale scan. This MUST precede
    // any destruction: stay dates may have moved the retention date into the
    // future since scheduling, and the guest (incl. the statutory AT
    // signature) must then survive untouched.
    const engine = engineFor(tenant.country);
    const lastEntry = lastEntryDateISO(guest);
    const deleteAfter = engine.retentionDate(lastEntry);
    const todayISO = toDateISO(now, tenant.timezone);
    if (todayISO <= deleteAfter) return;

    // Signature image before the row deletes: if object storage fails, the
    // transaction rolls back, the DB row survives and the job retries — no
    // orphaned PII in the bucket, no half-deleted register entry.
    const signatureKey = guest.signatureObjectKey;
    if (signatureKey) await deleteSignature(signatureKey);

    const deletedTax = await tx
      .delete(taxRecords)
      .where(eq(taxRecords.guestId, data.guestId))
      .returning({ id: taxRecords.id });
    const deletedReports = await tx
      .delete(policeReports)
      .where(eq(policeReports.guestId, data.guestId))
      .returning({ id: policeReports.id });
    const deletedCoTravelers = await tx
      .delete(coTravelers)
      .where(eq(coTravelers.guestId, data.guestId))
      .returning({ id: coTravelers.id });
    await tx.delete(guests).where(eq(guests.id, data.guestId));

    await tx
      .update(retentionJobs)
      .set({ status: 'done' })
      .where(
        and(
          eq(retentionJobs.tenantId, data.tenantId),
          eq(retentionJobs.entity, 'guest'),
          eq(retentionJobs.entityId, data.guestId),
        ),
      );

    // Deletion certificate: proves the statutory deletion happened without
    // reintroducing personal data into the audit trail (Hard Rule 7).
    await audit(tx, {
      tenantId: data.tenantId,
      actorUserId: SYSTEM_ACTOR,
      action: 'retention.hard_delete',
      entity: 'guest',
      entityId: data.guestId,
      diff: {
        certificate: {
          country: tenant.country,
          lastEntryDate: lastEntry,
          retainedUntil: deleteAfter,
          deletedAt: now.toISOString(),
          deletedRows: {
            guests: 1,
            co_travelers: deletedCoTravelers.length,
            police_reports: deletedReports.length,
            tax_records: deletedTax.length,
          },
          signatureObjectDeleted: signatureKey !== null,
        },
      },
    });
  });
}
