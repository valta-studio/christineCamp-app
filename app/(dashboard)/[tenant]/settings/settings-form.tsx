'use client';

import { Form } from '@base-ui/react/form';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { TenantSettings } from '@/db/schema';
import { updateTenantSettings } from './actions';

const FIELDS: Record<'AT' | 'CZ', Array<'gemeinde' | 'meldebehoerde' | 'idub' | 'zkratka' | 'okres'>> = {
  AT: ['gemeinde', 'meldebehoerde'],
  CZ: ['idub', 'zkratka', 'okres'],
};

// Translated suggestions shown when the tenant never configured a list
// (undefined); a deliberately emptied list ([]) stays empty.
const SUGGESTION_KEYS = ['tent', 'caravan', 'van', 'cottage', 'car'] as const;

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
  const [types, setTypes] = useState<string[]>(
    () =>
      settings.accommodationTypes ?? SUGGESTION_KEYS.map((key) => t(`accommodationSuggestions.${key}`)),
  );
  const [draft, setDraft] = useState('');

  function addType() {
    const value = draft.trim();
    setDraft('');
    if (!value || types.includes(value)) return;
    setTypes([...types, value]);
  }

  async function onFormSubmit(values: Record<string, unknown>) {
    setPending(true);
    setSaved(false);
    setError(null);
    const input = {
      ...Object.fromEntries(FIELDS[country].map((f) => [f, String(values[f] ?? '')])),
      accommodationTypes: types,
    };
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

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-neutral-800">{t('accommodationTypes')}</span>
        <p className="text-xs text-neutral-500">{t('accommodationTypesHint')}</p>
        {types.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {types.map((type) => (
              <span
                key={type}
                data-testid="accommodation-type-chip"
                className="inline-flex items-center gap-1.5 rounded-full bg-camp-50 px-3 py-1.5 text-xs font-medium text-camp-900"
              >
                {type}
                <button
                  type="button"
                  aria-label={t('accommodationTypeRemove', { type })}
                  onClick={() => setTypes(types.filter((v) => v !== type))}
                  className="rounded-full text-camp-700 transition hover:text-camp-950"
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          {/* deliberately outside a <Field> and unnamed so Base UI form values skip it */}
          <Input
            value={draft}
            placeholder={t('accommodationTypePlaceholder')}
            data-testid="accommodation-type-input"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addType();
              }
            }}
            className="max-w-64"
          />
          <Button
            type="button"
            variant="outline"
            data-testid="accommodation-type-add"
            onClick={addType}
          >
            {t('accommodationTypeAdd')}
          </Button>
        </div>
      </div>
      {saved && (
        <p
          data-testid="settings-saved"
          className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          {t('saved')}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {tc('error')}: {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="self-start">
        {t('save')}
      </Button>
    </Form>
  );
}
