'use client';

import { useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Select } from '@/components/ui/select';
import { setLocale } from './actions';
import { LOCALE_NAMES, LOCALES } from './config';

const ITEMS = LOCALES.map((code) => ({ value: code, label: LOCALE_NAMES[code] }));

export function LocaleSwitcher() {
  const t = useTranslations('common');
  const locale = useLocale();
  const [isPending, startTransition] = useTransition();

  return (
    <Select
      aria-label={t('language')}
      className="min-h-8 rounded-lg px-2 py-1 text-xs font-semibold text-neutral-600 hover:bg-camp-50 hover:text-camp-800"
      items={ITEMS}
      value={locale}
      disabled={isPending}
      onValueChange={(next) => {
        if (next && next !== locale) startTransition(() => setLocale(next));
      }}
    />
  );
}
