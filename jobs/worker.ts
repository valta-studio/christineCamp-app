import type { Worker } from 'bullmq';
import { createQueueWorker } from './create-worker';
import { startQueueDashboard } from './dashboard';
import {
  processAtMissingRegister,
  processCzEscalation,
  scanAtTenants,
} from './processors/deadline-alerts';
import { processSubmit, scanCzTenants } from './processors/report-dispatch';
import type { RetentionDeleteJob } from './processors/retention';
import { processRetentionDelete, scanRetention } from './processors/retention';
import type { AtMissingRegisterJob, CzEscalationJob, ReportSubmitJob } from './queues';
import {
  closeQueues,
  deadlineAlertsQueue,
  heartbeatQueue,
  QUEUE_NAMES,
  reportDispatchQueue,
  retentionDeleteQueue,
} from './queues';
import { initTelemetry } from './telemetry';

initTelemetry();

// Processor registry: retention-delete (2.7) plugs in here. Jobs live in
// Redis, so a worker restart (docker compose restart worker) never loses
// queued or delayed jobs.
const workers: Worker[] = [
  createQueueWorker(QUEUE_NAMES.heartbeat, async (job) => {
    console.log(`[worker] heartbeat job ${job.id} processed`);
  }),

  createQueueWorker(QUEUE_NAMES.reportDispatch, async (job) => {
    switch (job.name) {
      case 'scan':
        return scanCzTenants();
      case 'submit':
        return processSubmit(job.data as ReportSubmitJob);
      default:
        throw new Error(`unknown report-dispatch job: ${job.name}`);
    }
  }),

  createQueueWorker(QUEUE_NAMES.deadlineAlerts, async (job) => {
    switch (job.name) {
      case 'scan':
        return scanAtTenants();
      case 'at-missing-register':
        return processAtMissingRegister(job.data as AtMissingRegisterJob);
      case 'cz-escalation':
        return processCzEscalation(job.data as CzEscalationJob);
      default:
        throw new Error(`unknown deadline-alerts job: ${job.name}`);
    }
  }),

  createQueueWorker(QUEUE_NAMES.retentionDelete, async (job) => {
    switch (job.name) {
      case 'scan':
        return scanRetention();
      case 'delete':
        return processRetentionDelete(job.data as RetentionDeleteJob);
      default:
        throw new Error(`unknown retention-delete job: ${job.name}`);
    }
  }),
];

const dashboard = startQueueDashboard();

async function main() {
  await heartbeatQueue.upsertJobScheduler('heartbeat-schedule', { every: 60_000 });
  // scans are cheap DB sweeps; enqueued actions are idempotent via job ids
  await reportDispatchQueue.upsertJobScheduler(
    'report-dispatch-scan',
    { every: 15 * 60_000 },
    { name: 'scan' },
  );
  await deadlineAlertsQueue.upsertJobScheduler(
    'deadline-alerts-scan',
    { every: 15 * 60_000 },
    { name: 'scan' },
  );
  // nightly, quiet hours in both operating countries (same UTC offset)
  await retentionDeleteQueue.upsertJobScheduler(
    'retention-scan',
    { pattern: '30 3 * * *', tz: 'Europe/Vienna' },
    { name: 'scan' },
  );
  console.log(
    `[worker] started; consuming: ${workers.map((w) => w.name).join(', ')}; scans every 15min, retention nightly 03:30`,
  );
}

void main();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    // Graceful drain: in-flight jobs finish (or are re-queued by BullMQ's
    // stalled-job detection); queued jobs stay in Redis for the next worker.
    void Promise.all([...workers.map((w) => w.close()), closeQueues()]).then(() => {
      dashboard?.close();
      process.exit(0);
    });
  });
}
