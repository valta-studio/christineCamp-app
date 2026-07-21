'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { resolveOpsTask } from './actions';

export function ResolveButton({ tenantSlug, taskId }: { tenantSlug: string; taskId: string }) {
  const t = useTranslations('tasks');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        data-testid="resolve-task"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await resolveOpsTask(tenantSlug, { taskId });
            if (!result.ok) setError(result.error.message);
          })
        }
        className="min-h-8 rounded-lg border border-camp-200 bg-camp-50 px-2.5 py-1 text-xs font-semibold text-camp-800 transition hover:border-camp-300 hover:bg-camp-100 disabled:opacity-50"
      >
        {t('resolve')}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
