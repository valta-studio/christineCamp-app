import type { Worker } from 'bullmq';
import { createQueueWorker } from './create-worker';
import { startQueueDashboard } from './dashboard';
import { closeQueues, heartbeatQueue, QUEUE_NAMES } from './queues';
import { initTelemetry } from './telemetry';

initTelemetry();

// Processor registry: report-dispatch (2.3), deadline-alerts (2.4) and
// retention-delete (2.7) plug in here. Jobs live in Redis, so a worker restart
// (docker compose restart worker) never loses queued or delayed jobs.
const workers: Worker[] = [
  createQueueWorker(QUEUE_NAMES.heartbeat, async (job) => {
    console.log(`[worker] heartbeat job ${job.id} processed`);
  }),
];

const dashboard = startQueueDashboard();

async function main() {
  await heartbeatQueue.upsertJobScheduler('heartbeat-schedule', { every: 60_000 });
  console.log(
    `[worker] started; consuming: ${workers.map((w) => w.name).join(', ')}; heartbeat every 60s`,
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
