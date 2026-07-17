import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { LoginForm } from './login-form';

export default async function LoginPage() {
  const t = await getTranslations('auth');
  return (
    <main className="flex min-h-screen items-center justify-center">
      <div className="w-full max-w-sm">
        <div className="rounded-lg border border-neutral-200 bg-white p-8 shadow-sm">
          <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
          <LoginForm />
        </div>
        <div className="mt-4 flex justify-center">
          <LocaleSwitcher />
        </div>
      </div>
    </main>
  );
}
