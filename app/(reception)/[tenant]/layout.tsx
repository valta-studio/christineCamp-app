import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { getTenantContext } from '@/lib/auth/context';

// Reception surface: minimal chrome, keyboard-first. Same authoritative
// membership guard as the dashboard (404 for non-members).
export default async function ReceptionLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) notFound();

  const t = await getTranslations('nav');

  return (
    <div className="min-h-screen">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-2 text-sm">
          <span className="font-bold">{ctx.tenantName}</span>
          <div className="flex items-center gap-3">
            <Link href={`/${tenant}/arrivals`} className="text-neutral-600 hover:underline">
              {t('arrivals')}
            </Link>
            <Link href={`/${tenant}/register`} className="text-neutral-600 hover:underline">
              {t('register')}
            </Link>
            <LocaleSwitcher />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-4">{children}</main>
    </div>
  );
}
