'use server';

import { and, count, eq, gt, isNull, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { tenantInvitations, tenantMemberships, user } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { localeForCountry } from '@/i18n/config';
import { getTenantContext } from '@/lib/auth/context';
import { createInviteToken, inviteExpiresAt } from '@/lib/invite-token';
import { sendMail } from '@/lib/mail';
import { mutateWithContext } from '@/lib/mutate';
import { appBaseUrl } from '@/lib/precheckin-email';
import type { DomainError, Result } from '@/lib/result';
import { err } from '@/lib/result';
import {
  InviteUserSchema,
  RemoveMemberSchema,
  RevokeInvitationSchema,
  UpdateMemberRoleSchema,
} from '@/lib/schemas/team';
import { teamInviteEmail } from '@/lib/team-email';

/**
 * Invites a user to the tenant by email. The invite link is a one-time
 * capability sent by mail (and returned to the inviter for copy/paste when the
 * send fails) — only its hash is stored. Managers may invite up to their own
 * altitude; the owner role can only be granted by an owner.
 */
export async function inviteUser(
  tenantSlug: string,
  rawInput: unknown,
): Promise<Result<{ emailSent: boolean; link: string }, DomainError>> {
  const ctx = await getTenantContext(tenantSlug);
  if (!ctx) return err({ code: 'forbidden', message: 'Not a member of this tenant' });

  const parsed = InviteUserSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err({ code: 'validation', message: parsed.error.issues.map((i) => i.message).join('; ') });
  }
  const input = parsed.data;
  if (input.role === 'owner' && ctx.role !== 'owner') {
    return err({ code: 'forbidden', message: 'Only owners can invite owners' });
  }

  // friendly pre-checks; the invite itself is harmless if two admins race past them
  const conflict = await withTenant(ctx.tenantId, async (tx) => {
    const [member] = await tx
      .select({ id: tenantMemberships.id })
      .from(tenantMemberships)
      .innerJoin(user, eq(user.id, tenantMemberships.userId))
      .where(sql`lower(${user.email}) = ${input.email}`);
    if (member) return 'already-member' as const;
    const [pending] = await tx
      .select({ id: tenantInvitations.id })
      .from(tenantInvitations)
      .where(
        and(
          eq(tenantInvitations.email, input.email),
          isNull(tenantInvitations.acceptedAt),
          gt(tenantInvitations.expiresAt, new Date()),
        ),
      );
    if (pending) return 'already-invited' as const;
    return null;
  });
  if (conflict === 'already-member') {
    return err({ code: 'already-member', message: 'This user is already a team member' });
  }
  if (conflict === 'already-invited') {
    return err({ code: 'already-invited', message: 'A pending invitation for this email exists' });
  }

  const created = await mutateWithContext(
    ctx,
    {
      minRole: 'manager',
      schema: InviteUserSchema,
      action: 'invitation.create',
      entity: 'invitation',
      work: async (tx, inv) => {
        const { token, hash } = createInviteToken(ctx.tenantId);
        const [row] = await tx
          .insert(tenantInvitations)
          .values({
            tenantId: ctx.tenantId,
            email: inv.email,
            role: inv.role,
            tokenHash: hash,
            invitedBy: ctx.userId,
            expiresAt: inviteExpiresAt(new Date()),
          })
          .returning({ id: tenantInvitations.id });
        if (!row) throw new Error('invitation insert returned no row');
        return {
          result: { token, invitationId: row.id },
          entityId: row.id,
          // never the token or hash — only that an invite went out, and to whom
          after: { email: inv.email, role: inv.role },
        };
      },
    },
    rawInput,
  );
  if (!created.ok) return created;

  const link = `${appBaseUrl()}/invite/${created.value.token}`;
  // SMTP stays outside the transaction (same rule as booking links); a failed
  // send leaves a valid invitation the inviter can copy manually.
  let emailSent = true;
  try {
    await sendMail(
      await teamInviteEmail({
        to: [input.email],
        locale: localeForCountry(ctx.country),
        tenantName: ctx.tenantName,
        inviterEmail: ctx.userEmail,
        role: input.role,
        link,
      }),
    );
  } catch {
    emailSent = false;
  }

  revalidatePath(`/${tenantSlug}/team`);
  return { ok: true as const, value: { emailSent, link } };
}

export async function revokeInvitation(tenantSlug: string, rawInput: unknown) {
  const ctx = await getTenantContext(tenantSlug);
  if (!ctx) return err({ code: 'forbidden', message: 'Not a member of this tenant' });

  const result = await mutateWithContext(
    ctx,
    {
      minRole: 'manager',
      schema: RevokeInvitationSchema,
      action: 'invitation.revoke',
      entity: 'invitation',
      work: async (tx, input) => {
        const deleted = await tx
          .delete(tenantInvitations)
          .where(
            and(
              eq(tenantInvitations.id, input.invitationId),
              isNull(tenantInvitations.acceptedAt),
            ),
          )
          .returning({ email: tenantInvitations.email, role: tenantInvitations.role });
        const row = deleted[0];
        if (!row) throw new Error('invitation not found in tenant');
        return {
          result: input.invitationId,
          entityId: input.invitationId,
          before: { email: row.email, role: row.role, pending: true },
          after: { pending: false },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/team`);
  return result;
}

type MemberGuardTarget = { userId: string; role: 'owner' | 'manager' | 'reception' | 'readonly' };

/**
 * Shared guards for role changes and removals: no self-service, owner rows are
 * only touched by owners, and the last owner can never be demoted or removed.
 */
function memberGuardError(
  ctx: { userId: string; role: string },
  target: MemberGuardTarget,
  ownerCount: number,
  newRole: string | null,
): DomainError | null {
  if (target.userId === ctx.userId) {
    return { code: 'self', message: 'You cannot change your own membership' };
  }
  if ((target.role === 'owner' || newRole === 'owner') && ctx.role !== 'owner') {
    return { code: 'forbidden', message: 'Only owners can manage owner memberships' };
  }
  if (target.role === 'owner' && newRole !== 'owner' && ownerCount <= 1) {
    return { code: 'last-owner', message: 'A tenant must keep at least one owner' };
  }
  return null;
}

async function loadMemberGuardState(tenantId: string, membershipId: string) {
  return withTenant(tenantId, async (tx) => {
    const [target] = await tx
      .select({ userId: tenantMemberships.userId, role: tenantMemberships.role })
      .from(tenantMemberships)
      .where(eq(tenantMemberships.id, membershipId));
    if (!target) return null;
    const [owners] = await tx
      .select({ n: count() })
      .from(tenantMemberships)
      .where(eq(tenantMemberships.role, 'owner'));
    return { target, ownerCount: owners?.n ?? 0 };
  });
}

export async function updateMemberRole(tenantSlug: string, rawInput: unknown) {
  const ctx = await getTenantContext(tenantSlug);
  if (!ctx) return err({ code: 'forbidden', message: 'Not a member of this tenant' });

  const parsed = UpdateMemberRoleSchema.safeParse(rawInput);
  if (!parsed.success) return err({ code: 'validation', message: 'Invalid input' });

  const state = await loadMemberGuardState(ctx.tenantId, parsed.data.membershipId);
  if (!state) return err({ code: 'not-found', message: 'Membership not found' });
  const guard = memberGuardError(ctx, state.target, state.ownerCount, parsed.data.role);
  if (guard) return err(guard);

  const result = await mutateWithContext(
    ctx,
    {
      minRole: 'manager',
      schema: UpdateMemberRoleSchema,
      action: 'membership.role-update',
      entity: 'membership',
      work: async (tx, input) => {
        const updated = await tx
          .update(tenantMemberships)
          .set({ role: input.role })
          .where(eq(tenantMemberships.id, input.membershipId))
          .returning({ userId: tenantMemberships.userId });
        if (!updated[0]) throw new Error('membership not found in tenant');
        return {
          result: input.membershipId,
          entityId: input.membershipId,
          before: { role: state.target.role },
          after: { role: input.role },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/team`);
  return result;
}

export async function removeMember(tenantSlug: string, rawInput: unknown) {
  const ctx = await getTenantContext(tenantSlug);
  if (!ctx) return err({ code: 'forbidden', message: 'Not a member of this tenant' });

  const parsed = RemoveMemberSchema.safeParse(rawInput);
  if (!parsed.success) return err({ code: 'validation', message: 'Invalid input' });

  const state = await loadMemberGuardState(ctx.tenantId, parsed.data.membershipId);
  if (!state) return err({ code: 'not-found', message: 'Membership not found' });
  const guard = memberGuardError(ctx, state.target, state.ownerCount, null);
  if (guard) return err(guard);

  const result = await mutateWithContext(
    ctx,
    {
      minRole: 'manager',
      schema: RemoveMemberSchema,
      action: 'membership.remove',
      entity: 'membership',
      work: async (tx, input) => {
        const deleted = await tx
          .delete(tenantMemberships)
          .where(eq(tenantMemberships.id, input.membershipId))
          .returning({ userId: tenantMemberships.userId });
        if (!deleted[0]) throw new Error('membership not found in tenant');
        return {
          result: input.membershipId,
          entityId: input.membershipId,
          before: { userId: state.target.userId, role: state.target.role },
          after: {},
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/team`);
  return result;
}
