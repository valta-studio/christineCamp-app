'use client';

import { Form } from '@base-ui/react/form';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { Role } from '@/lib/auth/roles';
import type { MembershipRole } from '@/lib/schemas/team';
import { inviteUser, removeMember, revokeInvitation, updateMemberRole } from './actions';

const ALL_ROLES: MembershipRole[] = ['owner', 'manager', 'reception', 'readonly'];

/** Roles the viewer may assign: managers can hand out anything below owner. */
function assignableRoles(viewerRole: Role): MembershipRole[] {
  return viewerRole === 'owner' ? ALL_ROLES : ALL_ROLES.filter((r) => r !== 'owner');
}

export function InviteForm({ tenantSlug, viewerRole }: { tenantSlug: string; viewerRole: Role }) {
  const t = useTranslations('team');
  const router = useRouter();
  const [role, setRole] = useState<string | null>('reception');
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [fallbackLink, setFallbackLink] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onFormSubmit(values: Record<string, unknown>) {
    setPending(true);
    setError(null);
    setSentTo(null);
    setFallbackLink(null);
    const email = String(values.email);
    const result = await inviteUser(tenantSlug, { email, role });
    setPending(false);
    if (!result.ok) {
      setError(
        result.error.code === 'already-member'
          ? t('alreadyMember')
          : result.error.code === 'already-invited'
            ? t('alreadyInvited')
            : result.error.message,
      );
      return;
    }
    setSentTo(email);
    if (!result.value.emailSent) setFallbackLink(result.value.link);
    router.refresh();
  }

  return (
    <Form onFormSubmit={onFormSubmit} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field name="email" className="min-w-56 flex-1">
          <FieldLabel>{t('inviteEmail')}</FieldLabel>
          <Input type="email" required autoComplete="off" />
        </Field>
        <Field name="role" className="w-44">
          <FieldLabel>{t('role')}</FieldLabel>
          <Select
            required
            items={assignableRoles(viewerRole).map((r) => ({ value: r, label: t(`roles.${r}`) }))}
            value={role}
            onValueChange={setRole}
          />
        </Field>
        <Button type="submit" disabled={pending || !role}>
          {t('invite')}
        </Button>
      </div>
      {sentTo && (
        <p
          data-testid="invite-sent"
          className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          {fallbackLink === null ? t('inviteSent', { email: sentTo }) : t('inviteMailFailed')}
          {fallbackLink !== null && (
            <code className="mt-1 block break-all text-xs font-normal">{fallbackLink}</code>
          )}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
    </Form>
  );
}

export function MemberControls({
  tenantSlug,
  membershipId,
  role,
  isSelf,
  viewerRole,
}: {
  tenantSlug: string;
  membershipId: string;
  role: MembershipRole;
  isSelf: boolean;
  viewerRole: Role;
}) {
  const t = useTranslations('team');
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // own row, or an owner row seen by a non-owner: read-only badge
  const locked = isSelf || (role === 'owner' && viewerRole !== 'owner');

  async function onRoleChange(next: string | null) {
    if (next === null || next === role) return;
    setPending(true);
    setError(null);
    const result = await updateMemberRole(tenantSlug, { membershipId, role: next });
    setPending(false);
    if (!result.ok) setError(result.error.message);
    else router.refresh();
  }

  async function onRemove() {
    setPending(true);
    setError(null);
    const result = await removeMember(tenantSlug, { membershipId });
    setPending(false);
    if (!result.ok) setError(result.error.message);
    else router.refresh();
  }

  if (locked) {
    return (
      <div className="flex items-center justify-between gap-3">
        <span className="status-pill bg-neutral-200 text-neutral-700">{t(`roles.${role}`)}</span>
        {isSelf && <span className="text-xs text-neutral-400">{t('you')}</span>}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <Select
        aria-label={t('role')}
        items={assignableRoles(viewerRole).map((r) => ({ value: r, label: t(`roles.${r}`) }))}
        value={role}
        onValueChange={onRoleChange}
        disabled={pending}
        className="w-44"
      />
      <div className="flex items-center gap-2">
        {error && (
          <span role="alert" className="text-xs text-red-600">
            {error}
          </span>
        )}
        <Button variant="outline" size="sm" disabled={pending} onClick={onRemove}>
          {t('remove')}
        </Button>
      </div>
    </div>
  );
}

export function RevokeInviteButton({
  tenantSlug,
  invitationId,
}: {
  tenantSlug: string;
  invitationId: string;
}) {
  const t = useTranslations('team');
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onRevoke() {
    setPending(true);
    const result = await revokeInvitation(tenantSlug, { invitationId });
    setPending(false);
    if (result.ok) router.refresh();
  }

  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={onRevoke}>
      {t('revoke')}
    </Button>
  );
}
