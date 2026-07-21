import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { PageSlice } from '@/lib/pagination';
import { cn } from './cn';

/**
 * Builds a URL for one page of the current table while preserving every other
 * query param (filters, the other table's page, …). Page 1 drops the param so
 * the canonical URL stays clean.
 */
function pageHref(
  basePath: string,
  params: Record<string, string | undefined>,
  pageParam: string,
  page: number,
): string {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === pageParam) continue;
    if (value) next.set(key, value);
  }
  if (page > 1) next.set(pageParam, String(page));
  const qs = next.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

function PageLink({
  href,
  label,
  children,
}: {
  href: string | null;
  label: string;
  children: React.ReactNode;
}) {
  const className = cn(
    'inline-flex h-9 w-9 items-center justify-center rounded-xl border shadow-sm transition',
    href
      ? 'border-neutral-200 bg-white text-neutral-700 hover:border-camp-200 hover:bg-camp-50 hover:text-camp-800'
      : 'cursor-default border-neutral-100 bg-neutral-50 text-neutral-300',
  );
  if (!href) {
    return (
      <span aria-disabled className={className}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} aria-label={label} title={label} className={className}>
      {children}
    </Link>
  );
}

/**
 * Prev/next pager rendered under a table. Server component: pages are plain
 * links driven by a `?page=` search param, so filters keep working via GET
 * forms and a reload lands on the same page. Hidden when everything fits on
 * one page.
 */
export async function TablePagination({
  basePath,
  params = {},
  pageParam = 'page',
  slice,
}: {
  basePath: string;
  /** Current query params to preserve in page links (the page param itself is ignored). */
  params?: Record<string, string | undefined>;
  /** Search param carrying the page number — override when two tables share a page. */
  pageParam?: string;
  slice: PageSlice;
}) {
  if (slice.pageCount <= 1) return null;
  const t = await getTranslations('common.pagination');

  return (
    <nav aria-label={t('label')} className="flex items-center justify-between gap-3 text-sm">
      <PageLink
        href={slice.page > 1 ? pageHref(basePath, params, pageParam, slice.page - 1) : null}
        label={t('previous')}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </PageLink>
      <span className="text-neutral-600">
        {t('pageOf', { page: slice.page, pages: slice.pageCount })}
      </span>
      <PageLink
        href={
          slice.page < slice.pageCount
            ? pageHref(basePath, params, pageParam, slice.page + 1)
            : null
        }
        label={t('next')}
      >
        <ChevronRight className="h-4 w-4" aria-hidden />
      </PageLink>
    </nav>
  );
}
