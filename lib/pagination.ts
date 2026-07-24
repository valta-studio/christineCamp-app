export const DEFAULT_PAGE_SIZE = 50;

export type PageSlice = {
  /** Current page, 1-based, clamped to the available range. */
  page: number;
  /** Total pages, at least 1 (an empty result set still has one page). */
  pageCount: number;
  pageSize: number;
  /** SQL/array offset of the first row on the current page. */
  offset: number;
  total: number;
};

/**
 * Parses a raw `?page=` search param and clamps it to the available range so
 * a stale or hand-edited URL never lands on an empty page.
 */
export function paginate(
  rawPage: string | undefined,
  total: number,
  pageSize: number = DEFAULT_PAGE_SIZE,
): PageSlice {
  const requested = rawPage && /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, requested), pageCount);
  return { page, pageCount, pageSize, offset: (page - 1) * pageSize, total };
}
