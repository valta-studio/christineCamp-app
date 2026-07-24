'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { markArrived } from './actions';

export function ArrivedButton({
  tenantSlug,
  bookingId,
}: {
  tenantSlug: string;
  bookingId: string;
}) {
  const t = useTranslations('arrivals');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        data-testid="mark-arrived"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await markArrived(tenantSlug, { bookingId });
            if (!result.ok) setError(result.error.message);
          })
        }
        className="min-h-10 rounded-xl border border-camp-800 bg-camp-800 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-camp-700 disabled:opacity-50"
      >
        {t('confirmArrived')}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
