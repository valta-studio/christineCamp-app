import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getTenantContext } from '@/lib/auth/context';

export default async function ExportPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('export');
  const hasIdub = Boolean(ctx.settings.idub?.trim());

  return (
    <div className="max-w-xl">
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>

      <section className="mb-8">
        <h2 className="mb-1 text-lg font-semibold">{t('csv')}</h2>
        <p className="mb-3 text-sm text-neutral-600">{t('csvHint')}</p>
        <form method="get" action={`/${tenant}/export/csv`} className="flex items-end gap-2 text-sm">
          <label className="flex flex-col gap-1">
            {t('from')}
            <input name="from" type="date" className="rounded border border-neutral-300 px-2 py-1.5" />
          </label>
          <label className="flex flex-col gap-1">
            {t('to')}
            <input name="to" type="date" className="rounded border border-neutral-300 px-2 py-1.5" />
          </label>
          <button
            type="submit"
            data-testid="csv-download"
            className="rounded bg-neutral-900 px-3 py-1.5 font-medium text-white"
          >
            {t('download')}
          </button>
        </form>
      </section>

      {ctx.country === 'CZ' && (
        <section>
          <h2 className="mb-1 text-lg font-semibold">{t('unl')}</h2>
          <p data-testid="unl-message" className="mb-3 text-sm text-neutral-600">
            {hasIdub ? t('unlDisabledNoSpec') : t('unlDisabledNoIdub')}
          </p>
          <button
            type="button"
            disabled
            data-testid="unl-download"
            className="rounded bg-neutral-300 px-3 py-1.5 font-medium text-neutral-500"
          >
            {t('unl')}
          </button>
        </section>
      )}
    </div>
  );
}
