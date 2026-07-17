'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { markArrived } from './actions';

export function ArrivedButton({ tenantSlug, bookingId }: { tenantSlug: string; bookingId: string }) {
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
        className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
      >
        {t('confirmArrived')}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
