import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { CampMark } from '@/components/ui/camp-mark';
import { LocaleSwitcher } from '@/i18n/locale-switcher';
import { ResetPasswordForm } from './reset-password-form';

/**
 * Landing page of the emailed reset link. Better Auth validates the token at
 * /api/auth/reset-password/:token and redirects here with ?token=… (valid) or
 * ?error=INVALID_TOKEN (expired/used) — the form itself re-checks on submit.
 */
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  const t = await getTranslations('auth');

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="rounded-[1.75rem] border border-black/[0.07] bg-white p-7 shadow-2xl shadow-camp-950/10 sm:p-10">
          <div className="mb-6 flex items-center gap-3">
            <CampMark />
            <span className="font-display text-xl font-semibold text-camp-950">CampReg</span>
          </div>
          <h1 className="page-title mb-6">{t('resetTitle')}</h1>
          {token && !error ? (
            <ResetPasswordForm token={token} />
          ) : (
            <>
              <p
                role="alert"
                className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {t('resetInvalid')}
              </p>
              <p className="mt-5 text-center text-sm text-neutral-600">
                <Link href="/forgot-password" className="font-medium text-camp-700 hover:underline">
                  {t('requestNewLink')}
                </Link>
              </p>
            </>
          )}
        </div>
        <div className="mt-4 flex justify-center">
          <LocaleSwitcher />
        </div>
      </div>
    </main>
  );
}
