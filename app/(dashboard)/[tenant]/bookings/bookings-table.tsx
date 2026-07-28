'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { DataTable } from '@/components/ui/data-table';
import type { SelectOption } from '@/components/ui/select';
import { formatDateISO } from '@/lib/time';
import { BookingActionsMenu } from './booking-controls';
import { BookingDetailsDialog } from './booking-details-dialog';

// Slim DTO for the table: sentDate is pre-formatted to an ISO date on the
// server (needs the tenant timezone); everything else the client can render.
export type BookingRow = {
  id: string;
  reservationNumber: string | null;
  label: string;
  guestEmail: string | null;
  arrivalDate: string;
  departureDate: string | null;
  status: 'expected' | 'arrived' | 'cancelled';
  pendingGuests: number;
  totalGuests: number;
  hasLink: boolean;
  sentDate: string | null;
};

function statusStyle(status: BookingRow['status']): string {
  switch (status) {
    case 'arrived':
      return 'bg-emerald-100 text-emerald-800';
    case 'cancelled':
      return 'bg-neutral-100 text-neutral-500';
    case 'expected':
      return 'bg-amber-100 text-amber-900';
  }
}

export function BookingsTable({
  rows,
  tenantSlug,
  timezone,
  accommodationTypes,
  nationalities,
}: {
  rows: BookingRow[];
  tenantSlug: string;
  timezone: string;
  accommodationTypes: string[];
  nationalities: SelectOption[];
}) {
  const t = useTranslations('bookings');
  const tCommon = useTranslations('common');
  const locale = useLocale();

  const columns = useMemo<Array<ColumnDef<BookingRow>>>(
    () => [
      {
        id: 'reservationNumber',
        header: t('reservationNumber'),
        cell: ({ row }) =>
          row.original.reservationNumber ? (
            <span className="font-mono text-xs font-semibold text-neutral-500">
              {row.original.reservationNumber}
            </span>
          ) : (
            '—'
          ),
      },
      {
        id: 'label',
        header: t('label'),
        meta: { card: 'title' },
        cell: ({ row }) => (
          <span>
            <span className="card-title block">{row.original.label}</span>
            <BookingDetailsDialog
              tenantSlug={tenantSlug}
              bookingId={row.original.id}
              label={row.original.label}
              timezone={timezone}
              accommodationTypes={accommodationTypes}
              nationalities={nationalities}
            />
          </span>
        ),
      },
      {
        id: 'guestEmail',
        header: t('guestEmail'),
        cell: ({ row }) => (
          <span className="text-neutral-600">{row.original.guestEmail ?? '—'}</span>
        ),
      },
      {
        id: 'stay',
        header: t('stay'),
        meta: { cellClassName: 'max-lg:-order-1 max-lg:w-full' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-neutral-600">
            {formatDateISO(row.original.arrivalDate, locale)} →{' '}
            {row.original.departureDate
              ? formatDateISO(row.original.departureDate, locale)
              : tCommon('noDeparture')}
          </span>
        ),
      },
      {
        id: 'status',
        header: t('status'),
        cell: ({ row }) => (
          <span className={`status-pill ${statusStyle(row.original.status)}`}>
            {t(`statuses.${row.original.status}`)}
          </span>
        ),
      },
      {
        id: 'preCheckedIn',
        header: t('preCheckedIn'),
        cell: ({ row }) =>
          row.original.totalGuests > 0
            ? t('guestCounts', {
                pending: row.original.pendingGuests,
                total: row.original.totalGuests,
              })
            : '—',
      },
      {
        id: 'checkinLink',
        header: t('checkinLink'),
        cell: ({ row }) => {
          if (row.original.status === 'cancelled') {
            return <span className="text-xs font-medium text-neutral-400">—</span>;
          }
          return (
            <span className="flex flex-col gap-0.5 text-xs">
              <span
                className={
                  row.original.hasLink
                    ? 'font-semibold text-camp-700'
                    : 'font-medium text-neutral-400'
                }
              >
                {row.original.hasLink ? t('linkActive') : t('noLink')}
              </span>
              <span className="font-medium text-neutral-400">
                {row.original.sentDate
                  ? t('sentAt', { date: formatDateISO(row.original.sentDate, locale) })
                  : t('notSent')}
              </span>
            </span>
          );
        },
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">{t('actions')}</span>,
        meta: { card: 'action' },
        cell: ({ row }) => (
          <BookingActionsMenu
            tenantSlug={tenantSlug}
            bookingId={row.original.id}
            accommodationTypes={accommodationTypes}
            nationalities={nationalities}
            hasLink={row.original.hasLink}
            hasEmail={row.original.guestEmail !== null}
            cancelled={row.original.status === 'cancelled'}
          />
        ),
      },
    ],
    [t, tCommon, locale, tenantSlug, timezone, accommodationTypes, nationalities],
  );

  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(row) => row.id}
      rowTestId="booking-row"
      emptyMessage={t('empty')}
    />
  );
}
