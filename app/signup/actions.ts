'use server';

import { randomUUID } from 'node:crypto';
import { organizations, tenantMemberships, tenants } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { audit } from '@/lib/audit';
import { getSession } from '@/lib/auth/context';
import type { DomainError, Result } from '@/lib/result';
import { err, ok } from '@/lib/result';
import { RegisterTenantSchema } from '@/lib/schemas/team';

/** Walks the drizzle→postgres-js cause chain for a unique-constraint violation. */
function isUniqueViolation(e: unknown): boolean {
  for (let cur = e; cur instanceof Error; cur = cur.cause) {
    if ('code' in cur && (cur as { code?: string }).code === '23505') return true;
  }
  return false;
}

/**
 * Tenant self-registration: any authenticated user creates a new campsite and
 * becomes its owner. Runs inside withTenant(newTenantId) — the RLS bootstrap
 * policy (`tenants_insert_self`) only admits the tenant id declared as context,
 * so the app role still cannot touch any existing tenant here (Hard Rule 1).
 */
export async function registerTenant(
  rawInput: unknown,
): Promise<Result<{ slug: string }, DomainError>> {
  const session = await getSession();
  if (!session) return err({ code: 'unauthenticated', message: 'Sign in first' });

  const parsed = RegisterTenantSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err({
      code: 'validation',
      message: parsed.error.issues
        .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
        .join('; '),
    });
  }
  const input = parsed.data;

  const orgId = randomUUID();
  const tenantId = randomUUID();
  const timezone = input.country === 'AT' ? 'Europe/Vienna' : 'Europe/Prague';

  try {
    await withTenant(tenantId, async (tx) => {
      await tx.insert(organizations).values({ id: orgId, name: input.name });
      await tx.insert(tenants).values({
        id: tenantId,
        orgId,
        slug: input.slug,
        name: input.name,
        country: input.country,
        timezone,
      });
      await tx.insert(tenantMemberships).values({
        tenantId,
        userId: session.user.id,
        role: 'owner',
      });
      await audit(tx, {
        tenantId,
        actorUserId: session.user.id,
        action: 'tenant.create',
        entity: 'tenant',
        entityId: tenantId,
        diff: {
          name: { from: null, to: input.name },
          slug: { from: null, to: input.slug },
          country: { from: null, to: input.country },
          owner: { from: null, to: session.user.email },
        },
      });
    });
  } catch (e) {
    // the unique index on tenants.slug is the availability check — no
    // pre-flight select, so two concurrent signups cannot race past it
    if (isUniqueViolation(e)) {
      return err({ code: 'slug-taken', message: 'This address is already taken' });
    }
    throw e;
  }

  return ok({ slug: input.slug });
}
