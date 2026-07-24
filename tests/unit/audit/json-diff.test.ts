import { describe, expect, it } from 'vitest';
import { jsonDiff } from '@/lib/audit';

describe('jsonDiff', () => {
  it('reports every key on create (no before)', () => {
    expect(jsonDiff(undefined, { a: 1, b: 'x' })).toEqual({
      a: { from: null, to: 1 },
      b: { from: null, to: 'x' },
    });
  });

  it('reports only changed keys on update', () => {
    expect(jsonDiff({ a: 1, b: 'x', c: true }, { a: 2, b: 'x', c: true })).toEqual({
      a: { from: 1, to: 2 },
    });
  });

  it('reports removed keys', () => {
    expect(jsonDiff({ a: 1 }, {})).toEqual({ a: { from: 1, to: null } });
  });

  it('compares nested values structurally', () => {
    expect(jsonDiff({ a: { x: 1 } }, { a: { x: 1 } })).toEqual({});
    expect(jsonDiff({ a: { x: 1 } }, { a: { x: 2 } })).toEqual({
      a: { from: { x: 1 }, to: { x: 2 } },
    });
  });

  it('never includes raw MRZ', () => {
    expect(jsonDiff(undefined, { mrzRaw: 'P<UTO...', name: 'A' })).toEqual({
      name: { from: null, to: 'A' },
    });
  });
});
