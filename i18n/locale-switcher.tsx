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
      className="px-2 py-1 text-sm text-neutral-600 hover:bg-neutral-100"
      items={ITEMS}
      value={locale}
      disabled={isPending}
      onValueChange={(next) => {
        if (next && next !== locale) startTransition(() => setLocale(next));
      }}
    />
  );
}
