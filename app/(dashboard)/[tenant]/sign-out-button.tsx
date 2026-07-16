'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { authClient } from '@/lib/auth/auth-client';

export function SignOutButton() {
  const t = useTranslations('auth');
  const router = useRouter();
  return (
    <button
      type="button"
      className="rounded border border-neutral-300 px-2 py-1 hover:bg-neutral-100"
      onClick={async () => {
        await authClient.signOut();
        router.push('/login');
      }}
    >
      {t('signOut')}
    </button>
  );
}
