import type { z } from 'zod';
import type { TenantTx } from '@/db/with-tenant';
import { withTenant } from '@/db/with-tenant';
import { audit, jsonDiff } from './audit';
import type { TenantContext } from './auth/context';
import { getTenantContext } from './auth/context';
import type { Role } from './auth/roles';
import { roleAtLeast } from './auth/roles';
import type { DomainError, Result } from './result';
import { err, ok } from './result';

export type MutationOutcome<T> = {
  result: T;
  entityId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
};

export type MutationSpec<S extends z.ZodType, T> = {
  minRole: Role;
  schema: S;
  action: string;
  entity: string;
  work: (tx: TenantTx, input: z.output<S>, ctx: TenantContext) => Promise<MutationOutcome<T>>;
};

/**
 * The single pipeline every Server Action mutation flows through
 * (CLAUDE.md convention): zod parse → role check → withTenant → work → audit.
 * Core is separated from Next request context for testability.
 */
export async function mutateWithContext<S extends z.ZodType, T>(
  ctx: TenantContext,
  spec: MutationSpec<S, T>,
  rawInput: unknown,
): Promise<Result<T, DomainError>> {
  const parsed = spec.schema.safeParse(rawInput);
  if (!parsed.success) {
    return err({
      code: 'validation',
      message: parsed.error.issues
        .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
        .join('; '),
    });
  }
  if (!roleAtLeast(ctx.role, spec.minRole)) {
    return err({ code: 'forbidden', message: 'Insufficient role for this action' });
  }

  return withTenant(ctx.tenantId, async (tx) => {
    const outcome = await spec.work(tx, parsed.data, ctx);
    await audit(tx, {
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: spec.action,
      entity: spec.entity,
      entityId: outcome.entityId,
      diff: jsonDiff(outcome.before, outcome.after),
    });
    return ok(outcome.result);
  });
}

/** Server Action entry point: resolves the tenant context from the session. */
export async function mutate<S extends z.ZodType, T>(
  tenantSlug: string,
  spec: MutationSpec<S, T>,
  rawInput: unknown,
): Promise<Result<T, DomainError>> {
  const ctx = await getTenantContext(tenantSlug);
  if (!ctx) {
    return err({ code: 'forbidden', message: 'Not a member of this tenant' });
  }
  return mutateWithContext(ctx, spec, rawInput);
}
