import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getTenantContext } from '@/lib/auth/context';
import { roleAtLeast } from '@/lib/auth/roles';
import { secretPresence } from '@/lib/secrets';
import { SettingsForm } from './settings-form';

export default async function SettingsPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx || !roleAtLeast(ctx.role, 'manager')) notFound();

  const t = await getTranslations('settings');
  const secrets = secretPresence(ctx.country);

  return (
    <div className="max-w-xl">
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>

      <h2 className="mb-2 text-lg font-semibold">{t('identity')}</h2>
      <SettingsForm tenantSlug={tenant} country={ctx.country} settings={ctx.settings} />

      <h2 className="mb-2 mt-8 text-lg font-semibold">{t('secrets')}</h2>
      <p className="mb-2 text-sm text-neutral-600">{t('secretsHint')}</p>
      <ul className="text-sm">
        {secrets.map((s) => (
          <li key={s.name} className="flex items-center gap-2 py-1">
            <code className="rounded bg-neutral-100 px-1">{s.name}</code>
            <span className={s.present ? 'text-green-700' : 'text-neutral-500'}>
              {s.present ? t('secretPresent') : t('secretMissing')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
