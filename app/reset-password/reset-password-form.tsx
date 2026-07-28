'use client';

import { Form } from '@base-ui/react/form';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/auth-client';

export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function onFormSubmit(values: Record<string, unknown>) {
    const newPassword = String(values.newPassword);
    if (newPassword !== String(values.confirmPassword)) {
      setError(t('passwordMismatch'));
      return;
    }
    setPending(true);
    setError(null);
    const { error: resetError } = await authClient.resetPassword({ newPassword, token });
    if (resetError) {
      setError(resetError.code === 'INVALID_TOKEN' ? t('resetInvalid') : tc('error'));
      setPending(false);
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <>
        <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {t('resetSuccess')}
        </p>
        <p className="mt-5 text-center text-sm text-neutral-600">
          <Link href="/login" className="font-medium text-camp-700 hover:underline">
            {t('signIn')}
          </Link>
        </p>
      </>
    );
  }

  return (
    <Form onFormSubmit={onFormSubmit} className="flex flex-col gap-4">
      <Field name="newPassword">
        <FieldLabel>{t('newPassword')}</FieldLabel>
        <Input type="password" required minLength={8} autoComplete="new-password" />
      </Field>
      <Field name="confirmPassword">
        <FieldLabel>{t('confirmPassword')}</FieldLabel>
        <Input type="password" required minLength={8} autoComplete="new-password" />
      </Field>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {t('setNewPassword')}
      </Button>
    </Form>
  );
}
