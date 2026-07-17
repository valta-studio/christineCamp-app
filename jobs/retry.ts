/** Pure retry/DLQ decision logic — no Redis/DB imports so unit tests stay cheap. */

/**
 * BullMQ increments `attemptsMade` before emitting `failed`, so on the final
 * failure attemptsMade equals the configured attempts.
 */
export function isFinalAttempt(job: {
  attemptsMade: number;
  opts: { attempts?: number };
}): boolean {
  return job.attemptsMade >= (job.opts.attempts ?? 1);
}
