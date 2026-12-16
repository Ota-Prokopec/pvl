import { describe, expect, it } from 'vitest';
import {
  PVL_FACTORY_NAMES_ENUM,
  PVL_SCHEMA_METHOD_NAME_ENUM,
  PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM,
  PVL_SCHEMA_POST_MODIFIER_METHOD_NAMES_ENUM,
  PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES_ENUM,
  PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM,
  PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES_ENUM,
} from './enums.js';

// Only the enums built by `omit`/`pick` or a spread are tested: the two
// written as literals are plain constants.

describe('PVL_FACTORY_NAMES_ENUM', () => {
  it('holds every pvl factory, and not compile', () => {
    expect(PVL_FACTORY_NAMES_ENUM).toEqual({
      STRING: 'string',
      NUMBER: 'number',
      BOOLEAN: 'boolean',
      BIGINT: 'bigint',
      SYMBOL: 'symbol',
      ANY: 'any',
      DATE: 'date',
      FUNCTION: 'function',
      REGEXP: 'regexp',
      NEVER: 'never',
      INSTANCE: 'instance',
      LITERAL: 'literal',
      ENUM: 'enum',
      OBJECT: 'object',
      ARRAY: 'array',
      SET: 'set',
      MAP: 'map',
      UNION: 'union',
    });
  });

  // N/A: the wrong-values checklist, because it is a constant computed once from literals and takes no input.
});

describe('PVL_SCHEMA_METHOD_NAME_ENUM', () => {
  it('holds every Schema property but the structure ones', () => {
    expect(PVL_SCHEMA_METHOD_NAME_ENUM).toEqual({
      VALIDATE: 'validate',
      STANDALONE: 'standalone',
      OPTIONAL: 'optional',
      NULLABLE: 'nullable',
      DEFAULT: 'default',
      COERCE: 'coerce',
      MIN: 'min',
      MAX: 'max',
      LENGTH: 'length',
      INT: 'int',
      EXACT: 'exact',
      STRICT: 'strict',
      PASSTHROUGH: 'passthrough',
      REFINE: 'refine',
      TRANSFORM: 'transform',
      EXTEND: 'extend',
      OMIT: 'omit',
      PICK: 'pick',
    });
  });

  // N/A: the wrong-values checklist, because it is a constant computed once from literals and takes no input.
});

describe('PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM', () => {
  it('holds extend, omit and pick', () => {
    expect(PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM).toEqual({
      EXTEND: 'extend',
      OMIT: 'omit',
      PICK: 'pick',
    });
  });

  // N/A: the wrong-values checklist, because it is a constant computed once from literals and takes no input.
});

describe('PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES_ENUM', () => {
  it('holds the Modifiers that run before the type check', () => {
    expect(PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES_ENUM).toEqual({
      OPTIONAL: 'optional',
      NULLABLE: 'nullable',
      DEFAULT: 'default',
      COERCE: 'coerce',
    });
  });

  // N/A: the wrong-values checklist, because it is a constant computed once from literals and takes no input.
});

describe('PVL_SCHEMA_POST_MODIFIER_METHOD_NAMES_ENUM', () => {
  it('holds the Modifiers that run once the type check has passed', () => {
    expect(PVL_SCHEMA_POST_MODIFIER_METHOD_NAMES_ENUM).toEqual({
      MIN: 'min',
      MAX: 'max',
      LENGTH: 'length',
      INT: 'int',
      EXACT: 'exact',
      STRICT: 'strict',
      PASSTHROUGH: 'passthrough',
      REFINE: 'refine',
      TRANSFORM: 'transform',
    });
  });

  // N/A: the wrong-values checklist, because it is a constant computed once from literals and takes no input.
});

describe('PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM', () => {
  it('holds every pre- and post-modifier', () => {
    expect(PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM).toEqual({
      OPTIONAL: 'optional',
      NULLABLE: 'nullable',
      DEFAULT: 'default',
      COERCE: 'coerce',
      MIN: 'min',
      MAX: 'max',
      LENGTH: 'length',
      INT: 'int',
      EXACT: 'exact',
      STRICT: 'strict',
      PASSTHROUGH: 'passthrough',
      REFINE: 'refine',
      TRANSFORM: 'transform',
    });
  });

  // N/A: the wrong-values checklist, because it is a constant computed once from literals and takes no input.
});

describe('PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES_ENUM', () => {
  it('holds strict and passthrough', () => {
    expect(PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES_ENUM).toEqual({
      STRICT: 'strict',
      PASSTHROUGH: 'passthrough',
    });
  });

  // N/A: the wrong-values checklist, because it is a constant computed once from literals and takes no input.
});
