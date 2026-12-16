import type { ValueOfEnum } from './typeUtils.js';
import { omit, pick } from 'lodash-es';
import type {
  PvlObjectPropertyName,
  PvlFactoryName,
  PvlSchemaMethodName,
  PvlSchemaModifierMethodName,
  PvlSchemaPropertyName,
  PvlSchemaShapeMethodName,
} from './types.js';

/**
 * Every {@link PvlObjectPropertyName}, valued by its name on `pvl`.
 *
 * @internal
 */
export const PVL_OBJECT_PROPERTY_NAMES_ENUM = {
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
  COMPILE: 'compile',
} as const satisfies {
  readonly [Factory in PvlObjectPropertyName as Uppercase<Factory>]: Factory;
};

/**
 * Every `pvl.*` factory a Schema is built from, valued by its name on `pvl`.
 *
 * @example
 * ```ts
 * import { pvl, PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
 *
 * pvl[PVL_FACTORY_NAMES_ENUM.STRING]().validate('hi'); // { value: 'hi' }
 * ```
 */
export const PVL_FACTORY_NAMES_ENUM = omit(PVL_OBJECT_PROPERTY_NAMES_ENUM, 'COMPILE') satisfies {
  // `compile` marks an existing Schema rather than building one.
  readonly [Factory in PvlFactoryName as Uppercase<Factory>]: Factory;
};

/**
 * Every {@link PvlSchemaPropertyName}, valued by its name on the Schema.
 *
 * @internal
 */
export const PVL_SCHEMA_PROPERTY_NAMES_ENUM = {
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
  ELEMENT: 'element',
  SHAPE: 'shape',
  KEY: 'key',
  VALUE: 'value',
} as const satisfies {
  readonly [Name in PvlSchemaPropertyName as Uppercase<Name>]: Name;
};

/**
 * Every {@link PvlSchemaMethodName}, valued by its name on the Schema.
 *
 * @internal
 */
export const PVL_SCHEMA_METHOD_NAME_ENUM = omit(
  PVL_SCHEMA_PROPERTY_NAMES_ENUM,
  'ELEMENT',
  'SHAPE',
  'KEY',
  'VALUE',
) satisfies {
  readonly [Name in PvlSchemaMethodName as Uppercase<Name>]: Name;
};

/**
 * Every Shape Method, which builds a new object schema from a changed shape
 * and is no Modifier, valued by its name on the Schema.
 *
 * @internal
 */
export const PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM = pick(
  PVL_SCHEMA_METHOD_NAME_ENUM,
  'EXTEND',
  'OMIT',
  'PICK',
) satisfies {
  readonly [Name in PvlSchemaShapeMethodName as Uppercase<Name>]: Name;
};

// A method whose body calls `_withPreModifier` goes in the pre-modifiers'
// enum, every other Modifier in the post-modifiers' one (ADR-0010).

/**
 * Every pre-modifier, which runs before the type check, valued by its name
 * on the Schema.
 *
 * @internal
 */
export const PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES_ENUM = pick(
  PVL_SCHEMA_METHOD_NAME_ENUM,
  'OPTIONAL',
  'NULLABLE',
  'DEFAULT',
  'COERCE',
);

/** @internal */
export type PvlSchemaPreModifierMethodName = ValueOfEnum<
  typeof PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES_ENUM
>;

/**
 * Every post-modifier, which runs once the type check has passed, valued by
 * its name on the Schema. No name is in both enums.
 *
 * @internal
 */
export const PVL_SCHEMA_POST_MODIFIER_METHOD_NAMES_ENUM = pick(
  PVL_SCHEMA_METHOD_NAME_ENUM,
  'MIN',
  'MAX',
  'LENGTH',
  'INT',
  'EXACT',
  'STRICT',
  'PASSTHROUGH',
  'REFINE',
  'TRANSFORM',
) satisfies Readonly<Record<string, PvlSchemaModifierMethodName>> & {
  readonly [Key in keyof typeof PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES_ENUM]?: never;
};

/** @internal */
export type PvlSchemaPostModifierMethodName = ValueOfEnum<
  typeof PVL_SCHEMA_POST_MODIFIER_METHOD_NAMES_ENUM
>;

/**
 * Every {@link PvlSchemaModifierMethodName}, valued by its name on the
 * Schema: the pre- and the post-modifiers, which the `satisfies` proves
 * cover every Modifier.
 *
 * @internal
 */
export const PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM = {
  ...PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES_ENUM,
  ...PVL_SCHEMA_POST_MODIFIER_METHOD_NAMES_ENUM,
} satisfies {
  readonly [Name in PvlSchemaModifierMethodName as Uppercase<Name>]: Name;
};

/**
 * The post-modifiers setting how an object treats the keys its shape
 * doesn't declare, valued by their name on the Schema.
 *
 * @internal
 */
export const PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES_ENUM = pick(
  PVL_SCHEMA_POST_MODIFIER_METHOD_NAMES_ENUM,
  'STRICT',
  'PASSTHROUGH',
);
