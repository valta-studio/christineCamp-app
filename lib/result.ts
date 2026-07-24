// Typed results for lib code — no thrown strings (CLAUDE.md convention).

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export function ok<T>(value: T): { ok: true; value: T } {
  return { ok: true, value };
}

export function err<E>(error: E): { ok: false; error: E } {
  return { ok: false, error };
}

/** Base shape for domain errors returned from lib code. */
export type DomainError = {
  code: string;
  message: string;
};
