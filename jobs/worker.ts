import { Worker } from 'bullmq';
import { connection, QUEUE_NAMES, heartbeatQueue } from './queues';

const heartbeatWorker = new Worker(
  QUEUE_NAMES.heartbeat,
  async (job) => {
    console.log(`[worker] heartbeat job ${job.id} processed`);
  },
  { connection },
);

heartbeatWorker.on('failed', (job, err) => {
  console.error(`[worker] job ${job?.id} failed:`, err);
});

async function main() {
  await heartbeatQueue.upsertJobScheduler('heartbeat-schedule', { every: 60_000 });
  console.log('[worker] started; heartbeat scheduled every 60s');
}

void main();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void Promise.all([heartbeatWorker.close(), heartbeatQueue.close()]).then(() =>
      process.exit(0),
    );
  });
}
