'use client';

import { UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import {
  Dialog,
  DialogBody,
  DialogCloseButton,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from '@/components/ui/dialog';
import { documentTypeLabel } from '@/lib/schemas/checkin';
import { formatDateISO } from '@/lib/time';
import type { ArrivalRow } from './arrivals-table';

export function ReservationDetailsDialog({
  reservation,
  tenantSlug,
}: {
  reservation: ArrivalRow;
  tenantSlug: string;
}) {
  const t = useTranslations('arrivals');
  const tBookings = useTranslations('bookings');
  const tCheckin = useTranslations('checkin');
  const tDocuments = useTranslations('documentTypes');
  const tCommon = useTranslations('common');
  const locale = useLocale();

  const pendingGuests = reservation.guests.filter((guest) => !guest.registered).length;

  return (
    <Dialog.Root>
      <Dialog.Trigger
        data-testid="reservation-details-trigger"
        className="mt-1 inline-flex items-center rounded-md text-xs font-semibold text-camp-700 underline-offset-4 transition hover:text-camp-900 hover:underline"
      >
        {t('viewDetails')}
      </Dialog.Trigger>

      <DialogContent data-testid="reservation-details-modal">
        <DialogHeader
          eyebrow={t('reservationDetails')}
          title={reservation.label}
          description={
            <>
              {formatDateISO(reservation.arrivalDate, locale)} →{' '}
              {reservation.departureDate
                ? formatDateISO(reservation.departureDate, locale)
                : tCommon('noDeparture')}
            </>
          }
        />

        <DialogBody>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
                  <span className="block text-[0.68rem] font-bold uppercase tracking-wide text-neutral-400">
                    {tBookings('stay')}
                  </span>
                  <span className="mt-1.5 block text-sm font-semibold text-neutral-900">
                    {formatDateISO(reservation.arrivalDate, locale)}
                  </span>
                  <span className="block text-xs text-neutral-500">
                    →{' '}
                    {reservation.departureDate
                      ? formatDateISO(reservation.departureDate, locale)
                      : tCommon('noDeparture')}
                  </span>
                </div>
                <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
                  <span className="block text-[0.68rem] font-bold uppercase tracking-wide text-neutral-400">
                    {t('guests')}
                  </span>
                  <span className="mt-1.5 block text-2xl font-semibold text-neutral-950">
                    {reservation.guests.length}
                  </span>
                  <span className="block text-xs text-neutral-500">
                    {t('pendingCount', { count: pendingGuests })}
                  </span>
                </div>
                <div className="col-span-2 rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm sm:col-span-1">
                  <span className="block text-[0.68rem] font-bold uppercase tracking-wide text-neutral-400">
                    {tBookings('status')}
                  </span>
                  <span className="mt-2 block">
                    {reservation.arrived ? (
                      <span className="status-pill bg-emerald-100 text-emerald-800">
                        {t('arrived')}
                      </span>
                    ) : pendingGuests > 0 ? (
                      <span className="status-pill bg-amber-100 text-amber-900">
                        {t('pendingConfirmation')}
                      </span>
                    ) : (
                      <span className="status-pill bg-neutral-100 text-neutral-600">
                        {tBookings('statuses.expected')}
                      </span>
                    )}
                  </span>
                </div>
              </div>

              <section className="mt-7">
                <h3 className="font-display text-xl font-semibold text-neutral-950">
                  {tBookings('preCheckedIn')}
                </h3>

                {reservation.guests.length === 0 ? (
                  <p className="mt-3 rounded-2xl border border-dashed border-neutral-200 bg-white/60 px-5 py-8 text-center text-sm text-neutral-500">
                    {t('noPreCheckin')}
                  </p>
                ) : (
                  <div className="mt-3 flex flex-col gap-3">
                    {reservation.guests.map((guest) => (
                      <article
                        key={guest.id}
                        className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm sm:p-5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h4 className="font-semibold text-neutral-950">
                            {guest.lastName}, {guest.firstName}
                          </h4>
                          <span
                            className={`status-pill ${
                              guest.registered
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {guest.registered ? t('registered') : t('pendingConfirmation')}
                          </span>
                        </div>

                        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                          <div>
                            <dt className="text-xs font-semibold text-neutral-400">
                              {tCheckin('nationality')}
                            </dt>
                            <dd className="mt-0.5 font-medium text-neutral-800">
                              {guest.nationality}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs font-semibold text-neutral-400">
                              {tCheckin('birthDate')}
                            </dt>
                            <dd className="mt-0.5 font-medium text-neutral-800">
                              {formatDateISO(guest.birthDate, locale)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs font-semibold text-neutral-400">
                              {tCheckin('documentNumber')}
                            </dt>
                            <dd className="mt-0.5 font-medium text-neutral-800">
                              {tDocuments(documentTypeLabel(guest.documentType))}{' '}
                              · {guest.documentNumber}
                            </dd>
                          </div>
                        </dl>

                        {guest.coTravelers.length > 0 && (
                          <div className="mt-4 border-t border-neutral-100 pt-3">
                            <span className="text-xs font-semibold text-neutral-400">
                              {tCheckin('coTravelers')}
                            </span>
                            <ul className="mt-2 flex flex-wrap gap-2">
                              {guest.coTravelers.map((traveler, index) => (
                                <li
                                  key={`${traveler.name}-${traveler.birthDate}-${index}`}
                                  className="rounded-full bg-camp-50 px-3 py-1.5 text-xs font-medium text-camp-900"
                                >
                                  {traveler.name} · *{formatDateISO(traveler.birthDate, locale)}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="mt-4 flex justify-end">
                          <Link
                            href={`/${tenantSlug}/checkin?booking=${reservation.id}`}
                            data-testid="reservation-guest-checkin"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-camp-700 shadow-sm transition hover:border-camp-200 hover:bg-camp-50 hover:text-camp-800"
                          >
                            <UserCheck aria-hidden className="size-3.5" />
                            {tBookings('checkIn')}
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
        </DialogBody>

        <DialogFooter>
          <DialogCloseButton>{t('closeDetails')}</DialogCloseButton>
        </DialogFooter>
      </DialogContent>
    </Dialog.Root>
  );
}
