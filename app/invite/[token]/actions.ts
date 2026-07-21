'use server';

import { and, eq } from 'drizzle-orm';
import { tenantInvitations, tenantMemberships, tenants } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { audit } from '@/lib/audit';
import { getSession } from '@/lib/auth/context';
import { parseInviteToken } from '@/lib/invite-token';
import type { DomainError, Result } from '@/lib/result';
import { err, ok } from '@/lib/result';

export type AcceptedInvitation = { tenantSlug: string; role: string };

/**
 * Token-authenticated membership creation. The invite link is the capability
 * (same model as guest self-check-in): everything runs inside the tenant
 * context encoded in it (Hard Rule 1). The session must belong to the invited
 * email — holding a forwarded link is not enough.
 */
export async function acceptInvitation(
  rawToken: string,
): Promise<Result<AcceptedInvitation, DomainError>> {
  const session = await getSession();
  if (!session) return err({ code: 'unauthenticated', message: 'Sign in first' });

  const token = parseInviteToken(rawToken);
  if (!token) return err({ code: 'invalid-token', message: 'Invalid invitation link' });

  const userId = session.user.id;
  const userEmail = session.user.email.toLowerCase();

  return withTenant(token.tenantId, async (tx) => {
    const [invitation] = await tx
      .select({
        id: tenantInvitations.id,
        email: tenantInvitations.email,
        role: tenantInvitations.role,
        acceptedAt: tenantInvitations.acceptedAt,
        expiresAt: tenantInvitations.expiresAt,
        tenantSlug: tenants.slug,
      })
      .from(tenantInvitations)
      .innerJoin(tenants, eq(tenants.id, tenantInvitations.tenantId))
      .where(eq(tenantInvitations.tokenHash, token.secretHash));

    // expired/accepted look exactly like invalid — never hint what exists
    if (!invitation || invitation.acceptedAt !== null || invitation.expiresAt < new Date()) {
      return err({ code: 'invalid-token', message: 'Invalid invitation link' });
    }
    if (invitation.email !== userEmail) {
      return err({ code: 'email-mismatch', message: 'This invitation is for a different email' });
    }

    // races with a manual add are fine: the membership stays as it is
    await tx
      .insert(tenantMemberships)
      .values({ tenantId: token.tenantId, userId, role: invitation.role })
      .onConflictDoNothing();
    const [membership] = await tx
      .select({ id: tenantMemberships.id })
      .from(tenantMemberships)
      .where(
        and(eq(tenantMemberships.tenantId, token.tenantId), eq(tenantMemberships.userId, userId)),
      );
    if (!membership) return err({ code: 'internal', message: 'Membership could not be created' });

    await tx
      .update(tenantInvitations)
      .set({ acceptedAt: new Date() })
      .where(eq(tenantInvitations.id, invitation.id));

    await audit(tx, {
      tenantId: token.tenantId,
      actorUserId: userId,
      action: 'membership.accept-invitation',
      entity: 'membership',
      entityId: membership.id,
      diff: {
        email: { from: null, to: invitation.email },
        role: { from: null, to: invitation.role },
        invitationId: { from: null, to: invitation.id },
      },
    });

    return ok({ tenantSlug: invitation.tenantSlug, role: invitation.role });
  });
}
