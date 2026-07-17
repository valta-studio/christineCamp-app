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
        className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 disabled:opacity-50"
      >
        {t('resolve')}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
