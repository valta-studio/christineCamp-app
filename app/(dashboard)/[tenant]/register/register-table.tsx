'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { DataTable } from '@/components/ui/data-table';
import type { Deadline } from '@/lib/compliance';
import { documentTypeLabel } from '@/lib/schemas/checkin';
import { formatDateISO } from '@/lib/time';
import { GuestDetailsDialog } from './guest-details-dialog';
import { RegisterRowActions } from './register-row-actions';

// Slim DTO: only the fields the table shows cross the RSC boundary
// (never the full guest row — it carries raw MRZ).
export type RegisterRow = {
  id: string;
  lastName: string;
  firstName: string;
  meldezettelRequired: boolean;
  documentType: string;
  documentNumber: string;
  nationality: string;
  arrivalDate: string;
  departureDate: string | null;
  actualDepartureDate: string | null;
  checkedOut: boolean;
  /** Pre-arrival self-check-in: no statutory clocks until reception confirms. */
  pendingArrival: boolean;
  deadlines: Deadline[];
};

function badgeStyle(status: Deadline['status']): string {
  switch (status) {
    case 'done':
      return 'status-pill-success';
    case 'ok':
      return 'status-pill-neutral';
    case 'due-soon':
      return 'status-pill-warning';
    case 'overdue':
      return 'status-pill-danger';
  }
}

export function RegisterTable({
  rows,
  tenantSlug,
  timezone,
  country,
  purposeCodes,
  nationalities,
}: {
  rows: RegisterRow[];
  tenantSlug: string;
  timezone: string;
  country: 'AT' | 'CZ';
  purposeCodes: Array<{ code: string; name: string }>;
  nationalities: Array<{ code: string; name: string }>;
}) {
  const t = useTranslations('register');
  const tDoc = useTranslations('documentTypes');
  const tCommon = useTranslations('common');
  const locale = useLocale();

  const columns = useMemo<Array<ColumnDef<RegisterRow>>>(
    () => [
      {
        id: 'guest',
        header: t('guest'),
        meta: { card: 'title' },
        cell: ({ row }) => (
          <span>
            <span className="card-title block">
              {row.original.lastName}, {row.original.firstName}
            </span>
            {row.original.meldezettelRequired && (
              <span className="status-pill status-pill-info mt-1">
                {t('meldezettel')}
              </span>
            )}
            <span className="block">
              <GuestDetailsDialog
                tenantSlug={tenantSlug}
                guestId={row.original.id}
                guestName={`${row.original.lastName}, ${row.original.firstName}`}
                timezone={timezone}
              />
            </span>
          </span>
        ),
      },
      {
        id: 'document',
        header: t('document'),
        cell: ({ row }) => (
          <>
            {tDoc(documentTypeLabel(row.original.documentType))}{' '}
            {row.original.documentNumber}
          </>
        ),
      },
      {
        id: 'nationality',
        header: t('nationality'),
        cell: ({ row }) => row.original.nationality,
      },
      {
        id: 'stay',
        header: t('stay'),
        meta: { cellClassName: 'max-lg:-order-1 max-lg:w-full' },
        cell: ({ row }) => {
          const departure = row.original.actualDepartureDate ?? row.original.departureDate;
          return (
            <span className="whitespace-nowrap">
              {formatDateISO(row.original.arrivalDate, locale)} →{' '}
              {departure ? formatDateISO(departure, locale) : tCommon('noDeparture')}
            </span>
          );
        },
      },
      {
        id: 'status',
        header: t('status'),
        cell: ({ row }) => (
          <span className="flex flex-wrap gap-1">
            {row.original.pendingArrival && (
              <span
                data-testid="badge-pending-arrival"
                className="status-pill status-pill-info"
              >
                {t('badges.pendingArrival')}
              </span>
            )}
            {row.original.deadlines.map((d) => (
              <span
                key={d.kind}
                data-testid={`badge-${d.kind}`}
                data-status={d.status}
                className={`status-pill ${badgeStyle(d.status)}`}
              >
                {t(`badges.${d.kind}.${d.status}`)}
              </span>
            ))}
            {row.original.checkedOut && (
              <span className="status-pill status-pill-neutral">{t('checkedOut')}</span>
            )}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('actions'),
        meta: { card: 'action' },
        cell: ({ row }) => (
          <RegisterRowActions
            tenantSlug={tenantSlug}
            guestId={row.original.id}
            guestName={`${row.original.lastName}, ${row.original.firstName}`}
            timezone={timezone}
            country={country}
            purposeCodes={purposeCodes}
            nationalities={nationalities}
            checkedOut={row.original.checkedOut}
          />
        ),
      },
    ],
    [t, tDoc, tCommon, tenantSlug, timezone, locale, country, purposeCodes, nationalities],
  );

  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(row) => row.id}
      rowTestId="register-row"
      emptyMessage={t('empty')}
    />
  );
}
