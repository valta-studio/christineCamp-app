'use client';

import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type Row,
} from '@tanstack/react-table';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { BookingDetailsDialog } from '@/app/(dashboard)/[tenant]/bookings/booking-details-dialog';
import type { SelectOption } from '@/components/ui/select';
import { documentTypeLabel } from '@/lib/schemas/checkin';
import { formatDateISO, toDateISO } from '@/lib/time';
import { ArrivedButton } from './arrived-button';

export type ArrivalRow = {
  id: string;
  label: string;
  arrivalDate: string;
  departureDate: string | null;
  arrived: boolean;
  /** ISO instant the party was confirmed arrived; null while still expected. */
  arrivedAt: string | null;
  guests: Array<{
    id: string;
    lastName: string;
    firstName: string;
    nationality: string;
    documentType: string;
    documentNumber: string;
    birthDate: string;
    registered: boolean;
    coTravelers: Array<{ name: string; birthDate: string }>;
  }>;
};

function cellFor(row: Row<ArrivalRow>, id: string) {
  const cell = row.getVisibleCells().find((candidate) => candidate.column.id === id);
  return cell ? flexRender(cell.column.columnDef.cell, cell.getContext()) : null;
}

export function ArrivalsTable({
  rows,
  tenantSlug,
  timezone,
  accommodationTypes,
  nationalities,
}: {
  rows: ArrivalRow[];
  tenantSlug: string;
  timezone: string;
  accommodationTypes: string[];
  nationalities: SelectOption[];
}) {
  const t = useTranslations('arrivals');
  const tBookings = useTranslations('bookings');
  const tDocuments = useTranslations('documentTypes');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const format = useFormatter();

  const columns = useMemo<Array<ColumnDef<ArrivalRow>>>(
    () => [
      {
        id: 'booking',
        header: tBookings('label'),
        cell: ({ row }) => (
          <div>
            <span className="card-title block">
              {row.original.label}
            </span>
            <span className="mt-1 block text-xs font-medium text-neutral-400 lg:hidden">
              {formatDateISO(row.original.arrivalDate, locale)} →{' '}
              {row.original.departureDate
                ? formatDateISO(row.original.departureDate, locale)
                : tCommon('noDeparture')}
            </span>
            <BookingDetailsDialog
              tenantSlug={tenantSlug}
              bookingId={row.original.id}
              label={row.original.label}
              timezone={timezone}
              accommodationTypes={accommodationTypes}
              nationalities={nationalities}
            />
          </div>
        ),
      },
      {
        id: 'guests',
        header: tBookings('preCheckedIn'),
        cell: ({ row }) =>
          row.original.guests.length === 0 ? (
            <p className="text-neutral-500 max-lg:text-sm">{t('noPreCheckin')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {row.original.guests.map((guest) => (
                <li
                  key={guest.id}
                  data-testid="pre-checked-guest"
                  className="rounded-lg border border-neutral-100 bg-neutral-50/80 px-2.5 py-2 max-lg:text-sm lg:border-0 lg:bg-transparent lg:p-0"
                >
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    <span className="font-semibold text-neutral-950">
                      {guest.lastName}, {guest.firstName}
                    </span>
                    <span className="text-neutral-500">· {guest.nationality}</span>
                    <span className="text-neutral-500">
                      ·{' '}
                      {tDocuments(documentTypeLabel(guest.documentType))}{' '}
                      {guest.documentNumber}
                    </span>
                    <span className="text-neutral-500">
                      · *{formatDateISO(guest.birthDate, locale)}
                    </span>
                    <span
                      data-testid={guest.registered ? 'guest-registered' : 'guest-pending'}
                      className={`status-pill ${
                        guest.registered
                          ? 'status-pill-success'
                          : 'status-pill-warning'
                      }`}
                    >
                      {guest.registered ? t('registered') : t('pendingConfirmation')}
                    </span>
                  </div>
                  {guest.coTravelers.length > 0 && (
                    <p className="mt-1 text-xs leading-relaxed text-neutral-500">
                      +{' '}
                      {guest.coTravelers
                        .map((traveler) => `${traveler.name} (*${formatDateISO(traveler.birthDate, locale)})`)
                        .join(', ')}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ),
      },
      {
        id: 'stay',
        header: tBookings('stay'),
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
        header: tBookings('status'),
        cell: ({ row }) =>
          row.original.arrived ? (
            <span className="status-pill status-pill-success">{t('arrived')}</span>
          ) : row.original.guests.some((guest) => !guest.registered) ? (
            <span className="status-pill status-pill-warning">
              {t('pendingConfirmation')}
            </span>
          ) : (
            <span className="status-pill status-pill-neutral">
              {tBookings('statuses.expected')}
            </span>
          ),
      },
      {
        id: 'arrivedAt',
        header: tBookings('arrivedAt'),
        cell: ({ row }) => {
          const arrivedAt = row.original.arrivedAt;
          if (!arrivedAt) return <span className="text-neutral-400">—</span>;
          const instant = new Date(arrivedAt);
          // The board can list several arrival days, and a party may be
          // confirmed on a different day than booked — show the date too then.
          const onBookedDay = toDateISO(instant, timezone) === row.original.arrivalDate;
          return (
            <span className="whitespace-nowrap text-neutral-600">
              {format.dateTime(instant, { timeStyle: 'short', timeZone: timezone })}
              {!onBookedDay && (
                <span className="ml-1 text-xs text-neutral-400">
                  {format.dateTime(instant, { dateStyle: 'short', timeZone: timezone })}
                </span>
              )}
            </span>
          );
        },
      },
      {
        id: 'action',
        header: '',
        cell: ({ row }) =>
          row.original.arrived ? null : (
            <div>
              <ArrivedButton tenantSlug={tenantSlug} bookingId={row.original.id} />
              {row.original.guests.some((guest) => !guest.registered) && (
                <p className="mt-2 max-w-64 text-xs leading-relaxed text-neutral-500">
                  {t('confirmHint')}
                </p>
              )}
            </div>
          ),
      },
    ],
    [t, tBookings, tDocuments, tCommon, locale, format, timezone, tenantSlug, accommodationTypes, nationalities],
  );

  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });

  if (rows.length === 0) {
    return (
      <div className="surface-card px-5 py-12 text-center text-sm text-neutral-500">
        {t('empty')}
      </div>
    );
  }

  return (
    <div
      role="table"
      aria-label={t('title')}
      className="lg:overflow-hidden lg:rounded-2xl lg:border lg:border-black/[0.07] lg:bg-white/90 lg:shadow-[0_1px_2px_rgba(20,50,38,0.04),0_10px_28px_rgba(20,50,38,0.04)]"
    >
      <div
        role="row"
        className="data-table-header-row hidden grid-cols-[minmax(9rem,0.85fr)_minmax(18rem,2fr)_minmax(9rem,0.85fr)_minmax(8rem,0.7fr)_minmax(6rem,0.5fr)_minmax(10rem,1fr)] lg:grid"
      >
        {table
          .getHeaderGroups()
          .flatMap((group) => group.headers)
          .map((header) => (
            <div key={header.id} role="columnheader" className="data-table-header-cell">
              {header.isPlaceholder
                ? null
                : flexRender(header.column.columnDef.header, header.getContext())}
            </div>
          ))}
      </div>

      <div role="rowgroup" className="flex flex-col gap-4 lg:block">
        {table.getRowModel().rows.map((row) => (
          <div
            key={row.id}
            role="row"
            data-testid="arrival-booking"
            className="surface-card overflow-hidden p-4 transition hover:border-camp-200 lg:grid lg:grid-cols-[minmax(9rem,0.85fr)_minmax(18rem,2fr)_minmax(9rem,0.85fr)_minmax(8rem,0.7fr)_minmax(6rem,0.5fr)_minmax(10rem,1fr)] lg:items-center lg:rounded-none lg:border-0 lg:border-b lg:border-neutral-100 lg:bg-transparent lg:p-0 lg:text-[0.8125rem] lg:shadow-none lg:last:border-0 lg:hover:bg-camp-50/45"
          >
            <div role="cell" className="lg:px-3 lg:py-2.5">
              {cellFor(row, 'booking')}
            </div>

            <div
              role="cell"
              className="mt-3 border-t border-neutral-100 pt-3 lg:mt-0 lg:border-0 lg:px-3 lg:py-2.5"
            >
              <span className="mb-2 block text-[0.68rem] font-bold uppercase tracking-wide text-neutral-400 lg:hidden">
                {tBookings('preCheckedIn')}
              </span>
              {cellFor(row, 'guests')}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-neutral-100 pt-3 lg:contents">
              <div role="cell" className="hidden lg:block lg:px-3 lg:py-2.5">
                {cellFor(row, 'stay')}
              </div>
              <div role="cell" className="lg:px-3 lg:py-2.5">
                <span className="mb-1.5 block text-[0.68rem] font-bold uppercase tracking-wide text-neutral-400 lg:hidden">
                  {tBookings('status')}
                </span>
                {cellFor(row, 'status')}
              </div>
              <div role="cell" className="lg:px-3 lg:py-2.5">
                <span className="mb-1.5 block text-[0.68rem] font-bold uppercase tracking-wide text-neutral-400 lg:hidden">
                  {tBookings('arrivedAt')}
                </span>
                {cellFor(row, 'arrivedAt')}
              </div>
            </div>

            <div role="cell" className="mt-3 lg:mt-0 lg:px-3 lg:py-2.5">
              {cellFor(row, 'action')}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
