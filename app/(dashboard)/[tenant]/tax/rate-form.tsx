'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { createTaxRate, deleteTaxRate } from './actions';

export function RateForm({ tenantSlug, currency }: { tenantSlug: string; currency: string }) {
  const t = useTranslations('tax');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-wrap items-end gap-2 text-sm"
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
          }
        });
      }}
    >
      <label className="flex flex-col gap-1">
        {t('validFrom')}
        <input name="validFrom" type="date" required className="rounded border border-neutral-300 px-2 py-1.5" />
      </label>
      <label className="flex flex-col gap-1">
        {t('validTo')}
        <input name="validTo" type="date" className="rounded border border-neutral-300 px-2 py-1.5" />
      </label>
      <label className="flex flex-col gap-1">
        {t('amountPerNight', { currency })}
        <input name="amount" type="number" step="0.01" min="0" required className="w-28 rounded border border-neutral-300 px-2 py-1.5" />
      </label>
      <label className="flex flex-col gap-1">
        {t('exemptUnderAge')}
        <input name="exemptUnderAge" type="number" min="0" max="130" className="w-24 rounded border border-neutral-300 px-2 py-1.5" />
      </label>
      <label className="flex flex-col gap-1">
        {t('label')}
        <input name="label" className="rounded border border-neutral-300 px-2 py-1.5" />
      </label>
      <button
        type="submit"
        disabled={pending}
        data-testid="add-rate"
        className="rounded bg-neutral-900 px-3 py-1.5 font-medium text-white disabled:opacity-50"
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
      onClick={() => startTransition(async () => void (await deleteTaxRate(tenantSlug, { rateId })))}
      className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 disabled:opacity-50"
    >
      {t('deleteRate')}
    </button>
  );
}
