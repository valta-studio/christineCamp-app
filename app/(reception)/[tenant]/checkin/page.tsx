import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getPurposeCodes } from '@/db/reference';
import { getTenantContext } from '@/lib/auth/context';
import { CheckinForm } from './checkin-form';

export default async function CheckinPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('checkin');
  const purposeCodes = ctx.country === 'CZ' ? await getPurposeCodes() : [];

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>
      <CheckinForm
        tenantSlug={tenant}
        country={ctx.country}
        purposeCodes={purposeCodes.map((p) => ({ code: p.code, name: p.nameEn }))}
      />
    </div>
  );
}
