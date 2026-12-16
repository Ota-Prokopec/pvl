import { describe, expect, it } from 'vitest';
import { errorMessage } from './errorMessage.js';

describe('errorMessage', () => {
  it("reads an Error's message", () => {
    expect(errorMessage(new Error('disk full'))).toBe('disk full');
  });

  it("reads an Error subclass's message", () => {
    expect(errorMessage(new TypeError('not a function'))).toBe('not a function');
  });

  it('reads an empty message as empty', () => {
    expect(errorMessage(new Error(''))).toBe('');
  });

  it('turns a thrown non-Error into its string', () => {
    expect(errorMessage('plain text')).toBe('plain text');
    expect(errorMessage(42)).toBe('42');
    expect(errorMessage(Symbol('cause'))).toBe('Symbol(cause)');
  });

  it('turns undefined and null into their names', () => {
    expect(errorMessage(undefined)).toBe('undefined');
    expect(errorMessage(null)).toBe('null');
  });

  it('prints NaN, the infinities and -0 as String does', () => {
    expect(errorMessage(Number.NaN)).toBe('NaN');
    expect(errorMessage(Number.POSITIVE_INFINITY)).toBe('Infinity');
    expect(errorMessage(Number.NEGATIVE_INFINITY)).toBe('-Infinity');
    expect(errorMessage(-0)).toBe('0');
  });

  it('prints an empty string, array and object as String does', () => {
    expect(errorMessage('')).toBe('');
    expect(errorMessage([])).toBe('');
    expect(errorMessage({})).toBe('[object Object]');
  });

  it("reads an error-like object's message only through String, as it isn't an Error", () => {
    expect(errorMessage({ message: 'looks like an error' })).toBe('[object Object]');
  });

  it('reads a frozen Error and a Map as they are', () => {
    expect(errorMessage(Object.freeze(new Error('frozen')))).toBe('frozen');
    expect(errorMessage(new Map())).toBe('[object Map]');
  });

  it('keeps a non-ASCII and a very long message whole', () => {
    const long = 'é'.repeat(10_000);
    expect(errorMessage(new Error('Soubor 📁 nelze číst – אין גישה'))).toBe(
      'Soubor 📁 nelze číst – אין גישה',
    );
    expect(errorMessage(new Error(long))).toBe(long);
  });

  // N/A: `__proto__`, `constructor` and numeric-string keys, and cyclic objects, because a non-Error is only passed to String, which reads no key but `toString`.
});
