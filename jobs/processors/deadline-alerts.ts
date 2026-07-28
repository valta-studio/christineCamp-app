/**
 * Task 2.4 — AT register-entry alerts (plus delivery of CZ escalation emails
 * enqueued by the report dispatcher, task 2.3).
 *
 * `scan` runs on a schedule: for every AT tenant it finds bookings that
 * arrived ≥20h ago without any completed register entry and enqueues a
 * one-shot alert email to the tenant's owners/managers.
 */
import { and, eq, isNotNull } from 'drizzle-orm';
import { bookings, guests, policeReports, sentAlerts, tenants } from '@/db/schema';
import type { TenantTx } from '@/db/with-tenant';
import { withTenant } from '@/db/with-tenant';
import { atRegisterAlertAt } from '@/lib/compliance';
import { sendMail } from '@/lib/mail';
import type { AtMissingRegisterJob, CzEscalationJob } from '../queues';
import { deadlineAlertsQueue } from '../queues';
import { atMissingRegisterEmail, czEscalationEmail, localeForCountry } from '../emails';
import { alertRecipients } from '../recipients';

/** What the planner needs to know about an arrived booking (DB-free). */
export type AtBookingState = {
  bookingId: string;
  arrivedAt: Date;
  hasRegisteredGuest: boolean;
};

/**
 * Pure alert decision — injected `now` for the AC's fake-clock test. The 20h
 * threshold comes from the compliance layer only (Hard Rule 4).
 */
export function planAtAlerts(states: AtBookingState[], now: Date): string[] {
  return states
    .filter((b) => !b.hasRegisteredGuest && now >= atRegisterAlertAt(b.arrivedAt))
    .map((b) => b.bookingId);
}

async function arrivedBookingStates(tenantId: string): Promise<AtBookingState[]> {
  return withTenant(tenantId, async (tx) => {
    const rows = await tx
      .select({
        bookingId: bookings.id,
        arrivedAt: bookings.arrivedAt,
        registeredGuestId: guests.id,
      })
      .from(bookings)
      .leftJoin(guests, and(eq(guests.bookingId, bookings.id), isNotNull(guests.registeredAt)))
      .where(eq(bookings.status, 'arrived'));

    const byBooking = new Map<string, AtBookingState>();
    for (const row of rows) {
      if (!row.arrivedAt) continue; // legacy rows without an arrival instant
      const state = byBooking.get(row.bookingId) ?? {
        bookingId: row.bookingId,
        arrivedAt: row.arrivedAt,
        hasRegisteredGuest: false,
      };
      if (row.registeredGuestId) state.hasRegisteredGuest = true;
      byBooking.set(row.bookingId, state);
    }
    return [...byBooking.values()];
  });
}

/** The scheduled scan across all AT tenants. */
export async function scanAtTenants(now: Date = new Date()): Promise<void> {
  const { db } = await import('@/db/client');
  const atTenants = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.country, 'AT'));

  for (const tenant of atTenants) {
    const states = await arrivedBookingStates(tenant.id);
    for (const bookingId of planAtAlerts(states, now)) {
      const payload: AtMissingRegisterJob = { tenantId: tenant.id, bookingId };
      await deadlineAlertsQueue.add('at-missing-register', payload, {
        // one alert per arrived booking
        jobId: `at-missing-register_${tenant.id}_${bookingId}`,
      });
    }
  }
}

function appBaseUrl(): string {
  return process.env.APP_BASE_URL ?? process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
}

/**
 * Durable one-shot guard: BullMQ job ids stop deduplicating once
 * removeOnComplete evicts the completed job, so the scans re-enqueue the same
 * alert every eviction cycle. The sent_alerts ledger is the source of truth.
 */
async function alertAlreadySent(tx: TenantTx, kind: string, entityId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: sentAlerts.id })
    .from(sentAlerts)
    .where(and(eq(sentAlerts.kind, kind), eq(sentAlerts.entityId, entityId)))
    .limit(1);
  return row !== undefined;
}

async function recordAlertSent(tenantId: string, kind: string, entityId: string): Promise<void> {
  await withTenant(tenantId, (tx) =>
    tx.insert(sentAlerts).values({ tenantId, kind, entityId }).onConflictDoNothing(),
  );
}

async function tenantInfo(tenantId: string) {
  const { db } = await import('@/db/client');
  const [tenant] = await db
    .select({ slug: tenants.slug, name: tenants.name, country: tenants.country })
    .from(tenants)
    .where(eq(tenants.id, tenantId));
  if (!tenant) throw new Error(`tenant ${tenantId} not found`);
  return tenant;
}

export async function processAtMissingRegister(data: AtMissingRegisterJob): Promise<void> {
  const tenant = await tenantInfo(data.tenantId);
  const outcome = await withTenant(data.tenantId, async (tx) => {
    // one alert per arrived booking, durable across BullMQ job eviction
    if (await alertAlreadySent(tx, 'at-missing-register', data.bookingId)) return null;

    const [booking] = await tx
      .select({ label: bookings.label, arrivedAt: bookings.arrivedAt })
      .from(bookings)
      .where(eq(bookings.id, data.bookingId));
    if (!booking?.arrivedAt) return null;

    // the entry may have been completed between scan and delivery — re-check
    const [registered] = await tx
      .select({ id: guests.id })
      .from(guests)
      .where(and(eq(guests.bookingId, data.bookingId), isNotNull(guests.registeredAt)))
      .limit(1);
    if (registered) return null;

    // suppressed by tenant notification settings: still ledgered below, so
    // re-enabling the alert later never emails stale incidents
    const to = await alertRecipients(tx, data.tenantId, 'at-missing-register');
    if (to === null) return { mail: null };

    return {
      mail: await atMissingRegisterEmail({
        to,
        locale: localeForCountry(tenant.country),
        bookingLabel: booking.label,
        arrivedAtISO: booking.arrivedAt.toISOString(),
        tenantName: tenant.name,
        checkinUrl: `${appBaseUrl()}/${tenant.slug}/checkin`,
      }),
    };
  });
  if (outcome) {
    if (outcome.mail) await sendMail(outcome.mail);
    await recordAlertSent(data.tenantId, 'at-missing-register', data.bookingId);
  }
}

export async function processCzEscalation(data: CzEscalationJob): Promise<void> {
  const tenant = await tenantInfo(data.tenantId);
  const outcome = await withTenant(data.tenantId, async (tx) => {
    // one escalation email per stay, durable across BullMQ job eviction
    if (await alertAlreadySent(tx, 'cz-escalation', data.guestId)) return null;

    const [guest] = await tx
      .select({ firstName: guests.firstName, lastName: guests.lastName })
      .from(guests)
      .where(eq(guests.id, data.guestId));
    if (!guest) return null;

    // the report may have gone out between scan and delivery — re-check
    const reports = await tx
      .select({ status: policeReports.status })
      .from(policeReports)
      .where(eq(policeReports.guestId, data.guestId));
    if (reports.some((r) => ['exported', 'submitted', 'accepted'].includes(r.status))) return null;

    // suppressed by tenant notification settings: still ledgered below, so
    // re-enabling the alert later never emails stale incidents
    const to = await alertRecipients(tx, data.tenantId, 'cz-escalation');
    if (to === null) return { mail: null };

    return {
      mail: await czEscalationEmail({
        to,
        locale: localeForCountry(tenant.country),
        guestName: `${guest.lastName}, ${guest.firstName}`,
        dueDateISO: data.dueDateISO,
        tenantName: tenant.name,
        registerUrl: `${appBaseUrl()}/${tenant.slug}/register`,
      }),
    };
  });
  if (outcome) {
    if (outcome.mail) await sendMail(outcome.mail);
    await recordAlertSent(data.tenantId, 'cz-escalation', data.guestId);
  }
}
