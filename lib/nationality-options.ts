import type { SelectOption } from '@/components/ui/select';
import { getNationalities } from '@/db/reference';
import type { Locale } from '@/i18n/config';

/**
 * Nationality reference data as localized select options (`AUT — Austria`),
 * shared by every server page that renders a nationality picker.
 */
export async function nationalityOptions(locale: Locale | string): Promise<SelectOption[]> {
  return (await getNationalities()).map((n) => ({
    value: n.code,
    label: `${n.code} — ${locale === 'de' ? n.nameDe : locale === 'cs' ? n.nameCs : n.nameEn}`,
  }));
}
