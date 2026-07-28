'use client';

import { Form } from '@base-ui/react/form';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/auth-client';

export function LoginForm() {
  const t = useTranslations('auth');
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onFormSubmit(values: Record<string, unknown>) {
    setPending(true);
    setError(null);
    const { error: signInError } = await authClient.signIn.email({
      email: String(values.email),
      password: String(values.password),
    });
    if (signInError) {
      setError(t('invalidCredentials'));
      setPending(false);
      return;
    }
    router.push('/');
    router.refresh();
  }

  return (
    <Form onFormSubmit={onFormSubmit} className="flex flex-col gap-4">
      <Field name="email">
        <FieldLabel>{t('email')}</FieldLabel>
        <Input type="email" required autoComplete="email" />
      </Field>
      <Field name="password">
        <FieldLabel>{t('password')}</FieldLabel>
        <Input type="password" required autoComplete="current-password" />
      </Field>
      <div className="-mt-2 flex justify-end">
        <Link href="/forgot-password" className="text-sm font-medium text-camp-700 hover:underline">
          {t('forgotPassword')}
        </Link>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {t('signIn')}
      </Button>
    </Form>
  );
}
