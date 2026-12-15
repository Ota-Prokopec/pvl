import {
  PVL_OBJECT_PROPERTY_NAMES_ENUM,
  PVL_SCHEMA_METHOD_NAME_ENUM,
  PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES_ENUM,
  PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM,
  PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES_ENUM,
} from './enums.js';
import defaultMessages from './defaultMessages.json' with { type: 'json' };

/**
 * Every Default Message, keyed by Schema and then by the method that reports
 * the Issue (`type` for the Schema's own check), plus a `common` section for
 * `.refine()`'s default and the fallback for an empty custom message. The one
 * place a default is written: the Interpreted Schemas report these, and
 * `@pcvl/compiler` writes them into a Compiled Schema as literals.
 *
 * @internal
 */
// The build inlines the JSON, so neither bundle reads a file at runtime.
export const DEFAULT_MESSAGES = defaultMessages;

/**
 * The `vendor` string every schema in this library reports through its
 * Standard Schema properties. Compiled Schemas produced by
 * `@pcvl/compiler` report the same value, so a consumer cannot tell
 * the two apart by vendor.
 *
 * @example
 * ```ts
 * import { pvl, VENDOR } from '@pcvl/schema';
 *
 * const schema = pvl.string();
 * schema['~standard'].vendor === VENDOR; // true
 * ```
 */
export const VENDOR = '@pcvl/schema' as const;

/**
 * The key of the brand every `@pcvl/schema` Schema declares, which only this
 * library's own classes and a Compiled Schema carry.
 *
 * @internal
 */
// Type-only, so nothing is exported at runtime: import it with `import type`
// and use it only where TypeScript erases it, as the key of a `declare`d
// property. It keeps the `Schema` type nominal, so a Standard Schema
// from another library is never a field (ADR-0018, ADR-0029).
export declare const SCHEMA_BRAND: unique symbol;

/**
 * The key of the type-only marker `.standalone()` adds to a Schema's type,
 * which an object reads to keep a field in its `shape`.
 *
 * @internal
 */
// Type-only, like `SCHEMA_BRAND`: the marker exists at the type level alone,
// and the runtime reads the Schema's `_standalone` flag instead.
export declare const STANDALONE_BRAND: unique symbol;

/**
 * Every method of `pvl`, its factories and `compile`, as a name read from
 * source is checked against.
 *
 * @internal
 */
export const PVL_OBJECT_PROPERTY_NAMES: ReadonlySet<string> = new Set(
  Object.values(PVL_OBJECT_PROPERTY_NAMES_ENUM),
);

/**
 * Every method of a Schema some `pvl.*` factory builds, Modifiers,
 * `validate` and `standalone` included, as a name read from source is
 * checked against.
 *
 * @internal
 */
export const PVL_SCHEMA_METHOD_NAMES: ReadonlySet<string> = new Set(
  Object.values(PVL_SCHEMA_METHOD_NAME_ENUM),
);

/**
 * The methods added as pre-modifiers, which run before the type check.
 *
 * @internal
 */
// ADR-0010.
export const PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES: ReadonlySet<string> = new Set(
  Object.values(PVL_SCHEMA_PRE_MODIFIER_METHOD_NAMES_ENUM),
);

/**
 * The methods setting how an object treats the keys its shape doesn't
 * declare, the last of them chained winning.
 *
 * @internal
 */
// ADR-0007.
export const PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES: ReadonlySet<string> = new Set(
  Object.values(PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES_ENUM),
);

/**
 * The Shape Methods, which build a new object schema from a changed shape.
 *
 * @internal
 */
export const PVL_SCHEMA_SHAPE_METHOD_NAMES: ReadonlySet<string> = new Set(
  Object.values(PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM),
);
