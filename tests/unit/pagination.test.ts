import { describe, expect, it } from 'vitest';
import { paginate } from '@/lib/pagination';

describe('paginate', () => {
  it('defaults to page 1 when the param is missing', () => {
    expect(paginate(undefined, 120, 50)).toEqual({
      page: 1,
      pageCount: 3,
      pageSize: 50,
      offset: 0,
      total: 120,
    });
  });

  it('computes the offset for an inner page', () => {
    const slice = paginate('2', 120, 50);
    expect(slice.page).toBe(2);
    expect(slice.offset).toBe(50);
  });

  it('clamps a page beyond the last one', () => {
    const slice = paginate('99', 120, 50);
    expect(slice.page).toBe(3);
    expect(slice.offset).toBe(100);
  });

  it.each(['0', '-1', 'abc', '1.5', ''])('falls back to page 1 for %j', (raw) => {
    expect(paginate(raw, 120, 50).page).toBe(1);
  });

  it('reports one page for an empty result set', () => {
    expect(paginate('4', 0, 50)).toEqual({
      page: 1,
      pageCount: 1,
      pageSize: 50,
      offset: 0,
      total: 0,
    });
  });

  it('reports one page when everything fits', () => {
    expect(paginate(undefined, 50, 50).pageCount).toBe(1);
  });
});
