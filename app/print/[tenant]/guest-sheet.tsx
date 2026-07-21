import { getTranslations } from 'next-intl/server';
import type { coTravelers, guests } from '@/db/schema';
import { documentTypeLabel } from '@/lib/schemas/checkin';

type Guest = typeof guests.$inferSelect;
type CoTraveler = typeof coTravelers.$inferSelect;

function Field({
  label,
  value,
  className = '',
}: {
  label: string;
  value: string | null;
  className?: string;
}) {
  return (
    <div className={`border-b border-neutral-300 pb-1 ${className}`}>
      <dt className="text-xs tracking-wide text-neutral-500">{label}</dt>
      <dd className="min-h-5 font-medium">{value ?? '—'}</dd>
    </div>
  );
}

export function formatHomeAddress(guest: Guest): string | null {
  const address = [
    guest.addressStreet,
    [guest.addressPostalCode, guest.addressCity].filter(Boolean).join(' '),
    guest.addressCountry,
  ]
    .filter((part) => part && part.length > 0)
    .join(', ');
  return address.length > 0 ? address : null;
}

/**
 * One statutory sheet per guest: AT Gästeblatt or CZ přihlašovací tiskopis.
 * Which fields appear is country-specific (see CLAUDE.md domain cheat-sheet);
 * values are printed verbatim as recorded in the register.
 */
export async function GuestSheet({
  guest,
  travelers,
  country,
  tenantName,
  printedAt,
  signatureDataUrl,
}: {
  guest: Guest;
  travelers: CoTraveler[];
  country: 'AT' | 'CZ';
  tenantName: string;
  printedAt: string;
  signatureDataUrl: string | null;
}) {
  const t = await getTranslations('print');
  const tDoc = await getTranslations('documentTypes');

  return (
    <section
      data-testid="print-sheet"
      className="print-sheet mx-auto max-w-3xl break-after-page px-6 py-8"
    >
      <header className="mb-6 border-b-2 border-neutral-900 pb-3">
        <h1 className="text-xl font-bold">{country === 'AT' ? t('atTitle') : t('czTitle')}</h1>
        <p className="mt-1 text-sm text-neutral-600">
          {t('tenant')}: {tenantName} · {t('printedAt')}: {printedAt}
        </p>
      </header>

      <h2 className="mb-2 text-sm font-semibold">{t('guest')}</h2>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
        <Field label={t('lastName')} value={guest.lastName} />
        <Field label={t('firstName')} value={guest.firstName} />
        <Field label={t('birthDate')} value={guest.birthDate} />
        {country === 'AT' ? (
          <>
            <Field label={t('gender')} value={guest.gender} />
            <Field
              label={t('documentType')}
              value={tDoc(documentTypeLabel(guest.documentType))}
            />
            <Field label={t('documentNumber')} value={guest.documentNumber} />
          </>
        ) : (
          <>
            <Field label={t('nationality')} value={guest.nationality} />
            <Field label={t('documentNumber')} value={guest.documentNumber} />
            <Field label={t('visaNumber')} value={guest.visaNumber} />
            <Field label={t('purposeCode')} value={guest.purposeCode} />
          </>
        )}
        <Field label={t('homeAddress')} value={formatHomeAddress(guest)} className="col-span-2" />
        <Field label={t('arrivalDate')} value={guest.arrivalDate} />
        <Field label={t('departureDate')} value={guest.departureDate} />
      </dl>

      {country === 'AT' && travelers.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-2 text-sm font-semibold">{t('coTravelers')}</h2>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-neutral-400 text-left">
                <th className="py-1 pr-3 font-medium">{t('name')}</th>
                <th className="py-1 font-medium">{t('birthDate')}</th>
              </tr>
            </thead>
            <tbody>
              {travelers.map((traveler) => (
                <tr key={traveler.id} className="border-b border-neutral-200">
                  <td className="py-1 pr-3">{traveler.name}</td>
                  <td className="py-1">{traveler.birthDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {country === 'AT' && (
        <div className="mt-8 max-w-sm">
          <h2 className="mb-2 text-sm font-semibold">{t('signature')}</h2>
          {signatureDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- inlined data URL; next/image adds nothing for print
            <img
              src={signatureDataUrl}
              alt={t('signature')}
              data-testid="signature-image"
              className="h-24 border-b border-neutral-400 object-contain object-left"
            />
          ) : (
            <div className="h-24 border-b border-neutral-400" />
          )}
        </div>
      )}
    </section>
  );
}
