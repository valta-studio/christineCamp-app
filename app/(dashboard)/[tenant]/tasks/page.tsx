import { desc, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { opsTasks } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { roleAtLeast } from '@/lib/auth/roles';
import { ResolveButton } from './resolve-button';

export default async function TasksPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('tasks');

  const [open, recentlyResolved] = await withTenant(ctx.tenantId, async (tx) => [
    await tx
      .select()
      .from(opsTasks)
      .where(eq(opsTasks.status, 'open'))
      .orderBy(desc(opsTasks.createdAt)),
    await tx
      .select()
      .from(opsTasks)
      .where(eq(opsTasks.status, 'resolved'))
      .orderBy(desc(opsTasks.resolvedAt))
      .limit(20),
  ]);

  const canResolve = roleAtLeast(ctx.role, 'manager');

  const renderRows = (rows: typeof open, resolved: boolean) =>
    rows.map((task) => (
      <tr key={task.id} data-testid="ops-task-row" className="border-b border-neutral-200">
        <td className="py-2 pr-3">
          <div className="font-medium">{task.title}</div>
          {Object.keys(task.detail).length > 0 && (
            <details className="mt-1 text-xs text-neutral-600">
              <summary className="cursor-pointer">{t('detail')}</summary>
              <pre className="mt-1 max-w-xl overflow-x-auto rounded bg-neutral-50 p-2">
                {JSON.stringify(task.detail, null, 2)}
              </pre>
            </details>
          )}
        </td>
        <td className="py-2 pr-3">
          <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs">{task.kind}</span>
        </td>
        <td className="py-2 pr-3 text-neutral-600">{task.createdAt.toISOString().slice(0, 16).replace('T', ' ')}</td>
        <td className="py-2 pr-3">
          {resolved ? (
            <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-800">
              {t('resolvedBadge')}
            </span>
          ) : canResolve ? (
            <ResolveButton tenantSlug={tenant} taskId={task.id} />
          ) : null}
        </td>
      </tr>
    ));

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-neutral-300 text-left">
            <th className="py-2 pr-3">{t('task')}</th>
            <th className="py-2 pr-3">{t('kind')}</th>
            <th className="py-2 pr-3">{t('created')}</th>
            <th className="py-2 pr-3">{t('actions')}</th>
          </tr>
        </thead>
        <tbody>
          {renderRows(open, false)}
          {open.length === 0 && (
            <tr>
              <td colSpan={4} className="py-6 text-center text-neutral-500">
                {t('empty')}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {recentlyResolved.length > 0 && (
        <>
          <h2 className="mb-2 mt-8 text-lg font-semibold text-neutral-700">
            {t('recentlyResolved')}
          </h2>
          <table className="w-full border-collapse text-sm">
            <tbody>{renderRows(recentlyResolved, true)}</tbody>
          </table>
        </>
      )}
    </div>
  );
}
