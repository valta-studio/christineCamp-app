'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { DetailsDialog } from '@/components/ui/dialog';
import type { OpsTaskRow } from './tasks-table';

export function TaskDetailsDialog({ task }: { task: OpsTaskRow }) {
  const t = useTranslations('tasks');
  const tCommon = useTranslations('common');
  const format = useFormatter();

  const hasDetail = Object.keys(task.detail).length > 0;

  return (
    <DetailsDialog
      triggerLabel={tCommon('viewDetails')}
      triggerTestId="task-details-trigger"
      modalTestId="task-details-modal"
      eyebrow={t('taskDetails')}
      title={task.title}
      description={format.dateTime(task.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
    >
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold text-neutral-400">{t('kind')}</dt>
          <dd className="mt-1">
            <span className="status-pill bg-violet-100 text-violet-800">{task.kind}</span>
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-neutral-400">{t('status')}</dt>
          <dd className="mt-1">
            {task.status === 'resolved' ? (
              <span className="status-pill bg-emerald-100 text-emerald-800">
                {t('statuses.resolved')}
              </span>
            ) : (
              <span className="status-pill bg-amber-100 text-amber-900">{t('statuses.open')}</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-neutral-400">{t('created')}</dt>
          <dd className="mt-1 font-medium text-neutral-800">
            {format.dateTime(task.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
          </dd>
        </div>
        {task.resolvedAt && (
          <div>
            <dt className="text-xs font-semibold text-neutral-400">{t('resolvedAt')}</dt>
            <dd className="mt-1 font-medium text-neutral-800">
              {format.dateTime(task.resolvedAt, { dateStyle: 'medium', timeStyle: 'short' })}
            </dd>
          </div>
        )}
        {task.resolvedBy && (
          <div>
            <dt className="text-xs font-semibold text-neutral-400">{t('resolvedBy')}</dt>
            <dd className="mt-1 font-medium text-neutral-800">{task.resolvedBy}</dd>
          </div>
        )}
        {task.entity && (
          <div>
            <dt className="text-xs font-semibold text-neutral-400">{t('relatedEntity')}</dt>
            <dd className="mt-1 font-medium text-neutral-800">
              {task.entity}
              {task.entityId ? ` · ${task.entityId}` : null}
            </dd>
          </div>
        )}
      </dl>

      <div className="mt-6">
        <span className="text-xs font-semibold text-neutral-400">{t('detail')}</span>
        {hasDetail ? (
          <pre className="mt-2 overflow-x-auto rounded-xl border border-neutral-100 bg-neutral-50 p-3 text-xs text-neutral-600">
            {JSON.stringify(task.detail, null, 2)}
          </pre>
        ) : (
          <p className="mt-2 text-sm text-neutral-500">{t('noDetail')}</p>
        )}
      </div>
    </DetailsDialog>
  );
}
