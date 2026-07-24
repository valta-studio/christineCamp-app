import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Field, FieldLabel } from '@/components/ui/field';
import { getTenantContext } from '@/lib/auth/context';

export default async function ExportPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('export');
  const hasIdub = Boolean(ctx.settings.idub?.trim());

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="page-title">{t('title')}</h1>

      <section className="surface-card p-5 md:p-6">
        <h2 className="section-title mb-1">{t('csv')}</h2>
        <p className="mb-3 text-sm text-neutral-600">{t('csvHint')}</p>
        <form
          method="get"
          action={`/${tenant}/export/csv`}
          className="flex flex-wrap items-end gap-3 text-sm"
        >
          <Field name="from">
            <FieldLabel>{t('from')}</FieldLabel>
            <DatePicker name="from" />
          </Field>
          <Field name="to">
            <FieldLabel>{t('to')}</FieldLabel>
            <DatePicker name="to" />
          </Field>
          <Button type="submit" data-testid="csv-download">
            {t('download')}
          </Button>
        </form>
      </section>

      {ctx.country === 'CZ' && (
        <section className="surface-card p-5 md:p-6">
          <h2 className="section-title mb-1">{t('unl')}</h2>
          <p data-testid="unl-message" className="mb-3 text-sm text-neutral-600">
            {hasIdub ? t('unlDisabledNoSpec') : t('unlDisabledNoIdub')}
          </p>
          <Button type="button" disabled data-testid="unl-download">
            {t('unl')}
          </Button>
        </section>
      )}
    </div>
  );
}
