import { Queue } from 'bullmq';
import IORedis from 'ioredis';

export const connection = new IORedis(process.env.REDIS_URL ?? 'redis://redis:6379', {
  // required by BullMQ workers (blocking commands must not be retried)
  maxRetriesPerRequest: null,
});

export const QUEUE_NAMES = {
  heartbeat: 'heartbeat',
} as const;

// M1 scaffold: a heartbeat queue proves the worker container processes jobs.
// Report-dispatch, deadline-alerts, and retention-delete queues arrive in Phase 2.
export const heartbeatQueue = new Queue(QUEUE_NAMES.heartbeat, { connection });
