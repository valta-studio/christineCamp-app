'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { tenants } from '@/db/schema';
import { getTenantContext } from '@/lib/auth/context';
import { mutateWithContext } from '@/lib/mutate';
import type { DomainError, Result } from '@/lib/result';
import { err } from '@/lib/result';
import { AtSettingsSchema, CzSettingsSchema } from '@/lib/schemas/settings';

export async function updateTenantSettings(
  tenantSlug: string,
  rawInput: unknown,
): Promise<Result<true, DomainError>> {
  const ctx = await getTenantContext(tenantSlug);
  if (!ctx) return err({ code: 'forbidden', message: 'Not a member of this tenant' });

  const schema = ctx.country === 'AT' ? AtSettingsSchema : CzSettingsSchema;
  const result = await mutateWithContext(
    ctx,
    {
      minRole: 'manager',
      schema,
      action: 'tenant.settings-update',
      entity: 'tenant',
      work: async (tx, input) => {
        const [row] = await tx
          .select({ settings: tenants.settings })
          .from(tenants)
          .where(eq(tenants.id, ctx.tenantId));
        const before = row?.settings ?? {};
        const after = { ...before, ...input };
        await tx.update(tenants).set({ settings: after }).where(eq(tenants.id, ctx.tenantId));
        return {
          result: true as const,
          entityId: ctx.tenantId,
          before: before as Record<string, unknown>,
          after: after as Record<string, unknown>,
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/settings`);
  return result;
}
