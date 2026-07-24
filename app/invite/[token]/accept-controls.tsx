'use client';

import { Form } from '@base-ui/react/form';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/auth-client';
import type { AcceptedInvitation } from './actions';
import { acceptInvitation } from './actions';

function landingPath({ tenantSlug, role }: AcceptedInvitation): string {
  return role === 'reception' ? `/${tenantSlug}/checkin` : `/${tenantSlug}/register`;
}

/** Logged-in user whose email matches the invitation: one-click accept. */
export function AcceptButton({ token }: { token: string }) {
  const t = useTranslations('invite');
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onAccept() {
    setPending(true);
    setError(null);
    const result = await acceptInvitation(token);
    if (!result.ok) {
      setError(result.error.message);
      setPending(false);
      return;
    }
    router.push(landingPath(result.value));
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      <Button onClick={onAccept} disabled={pending}>
        {t('accept')}
      </Button>
    </div>
  );
}

/**
 * Anonymous visitor: create an account for the invited email (or sign in to an
 * existing one), then accept in the same submit.
 */
export function InviteAuthForm({ token, email }: { token: string; email: string }) {
  const t = useTranslations('invite');
  const router = useRouter();
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onFormSubmit(values: Record<string, unknown>) {
    setPending(true);
    setError(null);

    const password = String(values.password);
    const authResult =
      mode === 'signup'
        ? await authClient.signUp.email({ name: String(values.name), email, password })
        : await authClient.signIn.email({ email, password });
    if (authResult.error) {
      setError(mode === 'signup' ? t('signUpFailed') : t('invalidCredentials'));
      setPending(false);
      return;
    }

    const result = await acceptInvitation(token);
    if (!result.ok) {
      setError(result.error.message);
      setPending(false);
      return;
    }
    router.push(landingPath(result.value));
    router.refresh();
  }

  return (
    <Form onFormSubmit={onFormSubmit} className="flex flex-col gap-4">
      <Field name="email">
        <FieldLabel>{t('email')}</FieldLabel>
        <Input type="email" value={email} disabled readOnly />
      </Field>
      {mode === 'signup' && (
        <Field name="name">
          <FieldLabel>{t('yourName')}</FieldLabel>
          <Input required autoComplete="name" />
        </Field>
      )}
      <Field name="password">
        <FieldLabel>{t('password')}</FieldLabel>
        <Input
          type="password"
          required
          minLength={mode === 'signup' ? 8 : undefined}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
        />
      </Field>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {mode === 'signup' ? t('createAndAccept') : t('signInAndAccept')}
      </Button>
      <button
        type="button"
        className="text-sm text-camp-700 hover:underline"
        onClick={() => {
          setMode(mode === 'signup' ? 'login' : 'signup');
          setError(null);
        }}
      >
        {mode === 'signup' ? t('switchToLogin') : t('switchToSignup')}
      </button>
    </Form>
  );
}
