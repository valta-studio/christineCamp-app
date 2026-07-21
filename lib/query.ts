import type { z } from 'zod';
import type { TenantTx } from '@/db/with-tenant';
import { withTenant } from '@/db/with-tenant';
import type { TenantContext } from './auth/context';
import { getTenantContext } from './auth/context';
import type { Role } from './auth/roles';
import { roleAtLeast } from './auth/roles';
import type { DomainError, Result } from './result';
import { err, ok } from './result';

export type QuerySpec<S extends z.ZodType, T> = {
  minRole: Role;
  schema: S;
  work: (tx: TenantTx, input: z.output<S>, ctx: TenantContext) => Promise<T>;
};

/**
 * Read-path counterpart of `mutateWithContext` (lib/mutate.ts): zod parse →
 * role check → withTenant. Detail reads write no audit entry — CLAUDE.md
 * rule 7 covers mutations and submissions only.
 */
export async function queryWithContext<S extends z.ZodType, T>(
  ctx: TenantContext,
  spec: QuerySpec<S, T>,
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

  return withTenant(ctx.tenantId, async (tx) => ok(await spec.work(tx, parsed.data, ctx)));
}

/** Server Action entry point: resolves the tenant context from the session. */
export async function query<S extends z.ZodType, T>(
  tenantSlug: string,
  spec: QuerySpec<S, T>,
  rawInput: unknown,
): Promise<Result<T, DomainError>> {
  const ctx = await getTenantContext(tenantSlug);
  if (!ctx) {
    return err({ code: 'forbidden', message: 'Not a member of this tenant' });
  }
  return queryWithContext(ctx, spec, rawInput);
}
