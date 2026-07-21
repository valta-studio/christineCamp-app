import { z } from 'zod';

// Tenant self-registration + team management (invitations, roles).

/** Top-level route segments a tenant slug must never shadow. */
export const RESERVED_SLUGS = new Set(['login', 'signup', 'invite', 'api', 'print', 'c']);

export const TenantSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(48)
  .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])$/, 'lowercase letters, digits and hyphens only')
  .refine((slug) => !RESERVED_SLUGS.has(slug), 'this address is reserved');

export const RegisterTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: TenantSlugSchema,
  country: z.enum(['AT', 'CZ']),
});

export const MembershipRoleSchema = z.enum(['owner', 'manager', 'reception', 'readonly']);
export type MembershipRole = z.infer<typeof MembershipRoleSchema>;

export const InviteUserSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: MembershipRoleSchema,
});

export const UpdateMemberRoleSchema = z.object({
  membershipId: z.string().uuid(),
  role: MembershipRoleSchema,
});

export const RemoveMemberSchema = z.object({ membershipId: z.string().uuid() });

export const RevokeInvitationSchema = z.object({ invitationId: z.string().uuid() });
