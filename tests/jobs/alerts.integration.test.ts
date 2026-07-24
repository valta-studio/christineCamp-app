// Tasks 2.3/2.4 AC: the scheduled scans enqueue idempotent jobs at the right
// (fake-clock) times, and the alert emails actually arrive (mailpit) with the
// tenant-language content. Runs inside the compose stack (pnpm test:jobs).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bookings, guests } from '@/db/schema';
import {
  processAtMissingRegister,
  processCzEscalation,
  scanAtTenants,
} from '@/jobs/processors/deadline-alerts';
import { scanCzTenants } from '@/jobs/processors/report-dispatch';
import {
  closeQueues,
  connection,
  deadlineAlertsQueue,
  reportDispatchQueue,
} from '@/jobs/queues';
import {
  adminDb,
  closeAdmin,
  migrateTestDb,
  resetBaseFixtures,
  TENANT_A,
  TENANT_B,
} from '../rls/helpers';

const MAILPIT = process.env.MAILPIT_API ?? 'http://mailpit:8025';

const CZ_GUEST = '00000000-0000-4000-8000-0000000000c1';
const CZ_PREARRIVAL_GUEST = '00000000-0000-4000-8000-0000000000c2';
const AT_BOOKING = '00000000-0000-4000-8000-0000000000d1';

// Arrival Fri 2026-07-17 → escalation Tue 21, due Wed 22 (no holidays in range).
const CZ_ARRIVAL = '2026-07-17';

async function clearMailpit() {
  await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE' });
}

type MailpitMessage = { To: { Address: string }[]; Subject: string; Text: string };

async function latestMail(): Promise<MailpitMessage> {
  for (let i = 0; i < 50; i++) {
    const list = (await (await fetch(`${MAILPIT}/api/v1/messages`)).json()) as {
      messages: { ID: string }[];
    };
    const id = list.messages[0]?.ID;
    if (id) {
      return (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as MailpitMessage;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('no mail arrived in mailpit');
}

beforeAll(async () => {
  await migrateTestDb();
  await resetBaseFixtures();
  await Promise.all([
    reportDispatchQueue.obliterate({ force: true }),
    deadlineAlertsQueue.obliterate({ force: true }),
  ]);

  // CZ tenant (B): unreported German guest, accommodated (registered) on
  // arrival — the dispatcher must never pick up unregistered pre-arrival rows
  await adminDb.insert(guests).values({
    id: CZ_GUEST,
    tenantId: TENANT_B,
    documentType: 'P',
    documentNumber: 'C123456',
    nationality: 'DEU',
    lastName: 'Novak',
    firstName: 'Dieter',
    birthDate: '1980-01-01',
    arrivalDate: CZ_ARRIVAL,
    registeredAt: new Date('2026-07-17T10:00:00Z'),
  });
  // CZ tenant (B): pre-arrival self-check-in (registered_at null) — §101 duty
  // only arises after accommodation, so the scan must never dispatch this one
  await adminDb.insert(guests).values({
    id: CZ_PREARRIVAL_GUEST,
    tenantId: TENANT_B,
    documentType: 'P',
    documentNumber: 'C654321',
    nationality: 'DEU',
    lastName: 'Vorab',
    firstName: 'Greta',
    birthDate: '1985-02-02',
    arrivalDate: CZ_ARRIVAL,
    registeredAt: null,
  });

  // AT tenant (A): booking arrived 21h ago, no register entry
  await adminDb.insert(bookings).values({
    id: AT_BOOKING,
    tenantId: TENANT_A,
    label: 'Parcel 12 — Familie Huber',
    arrivalDate: '2026-07-16',
    status: 'arrived',
    arrivedAt: new Date(Date.now() - 21 * 3_600_000),
  });
});

afterAll(async () => {
  await Promise.all([
    reportDispatchQueue.obliterate({ force: true }),
    deadlineAlertsQueue.obliterate({ force: true }),
  ]);
  await closeQueues();
  await connection.quit();
  await closeAdmin();
});

describe('CZ report dispatcher scan (fake clock)', () => {
  it('enqueues the submission immediately, but no escalation before T-1', async () => {
    await scanCzTenants(new Date('2026-07-17T14:00:00Z'));

    const submit = await reportDispatchQueue.getJob(
      `submit_${TENANT_B}_${CZ_GUEST}_${CZ_ARRIVAL}`,
    );
    expect(submit?.data).toMatchObject({ tenantId: TENANT_B, guestId: CZ_GUEST });

    const escalation = await deadlineAlertsQueue.getJob(
      `cz-escalation_${TENANT_B}_${CZ_GUEST}_${CZ_ARRIVAL}`,
    );
    expect(escalation).toBeUndefined();

    // never a submission for a guest who has not been accommodated yet
    const prearrival = await reportDispatchQueue.getJob(
      `submit_${TENANT_B}_${CZ_PREARRIVAL_GUEST}_${CZ_ARRIVAL}`,
    );
    expect(prearrival).toBeUndefined();
  });

  it('enqueues exactly one escalation once T-1 working day is reached', async () => {
    // Tue 2026-07-21 in Europe/Prague — and scan twice to prove idempotency
    await scanCzTenants(new Date('2026-07-21T06:00:00Z'));
    await scanCzTenants(new Date('2026-07-21T08:00:00Z'));

    const escalation = await deadlineAlertsQueue.getJob(
      `cz-escalation_${TENANT_B}_${CZ_GUEST}_${CZ_ARRIVAL}`,
    );
    expect(escalation?.data).toMatchObject({
      tenantId: TENANT_B,
      guestId: CZ_GUEST,
      dueDateISO: '2026-07-22',
    });

    const all = await deadlineAlertsQueue.getJobs(['waiting', 'delayed', 'completed', 'failed']);
    expect(all.filter((j) => j.name === 'cz-escalation')).toHaveLength(1);
  });
});

describe('AT deadline-alert scan (fake clock)', () => {
  it('enqueues one alert for a booking arrived ≥20h ago without register entry', async () => {
    await scanAtTenants(new Date());
    await scanAtTenants(new Date()); // idempotent

    const alerts = (
      await deadlineAlertsQueue.getJobs(['waiting', 'delayed', 'completed', 'failed'])
    ).filter((j) => j.name === 'at-missing-register');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.data).toMatchObject({ tenantId: TENANT_A, bookingId: AT_BOOKING });
  });
});

describe('alert emails land in mailpit with tenant-language content', () => {
  it('AT missing-register alert goes to the owner in German', async () => {
    await clearMailpit();
    await processAtMissingRegister({ tenantId: TENANT_A, bookingId: AT_BOOKING });

    const mail = await latestMail();
    expect(mail.To.map((t) => t.Address)).toEqual(['a@rls.test']);
    expect(mail.Subject).toBe('Gästeverzeichnis-Eintrag fehlt: Parcel 12 — Familie Huber');
    expect(mail.Text).toContain('binnen 24 Stunden');
    expect(mail.Text).toContain('/rls-tenant-a/checkin');
  });

  it('CZ escalation goes to the owner in Czech with the due date', async () => {
    await clearMailpit();
    await processCzEscalation({
      tenantId: TENANT_B,
      guestId: CZ_GUEST,
      dueDateISO: '2026-07-22',
    });

    const mail = await latestMail();
    expect(mail.To.map((t) => t.Address)).toEqual(['b@rls.test']);
    expect(mail.Subject).toBe('Hlášení Ubyport je splatné zítra: Novak, Dieter');
    expect(mail.Text).toContain('2026-07-22');
    expect(mail.Text).toContain('/rls-tenant-b/register');
  });
});
