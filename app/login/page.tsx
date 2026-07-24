import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { CampMark } from '@/components/ui/camp-mark';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { LoginForm } from './login-form';

export default async function LoginPage() {
  const t = await getTranslations('auth');
  const home = await getTranslations('home');
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-[1.75rem] border border-black/[0.07] bg-white shadow-2xl shadow-camp-950/10 md:grid-cols-[1.05fr_1fr]">
        <div className="relative hidden min-h-[34rem] overflow-hidden bg-camp-900 p-9 text-white md:flex md:flex-col md:justify-between">
          <div className="absolute -right-16 -top-16 size-64 rounded-full border border-white/10" />
          <div className="absolute -right-6 -top-6 size-36 rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <CampMark className="bg-white/10 ring-1 ring-white/15" />
            <span className="font-display text-xl font-semibold">CampReg</span>
          </div>
          <div className="relative">
            <svg
              viewBox="0 0 320 130"
              fill="none"
              aria-hidden
              className="mb-8 w-full text-white/80"
            >
              <circle cx="254" cy="26" r="15" fill="#F5D98D" />
              <path
                d="M0 110 76 34l40 43 38-51 66 84H0Z"
                fill="currentColor"
                fillOpacity=".08"
                stroke="currentColor"
                strokeOpacity=".22"
              />
              <path
                d="M104 111 151 52l47 59h-94Z"
                fill="currentColor"
                fillOpacity=".1"
                stroke="currentColor"
                strokeOpacity=".35"
              />
              <path d="m128 111 23-31 23 31" stroke="currentColor" strokeWidth="2" />
              <path d="M0 111h320" stroke="currentColor" strokeOpacity=".3" />
            </svg>
            <p className="max-w-sm font-display text-3xl font-semibold leading-tight">
              {home('tagline')}
            </p>
          </div>
        </div>
        <div className="flex flex-col justify-center p-7 sm:p-10 md:p-12">
          <div className="mb-8 flex items-center gap-3 md:hidden">
            <CampMark />
            <span className="font-display text-xl font-semibold text-camp-950">CampReg</span>
          </div>
          <h1 className="page-title mb-7">{t('title')}</h1>
          <LoginForm />
          <p className="mt-5 text-center text-sm text-neutral-600">
            {t('noAccount')}{' '}
            <Link href="/signup" className="font-medium text-camp-700 hover:underline">
              {t('createAccount')}
            </Link>
          </p>
          <div className="mt-7 flex justify-center border-t border-neutral-100 pt-6">
            <LocaleSwitcher />
          </div>
        </div>
      </div>
    </main>
  );
}
