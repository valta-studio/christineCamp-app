import { Queue } from 'bullmq';
import IORedis from 'ioredis';

export const connection = new IORedis(process.env.REDIS_URL ?? 'redis://redis:6379', {
  // required by BullMQ workers (blocking commands must not be retried)
  maxRetriesPerRequest: null,
});

export const QUEUE_NAMES = {
  heartbeat: 'heartbeat',
  reportDispatch: 'report-dispatch',
  deadlineAlerts: 'deadline-alerts',
  retentionDelete: 'retention-delete',
  deadLetter: 'dead-letter',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

/** Every tenant-scoped job payload carries its tenant (per-tenant job metadata). */
export type JobMeta = { tenantId: string };

/** Ubyport submission for one guest stay (report-dispatch queue, name 'submit'). */
export type ReportSubmitJob = JobMeta & { guestId: string; arrivalDate: string };

/** CZ T-1 working-day escalation email (deadline-alerts queue, name 'cz-escalation'). */
export type CzEscalationJob = JobMeta & { guestId: string; dueDateISO: string };

/** AT T+20h missing-register-entry alert (deadline-alerts queue, name 'at-missing-register'). */
export type AtMissingRegisterJob = JobMeta & { bookingId: string };

/** Entry parked on the dead-letter queue after a job exhausts its retries. */
export type DeadLetterEntry = {
  originalQueue: string;
  jobName: string;
  jobId: string | undefined;
  payload: unknown;
  error: string;
  attemptsMade: number;
  failedAt: string;
};

/**
 * Authority submissions and alerts must never be fire-and-forget (Hard Rule 5):
 * retried with exponential backoff, then parked on the dead-letter queue and
 * surfaced as a dashboard task.
 */
export const DEFAULT_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 30_000 } as const,
  removeOnComplete: { age: 7 * 24 * 3600, count: 1000 },
  // failed jobs are copied to the DLQ by the worker; keep the original a while for debugging
  removeOnFail: { age: 30 * 24 * 3600 },
};

function makeQueue(name: QueueName): Queue {
  return new Queue(name, { connection, defaultJobOptions: DEFAULT_JOB_OPTIONS });
}

export const heartbeatQueue = makeQueue(QUEUE_NAMES.heartbeat);
export const reportDispatchQueue = makeQueue(QUEUE_NAMES.reportDispatch);
export const deadlineAlertsQueue = makeQueue(QUEUE_NAMES.deadlineAlerts);
export const retentionDeleteQueue = makeQueue(QUEUE_NAMES.retentionDelete);

// Holding queue only — no worker consumes it; entries leave via the dashboard
// task flow (retry/resolve). Jobs are added pre-completed state and just sit.
export const deadLetterQueue = new Queue(QUEUE_NAMES.deadLetter, { connection });

export const ALL_QUEUES = [
  heartbeatQueue,
  reportDispatchQueue,
  deadlineAlertsQueue,
  retentionDeleteQueue,
  deadLetterQueue,
];

export async function closeQueues(): Promise<void> {
  await Promise.all(ALL_QUEUES.map((q) => q.close()));
}
