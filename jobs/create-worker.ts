import type { Job, Processor, Queue } from 'bullmq';
import { Worker } from 'bullmq';
import { deadLetter } from './dead-letter';
import { connection } from './queues';
import { isFinalAttempt } from './retry';
import { captureJobError } from './telemetry';

export type CreateWorkerOptions = {
  concurrency?: number;
  /** Override for tests; defaults to the shared dead-letter queue. */
  deadLetterQueue?: Queue;
};

/**
 * The one way workers are created: every queue processor gets the same
 * failure pipeline — telemetry on each failed attempt, dead-letter + dashboard
 * task once retries are exhausted (Hard Rule 5).
 */
export function createQueueWorker<T = unknown>(
  queueName: string,
  processor: Processor<T>,
  opts: CreateWorkerOptions = {},
): Worker<T> {
  const worker = new Worker<T>(queueName, processor, {
    connection,
    concurrency: opts.concurrency ?? 1,
  });

  worker.on('failed', (job: Job<T> | undefined, err: Error) => {
    captureJobError(err, {
      queue: queueName,
      jobName: job?.name ?? '(unknown)',
      jobId: job?.id,
      attemptsMade: job?.attemptsMade ?? 0,
    });
    if (job && isFinalAttempt(job)) {
      void deadLetter(job, err, opts.deadLetterQueue);
    }
  });

  worker.on('error', (err) => {
    // connection-level errors (BullMQ reconnects itself; log, don't crash)
    console.error(`[worker] ${queueName} worker error:`, err);
  });

  return worker;
}
