'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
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

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setSaved(false);
    setError(null);
    const form = new FormData(event.currentTarget);
    const input = Object.fromEntries(FIELDS[country].map((f) => [f, String(form.get(f) ?? '')]));
    const result = await updateTenantSettings(tenantSlug, input);
    setPending(false);
    if (result.ok) setSaved(true);
    else setError(result.error.message);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      {FIELDS[country].map((field) => (
        <label key={field} className="flex flex-col gap-1 text-sm">
          {t(field)}
          <input
            name={field}
            defaultValue={settings[field] ?? ''}
            className="rounded border border-neutral-300 px-2 py-1.5"
          />
        </label>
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
      <button
        type="submit"
        disabled={pending}
        className="self-start rounded bg-neutral-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {t('save')}
      </button>
    </form>
  );
}
