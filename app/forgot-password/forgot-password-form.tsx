'use client';

import { Form } from '@base-ui/react/form';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/auth-client';

export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function onFormSubmit(values: Record<string, unknown>) {
    setPending(true);
    setError(null);
    const { error: resetError } = await authClient.requestPasswordReset({
      email: String(values.email),
      redirectTo: '/reset-password',
    });
    if (resetError) {
      setError(tc('error'));
      setPending(false);
      return;
    }
    setSent(true);
  }

  // The server answers identically for unknown emails, so this is all we can say.
  if (sent) {
    return (
      <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        {t('resetLinkSent')}
      </p>
    );
  }

  return (
    <Form onFormSubmit={onFormSubmit} className="flex flex-col gap-4">
      <Field name="email">
        <FieldLabel>{t('email')}</FieldLabel>
        <Input type="email" required autoComplete="email" />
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
        {t('sendResetLink')}
      </Button>
    </Form>
  );
}
