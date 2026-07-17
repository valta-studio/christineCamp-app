import { describe, expect, it } from 'vitest';
import { checkBasicAuth } from '@/jobs/basic-auth';
import { isFinalAttempt } from '@/jobs/retry';

describe('isFinalAttempt', () => {
  it('is false while retries remain', () => {
    expect(isFinalAttempt({ attemptsMade: 1, opts: { attempts: 5 } })).toBe(false);
    expect(isFinalAttempt({ attemptsMade: 4, opts: { attempts: 5 } })).toBe(false);
  });

  it('is true on the last configured attempt', () => {
    expect(isFinalAttempt({ attemptsMade: 5, opts: { attempts: 5 } })).toBe(true);
  });

  it('treats missing attempts as a single attempt', () => {
    expect(isFinalAttempt({ attemptsMade: 1, opts: {} })).toBe(true);
  });
});

function basic(user: string, password: string): string {
  return `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
}

describe('checkBasicAuth', () => {
  it('accepts matching credentials', () => {
    expect(checkBasicAuth(basic('ops', 's3cret'), 'ops', 's3cret')).toBe(true);
  });

  it('accepts passwords containing colons', () => {
    expect(checkBasicAuth(basic('ops', 'a:b:c'), 'ops', 'a:b:c')).toBe(true);
  });

  it('rejects wrong user or password', () => {
    expect(checkBasicAuth(basic('ops', 'wrong'), 'ops', 's3cret')).toBe(false);
    expect(checkBasicAuth(basic('nope', 's3cret'), 'ops', 's3cret')).toBe(false);
  });

  it('rejects missing/malformed headers', () => {
    expect(checkBasicAuth(undefined, 'ops', 's3cret')).toBe(false);
    expect(checkBasicAuth('Bearer abc', 'ops', 's3cret')).toBe(false);
    expect(checkBasicAuth('Basic !!!', 'ops', 's3cret')).toBe(false);
    expect(checkBasicAuth(`Basic ${Buffer.from('nocolon').toString('base64')}`, 'ops', 's3cret')).toBe(false);
  });
});
