// Calendar helpers added for the tourist-tax engine (task 2.6).
import { describe, expect, it } from 'vitest';
import { ageOnDate, eachDateISO } from '@/lib/time';

describe('eachDateISO', () => {
  it('yields start-inclusive, end-exclusive dates (the nights of a stay)', () => {
    expect(eachDateISO('2026-07-10', '2026-07-13')).toEqual([
      '2026-07-10',
      '2026-07-11',
      '2026-07-12',
    ]);
  });

  it('crosses month and year boundaries', () => {
    expect(eachDateISO('2025-12-31', '2026-01-02')).toEqual(['2025-12-31', '2026-01-01']);
  });

  it('is empty for zero-length or inverted ranges', () => {
    expect(eachDateISO('2026-07-10', '2026-07-10')).toEqual([]);
    expect(eachDateISO('2026-07-10', '2026-07-09')).toEqual([]);
  });

  it('rejects malformed dates', () => {
    expect(() => eachDateISO('2026-7-1', '2026-07-10')).toThrow();
    expect(() => eachDateISO('2026-07-01', '2026-02-30')).toThrow();
  });
});

describe('ageOnDate', () => {
  it('counts completed years', () => {
    expect(ageOnDate('1990-05-05', '2026-05-04')).toBe(35);
    expect(ageOnDate('1990-05-05', '2026-05-05')).toBe(36);
  });

  it('Feb-29 birthday counts on Feb 28 in non-leap years (clamping)', () => {
    expect(ageOnDate('2012-02-29', '2026-02-27')).toBe(13);
    expect(ageOnDate('2012-02-29', '2026-02-28')).toBe(14);
  });
});
