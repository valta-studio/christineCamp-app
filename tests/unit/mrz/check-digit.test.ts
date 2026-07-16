import { describe, expect, it } from 'vitest';
import { allChecksPass, checkDigit, checkStatus, verifyCheckDigit } from '@/lib/mrz/check-digit';

describe('checkDigit', () => {
  it('computes the ICAO 9303 specimen field digits', () => {
    expect(checkDigit('L898902C3')).toBe('6');
    expect(checkDigit('740812')).toBe('2');
    expect(checkDigit('120415')).toBe('9');
    expect(checkDigit('ZE184226B<<<<<')).toBe('1');
  });

  it('treats fillers as zero', () => {
    expect(checkDigit('<<<<<<')).toBe('0');
  });

  it('treats out-of-charset characters as zero (parseMrz rejects them upfront)', () => {
    expect(checkDigit('!!!')).toBe('0');
  });
});

describe('verifyCheckDigit', () => {
  it('verifies matching digits and rejects mismatches', () => {
    expect(verifyCheckDigit('740812', '2')).toBe(true);
    expect(verifyCheckDigit('740812', '3')).toBe(false);
  });

  it("accepts '<' or '0' as check digit for an all-filler field, '<' only when empty", () => {
    expect(verifyCheckDigit('<<<<<<', '<')).toBe(true);
    expect(verifyCheckDigit('<<<<<<', '0')).toBe(true);
    expect(verifyCheckDigit('AB<<<<', '<')).toBe(false);
  });
});

describe('checkStatus / allChecksPass', () => {
  it('maps booleans to statuses', () => {
    expect(checkStatus(true)).toBe('pass');
    expect(checkStatus(false)).toBe('fail');
  });

  it("tolerates 'not-applicable' but rejects 'fail'", () => {
    expect(allChecksPass(['pass', 'not-applicable'])).toBe(true);
    expect(allChecksPass(['pass', 'fail'])).toBe(false);
  });
});
