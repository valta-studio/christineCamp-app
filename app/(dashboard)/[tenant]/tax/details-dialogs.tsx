'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { DetailsDialog } from '@/components/ui/dialog';

function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-neutral-400">{label}</dt>
      <dd className="mt-1 font-medium text-neutral-800">{value}</dd>
    </div>
  );
}

/** All values arrive pre-formatted from the server page (tenant locale/currency). */
export function RateDetailsDialog({
  rate,
  currency,
}: {
  rate: {
    validFrom: string;
    validTo: string | null;
    amount: string;
    exemptUnderAge: number | null;
    label: string | null;
    createdAt: Date;
  };
  currency: string;
}) {
  const t = useTranslations('tax');
  const tCommon = useTranslations('common');
  const format = useFormatter();

  return (
    <DetailsDialog
      triggerLabel={tCommon('viewDetails')}
      triggerTestId="tax-rate-details-trigger"
      modalTestId="tax-rate-details-modal"
      eyebrow={t('rateDetails')}
      title={rate.label ?? `${rate.amount} ${currency}`}
      description={`${rate.validFrom} → ${rate.validTo ?? t('noEndDate')}`}
      size="md"
    >
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <DetailItem label={t('validFrom')} value={rate.validFrom} />
        <DetailItem label={t('validTo')} value={rate.validTo ?? t('noEndDate')} />
        <DetailItem
          label={t('amountPerNight', { currency })}
          value={<span className="font-semibold">{rate.amount}</span>}
        />
        <DetailItem label={t('exemptUnderAge')} value={rate.exemptUnderAge ?? '—'} />
        <DetailItem label={t('label')} value={rate.label ?? '—'} />
        <DetailItem
          label={t('createdAt')}
          value={format.dateTime(rate.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
        />
      </dl>
    </DetailsDialog>
  );
}

/** All values arrive pre-formatted from the server page (tenant locale/currency). */
export function StatementRowDetailsDialog({
  row,
  currency,
}: {
  row: {
    guestName: string;
    from: string;
    to: string;
    nights: number;
    personNights: number;
    exemptPersonNights: number;
    taxablePersonNights: number;
    amount: string;
  };
  currency: string;
}) {
  const t = useTranslations('tax');
  const tCommon = useTranslations('common');

  return (
    <DetailsDialog
      triggerLabel={tCommon('viewDetails')}
      triggerTestId="statement-details-trigger"
      modalTestId="statement-details-modal"
      eyebrow={t('entryDetails')}
      title={row.guestName}
      description={`${row.from} → ${row.to}`}
      size="md"
    >
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <DetailItem label={t('period')} value={`${row.from} → ${row.to}`} />
        <DetailItem label={t('nights')} value={row.nights} />
        <DetailItem label={t('personNights')} value={row.personNights} />
        <DetailItem label={t('exemptNights')} value={row.exemptPersonNights} />
        <DetailItem label={t('taxableNights')} value={row.taxablePersonNights} />
        <DetailItem
          label={`${t('amount')} (${currency})`}
          value={<span className="font-semibold">{row.amount}</span>}
        />
      </dl>
    </DetailsDialog>
  );
}
