import { describe, expect, it } from 'vitest';
import { emitLiteral, spellLiteralType } from './literal.js';

const LONG_STRING = 'a'.repeat(10_000);

describe('emitLiteral', () => {
  // N/A: wrong types, `undefined` and `null`, because a literal's value is typed `PossibleLiteralValue` and read statically from the AST, which reads nothing else as one.
  // N/A: collections, special keys and objects, because a literal value is a primitive.

  it('writes a string as a double-quoted JavaScript string', () => {
    expect(emitLiteral('a')).toBe('"a"');
  });

  it('escapes quotes, backslashes and line breaks in a string', () => {
    expect(emitLiteral('say "hi"\\\n')).toBe(String.raw`"say \"hi\"\\\n"`);
  });

  it('writes the empty string as two quotes', () => {
    expect(emitLiteral('')).toBe('""');
  });

  it('keeps non-ASCII characters as they are', () => {
    expect(emitLiteral('é😀עברית')).toBe('"é😀עברית"');
  });

  it('escapes a lone surrogate, which no source file can hold raw', () => {
    expect(emitLiteral('\uD800')).toBe(String.raw`"\ud800"`);
  });

  it('writes the strings naming special keys as strings', () => {
    expect(emitLiteral('__proto__')).toBe('"__proto__"');
    expect(emitLiteral('constructor')).toBe('"constructor"');
    expect(emitLiteral('0')).toBe('"0"');
  });

  it('writes a very long string whole', () => {
    expect(emitLiteral(LONG_STRING)).toBe(`"${LONG_STRING}"`);
  });

  it('writes a number as its String() form', () => {
    expect(emitLiteral(3)).toBe('3');
    expect(emitLiteral(-1.5)).toBe('-1.5');
    expect(emitLiteral(1e21)).toBe('1e+21');
  });

  it('writes -0 as -0, which String() would turn into 0', () => {
    expect(emitLiteral(-0)).toBe('-0');
    expect(emitLiteral(0)).toBe('0');
  });

  it('writes NaN and the infinities by their global names', () => {
    expect(emitLiteral(Number.NaN)).toBe('NaN');
    expect(emitLiteral(Number.POSITIVE_INFINITY)).toBe('Infinity');
    expect(emitLiteral(Number.NEGATIVE_INFINITY)).toBe('-Infinity');
  });

  it('writes a bigint with its n suffix', () => {
    expect(emitLiteral(10n)).toBe('10n');
    expect(emitLiteral(-10n)).toBe('-10n');
    expect(emitLiteral(0n)).toBe('0n');
  });

  it('writes a boolean as true or false', () => {
    expect(emitLiteral(true)).toBe('true');
    expect(emitLiteral(false)).toBe('false');
  });
});

describe('spellLiteralType', () => {
  // N/A: wrong types, `undefined` and `null`, because a literal's value is typed `PossibleLiteralValue` and read statically from the AST, which reads nothing else as one.
  // N/A: collections, special keys and objects, because a literal value is a primitive.

  it('spells a string as its string literal type', () => {
    expect(spellLiteralType('a')).toBe('"a"');
    expect(spellLiteralType('')).toBe('""');
    expect(spellLiteralType('é😀')).toBe('"é😀"');
    expect(spellLiteralType('__proto__')).toBe('"__proto__"');
    expect(spellLiteralType(LONG_STRING)).toBe(`"${LONG_STRING}"`);
  });

  it('spells -0 as 0, as TypeScript infers it', () => {
    expect(spellLiteralType(-0)).toBe('0');
  });

  it('spells a number as its String() form', () => {
    expect(spellLiteralType(3)).toBe('3');
    expect(spellLiteralType(-1.5)).toBe('-1.5');
  });

  it('spells NaN and the infinities by their String() form', () => {
    expect(spellLiteralType(Number.NaN)).toBe('NaN');
    expect(spellLiteralType(Number.POSITIVE_INFINITY)).toBe('Infinity');
    expect(spellLiteralType(Number.NEGATIVE_INFINITY)).toBe('-Infinity');
  });

  it('spells a bigint with its n suffix', () => {
    expect(spellLiteralType(10n)).toBe('10n');
    expect(spellLiteralType(-10n)).toBe('-10n');
  });

  it('spells a boolean as true or false', () => {
    expect(spellLiteralType(true)).toBe('true');
    expect(spellLiteralType(false)).toBe('false');
  });
});
