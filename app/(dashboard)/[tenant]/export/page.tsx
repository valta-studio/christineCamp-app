import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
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
          <Field name="from">
            <FieldLabel>{t('from')}</FieldLabel>
            <Input type="date" />
          </Field>
          <Field name="to">
            <FieldLabel>{t('to')}</FieldLabel>
            <Input type="date" />
          </Field>
          <Button type="submit" data-testid="csv-download" className="py-1.5">
            {t('download')}
          </Button>
        </form>
      </section>

      {ctx.country === 'CZ' && (
        <section>
          <h2 className="mb-1 text-lg font-semibold">{t('unl')}</h2>
          <p data-testid="unl-message" className="mb-3 text-sm text-neutral-600">
            {hasIdub ? t('unlDisabledNoSpec') : t('unlDisabledNoIdub')}
          </p>
          <Button
            type="button"
            disabled
            data-testid="unl-download"
            className="py-1.5"
          >
            {t('unl')}
          </Button>
        </section>
      )}
    </div>
  );
}
