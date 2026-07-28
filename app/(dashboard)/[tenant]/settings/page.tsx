import { desc } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { apiKeys } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { roleAtLeast } from '@/lib/auth/roles';
import { secretPresence } from '@/lib/secrets';
import { ApiKeysSection } from './api-keys-section';
import { NotificationForm } from './notification-form';
import { PasswordForm } from './password-form';
import { SettingsForm } from './settings-form';

export default async function SettingsPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  // every member may manage their own password; tenant sections stay manager+
  if (!ctx) notFound();
  const isManager = roleAtLeast(ctx.role, 'manager');

  const t = await getTranslations('settings');
  const secrets = secretPresence(ctx.country);
  // never select secretHash — only display fields cross into the client
  const keys = isManager
    ? await withTenant(ctx.tenantId, (tx) =>
        tx
          .select({
            id: apiKeys.id,
            name: apiKeys.name,
            keyPrefix: apiKeys.keyPrefix,
            createdAt: apiKeys.createdAt,
            lastUsedAt: apiKeys.lastUsedAt,
            revokedAt: apiKeys.revokedAt,
          })
          .from(apiKeys)
          .orderBy(desc(apiKeys.createdAt)),
      )
    : [];

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="page-title">{t('title')}</h1>

      <section className="surface-card p-5 md:p-6">
        <h2 className="section-title mb-1">{t('security')}</h2>
        <p className="mb-4 text-sm text-neutral-600">{t('securityHint')}</p>
        <PasswordForm />
      </section>

      {isManager && (
        <section className="surface-card p-5 md:p-6">
          <h2 className="section-title mb-4">{t('identity')}</h2>
          <SettingsForm tenantSlug={tenant} country={ctx.country} settings={ctx.settings} />
        </section>
      )}

      {isManager && (
        <section className="surface-card p-5 md:p-6">
          <h2 className="section-title mb-1">{t('notifications')}</h2>
          <p className="mb-4 text-sm text-neutral-600">{t('notificationsHint')}</p>
          <NotificationForm tenantSlug={tenant} country={ctx.country} settings={ctx.settings} />
        </section>
      )}

      {isManager && (
        <section className="surface-card p-5 md:p-6">
          <h2 className="section-title mb-1">{t('secrets')}</h2>
          <p className="mb-4 text-sm text-neutral-600">{t('secretsHint')}</p>
          <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-100 text-sm">
            {secrets.map((s) => (
              <li
                key={s.name}
                className="flex items-center justify-between gap-3 bg-neutral-50/60 px-4 py-3"
              >
                <code className="text-xs font-semibold text-neutral-700">{s.name}</code>
                <span
                  className={`status-pill ${s.present ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-600'}`}
                >
                  {s.present ? t('secretPresent') : t('secretMissing')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isManager && (
        <section className="surface-card p-5 md:p-6">
          <h2 className="section-title mb-1">{t('apiKeys')}</h2>
          <p className="mb-4 text-sm text-neutral-600">
            {t('apiKeysHint')}{' '}
            <a
              href="/api/v1/docs"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-camp-800 underline underline-offset-2 hover:text-camp-700"
            >
              {t('apiDocsLink')}
            </a>
          </p>
          <ApiKeysSection tenantSlug={tenant} keys={keys} />
        </section>
      )}
    </div>
  );
}
