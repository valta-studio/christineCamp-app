'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { DatePicker } from '@/components/ui/date-picker';
import { createTaxRate, deleteTaxRate } from './actions';

const inputClass =
  'min-h-10 rounded-xl border border-neutral-200 bg-white px-3 py-2 shadow-sm transition hover:border-neutral-300 focus:border-camp-500 focus:ring-3 focus:ring-camp-100';
const labelClass =
  'flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-600';

export function RateForm({ tenantSlug, currency }: { tenantSlug: string; currency: string }) {
  const t = useTranslations('tax');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [validFrom, setValidFrom] = useState('');
  const [validTo, setValidTo] = useState('');

  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-xl bg-neutral-50 p-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        const amount = Number.parseFloat(String(data.get('amount') ?? ''));
        const exempt = String(data.get('exemptUnderAge') ?? '').trim();
        startTransition(async () => {
          const result = await createTaxRate(tenantSlug, {
            validFrom: String(data.get('validFrom') ?? ''),
            validTo: String(data.get('validTo') ?? '').trim() || null,
            amountCents: Number.isFinite(amount) ? Math.round(amount * 100) : -1,
            exemptUnderAge: exempt === '' ? null : Number.parseInt(exempt, 10),
            label: String(data.get('label') ?? '').trim() || null,
          });
          if (!result.ok) {
            setError(result.error.message);
          } else {
            setError(null);
            form.reset();
            setValidFrom('');
            setValidTo('');
          }
        });
      }}
    >
      <label className={labelClass}>
        {t('validFrom')}
        <DatePicker name="validFrom" required value={validFrom} onValueChange={setValidFrom} />
      </label>
      <label className={labelClass}>
        {t('validTo')}
        <DatePicker
          name="validTo"
          value={validTo}
          onValueChange={setValidTo}
          min={validFrom || undefined}
        />
      </label>
      <label className={labelClass}>
        {t('amountPerNight', { currency })}
        <input
          name="amount"
          type="number"
          step="0.01"
          min="0"
          required
          className={`${inputClass} w-28`}
        />
      </label>
      <label className={labelClass}>
        {t('exemptUnderAge')}
        <input
          name="exemptUnderAge"
          type="number"
          min="0"
          max="130"
          className={`${inputClass} w-24`}
        />
      </label>
      <label className={labelClass}>
        {t('label')}
        <input name="label" className={inputClass} />
      </label>
      <button
        type="submit"
        disabled={pending}
        data-testid="add-rate"
        className="min-h-10 rounded-xl bg-camp-800 px-4 py-2 font-semibold text-white shadow-sm transition hover:bg-camp-700 disabled:opacity-50"
      >
        {t('addRate')}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </form>
  );
}

export function DeleteRateButton({ tenantSlug, rateId }: { tenantSlug: string; rateId: string }) {
  const t = useTranslations('tax');
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => void (await deleteTaxRate(tenantSlug, { rateId })))
      }
      className="min-h-8 rounded-lg px-2.5 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
    >
      {t('deleteRate')}
    </button>
  );
}
