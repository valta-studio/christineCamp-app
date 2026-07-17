import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { getTenantContext } from '@/lib/auth/context';
import { roleAtLeast } from '@/lib/auth/roles';
import { SignOutButton } from './sign-out-button';

export default async function DashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ tenant: string }>;
}) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  // 404 (not 403) so tenant existence never leaks to non-members
  if (!ctx) notFound();

  const t = await getTranslations('nav');

  return (
    <div className="min-h-screen">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <span className="font-bold">{ctx.tenantName}</span>
            <nav className="flex gap-4 text-sm">
              <Link href={`/${tenant}/register`} className="hover:underline">
                {t('register')}
              </Link>
              <Link href={`/${tenant}/checkin`} className="hover:underline">
                {t('checkin')}
              </Link>
              <Link href={`/${tenant}/bookings`} className="hover:underline">
                {t('bookings')}
              </Link>
              <Link href={`/${tenant}/export`} className="hover:underline">
                {t('export')}
              </Link>
              <Link href={`/${tenant}/tasks`} className="hover:underline">
                {t('tasks')}
              </Link>
              <Link href={`/${tenant}/tax`} className="hover:underline">
                {t('tax')}
              </Link>
              {roleAtLeast(ctx.role, 'manager') && (
                <Link href={`/${tenant}/settings`} className="hover:underline">
                  {t('settings')}
                </Link>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm text-neutral-600">
            <span>{ctx.userEmail}</span>
            <LocaleSwitcher />
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
