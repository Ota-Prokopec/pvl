import { describe, expect, it } from 'vitest';
import { isPvlObjectPropertyName, isPvlSchemaMethodName } from './utils.js';

describe('isPvlObjectPropertyName', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the name is a string read from the AST.

  it.each(['string', 'number', 'object', 'array', 'compile', 'instance'])(
    'is true for %j',
    (name) => {
      expect(isPvlObjectPropertyName(name)).toBe(true);
    },
  );

  it.each([
    'min',
    'validate',
    'toString',
    'hasOwnProperty',
    '__proto__',
    'constructor',
    '0',
    '',
    'String',
    'string ',
    'stríng',
    'a'.repeat(10_000),
  ])('is false for %j', (name) => {
    expect(isPvlObjectPropertyName(name)).toBe(false);
  });
});

describe('isPvlSchemaMethodName', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the name is a string read from the AST.

  it.each(['min', 'strict', 'validate', 'standalone', 'optional', 'transform', 'extend'])(
    'is true for %j',
    (name) => {
      expect(isPvlSchemaMethodName(name)).toBe(true);
    },
  );

  it.each([
    'compile',
    'string',
    'foo',
    'toString',
    '__proto__',
    'constructor',
    '0',
    '',
    'Min',
    'mín',
    'a'.repeat(10_000),
  ])('is false for %j', (name) => {
    expect(isPvlSchemaMethodName(name)).toBe(false);
  });
});
