import type { Job, Queue } from 'bullmq';
import { createOpsTask } from '@/lib/ops-tasks';
import type { DeadLetterEntry, JobMeta } from './queues';
import { deadLetterQueue } from './queues';

function hasTenantMeta(payload: unknown): payload is JobMeta {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    typeof (payload as JobMeta).tenantId === 'string'
  );
}

/**
 * Parks an exhausted job on the dead-letter queue and, when the payload names
 * a tenant, surfaces it as a dashboard fix-it task (Hard Rule 5). Never
 * throws: DLQ handling runs inside the worker's `failed` listener and must not
 * take the worker down.
 */
export async function deadLetter(
  job: Job,
  err: Error,
  dlq: Queue = deadLetterQueue,
): Promise<void> {
  const entry: DeadLetterEntry = {
    originalQueue: job.queueName,
    jobName: job.name,
    jobId: job.id,
    payload: job.data as unknown,
    error: err.message,
    attemptsMade: job.attemptsMade,
    failedAt: new Date().toISOString(),
  };

  try {
    await dlq.add(job.name, entry, { attempts: 1, removeOnComplete: false, removeOnFail: false });

    if (hasTenantMeta(job.data)) {
      await createOpsTask(job.data.tenantId, {
        kind: 'job-dead-letter',
        title: `Background job failed permanently: ${job.queueName}/${job.name}`,
        detail: entry as unknown as Record<string, unknown>,
        entity: 'job',
        entityId: `${job.queueName}:${job.id ?? job.name}`,
      });
    }
  } catch (dlqErr) {
    // Last resort: the job data is still on the original queue's failed set
    // (removeOnFail keeps it for 30 days), so nothing is silently lost.
    console.error('[worker] dead-letter handling failed:', dlqErr);
  }
}
