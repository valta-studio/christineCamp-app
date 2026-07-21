'use client';

import { Form } from '@base-ui/react/form';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { authClient } from '@/lib/auth/auth-client';
import { registerTenant } from './actions';

/** Mirrors TenantSlugSchema normalization so the preview matches the server. */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function SignupForm({ hasSession }: { hasSession: boolean }) {
  const t = useTranslations('signup');
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [country, setCountry] = useState<string | null>(null);

  async function onFormSubmit(values: Record<string, unknown>) {
    setPending(true);
    setError(null);

    if (!hasSession) {
      const { error: signUpError } = await authClient.signUp.email({
        name: String(values.accountName),
        email: String(values.email),
        password: String(values.password),
      });
      if (signUpError) {
        setError(
          signUpError.status === 422 ? t('emailTaken') : (signUpError.message ?? t('signUpFailed')),
        );
        setPending(false);
        return;
      }
    }

    const result = await registerTenant({
      name: String(values.campName),
      slug,
      country,
    });
    if (!result.ok) {
      setError(result.error.code === 'slug-taken' ? t('slugTaken') : result.error.message);
      setPending(false);
      return;
    }
    router.push(`/${result.value.slug}/register`);
    router.refresh();
  }

  return (
    <Form onFormSubmit={onFormSubmit} className="flex flex-col gap-4">
      {!hasSession && (
        <>
          <Field name="accountName">
            <FieldLabel>{t('yourName')}</FieldLabel>
            <Input required autoComplete="name" />
          </Field>
          <Field name="email">
            <FieldLabel>{t('email')}</FieldLabel>
            <Input type="email" required autoComplete="email" />
          </Field>
          <Field name="password">
            <FieldLabel>{t('password')}</FieldLabel>
            <Input type="password" required minLength={8} autoComplete="new-password" />
          </Field>
          <hr className="border-neutral-100" />
        </>
      )}
      <Field name="campName">
        <FieldLabel>{t('campName')}</FieldLabel>
        <Input
          required
          maxLength={120}
          onChange={(e) => {
            if (!slugTouched) setSlug(slugify(e.target.value));
          }}
        />
      </Field>
      <Field name="slug">
        <FieldLabel>{t('slug')}</FieldLabel>
        <Input
          required
          value={slug}
          minLength={3}
          maxLength={48}
          pattern="[a-z0-9][a-z0-9-]*[a-z0-9]"
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
        />
        <p className="text-xs text-neutral-500">{t('slugHint', { slug: slug || 'my-campsite' })}</p>
      </Field>
      <Field name="country">
        <FieldLabel>{t('country')}</FieldLabel>
        <Select
          required
          items={[
            { value: 'AT', label: t('countryAT') },
            { value: 'CZ', label: t('countryCZ') },
          ]}
          value={country}
          onValueChange={setCountry}
          placeholder={t('countryPlaceholder')}
        />
        <p className="text-xs text-neutral-500">{t('countryHint')}</p>
      </Field>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending || !country}>
        {t('submit')}
      </Button>
    </Form>
  );
}
