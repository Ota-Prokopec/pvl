import { AnyInterpretedSchema } from './schemas/anyInterpretedSchema.js';
import { ArrayInterpretedSchema } from './schemas/arrayInterpretedSchema.js';
import type { Schema, StandaloneMarkerOf } from './schemas/schema.js';
import { BigintInterpretedSchema } from './schemas/bigintInterpretedSchema.js';
import { BooleanInterpretedSchema } from './schemas/booleanInterpretedSchema.js';
import { DateInterpretedSchema } from './schemas/dateInterpretedSchema.js';
import { EnumInterpretedSchema, type EnumSource } from './schemas/enumInterpretedSchema.js';
import { FunctionInterpretedSchema } from './schemas/functionInterpretedSchema.js';
import { InstanceInterpretedSchema } from './schemas/instanceInterpretedSchema.js';
import {
  LiteralInterpretedSchema,
  type PossibleLiteralValue,
} from './schemas/literalInterpretedSchema.js';
import { MapInterpretedSchema } from './schemas/mapInterpretedSchema.js';
import { NeverInterpretedSchema } from './schemas/neverInterpretedSchema.js';
import { NumberInterpretedSchema } from './schemas/numberInterpretedSchema.js';
import type { ObjectShape } from './schemas/objectInterpretedSchema.js';
import { RegexpInterpretedSchema } from './schemas/regexpInterpretedSchema.js';
import { SetInterpretedSchema } from './schemas/setInterpretedSchema.js';
import { ShapeableInterpretedObjectSchema } from './schemas/shapeableInterpretedObjectSchema.js';
import { StringInterpretedSchema } from './schemas/stringInterpretedSchema.js';
import { SymbolInterpretedSchema } from './schemas/symbolInterpretedSchema.js';
import { UnionInterpretedSchema, type UnionMembers } from './schemas/unionInterpretedSchema.js';
import type { AbstractClass, CheckOptions, InferInput, InferOutput } from './types.js';

// What `pvl.compile()` hands back for `TSchema`: a plain Schema of its input
// and output, keeping its Standalone marker, and its `shape` or `element` as
// a Compiled Schema exposes them (CompiledStructureOf).
type CompiledSchemaOf<TSchema extends Schema<unknown, unknown>> = Schema<
  InferInput<TSchema>,
  InferOutput<TSchema>
> &
  CompiledStructureOf<TSchema> &
  StandaloneMarkerOf<TSchema>;

// The `shape`, `element`, `key` and `value` of `TSchema`'s Compiled Schema, so
// they type alike on both sides of the import swap: each Standalone Key is
// compiled, and so is a marked element, the only kind an array's or a Set's
// `element` and a Map's `key` and `value` hold (ADR-0036, ADR-0039). An
// unmarked element's `undefined` matches no Schema, so its Compiled Schema
// has no `element`, as the compiler writes none. A transformed schema has
// none of them.
type CompiledStructureOf<TSchema> = (TSchema extends {
  readonly shape: infer Shape extends Readonly<Record<string, Schema<unknown, unknown>>>;
}
  ? { readonly shape: { readonly [Key in keyof Shape]: CompiledSchemaOf<Shape[Key]> } }
  : unknown) &
  (TSchema extends { readonly element: infer Element extends Schema<unknown, unknown> }
    ? { readonly element: CompiledSchemaOf<Element> }
    : unknown) &
  (TSchema extends { readonly key: infer Key extends Schema<unknown, unknown> }
    ? { readonly key: CompiledSchemaOf<Key> }
    : unknown) &
  (TSchema extends { readonly value: infer Value extends Schema<unknown, unknown> }
    ? { readonly value: CompiledSchemaOf<Value> }
    : unknown);

/**
 * The single entry point of `@pcvl/schema`. Every schema factory hangs off
 * this object; from a schema, the modifiers and checks are chained methods.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * const user = pvl.object({
 *   name: pvl.string().min(1),
 *   role: pvl.enum(['OWNER', 'MEMBER']),
 *   nickname: pvl.string().optional(),
 * });
 *
 * const result = user.validate({ name: 'Ada', role: 'OWNER' });
 * ```
 */
export const pvl = {
  /**
   * A schema accepting a JavaScript `string`, with optional `.min()`,
   * `.max()` and `.length()` constraints. A `{ message }` passed to it
   * replaces the message of its own type check, and only that one: the
   * Issue keeps its `INVALID_TYPE` code.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.string().validate('hello'); // { value: 'hello' }
   * pvl.string().min(3).validate('hi'); // { issues: [{ code: 'TOO_SMALL', ... }] }
   * pvl.string().min(3, { message: 'too short' }).validate('hi'); // message: 'too short'
   * pvl.string({ message: 'must be text' }).validate(42); // { issues: [{ code: 'INVALID_TYPE', message: 'must be text' }] }
   * ```
   */
  string: (options?: CheckOptions): StringInterpretedSchema => new StringInterpretedSchema(options),

  /**
   * A schema accepting a JavaScript `number` — floats and integers alike,
   * with optional `.min()`, `.max()` and `.int()` constraints. `NaN` is
   * rejected; `Infinity` is not. A `{ message }` passed to it replaces the
   * message of its own type check.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.number().validate(36); // { value: 36 }
   * pvl.number().int().min(0).validate(-1); // { issues: [{ code: 'TOO_SMALL', ... }] }
   * pvl.number({ message: 'must be a number' }).validate('1'); // message: 'must be a number'
   * ```
   */
  number: (options?: CheckOptions): NumberInterpretedSchema => new NumberInterpretedSchema(options),

  /**
   * A schema accepting a JavaScript `boolean`. Use `pvl.literal(true)` when
   * only one of the two values will do. A `{ message }` passed to it
   * replaces the message of its own type check.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.boolean().validate(false); // { value: false }
   * pvl.boolean().validate('false'); // { issues: [{ code: 'INVALID_TYPE', ... }] }
   * pvl.boolean({ message: 'tick or untick' }).validate('false'); // message: 'tick or untick'
   * ```
   */
  boolean: (options?: CheckOptions): BooleanInterpretedSchema =>
    new BooleanInterpretedSchema(options),

  /**
   * A schema accepting a real JavaScript `bigint`, with optional `.min()` and
   * `.max()` bounds — themselves `bigint`s. A `number` is never silently
   * accepted. A `{ message }` passed to it replaces the message of its own
   * type check.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.bigint().validate(9007199254740993n); // { value: 9007199254740993n }
   * pvl.bigint().coerce().validate('42'); // { value: 42n }
   * pvl.bigint({ message: 'too precise' }).validate(1); // message: 'too precise'
   * ```
   */
  bigint: (options?: CheckOptions): BigintInterpretedSchema => new BigintInterpretedSchema(options),

  /**
   * A schema accepting a JavaScript `symbol`, unique, registered or
   * well-known. It has no checks of its own: narrow it to one symbol with
   * `.refine()`. A `{ message }` replaces the message of its `INVALID_TYPE`
   * check.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.symbol().validate(Symbol('id')); // { value: Symbol(id) }
   * pvl.symbol().validate('id'); // { issues: [{ code: 'INVALID_TYPE', ... }] }
   * pvl.symbol({ message: 'not a symbol' }).validate('id'); // message: 'not a symbol'
   * ```
   */
  symbol: (options?: CheckOptions): SymbolInterpretedSchema => new SymbolInterpretedSchema(options),

  /**
   * A schema accepting no value. With `.optional()` it is the schema of
   * `undefined` alone, with `.nullable()` the schema of `null` alone. A
   * `{ message }` replaces the message of its `INVALID_TYPE` check.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.never().validate('x'); // { issues: [{ code: 'INVALID_TYPE', ... }] }
   * pvl.never().nullable().validate(null); // { value: null }
   * pvl.never({ message: 'leave it empty' }).optional().validate('x'); // message: 'leave it empty'
   * ```
   */
  never: (options?: CheckOptions): NeverInterpretedSchema => new NeverInterpretedSchema(options),

  /**
   * A schema accepting every value, with no type check: build a validation
   * of your own on it with `.refine()`. Its Input and Output are `unknown`,
   * never `any`, and a type predicate passed to `.refine()` narrows the
   * Output to its type.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.any().validate(Symbol('id')); // { value: Symbol(id) }
   * pvl.any().refine((value): value is string => typeof value === 'string'); // Output: string
   * ```
   */
  any: (): AnyInterpretedSchema => new AnyInterpretedSchema(),

  /**
   * A schema accepting any callable value: an arrow, a bound, an async or a
   * generator function, a class, or a Proxy of a function. Bound the number
   * of parameters it declares (`fn.length`) with `.min()`, `.max()` and
   * `.length()`. A `{ message }` replaces the message of its `INVALID_TYPE`
   * check only: a Constraint keeps its own.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.function().validate((a: number) => a); // { value: [Function] }
   * pvl.function().max(0).validate((a: number) => a); // { issues: [{ code: 'TOO_BIG', ... }] }
   * pvl.function().validate('f'); // { issues: [{ code: 'INVALID_TYPE', ... }] }
   * pvl.function({ message: 'not a callback' }).validate('f'); // message: 'not a callback'
   * ```
   */
  function: (options?: CheckOptions): FunctionInterpretedSchema =>
    new FunctionInterpretedSchema(options),

  /**
   * A schema accepting a JavaScript `RegExp` from any realm, recognised by
   * its internal slot, never its prototype or `Symbol.match`. It says
   * nothing about the pattern's safety (ReDoS). A `{ message }` replaces the
   * message of its `INVALID_TYPE` check.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.regexp().validate(/\d+/u); // { value: /\d+/u }
   * pvl.regexp().validate('\\d+'); // { issues: [{ code: 'INVALID_TYPE', ... }] }
   * pvl.regexp({ message: 'not a pattern' }).validate('\\d+'); // message: 'not a pattern'
   * ```
   */
  regexp: (options?: CheckOptions): RegexpInterpretedSchema => new RegexpInterpretedSchema(options),

  /**
   * A schema accepting a valid JavaScript `Date`, from any realm, recognised
   * by its internal time value rather than its prototype. Bound it with
   * `.min()`, `.max()` and `.exact()`, and accept a string or a number with
   * `.coerce()`. A `{ message }` replaces the message of both its own
   * checks, the `INVALID_TYPE` of a non-Date and the `INVALID_VALUE` of an
   * invalid one, and keeps their codes: a Constraint keeps its own.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.date().validate(new Date(0)); // { value: <the same Date> }
   * pvl.date().validate(new Date('x')); // { issues: [{ code: 'INVALID_VALUE', ... }] }
   * pvl.date().coerce().validate('2026-12-14'); // { value: 2026-12-14T00:00:00.000Z }
   * pvl.date({ message: 'pick a day' }).validate(new Date('x')); // message: 'pick a day'
   * ```
   */
  date: (options?: CheckOptions): DateInterpretedSchema => new DateInterpretedSchema(options),

  /**
   * A schema accepting a value whose prototype chain holds
   * `Class.prototype` (`value instanceof Class`): a class's instance, an
   * `Error`, a typed array, an `ArrayBuffer`, a `URL`. `instanceof` is
   * realm-specific and follows the class's `Symbol.hasInstance`. A
   * `{ message }` after the class replaces the message of its
   * `INVALID_TYPE` check.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.instance(Error).validate(new TypeError('x')); // { value: <the same TypeError> }
   * pvl.instance(Error).validate({ message: 'x' }); // { issues: [{ code: 'INVALID_TYPE', ... }] }
   * pvl.instance(Error, { message: 'not an error' }).validate('x'); // message: 'not an error'
   * ```
   */
  instance: <Class extends AbstractClass>(
    Class: Class,
    options?: CheckOptions,
  ): InstanceInterpretedSchema<InstanceType<Class>, InstanceType<Class>> =>
    new InstanceInterpretedSchema(Class, options),

  /**
   * A schema matching exactly one constant value, compared with `Object.is`.
   * Combine literals inside a union to model a tagged variant. A
   * `{ message }` after the value replaces the message of its
   * `INVALID_VALUE` check.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * pvl.literal('OWNER').validate('OWNER'); // { value: 'OWNER' }
   * pvl.literal(42).validate('42'); // { issues: [{ code: 'INVALID_VALUE', ... }] }
   * pvl.literal('OWNER', { message: 'owners only' }).validate('MEMBER'); // message: 'owners only'
   * ```
   */
  literal: <Value extends PossibleLiteralValue>(
    value: Value,
    options?: CheckOptions,
  ): LiteralInterpretedSchema<Value> => new LiteralInterpretedSchema(value, options),

  /**
   * A schema validating each declared key against its own field schema.
   * Unknown keys are stripped by default — chain `.strict()` to reject them
   * or `.passthrough()` to keep them. Every field is checked, so one `Result`
   * reports every failing field at once. A `{ message }` after the shape
   * replaces the message of its own `INVALID_TYPE` check only: a field's
   * Issues and `.strict()`'s keep their own.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const user = pvl.object({ name: pvl.string(), age: pvl.number().int() });
   *
   * user.validate({ name: 'Ada', age: 36, extra: true });
   * // { value: { name: 'Ada', age: 36 } }
   * pvl.object({ name: pvl.string() }, { message: 'not a user' }).validate('Ada'); // message: 'not a user'
   * ```
   */
  object: <Shape extends ObjectShape>(
    shape: Shape,
    options?: CheckOptions,
  ): ShapeableInterpretedObjectSchema<Shape> =>
    new ShapeableInterpretedObjectSchema(shape, options),

  /**
   * A schema validating every element against one shared item schema, with
   * optional `.min()`, `.max()` and `.length()` constraints on the array
   * itself. Every element is checked, each failure pathed with its index.
   * A `{ message }` after the item schema replaces the message of its own
   * `INVALID_TYPE` check only: an element's Issues keep their own.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const tags = pvl.array(pvl.string()).min(1);
   *
   * tags.validate(['a', 2]); // { issues: [{ path: [1], code: 'INVALID_TYPE', ... }] }
   * pvl.array(pvl.string(), { message: 'not a list' }).validate('a'); // message: 'not a list'
   * ```
   */
  array: <Item extends Schema<unknown, unknown>>(
    item: Item,
    options?: CheckOptions,
  ): ArrayInterpretedSchema<Item> => new ArrayInterpretedSchema(item, options),

  /**
   * A schema accepting a `Set`, from any realm, whose every item matches
   * one shared item schema. Every item is checked, each failure pathed with
   * its iteration index, and a valid Set comes out as a new `Set` of each
   * item's output. A `{ message }` after the item schema replaces the
   * message of its own `INVALID_TYPE` check only: an item's Issues keep
   * their own.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const tags = pvl.set(pvl.string());
   *
   * tags.validate(new Set(['a', 2])); // { issues: [{ path: [1], code: 'INVALID_TYPE', ... }] }
   * pvl.set(pvl.string(), { message: 'not a tag set' }).validate(['a']); // message: 'not a tag set'
   * ```
   */
  set: <Item extends Schema<unknown, unknown>>(
    item: Item,
    options?: CheckOptions,
  ): SetInterpretedSchema<Item> => new SetInterpretedSchema(item, options),

  /**
   * A schema accepting a `Map`, from any realm, whose every key matches one
   * shared key schema and every value one shared value schema. Every entry
   * is checked, a failure pathed with the entry's iteration index and
   * `'key'` or `'value'`, and a valid Map comes out as a new `Map` of each
   * entry's key and value output. A `{ message }` after the value schema
   * replaces the message of its own `INVALID_TYPE` check only: a key's and
   * a value's Issues keep their own.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const scores = pvl.map(pvl.string(), pvl.number());
   *
   * scores.validate(new Map([['ada', 'x']])); // { issues: [{ path: [0, 'value'], code: 'INVALID_TYPE', ... }] }
   * pvl.map(pvl.string(), pvl.number(), { message: 'not a score table' }).validate({}); // message: 'not a score table'
   * ```
   */
  map: <Key extends Schema<unknown, unknown>, Value extends Schema<unknown, unknown>>(
    key: Key,
    value: Value,
    options?: CheckOptions,
  ): MapInterpretedSchema<Key, Value> => new MapInterpretedSchema(key, value, options),

  /**
   * A schema accepting one of a fixed set of values, from either an `as
   * const` enum object or an array of string literals. A `{ message }`
   * after the source replaces the message of its `INVALID_VALUE` check.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const SYSTEM_ROLE = { OWNER: 'OWNER', MEMBER: 'MEMBER' } as const;
   *
   * pvl.enum(SYSTEM_ROLE).validate('OWNER'); // { value: 'OWNER' }
   * pvl.enum(['small', 'large']).validate('medium'); // { issues: [...] }
   * pvl.enum(['small', 'large'], { message: 'pick a size' }).validate('medium'); // message: 'pick a size'
   * ```
   */
  // `const Source` so a bare `pvl.enum(["A", "B"])` call site infers the
  // readonly tuple of literals rather than widening to `string[]`.
  enum: <const Source extends EnumSource>(
    source: Source,
    options?: CheckOptions,
  ): EnumInterpretedSchema<Source> => new EnumInterpretedSchema(source, options),

  /**
   * A schema trying each member in the order given and succeeding on the
   * first that accepts the value. A total failure reports one
   * `INVALID_UNION` issue followed by every member's own rejection. A
   * `{ message }` after the members replaces the `INVALID_UNION` Issue's
   * message only; the members' rejections still follow it.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const id = pvl.union([pvl.string(), pvl.number().int()]);
   *
   * id.validate(7); // { value: 7 }
   * id.validate(true); // { issues: [...] } — INVALID_UNION, then each member's rejection
   * pvl.union([pvl.string(), pvl.number()], { message: 'text or a number' }).validate(true);
   * // { issues: [{ code: 'INVALID_UNION', message: 'text or a number' }, ...each member's rejection] }
   * ```
   */
  // `const Members` so a bare `pvl.union([...])` call site infers the
  // readonly tuple of member schemas rather than widening to their union.
  union: <const Members extends UnionMembers>(
    members: Members,
    options?: CheckOptions,
  ): UnionInterpretedSchema<Members> => new UnionInterpretedSchema(members, options),

  /**
   * Marks a schema — any schema, primitive or composite, transformed or not —
   * for ahead-of-time compilation by `@pcvl/compiler`. At runtime it is the
   * identity function, so a schema that uses it still validates normally
   * before the compiler has seen the call site.
   *
   * It hands back a plain {@link Schema}: no modifier can be chained onto it,
   * so chain every modifier before compiling — `pvl.compile(x.optional())`,
   * not `pvl.compile(x).optional()`. It keeps an untransformed object's
   * `shape`, an untransformed array's `element` and the `.standalone()`
   * marker, and `.standalone()` can still be called on it, so
   * `pvl.compile(x.standalone())` and `pvl.compile(x).standalone()` are the
   * same. Each Standalone Key in its `shape` is a plain {@link Schema} too,
   * as its compiled validator is. It can still be a field or
   * element of another schema.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const payload = pvl.compile(
   *   pvl.object({ id: pvl.string().standalone(), tags: pvl.array(pvl.string()) }),
   * );
   *
   * payload.validate({ id: 'a1', tags: [] }); // works today, compiled later
   * payload.shape.id.validate('a1'); // a compiled validator of `id` alone, once compiled
   * ```
   */
  // Identity function pre-compilation (see @pcvl/compiler's AGENTS.md
  // for what happens once a call site has been through the compiler, ADR-0020
  // for why it hands back a plain Schema, and ADR-0036 for what it keeps).
  // The assertion only narrows the surface, which a deferred conditional
  // type can't show.
  compile: <TSchema extends Schema<unknown, unknown>>(schema: TSchema): CompiledSchemaOf<TSchema> =>
    schema as unknown as CompiledSchemaOf<TSchema>,
};
