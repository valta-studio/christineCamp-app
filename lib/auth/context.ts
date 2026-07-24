import { and, eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { cache } from 'react';
import type { TenantSettings } from '@/db/schema';
import { tenantMemberships, tenants } from '@/db/schema';
import { withUser } from '@/db/with-tenant';
import { auth } from './auth';
import type { Role } from './roles';

export type TenantContext = {
  userId: string;
  userEmail: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  role: Role;
  country: 'AT' | 'CZ';
  timezone: string;
  settings: TenantSettings;
};

export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/**
 * Authoritative per-request tenant resolution: session user → membership in
 * the [tenant] URL segment. Returns null when logged out or not a member —
 * callers respond with notFound() so tenant existence never leaks.
 */
export const getTenantContext = cache(
  async (tenantSlug: string): Promise<TenantContext | null> => {
    const session = await getSession();
    if (!session) return null;

    const userId = session.user.id;
    const rows = await withUser(userId, (tx) =>
      tx
        .select({
          tenantId: tenants.id,
          tenantName: tenants.name,
          role: tenantMemberships.role,
          country: tenants.country,
          timezone: tenants.timezone,
          settings: tenants.settings,
        })
        .from(tenantMemberships)
        .innerJoin(tenants, eq(tenants.id, tenantMemberships.tenantId))
        .where(and(eq(tenants.slug, tenantSlug), eq(tenantMemberships.userId, userId)))
        .limit(1),
    );

    const row = rows[0];
    if (!row) return null;
    return {
      userId,
      userEmail: session.user.email,
      tenantSlug,
      ...row,
    };
  },
);

/** All memberships of the current user (login landing / tenant switcher). */
export const getUserMemberships = cache(async () => {
  const session = await getSession();
  if (!session) return null;

  return withUser(session.user.id, (tx) =>
    tx
      .select({
        tenantSlug: tenants.slug,
        tenantName: tenants.name,
        role: tenantMemberships.role,
      })
      .from(tenantMemberships)
      .innerJoin(tenants, eq(tenants.id, tenantMemberships.tenantId))
      .where(eq(tenantMemberships.userId, session.user.id)),
  );
});
