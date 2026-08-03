'use client';

import { UserCheck, UserX } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, useTransition } from 'react';
import { DetailsDialog } from '@/components/ui/dialog';
import type { SelectOption } from '@/components/ui/select';
import { accommodationTypeLabel } from '@/lib/accommodation-types';
import type { DomainError, Result } from '@/lib/result';
import { documentTypeLabel } from '@/lib/schemas/checkin';
import { formatDateISO } from '@/lib/time';
import { getBookingDetails, removePendingGuest } from './actions';
import { BookingActionBar } from './booking-controls';
import type { BookingDetails } from './booking-details';

// A booking mutation triggered from inside the modal calls revalidatePath,
// which refreshes the RSC tree and remounts every table row (and therefore this
// dialog), resetting local state. Persisting which booking's modal is open in a
// module-level map lets the fresh instance reopen and refetch after the remount,
// so actions like "rotate link" don't slam the dialog shut.
const openBookingModals = new Set<string>();

function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-neutral-400">{label}</dt>
      <dd className="mt-0.5 font-medium text-neutral-800">{value}</dd>
    </div>
  );
}

export function BookingDetailsDialog({
  tenantSlug,
  bookingId,
  label,
  timezone,
  accommodationTypes,
  nationalities,
  open: openProp,
  onOpenChange,
  showTrigger = true,
}: {
  tenantSlug: string;
  bookingId: string;
  label: string;
  timezone: string;
  accommodationTypes: string[];
  nationalities: SelectOption[];
  /** Controlled open state — the caller then owns remount persistence
      (openBookingModals is bypassed). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  showTrigger?: boolean;
}) {
  const t = useTranslations('bookings');
  const tArrivals = useTranslations('arrivals');
  const tCheckin = useTranslations('checkin');
  const tDoc = useTranslations('documentTypes');
  const tTypes = useTranslations('settings.accommodationSuggestions');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const format = useFormatter();
  const [pending, startTransition] = useTransition();
  const [internalOpen, setInternalOpen] = useState(() => openBookingModals.has(bookingId));
  const open = openProp ?? internalOpen;
  const [result, setResult] = useState<Result<BookingDetails, DomainError> | null>(null);
  // "won't arrive" arms on the first click and only removes on the second
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const dateTime = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });

  function refresh() {
    startTransition(async () => {
      setResult(await getBookingDetails(tenantSlug, { bookingId }));
    });
  }

  function removeGuest(guestId: string) {
    if (confirmRemoveId !== guestId) {
      setConfirmRemoveId(guestId);
      return;
    }
    setConfirmRemoveId(null);
    setRemoveError(null);
    startTransition(async () => {
      const result = await removePendingGuest(tenantSlug, { guestId });
      if (result.ok) refresh();
      else setRemoveError(result.error.message);
    });
  }

  // After a post-mutation remount this instance starts open (from the module
  // set) but with no data — refetch once on mount.
  useEffect(() => {
    if (open && result === null && !pending) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Uncontrolled open state is backed by openBookingModals so the revalidation
  // remount reopens the dialog instead of dropping it; controlled callers own
  // that persistence themselves.
  function handleOpenChange(next: boolean) {
    if (openProp === undefined) {
      setInternalOpen(next);
      if (next) openBookingModals.add(bookingId);
      else openBookingModals.delete(bookingId);
    }
    onOpenChange?.(next);
    if (next && result === null && !pending) refresh();
  }

  const booking = result?.ok ? result.value : null;

  return (
    <DetailsDialog
      triggerLabel={showTrigger ? tCommon('viewDetails') : undefined}
      triggerTestId="booking-details-trigger"
      modalTestId="booking-details-modal"
      eyebrow={t('bookingDetails')}
      title={label}
      open={open}
      onOpenChange={handleOpenChange}
      headerActions={
        booking && booking.status !== 'cancelled' ? (
          <BookingActionBar
            tenantSlug={tenantSlug}
            bookingId={bookingId}
            accommodationTypes={accommodationTypes}
            nationalities={nationalities}
            hasLink={booking.hasLink}
            hasEmail={booking.guestEmail !== null}
            cancelled={false}
            onChanged={refresh}
          />
        ) : undefined
      }
    >
      {result === null ? (
        <p className="py-8 text-center text-sm text-neutral-500">{tCommon('loading')}</p>
      ) : !result.ok ? (
        <p role="alert" className="py-8 text-center text-sm text-red-700">
          {tCommon('error')}: {result.error.message}
        </p>
      ) : booking ? (
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
              <DetailItem
                label={t('reservationNumber')}
                value={
                  booking.reservationNumber ? (
                    <span className="font-mono text-sm">{booking.reservationNumber}</span>
                  ) : (
                    '—'
                  )
                }
              />
            </div>
            <div className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
              <DetailItem
                label={t('stay')}
                value={
                  <>
                    {formatDateISO(booking.arrivalDate, locale)} →{' '}
                    {booking.departureDate
                      ? formatDateISO(booking.departureDate, locale)
                      : tCommon('noDeparture')}
                  </>
                }
              />
            </div>
            <div className="col-span-2 rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm sm:col-span-1">
              <DetailItem
                label={t('status')}
                value={
                  <span
                    className={`status-pill ${
                      booking.status === 'arrived'
                        ? 'status-pill-success'
                        : booking.status === 'cancelled'
                          ? 'status-pill-neutral'
                          : 'status-pill-warning'
                    }`}
                  >
                    {t(`statuses.${booking.status}`)}
                  </span>
                }
              />
            </div>
          </dl>

          <section className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm sm:p-5">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <DetailItem label={t('guestName')} value={booking.guestName ?? '—'} />
              <DetailItem label={t('guestPhone')} value={booking.guestPhone ?? '—'} />
              <DetailItem label={t('guestEmail')} value={booking.guestEmail ?? '—'} />
              <DetailItem
                label={t('guestNationality')}
                value={
                  booking.guestNationality
                    ? (nationalities.find((n) => n.value === booking.guestNationality)?.label ??
                      booking.guestNationality)
                    : '—'
                }
              />
              <DetailItem label={t('adults')} value={booking.adults ?? '—'} />
              <DetailItem label={t('children')} value={booking.children ?? '—'} />
              <DetailItem label={t('pets')} value={booking.pets ?? '—'} />
              <DetailItem
                label={t('arrivalTime')}
                value={booking.arrivalTime ? booking.arrivalTime.slice(0, 5) : '—'}
              />
              <DetailItem label={t('source')} value={booking.source} />
              <DetailItem label={t('createdAt')} value={dateTime(booking.createdAt)} />
              <DetailItem
                label={t('arrivedAt')}
                value={booking.arrivedAt ? dateTime(booking.arrivedAt) : '—'}
              />
              {booking.accommodationTypes.length > 0 && (
                <div className="sm:col-span-3">
                  <DetailItem
                    label={t('accommodationTypes')}
                    value={booking.accommodationTypes
                      .map((type) => accommodationTypeLabel(type, tTypes))
                      .join(', ')}
                  />
                </div>
              )}
              {booking.note && (
                <div className="sm:col-span-3">
                  <DetailItem
                    label={t('note')}
                    value={<span className="whitespace-pre-wrap">{booking.note}</span>}
                  />
                </div>
              )}
            </dl>
          </section>

          <section className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm sm:p-5">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <DetailItem
                label={t('checkinLink')}
                value={
                  <span
                    className={
                      booking.hasLink
                        ? 'font-semibold text-camp-700'
                        : 'font-medium text-neutral-400'
                    }
                  >
                    {booking.hasLink ? t('linkActive') : t('noLink')}
                  </span>
                }
              />
              <DetailItem
                label={t('linkSentAt')}
                value={booking.linkSentAt ? dateTime(booking.linkSentAt) : t('notSent')}
              />
              <DetailItem
                label={t('linkExpires')}
                value={booking.linkExpiresAt ? dateTime(booking.linkExpiresAt) : '—'}
              />
            </dl>
          </section>

          <section>
            <h3 className="font-display text-xl font-semibold text-neutral-950">
              {t('preCheckedIn')}
            </h3>
            {removeError && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {tCommon('error')}: {removeError}
              </p>
            )}
            {booking.guests.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-neutral-200 bg-white/60 px-5 py-8 text-center text-sm text-neutral-500">
                {t('noGuestsYet')}
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-3">
                {booking.guests.map((guest) => (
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
                            ? 'status-pill-success'
                            : 'status-pill-warning'
                        }`}
                      >
                        {guest.registered
                          ? tArrivals('registered')
                          : tArrivals('pendingConfirmation')}
                      </span>
                    </div>

                    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                      <DetailItem label={tCheckin('nationality')} value={guest.nationality} />
                      <DetailItem
                        label={tCheckin('birthDate')}
                        value={formatDateISO(guest.birthDate, locale)}
                      />
                      <DetailItem
                        label={tCheckin('documentNumber')}
                        value={
                          <>
                            {tDoc(documentTypeLabel(guest.documentType))}{' '}
                            · {guest.documentNumber}
                          </>
                        }
                      />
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

                    {!guest.registered && (
                      <div className="mt-4 flex justify-end gap-2">
                        <button
                          type="button"
                          data-testid="booking-guest-remove"
                          disabled={pending}
                          onClick={() => removeGuest(guest.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 shadow-sm transition hover:border-red-200 hover:bg-red-50 disabled:opacity-50"
                        >
                          <UserX aria-hidden className="size-3.5" />
                          {confirmRemoveId === guest.id
                            ? t('removeGuestConfirm')
                            : t('removeGuest')}
                        </button>
                        <Link
                          href={`/${tenantSlug}/checkin?booking=${bookingId}&guest=${guest.id}`}
                          data-testid="booking-guest-checkin"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-camp-700 shadow-sm transition hover:border-camp-200 hover:bg-camp-50 hover:text-camp-800"
                        >
                          <UserCheck aria-hidden className="size-3.5" />
                          {t('checkIn')}
                        </Link>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </DetailsDialog>
  );
}
