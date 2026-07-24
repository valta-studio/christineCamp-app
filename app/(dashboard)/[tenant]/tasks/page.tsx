import { and, asc, count, desc, eq, ilike } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { ClearAllFilters, FilterLabel } from '@/components/ui/filter-clear';
import { Input } from '@/components/ui/input';
import { TablePagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { opsTasks } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { roleAtLeast } from '@/lib/auth/roles';
import { paginate } from '@/lib/pagination';
import type { OpsTaskRow } from './tasks-table';
import { TasksTable } from './tasks-table';

type SearchParams = Promise<{ q?: string; kind?: string; page?: string; resolvedPage?: string }>;

const RESOLVED_PAGE_SIZE = 20;

export default async function TasksPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string }>;
  searchParams: SearchParams;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const { q, kind, page, resolvedPage } = await searchParams;
  const t = await getTranslations('tasks');
  const basePath = `/${tenant}/tasks`;
  const kindActive = Boolean(kind) && kind !== 'all';
  const filterParams = { q, kind: kindActive ? kind : undefined };

  const { open, openSlice, recentlyResolved, resolvedSlice, kinds } = await withTenant(
    ctx.tenantId,
    async (tx) => {
      const conditions = [
        q ? ilike(opsTasks.title, `%${q}%`) : undefined,
        kind && kind !== 'all' ? eq(opsTasks.kind, kind) : undefined,
      ].filter((c) => c !== undefined);
      const openWhere = and(eq(opsTasks.status, 'open'), ...conditions);
      const resolvedWhere = and(eq(opsTasks.status, 'resolved'), ...conditions);

      const [openCount] = await tx
        .select({ total: count() })
        .from(opsTasks)
        .where(openWhere);
      const [resolvedCount] = await tx
        .select({ total: count() })
        .from(opsTasks)
        .where(resolvedWhere);
      const openSlice = paginate(page, openCount?.total ?? 0);
      const resolvedSlice = paginate(resolvedPage, resolvedCount?.total ?? 0, RESOLVED_PAGE_SIZE);

      return {
        openSlice,
        resolvedSlice,
        open: await tx
          .select()
          .from(opsTasks)
          .where(openWhere)
          .orderBy(desc(opsTasks.createdAt))
          .limit(openSlice.pageSize)
          .offset(openSlice.offset),
        recentlyResolved: await tx
          .select()
          .from(opsTasks)
          .where(resolvedWhere)
          .orderBy(desc(opsTasks.resolvedAt))
          .limit(resolvedSlice.pageSize)
          .offset(resolvedSlice.offset),
        kinds: await tx
          .selectDistinct({ kind: opsTasks.kind })
          .from(opsTasks)
          .orderBy(asc(opsTasks.kind)),
      };
    },
  );

  const canResolve = roleAtLeast(ctx.role, 'manager');

  const toRow = (task: (typeof open)[number]): OpsTaskRow => ({
    id: task.id,
    title: task.title,
    detail: task.detail,
    kind: task.kind,
    status: task.status,
    createdAt: task.createdAt,
    resolvedAt: task.resolvedAt,
    resolvedBy: task.resolvedBy,
    entity: task.entity,
    entityId: task.entityId,
  });

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t('title')}</h1>

      <form method="get" className="form-panel flex flex-wrap items-end gap-3 text-sm">
        <Field name="q" className="min-w-52 flex-1">
          <FilterLabel basePath={basePath} params={filterParams} clear="q" active={Boolean(q)}>
            {t('search')}
          </FilterLabel>
          <Input key={q ?? ''} defaultValue={q ?? ''} />
        </Field>
        <Field className="min-w-44">
          <FilterLabel basePath={basePath} params={filterParams} clear="kind" active={kindActive}>
            {t('kind')}
          </FilterLabel>
          <Select
            key={kindActive ? kind : 'all'}
            name="kind"
            defaultValue={kind && kinds.some((k) => k.kind === kind) ? kind : 'all'}
            aria-label={t('kind')}
            items={[
              { value: 'all', label: t('kindAll') },
              ...kinds.map((k) => ({ value: k.kind, label: k.kind })),
            ]}
          />
        </Field>
        <Button type="submit">{t('filter')}</Button>
        <ClearAllFilters basePath={basePath} active={Boolean(q) || kindActive} />
      </form>

      <TasksTable rows={open.map(toRow)} tenantSlug={tenant} canResolve={canResolve} />
      <TablePagination
        basePath={basePath}
        params={{
          ...filterParams,
          resolvedPage: resolvedSlice.page > 1 ? String(resolvedSlice.page) : undefined,
        }}
        slice={openSlice}
      />

      {recentlyResolved.length > 0 && (
        <>
          <h2 className="section-title mb-3 mt-10 text-neutral-700">{t('recentlyResolved')}</h2>
          <TasksTable
            rows={recentlyResolved.map(toRow)}
            tenantSlug={tenant}
            canResolve={canResolve}
            resolved
          />
          <TablePagination
            basePath={basePath}
            params={{
              ...filterParams,
              page: openSlice.page > 1 ? String(openSlice.page) : undefined,
            }}
            pageParam="resolvedPage"
            slice={resolvedSlice}
          />
        </>
      )}
    </div>
  );
}
