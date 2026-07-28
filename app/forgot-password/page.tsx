import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { CampMark } from '@/components/ui/camp-mark';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { ForgotPasswordForm } from './forgot-password-form';

export default async function ForgotPasswordPage() {
  const t = await getTranslations('auth');
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="rounded-[1.75rem] border border-black/[0.07] bg-white p-7 shadow-2xl shadow-camp-950/10 sm:p-10">
          <div className="mb-6 flex items-center gap-3">
            <CampMark />
            <span className="font-display text-xl font-semibold text-camp-950">CampReg</span>
          </div>
          <h1 className="page-title mb-2">{t('forgotTitle')}</h1>
          <p className="mb-6 text-sm text-neutral-600">{t('forgotHint')}</p>
          <ForgotPasswordForm />
          <p className="mt-5 text-center text-sm text-neutral-600">
            <Link href="/login" className="font-medium text-camp-700 hover:underline">
              {t('backToLogin')}
            </Link>
          </p>
        </div>
        <div className="mt-4 flex justify-center">
          <LocaleSwitcher />
        </div>
      </div>
    </main>
  );
}
