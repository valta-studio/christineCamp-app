import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { getSession } from '@/lib/auth/context';
import { SignupForm } from './signup-form';

export default async function SignupPage() {
  const session = await getSession();
  const t = await getTranslations('signup');

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <div className="rounded-lg border border-neutral-200 bg-white p-8 shadow-sm">
          <h1 className="mb-1 text-2xl font-bold">{t('title')}</h1>
          <p className="mb-6 text-sm text-neutral-600">{t('subtitle')}</p>
          <SignupForm hasSession={session !== null} />
          {!session && (
            <p className="mt-6 text-center text-sm text-neutral-600">
              {t('haveAccount')}{' '}
              <Link href="/login" className="font-medium text-camp-700 hover:underline">
                {t('signInInstead')}
              </Link>
            </p>
          )}
        </div>
        <div className="mt-4 flex justify-center">
          <LocaleSwitcher />
        </div>
      </div>
    </main>
  );
}
