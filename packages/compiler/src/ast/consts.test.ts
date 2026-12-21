import { describe, expect, it } from 'vitest';
import { COMPILE_MARKER_ALLOWED_PROPERTY_NAMES } from './consts.js';

describe('COMPILE_MARKER_ALLOWED_PROPERTY_NAMES', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because it is a constant Set of strings, read by `has` with a property name.

  it('holds exactly the members a Compiled Schema keeps', () => {
    expect(COMPILE_MARKER_ALLOWED_PROPERTY_NAMES).toStrictEqual(
      new Set(['validate', 'standalone', 'shape', 'element', 'key', 'value']),
    );
  });

  it.each(['optional', 'min', 'compile', '', '__proto__', 'constructor', '0', 'Validate'])(
    'leaves out %j',
    (name) => {
      expect(COMPILE_MARKER_ALLOWED_PROPERTY_NAMES.has(name as never)).toBe(false);
    },
  );
});
