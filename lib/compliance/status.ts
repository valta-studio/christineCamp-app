/**
 * Internal helper shared by the country engines — not part of the public
 * `lib/compliance` surface (do not re-export from index.ts).
 */
import type { DeadlineStatus } from '@/lib/compliance/types';

/**
 * Resolves a deadline status at the injected `now`:
 * - `done`     — the duty was fulfilled (doneAt set), regardless of when;
 * - `overdue`  — now is strictly past dueAt;
 * - `due-soon` — dueAt is at most `dueSoonWindowMs` away;
 * - `ok`       — otherwise.
 */
export function deadlineStatus(args: {
  dueAt: Date;
  doneAt: Date | null;
  now: Date;
  dueSoonWindowMs: number;
}): DeadlineStatus {
  const { dueAt, doneAt, now, dueSoonWindowMs } = args;
  if (doneAt !== null) return 'done';
  const remainingMs = dueAt.getTime() - now.getTime();
  if (remainingMs < 0) return 'overdue';
  if (remainingMs <= dueSoonWindowMs) return 'due-soon';
  return 'ok';
}

/** True for undefined, null, and blank/whitespace-only strings. */
export function isBlank(value: string | null | undefined): boolean {
  return value === undefined || value === null || value.trim() === '';
}
