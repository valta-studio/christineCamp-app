'use client';

import { Form } from '@base-ui/react/form';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { TenantSettings } from '@/db/schema';
import { updateTenantSettings } from './actions';

const FIELDS: Record<'AT' | 'CZ', Array<keyof TenantSettings>> = {
  AT: ['gemeinde', 'meldebehoerde'],
  CZ: ['idub', 'zkratka', 'okres'],
};

export function SettingsForm({
  tenantSlug,
  country,
  settings,
}: {
  tenantSlug: string;
  country: 'AT' | 'CZ';
  settings: TenantSettings;
}) {
  const t = useTranslations('settings');
  const tc = useTranslations('common');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onFormSubmit(values: Record<string, unknown>) {
    setPending(true);
    setSaved(false);
    setError(null);
    const input = Object.fromEntries(FIELDS[country].map((f) => [f, String(values[f] ?? '')]));
    const result = await updateTenantSettings(tenantSlug, input);
    setPending(false);
    if (result.ok) setSaved(true);
    else setError(result.error.message);
  }

  return (
    <Form onFormSubmit={onFormSubmit} className="flex flex-col gap-3">
      {FIELDS[country].map((field) => (
        <Field key={field} name={field}>
          <FieldLabel>{t(field)}</FieldLabel>
          <Input defaultValue={settings[field] ?? ''} />
        </Field>
      ))}
      {saved && (
        <p data-testid="settings-saved" className="rounded bg-green-50 px-3 py-2 text-sm text-green-800">
          {t('saved')}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {tc('error')}: {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="self-start">
        {t('save')}
      </Button>
    </Form>
  );
}
