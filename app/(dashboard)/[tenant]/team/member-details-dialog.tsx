'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { DetailsDialog } from '@/components/ui/dialog';
import type { Role } from '@/lib/auth/roles';

export function MemberDetailsDialog({
  member,
}: {
  member: {
    name: string;
    email: string;
    role: Role;
    createdAt: Date;
    isSelf: boolean;
  };
}) {
  const t = useTranslations('team');
  const tCommon = useTranslations('common');
  const format = useFormatter();

  return (
    <DetailsDialog
      triggerLabel={tCommon('viewDetails')}
      triggerTestId="member-details-trigger"
      modalTestId="member-details-modal"
      eyebrow={t('memberDetails')}
      title={
        <>
          {member.name}
          {member.isSelf && (
            <span className="ml-2 align-middle text-sm font-medium text-neutral-500">
              {t('you')}
            </span>
          )}
        </>
      }
      description={member.email}
      size="md"
    >
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold text-neutral-400">{t('email')}</dt>
          <dd className="mt-1 font-medium text-neutral-800">{member.email}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-neutral-400">{t('role')}</dt>
          <dd className="mt-1">
            <span className="status-pill bg-camp-100 text-camp-900">
              {t(`roles.${member.role}`)}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-neutral-400">{t('memberSince')}</dt>
          <dd className="mt-1 font-medium text-neutral-800">
            {format.dateTime(member.createdAt, { dateStyle: 'medium' })}
          </dd>
        </div>
      </dl>
    </DetailsDialog>
  );
}
