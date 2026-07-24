// Task 2.1 AC: a failing job retries with backoff, then lands on the
// dead-letter queue AND surfaces as a dashboard task. Runs against the real
// Redis + test database inside the compose stack (pnpm test:jobs).
import { randomUUID } from 'node:crypto';
import { Queue } from 'bullmq';
import type { Worker } from 'bullmq';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { opsTasks } from '@/db/schema';
import { createQueueWorker } from '@/jobs/create-worker';
import type { DeadLetterEntry } from '@/jobs/queues';
import { closeQueues, connection } from '@/jobs/queues';
import {
  adminDb,
  closeAdmin,
  migrateTestDb,
  resetBaseFixtures,
  TENANT_A,
} from '../rls/helpers';

const RUN_ID = randomUUID().slice(0, 8);
const TEST_QUEUE = `test-jobs-${RUN_ID}`;
const TEST_DLQ = `test-dlq-${RUN_ID}`;

const ATTEMPTS = 3;
const BACKOFF_MS = 150;

let queue: Queue;
let dlq: Queue;
let worker: Worker;
const attemptTimestamps: number[] = [];

async function poll<T>(fn: () => Promise<T | undefined>, timeoutMs = 15_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await fn();
    if (value !== undefined) return value;
    if (Date.now() > deadline) throw new Error('poll timed out');
    await new Promise((r) => setTimeout(r, 100));
  }
}

beforeAll(async () => {
  await migrateTestDb();
  await resetBaseFixtures();

  queue = new Queue(TEST_QUEUE, { connection });
  dlq = new Queue(TEST_DLQ, { connection });
  worker = createQueueWorker(
    TEST_QUEUE,
    async () => {
      attemptTimestamps.push(Date.now());
      throw new Error('synthetic failure');
    },
    { deadLetterQueue: dlq },
  );
});

afterAll(async () => {
  await worker.close();
  await queue.obliterate({ force: true });
  await dlq.obliterate({ force: true });
  await queue.close();
  await dlq.close();
  await closeQueues();
  await connection.quit();
  await closeAdmin();
});

describe('failing job pipeline', () => {
  it('retries with backoff, lands in the DLQ, and creates a dashboard task', async () => {
    const job = await queue.add(
      'always-fails',
      { tenantId: TENANT_A, guestId: 'guest-under-test' },
      { attempts: ATTEMPTS, backoff: { type: 'fixed', delay: BACKOFF_MS } },
    );

    // 1) parked on the dead-letter queue after exhausting retries
    const dlqJobs = await poll(async () => {
      const waiting = await dlq.getJobs(['waiting', 'delayed', 'completed']);
      return waiting.length > 0 ? waiting : undefined;
    });
    expect(dlqJobs).toHaveLength(1);
    const entry = dlqJobs[0]!.data as DeadLetterEntry;
    expect(entry).toMatchObject({
      originalQueue: TEST_QUEUE,
      jobName: 'always-fails',
      jobId: job.id,
      error: 'synthetic failure',
      attemptsMade: ATTEMPTS,
      payload: { tenantId: TENANT_A, guestId: 'guest-under-test' },
    });

    // 2) actually retried, with backoff spacing between attempts
    expect(attemptTimestamps).toHaveLength(ATTEMPTS);
    for (let i = 1; i < attemptTimestamps.length; i++) {
      // generous lower bound — timers are not exact, but a retry must not fire instantly
      expect(attemptTimestamps[i]! - attemptTimestamps[i - 1]!).toBeGreaterThanOrEqual(
        BACKOFF_MS * 0.8,
      );
    }

    // 3) surfaced as an open dashboard task for the tenant in the payload
    const task = await poll(async () => {
      const rows = await adminDb
        .select()
        .from(opsTasks)
        .where(and(eq(opsTasks.tenantId, TENANT_A), eq(opsTasks.kind, 'job-dead-letter')));
      return rows.length > 0 ? rows[0] : undefined;
    });
    expect(task).toMatchObject({
      status: 'open',
      entity: 'job',
      entityId: `${TEST_QUEUE}:${job.id}`,
    });
    expect((task.detail as DeadLetterEntry).error).toBe('synthetic failure');
  });
});
