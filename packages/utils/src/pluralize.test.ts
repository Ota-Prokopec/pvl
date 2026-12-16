import { describe, expect, it } from 'vitest';
import { pluralize } from './pluralize.js';

describe('pluralize', () => {
  it('keeps the noun singular for one', () => {
    expect(pluralize(1, 'file')).toBe('1 file');
  });

  it('makes the noun plural for zero', () => {
    expect(pluralize(0, 'error')).toBe('0 errors');
  });

  it('makes the noun plural for more than one', () => {
    expect(pluralize(2, 'warning')).toBe('2 warnings');
  });

  it('makes the noun plural for a negative count', () => {
    expect(pluralize(-1, 'file')).toBe('-1 files');
  });

  it('makes the noun plural for a fraction next to one', () => {
    expect(pluralize(0.5, 'file')).toBe('0.5 files');
    expect(pluralize(1.5, 'file')).toBe('1.5 files');
  });

  it('prints -0 as 0 and makes the noun plural', () => {
    expect(pluralize(-0, 'file')).toBe('0 files');
  });

  it('prints NaN and the infinities as JavaScript spells them, plural', () => {
    expect(pluralize(Number.NaN, 'file')).toBe('NaN files');
    expect(pluralize(Number.POSITIVE_INFINITY, 'file')).toBe('Infinity files');
    expect(pluralize(Number.NEGATIVE_INFINITY, 'file')).toBe('-Infinity files');
  });

  it('appends only the plural `s` to an empty noun', () => {
    expect(pluralize(1, '')).toBe('1 ');
    expect(pluralize(2, '')).toBe('2 s');
  });

  it('keeps a non-ASCII noun as written', () => {
    expect(pluralize(1, 'café')).toBe('1 café');
    expect(pluralize(3, 'café')).toBe('3 cafés');
  });

  it('keeps a very long noun whole', () => {
    const noun = 'a'.repeat(10_000);
    expect(pluralize(2, noun)).toBe(`2 ${noun}s`);
  });

  // N/A: wrong types, `undefined` and `null`, because both parameters are typed and no untyped boundary reaches them.
  // N/A: collections, special keys, cyclic, frozen and class-instance objects, because it takes no object.
});
