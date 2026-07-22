/**
 * Task 2.3 — CZ report dispatcher.
 *
 * `scan` runs on a schedule: finds unreported non-CZE guests across all CZ
 * tenants, enqueues a `submit` job per guest immediately (well before the
 * 3-working-day deadline) and a one-shot escalation alert once the T-1
 * working day is reached. Deterministic job ids make both idempotent across
 * scans (one submission pipeline per (tenant, guest, stay), one escalation
 * email per stay).
 */
import { eq, isNotNull } from 'drizzle-orm';
import { guests, policeReports, tenants } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { czEngine, czEscalationDateISO } from '@/lib/compliance';
import { getCzHolidays } from '@/db/reference';
import { createOpsTask } from '@/lib/ops-tasks';
import { toDateISO } from '@/lib/time';
import type { CzEscalationJob, JobMeta, ReportSubmitJob } from '../queues';
import { deadlineAlertsQueue, reportDispatchQueue } from '../queues';

/** What the planner needs to know about a guest (query shape, DB-free). */
export type CzGuestReportState = {
  guestId: string;
  nationality: string;
  /** ISO `YYYY-MM-DD` arrival (stay start). */
  arrivalDate: string;
  /** True once a police report is exported/submitted/accepted. */
  reported: boolean;
};

export type DispatchPlan = {
  /** Guests to enqueue for Ubyport submission. */
  submit: { guestId: string; arrivalDate: string }[];
  /** Guests needing the T-1 working-day escalation alert. */
  escalate: { guestId: string; arrivalDate: string; dueDateISO: string }[];
};

/**
 * Pure dispatch decision — injected `now` makes the AC's time-travel tests
 * trivial. Deadline math comes from the compliance engine only (Hard Rule 4).
 */
export function planCzDispatch(
  guestStates: CzGuestReportState[],
  ctx: { now: Date; timezone: string; holidays?: ReadonlySet<string> },
): DispatchPlan {
  const plan: DispatchPlan = { submit: [], escalate: [] };
  const todayISO = toDateISO(ctx.now, ctx.timezone);

  for (const g of guestStates) {
    if (g.reported || !czEngine.appliesTo(g)) continue;

    plan.submit.push({ guestId: g.guestId, arrivalDate: g.arrivalDate });

    const escalationDate = czEscalationDateISO(g.arrivalDate, ctx.holidays);
    if (todayISO >= escalationDate) {
      const [deadline] = czEngine.deadlines(
        {
          arrivalAt: ctx.now, // unused by the CZ clock (calendar-date based)
          registeredAt: null,
          reportedAt: null,
          nationality: g.nationality,
          arrivalDate: g.arrivalDate,
        },
        { timezone: ctx.timezone, now: ctx.now, holidays: ctx.holidays },
      );
      plan.escalate.push({
        guestId: g.guestId,
        arrivalDate: g.arrivalDate,
        dueDateISO: deadline ? toDateISO(deadline.dueAt, ctx.timezone) : g.arrivalDate,
      });
    }
  }
  return plan;
}

const REPORTED_STATUSES = new Set(['exported', 'submitted', 'accepted']);

async function unreportedStates(tenantId: string): Promise<CzGuestReportState[]> {
  return withTenant(tenantId, async (tx) => {
    const rows = await tx
      .select({
        guestId: guests.id,
        nationality: guests.nationality,
        arrivalDate: guests.arrivalDate,
        reportStatus: policeReports.status,
      })
      .from(guests)
      .leftJoin(policeReports, eq(policeReports.guestId, guests.id))
      // §101: the reporting duty arises only after the guest is accommodated.
      // Pre-arrival self-check-ins stay registered_at = null until reception
      // confirms arrival — never dispatch those (the booking may be cancelled).
      .where(isNotNull(guests.registeredAt));

    const byGuest = new Map<string, CzGuestReportState>();
    for (const row of rows) {
      const state = byGuest.get(row.guestId) ?? {
        guestId: row.guestId,
        nationality: row.nationality,
        arrivalDate: row.arrivalDate,
        reported: false,
      };
      if (row.reportStatus && REPORTED_STATUSES.has(row.reportStatus)) state.reported = true;
      byGuest.set(row.guestId, state);
    }
    return [...byGuest.values()];
  });
}

/** The scheduled scan across all CZ tenants. */
export async function scanCzTenants(now: Date = new Date()): Promise<void> {
  const { db } = await import('@/db/client');
  const czTenants = await db
    .select({ id: tenants.id, timezone: tenants.timezone })
    .from(tenants)
    .where(eq(tenants.country, 'CZ'));
  if (czTenants.length === 0) return;

  // seeded holiday calendar drives the working-day deadline math; the
  // engine's built-in constant is only a fallback (it ends at 2030)
  const holidays = await getCzHolidays();

  for (const tenant of czTenants) {
    const states = await unreportedStates(tenant.id);
    const plan = planCzDispatch(states, {
      now,
      timezone: tenant.timezone,
      holidays: holidays.size > 0 ? holidays : undefined,
    });

    for (const s of plan.submit) {
      const payload: ReportSubmitJob = {
        tenantId: tenant.id,
        guestId: s.guestId,
        arrivalDate: s.arrivalDate,
      };
      await reportDispatchQueue.add('submit', payload, {
        // idempotency key per (tenant, guest, stay)
        jobId: `submit_${tenant.id}_${s.guestId}_${s.arrivalDate}`,
      });
    }
    for (const e of plan.escalate) {
      const payload: CzEscalationJob = {
        tenantId: tenant.id,
        guestId: e.guestId,
        dueDateISO: e.dueDateISO,
      };
      await deadlineAlertsQueue.add('cz-escalation', payload, {
        // one escalation email per (tenant, guest, stay)
        jobId: `cz-escalation_${tenant.id}_${e.guestId}_${e.arrivalDate}`,
      });
    }
  }
}

/**
 * Ubyport submission. ⛔ Blocked on 0.8: `lib/ubyport/ws.ts` (task 2.2) needs
 * the official WS docs + credentials — never guess the format. Until then the
 * duty is surfaced as a deduped dashboard task so the operator reports through
 * the official channel manually (Hard Rule 5: never silently dropped).
 */
export async function processSubmit(data: ReportSubmitJob & JobMeta): Promise<void> {
  await createOpsTask(data.tenantId, {
    kind: 'ubyport-manual-report-needed',
    title: 'CZ police report cannot be sent automatically yet — report this guest manually',
    detail: {
      guestId: data.guestId,
      arrivalDate: data.arrivalDate,
      reason: 'Ubyport web-service client pending official spec/credentials (task 0.8/2.2)',
    },
    entity: 'guest',
    entityId: data.guestId,
  });
}
