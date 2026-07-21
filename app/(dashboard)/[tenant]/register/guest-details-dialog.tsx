'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { DetailsDialog } from '@/components/ui/dialog';
import type { DomainError, Result } from '@/lib/result';
import { documentTypeLabel } from '@/lib/schemas/checkin';
import { formatDateISO } from '@/lib/time';
import { getGuestDetails } from './actions';
import type { GuestDetails } from './guest-details';

const AT_GENDERS = ['maennlich', 'weiblich', 'divers', 'inter', 'offen', 'keine_angabe'];

function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-neutral-400">{label}</dt>
      <dd className="mt-0.5 font-medium text-neutral-800">{value}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm sm:p-5">
      <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-400">{title}</h3>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">{children}</dl>
    </section>
  );
}

export function GuestDetailsDialog({
  tenantSlug,
  guestId,
  guestName,
  timezone,
}: {
  tenantSlug: string;
  guestId: string;
  guestName: string;
  timezone: string;
}) {
  const t = useTranslations('register');
  const tCheckin = useTranslations('checkin');
  const tDoc = useTranslations('documentTypes');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const format = useFormatter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<Result<GuestDetails, DomainError> | null>(null);

  const dateTime = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });

  function handleOpenChange(open: boolean) {
    // Fetch once per row instance; the register page revalidates on mutation,
    // which remounts the table and clears this cache.
    if (open && result === null && !pending) {
      startTransition(async () => {
        setResult(await getGuestDetails(tenantSlug, { guestId }));
      });
    }
  }

  const guest = result?.ok ? result.value : null;

  return (
    <DetailsDialog
      triggerLabel={tCommon('viewDetails')}
      triggerTestId="guest-details-trigger"
      modalTestId="guest-details-modal"
      eyebrow={t('guestDetails')}
      title={guestName}
      onOpenChange={handleOpenChange}
    >
      {result === null || pending ? (
        <p className="py-8 text-center text-sm text-neutral-500">{tCommon('loading')}</p>
      ) : !result.ok ? (
        <p role="alert" className="py-8 text-center text-sm text-red-700">
          {tCommon('error')}: {result.error.message}
        </p>
      ) : guest ? (
        <div className="flex flex-col gap-4">
          <Section title={t('guest')}>
            <DetailItem
              label={`${tCheckin('lastName')}, ${tCheckin('firstName')}`}
              value={`${guest.lastName}, ${guest.firstName}`}
            />
            <DetailItem
              label={tCheckin('birthDate')}
              value={formatDateISO(guest.birthDate, locale)}
            />
            <DetailItem
              label={tCheckin('gender')}
              value={
                guest.gender && AT_GENDERS.includes(guest.gender)
                  ? tCheckin(`genders.${guest.gender}`)
                  : '—'
              }
            />
            <DetailItem label={tCheckin('nationality')} value={guest.nationality} />
            <DetailItem label={t('issuingState')} value={guest.issuingState ?? '—'} />
            {guest.meldezettelRequired && (
              <DetailItem
                label={t('meldezettel')}
                value={
                  <span className="inline-flex rounded-full bg-sky-100 px-2 py-0.5 text-[0.68rem] font-semibold text-sky-800">
                    {t('meldezettel')}
                  </span>
                }
              />
            )}
          </Section>

          <Section title={t('document')}>
            <DetailItem
              label={tCheckin('documentType')}
              value={tDoc(documentTypeLabel(guest.documentType))}
            />
            <DetailItem label={tCheckin('documentNumber')} value={guest.documentNumber} />
            {guest.confirmedDespiteChecksum && (
              <div className="sm:col-span-3">
                <span className="status-pill bg-amber-100 text-amber-900">
                  {t('checksumOverride')}
                </span>
              </div>
            )}
          </Section>

          <Section title={tCheckin('homeAddress')}>
            <DetailItem label={tCheckin('street')} value={guest.addressStreet ?? '—'} />
            <DetailItem
              label={`${tCheckin('postalCode')} / ${tCheckin('city')}`}
              value={
                [guest.addressPostalCode, guest.addressCity].filter(Boolean).join(' ') || '—'
              }
            />
            <DetailItem label={tCheckin('country')} value={guest.addressCountry ?? '—'} />
          </Section>

          <Section title={t('stay')}>
            <DetailItem
              label={t('stay')}
              value={
                <>
                  {formatDateISO(guest.arrivalDate, locale)} →{' '}
                  {guest.actualDepartureDate ?? guest.departureDate
                    ? formatDateISO(
                        (guest.actualDepartureDate ?? guest.departureDate) as string,
                        locale,
                      )
                    : tCommon('noDeparture')}
                </>
              }
            />
            <DetailItem label={t('arrivedAtTime')} value={dateTime(guest.arrivalAt)} />
            <DetailItem
              label={t('registeredAt')}
              value={guest.registeredAt ? dateTime(guest.registeredAt) : '—'}
            />
            <DetailItem
              label={t('checkedOutAt')}
              value={guest.checkedOutAt ? dateTime(guest.checkedOutAt) : '—'}
            />
            {guest.visaNumber && (
              <DetailItem label={tCheckin('visaNumber')} value={guest.visaNumber} />
            )}
            {guest.purposeCode && (
              <DetailItem label={tCheckin('purposeCode')} value={guest.purposeCode} />
            )}
          </Section>

          {guest.coTravelers.length > 0 && (
            <Section title={tCheckin('coTravelers')}>
              <div className="sm:col-span-3">
                <ul className="flex flex-wrap gap-2">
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
            </Section>
          )}
        </div>
      ) : null}
    </DetailsDialog>
  );
}
