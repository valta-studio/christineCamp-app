import { X } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { FieldLabel } from './field';

/**
 * Builds a URL for the current page that drops one or more filter params while
 * preserving the rest, so a filter can be cleared without touching the others.
 */
function clearHref(
  basePath: string,
  params: Record<string, string | undefined>,
  remove: string[],
): string {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (remove.includes(key)) continue;
    if (value) next.set(key, value);
  }
  const qs = next.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/**
 * A cross button placed next to the "Filter" submit button that clears every
 * filter for the table at once. Renders only when at least one filter is active.
 */
export async function ClearAllFilters({
  basePath,
  active,
}: {
  basePath: string;
  /** Whether any filter currently holds a value. */
  active: boolean;
}) {
  if (!active) return null;
  const t = await getTranslations('common');

  return (
    <Link
      href={basePath}
      aria-label={t('clearFilters')}
      title={t('clearFilters')}
      className="inline-flex min-h-10 items-center justify-center rounded-xl border border-neutral-200 bg-white px-3 text-neutral-500 shadow-sm transition hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-800"
    >
      <X className="h-4 w-4" aria-hidden />
    </Link>
  );
}

/**
 * A field label that shows a small cross button when the filter is active.
 * Clicking the cross navigates to the same page with that filter removed.
 */
export async function FilterLabel({
  basePath,
  params,
  clear,
  active,
  children,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  /** Param name(s) removed when the cross is clicked. */
  clear: string | string[];
  /** Whether the filter currently holds a value. */
  active: boolean;
  children: React.ReactNode;
}) {
  const t = await getTranslations('common');
  const remove = Array.isArray(clear) ? clear : [clear];

  return (
    <div className="flex min-h-[1.125rem] items-center justify-between gap-2">
      <FieldLabel>{children}</FieldLabel>
      {active && (
        <Link
          href={clearHref(basePath, params, remove)}
          aria-label={t('clearFilter')}
          title={t('clearFilter')}
          className="inline-flex items-center gap-0.5 rounded-md px-1 text-[0.65rem] font-semibold uppercase tracking-wide text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
        >
          <X className="h-3 w-3" aria-hidden />
        </Link>
      )}
    </div>
  );
}
