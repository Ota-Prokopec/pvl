import { describe, expect, it } from 'vitest';
import { findLineIndentation } from './utils.js';

describe('findLineIndentation', () => {
  it('reads the spaces the line holding the position starts with', () => {
    const text = 'if (x) {\n    return pvl.compile(a);\n}';
    expect(findLineIndentation(text, text.indexOf('pvl'))).toBe('    ');
  });

  it('reads no indentation on an unindented line', () => {
    expect(findLineIndentation('export const u = pvl.compile(a);', 17)).toBe('');
  });

  it('reads tabs and mixed whitespace as written', () => {
    const text = 'a\n\t  \tb';
    expect(findLineIndentation(text, text.indexOf('b'))).toBe('\t  \t');
  });

  it('stops at the position, so text after it never counts', () => {
    const text = 'a\n    bc';
    expect(findLineIndentation(text, text.indexOf('b'))).toBe('    ');
  });

  it('reads only up to the first non-blank character before the position', () => {
    const text = '  x  y';
    expect(findLineIndentation(text, text.indexOf('y'))).toBe('  ');
  });

  it('reads the start of the text as a line start (position 0)', () => {
    expect(findLineIndentation('  a', 0)).toBe('');
  });

  it('reads the whole whitespace run when the position is at the end of the text', () => {
    expect(findLineIndentation('a\n   ', 5)).toBe('   ');
  });

  it('reads the line right after a newline the position sits on', () => {
    expect(findLineIndentation('  a\nb', 4)).toBe('');
  });

  it('reads an empty text as unindented', () => {
    expect(findLineIndentation('', 0)).toBe('');
  });

  it('keeps a non-breaking space, which `trimStart` reads as whitespace', () => {
    const text = '  x';
    expect(findLineIndentation(text, 2)).toBe('  ');
  });

  it('reads non-ASCII text and a very long indentation', () => {
    const indentation = ' '.repeat(10_000);
    const text = `שלום 📁\n${indentation}složka`;
    expect(findLineIndentation(text, text.indexOf('složka'))).toBe(indentation);
  });

  it('reads a CRLF line by its `\\n`, so the `\\r` ends the previous line', () => {
    const text = 'a\r\n  b';
    expect(findLineIndentation(text, text.indexOf('b'))).toBe('  ');
  });

  // N/A: wrong types, `undefined` and `null`, because both parameters are typed and come from a parsed module.
  // N/A: NaN, ±Infinity and -0 as `position`, because it is always a node's start inside `moduleText`.
  // N/A: object keys, collections, cyclic, frozen and class-instance values, because it takes a string and a number.
});
