'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { DataTable } from '@/components/ui/data-table';
import { ResolveButton } from './resolve-button';
import { TaskDetailsDialog } from './task-details-dialog';

export type OpsTaskRow = {
  id: string;
  title: string;
  detail: Record<string, unknown>;
  kind: string;
  status: 'open' | 'resolved';
  createdAt: Date;
  resolvedAt: Date | null;
  resolvedBy: string | null;
  entity: string | null;
  entityId: string | null;
};

export function TasksTable({
  rows,
  tenantSlug,
  canResolve,
  resolved,
}: {
  rows: OpsTaskRow[];
  tenantSlug: string;
  canResolve: boolean;
  /** Resolved tasks render a badge instead of the resolve action and no header. */
  resolved?: boolean;
}) {
  const t = useTranslations('tasks');
  const format = useFormatter();

  const columns = useMemo<Array<ColumnDef<OpsTaskRow>>>(
    () => [
      {
        id: 'task',
        header: t('task'),
        meta: { card: 'title' },
        cell: ({ row }) => (
          <>
            <div className="card-title">{row.original.title}</div>
            <TaskDetailsDialog task={row.original} />
          </>
        ),
      },
      {
        id: 'kind',
        header: t('kind'),
        cell: ({ row }) => (
          <span className="status-pill bg-violet-100 text-violet-800">{row.original.kind}</span>
        ),
      },
      {
        id: 'created',
        header: t('created'),
        cell: ({ row }) => (
          <span className="text-neutral-600">
            {format.dateTime(row.original.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('actions'),
        meta: { card: 'action' },
        cell: ({ row }) =>
          resolved ? (
            <span className="status-pill bg-emerald-100 text-emerald-800">
              {t('resolvedBadge')}
            </span>
          ) : canResolve ? (
            <ResolveButton tenantSlug={tenantSlug} taskId={row.original.id} />
          ) : null,
      },
    ],
    [t, format, tenantSlug, canResolve, resolved],
  );

  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(row) => row.id}
      rowTestId="ops-task-row"
      emptyMessage={resolved ? undefined : t('empty')}
      hideHeader={resolved}
    />
  );
}
