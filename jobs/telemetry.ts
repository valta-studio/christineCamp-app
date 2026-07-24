import * as Sentry from '@sentry/node';

// Only an EU-region DSN may be configured (Hard Rule 6: no telemetry outside
// the EU). Worker-only module — never import from app/client code.
const dsn = process.env.SENTRY_DSN;

export function initTelemetry(): void {
  if (!dsn) {
    console.log('[worker] Sentry disabled (SENTRY_DSN not set)');
    return;
  }
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    // Job payloads reference guests by id only; never attach request/user PII.
    sendDefaultPii: false,
  });
  console.log('[worker] Sentry telemetry enabled');
}

export function captureJobError(
  err: unknown,
  context: { queue: string; jobName: string; jobId: string | undefined; attemptsMade: number },
): void {
  console.error(
    `[worker] job ${context.queue}/${context.jobName}#${context.jobId} failed (attempt ${context.attemptsMade}):`,
    err,
  );
  if (dsn) Sentry.captureException(err, { extra: context });
}
