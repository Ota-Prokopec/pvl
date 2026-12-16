import { describe, expect, it } from 'vitest';
import {
  PVL_OBJECT_PROPERTY_NAMES,
  PVL_SCHEMA_METHOD_NAMES,
  PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES,
  PVL_SCHEMA_SHAPE_METHOD_NAMES,
  PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES,
} from './consts.js';

// Names a set of method names must never hold: an empty, a cased, an
// inherited, a numeric-string, a non-ASCII and a very long one.
const FOREIGN_NAMES = [
  '',
  'String',
  'OPTIONAL',
  '__proto__',
  'constructor',
  'toString',
  '0',
  'strıng',
  'string '.repeat(1000),
];

describe('PVL_OBJECT_PROPERTY_NAMES', () => {
  it('holds every factory of pvl and compile', () => {
    expect(PVL_OBJECT_PROPERTY_NAMES).toEqual(
      new Set([
        'string',
        'number',
        'boolean',
        'bigint',
        'symbol',
        'any',
        'date',
        'function',
        'regexp',
        'never',
        'instance',
        'literal',
        'enum',
        'object',
        'array',
        'set',
        'map',
        'union',
        'compile',
      ]),
    );
  });

  it('holds no foreign name', () => {
    for (const name of FOREIGN_NAMES) {
      expect(PVL_OBJECT_PROPERTY_NAMES.has(name)).toBe(false);
    }
  });

  // N/A: wrong types, `undefined`, `null` and numbers, because it is a typed `ReadonlySet<string>` read with names from source.
  // N/A: cyclic, frozen and class-instance objects, because it holds only strings.
});

describe('PVL_SCHEMA_METHOD_NAMES', () => {
  it('holds every Schema method, Modifiers, Shape Methods, validate and standalone included', () => {
    expect(PVL_SCHEMA_METHOD_NAMES).toEqual(
      new Set([
        'validate',
        'standalone',
        'optional',
        'nullable',
        'default',
        'coerce',
        'min',
        'max',
        'length',
        'int',
        'exact',
        'strict',
        'passthrough',
        'refine',
        'transform',
        'extend',
        'omit',
        'pick',
      ]),
    );
  });

  it('holds none of the structure properties, which are no methods', () => {
    for (const name of ['element', 'shape', 'key', 'value']) {
      expect(PVL_SCHEMA_METHOD_NAMES.has(name)).toBe(false);
    }
  });

  it('holds no foreign name', () => {
    for (const name of FOREIGN_NAMES) {
      expect(PVL_SCHEMA_METHOD_NAMES.has(name)).toBe(false);
    }
  });

  // N/A: wrong types, `undefined`, `null` and numbers, because it is a typed `ReadonlySet<string>` read with names from source.
  // N/A: cyclic, frozen and class-instance objects, because it holds only strings.
});

describe('PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES', () => {
  it('holds the four Modifiers that run before the type check', () => {
    expect(PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES).toEqual(
      new Set(['optional', 'nullable', 'default', 'coerce']),
    );
  });

  it('holds no post-modifier and no foreign name', () => {
    for (const name of ['min', 'refine', 'transform', 'strict', ...FOREIGN_NAMES]) {
      expect(PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES.has(name)).toBe(false);
    }
  });

  // N/A: wrong types, `undefined`, `null` and numbers, because it is a typed `ReadonlySet<string>` read with names from source.
  // N/A: cyclic, frozen and class-instance objects, because it holds only strings.
});

describe('PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES', () => {
  it('holds strict and passthrough', () => {
    expect(PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES).toEqual(new Set(['strict', 'passthrough']));
  });

  it('holds no other method and no foreign name', () => {
    for (const name of ['strip', 'refine', ...FOREIGN_NAMES]) {
      expect(PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES.has(name)).toBe(false);
    }
  });

  // N/A: wrong types, `undefined`, `null` and numbers, because it is a typed `ReadonlySet<string>` read with names from source.
  // N/A: cyclic, frozen and class-instance objects, because it holds only strings.
});

describe('PVL_SCHEMA_SHAPE_METHOD_NAMES', () => {
  it('holds extend, omit and pick', () => {
    expect(PVL_SCHEMA_SHAPE_METHOD_NAMES).toEqual(new Set(['extend', 'omit', 'pick']));
  });

  it('holds no Modifier and no foreign name', () => {
    for (const name of ['strict', 'optional', 'shape', ...FOREIGN_NAMES]) {
      expect(PVL_SCHEMA_SHAPE_METHOD_NAMES.has(name)).toBe(false);
    }
  });

  // N/A: wrong types, `undefined`, `null` and numbers, because it is a typed `ReadonlySet<string>` read with names from source.
  // N/A: cyclic, frozen and class-instance objects, because it holds only strings.
});
