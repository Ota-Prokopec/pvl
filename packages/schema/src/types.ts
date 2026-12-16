// The package's standalone types: the inference helpers and the type plumbing
// behind the Modifiers (`InterpretedSchemaKind`, `RetypedSchema`, `PreModifiersResult`).
// It is in the barrel, so that plumbing is tagged `@internal`.
import type { ValueOfEnum } from './typeUtils.js';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { Issue, IssueEditableProps } from './issue/issue.js';
import type { ChainableInterpretedSchema } from './schemas/chainableInterpretedSchema.js';
import type { InterpretedSchema } from './schemas/interpretedSchema.js';
import type { ObjectInterpretedSchema } from './schemas/objectInterpretedSchema.js';
import type { ShapeableInterpretedObjectSchema } from './schemas/shapeableInterpretedObjectSchema.js';
import type { Schema, StandaloneMarkerOf } from './schemas/schema.js';
import type { pvl } from './pvl.js';

/**
 * The type a schema accepts as input — what a value must look like going in.
 *
 * @example
 * ```ts
 * import { pvl, type InferInput } from '@pcvl/schema';
 *
 * const port = pvl.number().coerce();
 * type PortInput = InferInput<typeof port>; // unknown — `.coerce()` accepts anything
 * ```
 */
export type InferInput<TSchema extends StandardSchemaV1> = StandardSchemaV1.InferInput<TSchema>;

/**
 * The type a successful `.validate()` hands back.
 *
 * @example
 * ```ts
 * import { pvl, type InferOutput } from '@pcvl/schema';
 *
 * const user = pvl.object({ name: pvl.string(), nickname: pvl.string().optional() });
 * type User = InferOutput<typeof user>; // { name: string; nickname?: string | undefined }
 * ```
 */
export type InferOutput<TSchema extends StandardSchemaV1> = StandardSchemaV1.InferOutput<TSchema>;

/**
 * The options a check takes as its last argument, a factory's own check, a
 * Constraint, a Refinement or `object`'s `.strict()`: what of the Issue it
 * reports to edit, a custom `message` replacing the check's default.
 *
 * @example
 * ```ts
 * import { pvl, type CheckOptions } from '@pcvl/schema';
 *
 * const options: CheckOptions = { message: 'must be at least 3 characters' };
 * pvl.string().min(3, options);
 * ```
 */
export type CheckOptions = IssueEditableProps;

/**
 * Any function, its arguments and return value unknown: the Input and
 * Output of `pvl.function()`, which can be called but not trusted.
 *
 * @example
 * ```ts
 * import { pvl, type UnknownFunction } from '@pcvl/schema';
 *
 * const result = pvl.function().validate(() => 1);
 * const callback: UnknownFunction | undefined = result.value;
 * ```
 */
export type UnknownFunction = (...args: unknown[]) => unknown;

/**
 * Any class, abstract ones included: what `pvl.instance()` takes, whose
 * `InstanceType` is its Input and Output.
 *
 * @example
 * ```ts
 * import { pvl, type AbstractClass } from '@pcvl/schema';
 *
 * const instanceOf = (Class: AbstractClass) => pvl.instance(Class);
 * ```
 */
export type AbstractClass = abstract new (...args: never) => unknown;

/**
 * What the pre-modifiers hand on to `_checkType` and the post-modifiers: the
 * current value, every Issue collected so far, and whether a `SHORT_CIRCUIT`
 * step accepted the value.
 *
 * @internal
 */
export type PreModifiersResult = {
  readonly value: unknown;
  readonly issues: ReadonlyArray<Issue>;
  readonly shortCircuited: boolean;
};

/**
 * How a schema class is rebuilt with new `Input`/`Output` types. A subclass
 * declares a `'~kind'` extending `InterpretedSchemaKind<ItsOwnClass<…, unknown, unknown>>`
 * and overrides `type` with the subclass re-parameterized with
 * `this['Input']` and `this['Output']`, so a modifier that widens the types
 * still hands back that subclass. Type-only: nothing exists at runtime.
 *
 * @internal
 */
export type InterpretedSchemaKind<TSchema extends InterpretedSchema> = {
  readonly Input: unknown;
  readonly Output: unknown;
  readonly type: TSchema;
};

/**
 * `TSchema`'s own class re-typed with `Input` and `Output` through its
 * `'~kind'`, or the base `ChainableInterpretedSchema` for a class that declares none,
 * marked `.standalone()` when `TSchema` is.
 *
 * @internal
 */
// The class `'~kind'` rebuilds knows nothing of an intersection on `TSchema`,
// so the marker is carried over on its own (ADR-0036).
export type RetypedSchema<TSchema, Input, Output> = (TSchema extends {
  readonly '~kind': infer Kind extends { readonly type: unknown };
}
  ? (Kind & { readonly Input: Input; readonly Output: Output })['type']
  : ChainableInterpretedSchema<Input, Output>) &
  StandaloneMarkerOf<TSchema> &
  (unknown extends Output ? ShortCircuitMarkerOf<TSchema> : unknown);

/**
 * The type-only marker `.optional()` (`Value` `undefined`) and `.nullable()`
 * (`null`) add to a schema whose Output is `unknown`, which can't show the
 * value they short-circuit, so a narrowing `.refine()` keeps it (ADR-0056).
 * Both markers intersect into one holding both values.
 *
 * @internal
 */
export type ShortCircuitMarker<Value extends null | undefined> = {
  readonly '~shortCircuits': { readonly [Key in `${Value}`]: Value };
};

// What `TSchema` carries of the marker, which a retyped schema keeps while its Output stays `unknown`.
type ShortCircuitMarkerOf<TSchema> = TSchema extends {
  readonly '~shortCircuits': infer Values;
}
  ? { readonly '~shortCircuits': Values }
  : unknown;

/**
 * The Output a `.refine()` on `TSchema` narrows `Output` to: its type
 * predicate's `Refined`, plus every `null` and `undefined` in `Output`. That
 * covers the ones a short-circuit lets past the predicate, and keeps one the
 * predicate saw and rejected too, a wider type than the truth (ADR-0051). An
 * `unknown` Output can't show them, so the ones `TSchema`'s
 * {@link ShortCircuitMarker} names are kept then (ADR-0056).
 *
 * ```ts
 * RefinedOutput<StringInterpretedSchema, string | null, 'ahoj'> // 'ahoj' | null
 * RefinedOutput<StringInterpretedSchema, string, string>        // string
 * RefinedOutput<AnyInterpretedSchema, unknown, User>            // User
 * RefinedOutput<<pvl.any().optional()>, unknown, User>          // User | undefined
 * ```
 *
 * @internal
 */
export type RefinedOutput<TSchema, Output, Refined extends Output> =
  | Refined
  | (unknown extends Output
      ? TSchema extends { readonly '~shortCircuits': infer Values }
        ? Values[keyof Values]
        : never
      : Extract<Output, null | undefined>);

// Distributes over a union, as `keyof` of a union keeps only the shared keys.
type MethodNameOf<TSchema> = TSchema extends unknown
  ? {
      [Key in keyof TSchema]: TSchema[Key] extends (...args: never[]) => unknown ? Key : never;
    }[keyof TSchema]
  : never;

// Distributes over a union, as `keyof` of a union keeps only the shared keys.
type KeyOf<TSchema> = TSchema extends unknown ? keyof TSchema : never;

/**
 * The name of every member on a schema some `pvl.*` factory builds: each
 * {@link PvlSchemaMethodName} and each property (`'element'`, `'shape'`),
 * leaving out the `_`- and `~`-prefixed internals.
 *
 * @internal
 */
export type PvlSchemaPropertyName = Exclude<
  KeyOf<ReturnType<ValueOfEnum<typeof pvl>>>,
  `_${string}` | `~${string}` | symbol
>;

/**
 * The name of every method on a schema some `pvl.*` factory builds
 * (`'min'`, `'optional'`, `'validate'`, …), leaving out the `_`-prefixed internals.
 *
 * @internal
 */
export type PvlSchemaMethodName = Exclude<
  MethodNameOf<ReturnType<ValueOfEnum<typeof pvl>>>,
  `_${string}`
>;

/**
 * The name of every Shape Method (`'extend'`, `'omit'`, `'pick'`): the methods
 * `pvl.object()`'s schema has until anything else is chained.
 *
 * @internal
 */
export type PvlSchemaShapeMethodName = Exclude<
  keyof ShapeableInterpretedObjectSchema,
  keyof ObjectInterpretedSchema
>;

/**
 * Every {@link PvlSchemaMethodName} chained onto a schema (`'min'`, `'optional'`,
 * `'strict'`, …), leaving out the ones every {@link Schema} has (`'validate'`, `'standalone'`)
 * and the Shape Methods, which are no Modifiers.
 *
 * @internal
 */
export type PvlSchemaModifierMethodName = Exclude<
  PvlSchemaMethodName,
  keyof Schema | PvlSchemaShapeMethodName
>;

/**
 * The name of every method on `pvl`: each {@link PvlFactoryName} and `'compile'`.
 *
 * @internal
 */
export type PvlObjectPropertyName = keyof typeof pvl;

/**
 * The name of every `pvl.*` factory a Schema is built from (`'string'`, `'object'`, …),
 * leaving out `'compile'`, which marks an existing Schema rather than building one.
 *
 * @example
 * ```ts
 * import { PVL_FACTORY_NAMES_ENUM, type PvlFactoryName } from '@pcvl/schema';
 *
 * const factory: PvlFactoryName = PVL_FACTORY_NAMES_ENUM.STRING; // 'string'
 * ```
 */
export type PvlFactoryName = Exclude<PvlObjectPropertyName, 'compile'>;
