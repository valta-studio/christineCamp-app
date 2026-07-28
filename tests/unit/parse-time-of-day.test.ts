import { describe, expect, it } from 'vitest';
import { parseTimeOfDay } from '@/lib/time';

describe('parseTimeOfDay', () => {
  it('parses canonical 24h times', () => {
    expect(parseTimeOfDay('14:30')).toBe('14:30');
    expect(parseTimeOfDay('00:00')).toBe('00:00');
    expect(parseTimeOfDay('23:59')).toBe('23:59');
  });

  it('parses bare hours', () => {
    expect(parseTimeOfDay('9')).toBe('09:00');
    expect(parseTimeOfDay('09')).toBe('09:00');
    expect(parseTimeOfDay('23')).toBe('23:00');
  });

  it('parses digit blocks without a separator', () => {
    expect(parseTimeOfDay('930')).toBe('09:30');
    expect(parseTimeOfDay('0930')).toBe('09:30');
    expect(parseTimeOfDay('2130')).toBe('21:30');
  });

  it('accepts common separators', () => {
    expect(parseTimeOfDay('9.30')).toBe('09:30');
    expect(parseTimeOfDay('9h30')).toBe('09:30');
    expect(parseTimeOfDay('9 30')).toBe('09:30');
    expect(parseTimeOfDay('9:5')).toBe('09:05');
  });

  it('handles am/pm suffixes', () => {
    expect(parseTimeOfDay('9:30pm')).toBe('21:30');
    expect(parseTimeOfDay('9:30 PM')).toBe('21:30');
    expect(parseTimeOfDay('9:30 a.m.')).toBe('09:30');
    expect(parseTimeOfDay('12am')).toBe('00:00');
    expect(parseTimeOfDay('12pm')).toBe('12:00');
    expect(parseTimeOfDay('12:15 p')).toBe('12:15');
  });

  it('rejects impossible times and junk', () => {
    expect(parseTimeOfDay('')).toBeNull();
    expect(parseTimeOfDay('24:00')).toBeNull();
    expect(parseTimeOfDay('12:60')).toBeNull();
    expect(parseTimeOfDay('25')).toBeNull();
    expect(parseTimeOfDay('13pm')).toBeNull();
    expect(parseTimeOfDay('0pm')).toBeNull();
    expect(parseTimeOfDay('abc')).toBeNull();
    expect(parseTimeOfDay('9:30:15')).toBeNull();
  });
});
