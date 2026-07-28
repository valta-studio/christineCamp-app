'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { apiKeys, tenants } from '@/db/schema';
import { createApiKeyToken } from '@/lib/api-key-token';
import { getTenantContext } from '@/lib/auth/context';
import { mutate, mutateWithContext } from '@/lib/mutate';
import type { DomainError, Result } from '@/lib/result';
import { err } from '@/lib/result';
import { AtSettingsSchema, CzSettingsSchema, NotificationSettingsSchema } from '@/lib/schemas/settings';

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

export async function updateNotificationSettings(
  tenantSlug: string,
  rawInput: unknown,
): Promise<Result<true, DomainError>> {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'manager',
      schema: NotificationSettingsSchema,
      action: 'tenant.notification-settings-update',
      entity: 'tenant',
      work: async (tx, input, ctx) => {
        const [row] = await tx
          .select({ settings: tenants.settings })
          .from(tenants)
          .where(eq(tenants.id, ctx.tenantId));
        const before = row?.settings ?? {};
        // the form always submits the full notification state, so the whole
        // sub-object is replaced; sibling settings keys stay untouched
        const after = { ...before, notifications: input };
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

const CreateApiKeySchema = z.object({
  name: z.string().trim().min(1).max(100),
});

/** Creates an API key; the plaintext token is returned once and never stored. */
export async function createApiKey(
  tenantSlug: string,
  rawInput: unknown,
): Promise<Result<{ token: string }, DomainError>> {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'manager',
      schema: CreateApiKeySchema,
      action: 'api_key.create',
      entity: 'api_key',
      work: async (tx, input, ctx) => {
        const { token, hash, keyPrefix } = createApiKeyToken(ctx.tenantId);
        const [row] = await tx
          .insert(apiKeys)
          .values({
            tenantId: ctx.tenantId,
            name: input.name,
            secretHash: hash,
            keyPrefix,
            createdByUserId: ctx.userId,
          })
          .returning({ id: apiKeys.id });
        if (!row) throw new Error('api key insert returned no row');
        return {
          result: { token },
          entityId: row.id,
          // never the token or hash — the audit trail must not leak the secret
          after: { name: input.name, keyPrefix },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/settings`);
  return result;
}

const RevokeApiKeySchema = z.object({
  apiKeyId: z.string().uuid(),
});

export async function revokeApiKey(
  tenantSlug: string,
  rawInput: unknown,
): Promise<Result<true, DomainError>> {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'manager',
      schema: RevokeApiKeySchema,
      action: 'api_key.revoke',
      entity: 'api_key',
      work: async (tx, input) => {
        const [row] = await tx
          .update(apiKeys)
          .set({ revokedAt: new Date() })
          .where(and(eq(apiKeys.id, input.apiKeyId), isNull(apiKeys.revokedAt)))
          .returning({ name: apiKeys.name, keyPrefix: apiKeys.keyPrefix });
        if (!row) throw new Error('api key not found or already revoked');
        return {
          result: true as const,
          entityId: input.apiKeyId,
          before: { name: row.name, keyPrefix: row.keyPrefix, revoked: false },
          after: { name: row.name, keyPrefix: row.keyPrefix, revoked: true },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/settings`);
  return result;
}
