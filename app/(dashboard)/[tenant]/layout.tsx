import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { CampMark } from '@/components/ui/camp-mark';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { getTenantContext } from '@/lib/auth/context';
import { roleAtLeast } from '@/lib/auth/roles';
import { DashboardNav, type DashboardNavItem } from './dashboard-nav';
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
  const navItems: DashboardNavItem[] = [
    { href: `/${tenant}/register`, label: t('register'), icon: 'register' },
    { href: `/${tenant}/checkin`, label: t('checkin'), icon: 'checkin' },
    { href: `/${tenant}/bookings`, label: t('bookings'), icon: 'bookings' },
    { href: `/${tenant}/calendar`, label: t('calendar'), icon: 'calendar' },
    { href: `/${tenant}/arrivals`, label: t('arrivals'), icon: 'arrivals' },
    { href: `/${tenant}/tasks`, label: t('tasks'), icon: 'tasks' },
    { href: `/${tenant}/tax`, label: t('tax'), icon: 'tax' },
    { href: `/${tenant}/statistics`, label: t('statistics'), icon: 'statistics' },
    { href: `/${tenant}/export`, label: t('export'), icon: 'export' },
    ...(roleAtLeast(ctx.role, 'manager')
      ? [{ href: `/${tenant}/team`, label: t('team'), icon: 'team' as const }]
      : []),
    // settings holds the per-user password change, so every member gets the link
    { href: `/${tenant}/settings`, label: t('settings'), icon: 'settings' },
  ];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-black/[0.07] bg-white/90 shadow-sm shadow-camp-950/[0.03] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <CampMark />
            <div className="min-w-0">
              <span className="block truncate font-display text-lg font-semibold leading-tight text-camp-950">
                {ctx.tenantName}
              </span>
              <span className="block text-[0.65rem] font-bold uppercase tracking-[0.16em] text-neutral-400">
                CampReg
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-sm text-neutral-600">
            <span className="hidden max-w-48 truncate lg:block">{ctx.userEmail}</span>
            <LocaleSwitcher />
            <SignOutButton />
          </div>
        </div>
        <div className="mx-auto max-w-7xl overflow-x-auto px-3 md:px-6">
          <DashboardNav items={navItems} />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-7 md:px-6 md:py-10">{children}</main>
    </div>
  );
}
