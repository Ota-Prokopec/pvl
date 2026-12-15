import type {
  PvlObjectPropertyName,
  PvlSchemaMethodName,
  PvlSchemaShapeMethodName,
} from '@pcvl/schema';
import type { FollowedConsts, PropertyAccessCall } from './genericAst.js';

/** A call chain's factory call, `pvl.string()` or `pvl.compile(…)`, named as `@pcvl/schema` names `pvl`'s methods, with the `const`s followed to reach it, which reading the factory's arguments carries on. */
export type PvlFactoryCall = Omit<PropertyAccessCall, 'receiver' | 'methodName'> & {
  methodName: PvlObjectPropertyName;
  followed: FollowedConsts;
};

/** A method chained in a call chain, `.min(3)` or `.validate(input)`, named as `@pcvl/schema` names a Schema's methods, with the `const`s followed to reach it. A Modifier's arguments never follow a `const` (ADR-0030); a Shape Method's argument does, as a factory's does, carrying them on (ADR-0057). */
export type SchemaCall = Omit<PropertyAccessCall, 'receiver' | 'methodName'> & {
  methodName: PvlSchemaMethodName;
  followed: FollowedConsts;
};

/** A Shape Method chained onto `pvl.object()`: `.extend(extra)`, `.omit(mask)` or `.pick(mask)` (ADR-0057). */
export type ShapeMethodCall = SchemaCall & {
  methodName: PvlSchemaShapeMethodName;
};

/** A property read off a namespace import: `schemas.user`, with `import * as schemas from './schemas.js'`. */
export type NamespaceImportRead = {
  /** The namespace import's Module Specifier: `'./schemas.js'`. */
  moduleSpecifierAsString: string;
  /** The property read: `'user'`. */
  propertyName: string;
};

/** The first error TypeScript's parser reports in a file: its message, flattened to one line, and the line it is on. */
export type ParseError = {
  message: string;
  line: number;
};

/**
 * A `pvl.<factory>(…)` call and the methods chained onto it.
 *
 * ```ts
 * pvl.string().min(3).max(5)
 * // { factory: <pvl.string()>, methods: [<….min(3)>, <….max(5)>] }
 * ```
 */
export type CallChain = {
  /** The call of `pvl` itself: `pvl.string()`, or `pvl.compile(…)`. */
  factory: PvlFactoryCall;
  /** The methods chained onto it, in chain order. */
  methods: ReadonlyArray<SchemaCall>;
};
