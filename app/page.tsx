import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getUserMemberships } from '@/lib/auth/context';

export default async function HomePage() {
  const memberships = await getUserMemberships();
  if (memberships === null) redirect('/login');

  const first = memberships[0];
  if (first) {
    redirect(
      first.role === 'reception' ? `/${first.tenantSlug}/checkin` : `/${first.tenantSlug}/register`,
    );
  }

  const t = await getTranslations('auth');
  return (
    <main className="flex min-h-screen items-center justify-center">
      <p className="text-neutral-600">{t('noMemberships')}</p>
    </main>
  );
}
