import { describe, expect, it } from 'vitest';
import { COMPILE_MARKER_ALLOWED_PROPERTY_NAMES_ENUM } from './enums.js';

describe('COMPILE_MARKER_ALLOWED_PROPERTY_NAMES_ENUM', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, strings, collections and objects, because it is a constant read by key.

  it('picks the members a Compiled Schema keeps, each valued by its name on the Schema', () => {
    expect(COMPILE_MARKER_ALLOWED_PROPERTY_NAMES_ENUM).toStrictEqual({
      VALIDATE: 'validate',
      STANDALONE: 'standalone',
      SHAPE: 'shape',
      ELEMENT: 'element',
      KEY: 'key',
      VALUE: 'value',
    });
  });

  it('has no inherited key as its own', () => {
    expect(Object.hasOwn(COMPILE_MARKER_ALLOWED_PROPERTY_NAMES_ENUM, '__proto__')).toBe(false);
    expect(Object.hasOwn(COMPILE_MARKER_ALLOWED_PROPERTY_NAMES_ENUM, 'constructor')).toBe(false);
  });
});
