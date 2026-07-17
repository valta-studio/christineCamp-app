'use client';

import { useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { setLocale } from './actions';
import { LOCALE_NAMES, LOCALES } from './config';

export function LocaleSwitcher() {
  const t = useTranslations('common');
  const locale = useLocale();
  const [isPending, startTransition] = useTransition();

  return (
    <select
      aria-label={t('language')}
      className="rounded border border-neutral-300 bg-white px-2 py-1 text-sm text-neutral-600 hover:bg-neutral-100 disabled:opacity-50"
      value={locale}
      disabled={isPending}
      onChange={(event) => {
        const next = event.target.value;
        startTransition(() => setLocale(next));
      }}
    >
      {LOCALES.map((code) => (
        <option key={code} value={code}>
          {LOCALE_NAMES[code]}
        </option>
      ))}
    </select>
  );
}
