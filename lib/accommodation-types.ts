/**
 * Accommodation types are free text per tenant (settings.accommodationTypes)
 * and are copied verbatim onto bookings, so historic labels survive renames.
 * The five built-in ones ship as translated suggestions, which means a tenant
 * seeded/configured in one language kept showing e.g. "Zelt" to an English or
 * Czech user. These pure helpers map a stored label back to its built-in key
 * so the UI can render it in the reader's language.
 *
 * Only labels the app itself has ever produced are listed — the de/cs/en
 * values of `settings.accommodationSuggestions` (asserted by the unit test).
 * Anything a tenant typed themselves resolves to null and renders unchanged;
 * we never rewrite a label we did not author.
 */

export const BUILT_IN_ACCOMMODATION_TYPES = ['tent', 'caravan', 'van', 'cottage', 'car'] as const;

export type BuiltInAccommodationType = (typeof BUILT_IN_ACCOMMODATION_TYPES)[number];

const ALIASES: Record<BuiltInAccommodationType, string[]> = {
  tent: ['Tent', 'Zelt', 'Stan'],
  caravan: ['Caravan', 'Wohnwagen', 'Karavan'],
  van: ['Camper van', 'Kastenwagen', 'Obytná dodávka'],
  cottage: ['Cottage', 'Hütte', 'Chatka'],
  car: ['Car', 'Auto'],
};

/** Case-, accent- and whitespace-insensitive so "hutte" still matches "Hütte". */
function normalize(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ');
}

const BY_ALIAS = new Map<string, BuiltInAccommodationType>(
  Object.entries(ALIASES).flatMap(([key, labels]) =>
    labels.map((label) => [normalize(label), key as BuiltInAccommodationType] as const),
  ),
);

/** The built-in key a stored label came from, or null for tenant-authored text. */
export function accommodationTypeKey(label: string): BuiltInAccommodationType | null {
  return BY_ALIAS.get(normalize(label)) ?? null;
}

/**
 * Display label for a stored accommodation type.
 * `t` is a translator scoped to `settings.accommodationSuggestions`
 * (`useTranslations` in client components, `getTranslations` in RSC).
 */
export function accommodationTypeLabel(label: string, t: (key: string) => string): string {
  const key = accommodationTypeKey(label);
  return key ? t(key) : label;
}

/**
 * Checkbox options for editing a booking: the tenant's configured list plus any
 * type the booking still carries (e.g. one since removed from settings). When
 * both spell the same built-in type in different languages — settings say
 * "Zelt", the booking stored "Stan" — they would render as one duplicated
 * label, so the booking's own value wins and stays checked.
 */
export function mergeAccommodationOptions(configured: string[], selected: string[]): string[] {
  const selectedByKey = new Map(
    selected.flatMap((value) => {
      const key = accommodationTypeKey(value);
      return key ? [[key, value] as const] : [];
    }),
  );
  const merged = configured.map((value) => {
    const key = accommodationTypeKey(value);
    return (key && selectedByKey.get(key)) || value;
  });
  return [...new Set([...merged, ...selected])];
}
