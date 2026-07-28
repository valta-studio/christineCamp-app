'use client';

import { Form } from '@base-ui/react/form';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/auth-client';

/**
 * Per-user password change — operates on the global identity tables via
 * Better Auth (/api/auth/change-password), not on tenant data, so no server
 * action / withTenant involved. Other sessions are revoked on success.
 */
export function PasswordForm() {
  const t = useTranslations('auth');
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function onFormSubmit(values: Record<string, unknown>) {
    const newPassword = String(values.newPassword);
    if (newPassword !== String(values.confirmPassword)) {
      setSaved(false);
      setError(t('passwordMismatch'));
      return;
    }
    setPending(true);
    setSaved(false);
    setError(null);
    const { error: changeError } = await authClient.changePassword({
      currentPassword: String(values.currentPassword),
      newPassword,
      revokeOtherSessions: true,
    });
    setPending(false);
    if (changeError) {
      setError(
        changeError.code === 'INVALID_PASSWORD' ? t('currentPasswordWrong') : t('passwordChangeFailed'),
      );
      return;
    }
    setSaved(true);
    formRef.current?.reset();
  }

  return (
    <Form ref={formRef} onFormSubmit={onFormSubmit} className="flex flex-col gap-3">
      <Field name="currentPassword">
        <FieldLabel>{t('currentPassword')}</FieldLabel>
        <Input type="password" required autoComplete="current-password" />
      </Field>
      <Field name="newPassword">
        <FieldLabel>{t('newPassword')}</FieldLabel>
        <Input type="password" required minLength={8} autoComplete="new-password" />
      </Field>
      <Field name="confirmPassword">
        <FieldLabel>{t('confirmPassword')}</FieldLabel>
        <Input type="password" required minLength={8} autoComplete="new-password" />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {saved && <p className="text-sm text-emerald-700">{t('passwordChanged')}</p>}
      <div className="mt-1">
        <Button type="submit" disabled={pending}>
          {t('changePassword')}
        </Button>
      </div>
    </Form>
  );
}
