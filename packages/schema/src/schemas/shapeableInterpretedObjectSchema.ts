// `pvl.object()`'s Schema before anything else is chained onto it: an
// ObjectInterpretedSchema with the Shape Methods, which build a new object
// schema from a changed shape (ADR-0057).
import { omit } from 'lodash-es';
import type { STANDALONE_BRAND } from '../consts.js';
import { shapeMethodErrorMessage } from '../errors.js';
import { PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM } from '../enums.js';
import type { PvlSchemaShapeMethodName } from '../types.js';
import { ObjectInterpretedSchema, type ObjectShape } from './objectInterpretedSchema.js';

/**
 * The shape `.extend(extra)` builds from `Shape`: every field of both, a
 * key of `Extra` replacing the field `Shape` declares under it.
 *
 * @example
 * ```ts
 * import { pvl, type ExtendedShape } from '@pcvl/schema';
 *
 * const base = { id: pvl.string(), age: pvl.number() };
 * const extra = { age: pvl.string(), name: pvl.string() };
 *
 * type Shape = ExtendedShape<typeof base, typeof extra>;
 * // { id: StringInterpretedSchema; age: StringInterpretedSchema; name: StringInterpretedSchema }
 * ```
 */
export type ExtendedShape<Shape extends ObjectShape, Extra extends ObjectShape> = {
  [Key in keyof Shape | keyof Extra]: Key extends keyof Extra
    ? Extra[Key]
    : Key extends keyof Shape
      ? Shape[Key]
      : never;
};

/**
 * What `.omit()` and `.pick()` take: `true` under each key of `Shape` they
 * leave out or keep.
 *
 * @example
 * ```ts
 * import { pvl, type ObjectMask } from '@pcvl/schema';
 *
 * const shape = { id: pvl.string(), password: pvl.string() };
 * const secrets: ObjectMask<typeof shape> = { password: true };
 *
 * pvl.object(shape).omit(secrets);
 * ```
 */
export type ObjectMask<Shape extends ObjectShape> = { readonly [Key in keyof Shape]?: true };

// A mask whose every key `Shape` declares: any other is typed `never`, so
// naming it is a type error, as an excess property isn't on a type parameter.
type ExactMask<Shape extends ObjectShape, Mask> = ObjectMask<Shape> & {
  readonly [Key in Exclude<keyof Mask, keyof Shape>]: never;
};

/**
 * The name of `.omit()` and `.pick()`, the Shape Methods taking a mask.
 *
 * @internal
 */
export type ShapeMaskMethodName = Exclude<PvlSchemaShapeMethodName, 'extend'>;

/**
 * What `methodName` keeps of `shape` under the mask whose keys are
 * `maskedKeys`, in shape order: `.omit()` the fields it doesn't name,
 * `.pick()` the ones it does. The first masked key `shape` doesn't declare
 * comes back as `unknownKey` instead. `@pcvl/compiler` folds a mask with it
 * too, so the two can't drift.
 *
 * @internal
 */
export const maskShape = <Field>(
  shape: Readonly<Record<string, Field>>,
  maskedKeys: ReadonlyArray<string>,
  methodName: ShapeMaskMethodName,
): { shape: Record<string, Field> } | { unknownKey: string } => {
  const unknownKey = maskedKeys.find((key) => !Object.hasOwn(shape, key));
  if (unknownKey !== undefined) {
    return { unknownKey };
  }
  // `.pick()` omits every other key: lodash's `pick` orders the keys as the
  // mask does and drops `constructor`, `prototype` and `__proto__`, which
  // `omit` keeps. Each key is one `shape` declares, so it is read as a key,
  // never a path.
  const omittedKeys =
    methodName === PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM.PICK
      ? Object.keys(shape).filter((key) => !maskedKeys.includes(key))
      : maskedKeys;
  return { shape: omit(shape, omittedKeys) };
};

// What a Shape Method is called on: a schema `.standalone()` hasn't marked,
// whose type still claims the Shape Methods its runtime has dropped, as
// `.standalone()` keeps the type it is called on (the `Schema` contract).
// `_standalone`, which every schema has, keeps it from being a weak type.
type UnmarkedSchema = { readonly _standalone: boolean; readonly [STANDALONE_BRAND]?: never };

/**
 * The object schema `pvl.object()` hands back: an
 * {@link ObjectInterpretedSchema} with the Shape Methods, `.extend()`,
 * `.omit()` and `.pick()`, each of which builds a new object schema from a
 * changed shape, as if `pvl.object(newShape)` were written by hand, with
 * the `{ message }` its factory was passed (ADR-0060).
 *
 * The Shape Methods come first: once anything else is chained, a Modifier,
 * `.strict()`, `.passthrough()` or `.standalone()`, they are gone, from the
 * type and from the schema alike, so no earlier Modifier is ever carried
 * over to a shape it wasn't written for. Annotate a parameter with it to
 * take an object schema that can still be extended.
 *
 * @example
 * ```ts
 * import { pvl, type ObjectShape, type ShapeableInterpretedObjectSchema } from '@pcvl/schema';
 *
 * const withTimestamps = <Shape extends ObjectShape>(base: ShapeableInterpretedObjectSchema<Shape>) =>
 *   base.extend({ createdAt: pvl.date() });
 *
 * const user = withTimestamps(pvl.object({ name: pvl.string() })).strict();
 * // user.extend(…) — a compile error: `.strict()` came before it
 * ```
 */
export class ShapeableInterpretedObjectSchema<
  Shape extends ObjectShape = ObjectShape,
> extends ObjectInterpretedSchema<Shape> {
  /**
   * A new object schema with the fields of `shape` added to this one's. A
   * key this schema already declares takes the schema `shape` gives it and
   * keeps its place, so the field order, the order of the Issues and the
   * output's keys are what they were.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const user = pvl.object({ id: pvl.string(), name: pvl.string() });
   * const admin = user.extend({ id: pvl.number(), role: pvl.literal('admin') });
   *
   * admin.validate({ id: 1, name: 'Ada', role: 'admin' });
   * // { value: { id: 1, name: 'Ada', role: 'admin' } } — `id` still comes first
   * ```
   */
  extend<Extra extends ObjectShape>(
    this: UnmarkedSchema,
    shape: Extra,
  ): ShapeableInterpretedObjectSchema<ExtendedShape<Shape, Extra>> {
    const self = this as ShapeableInterpretedObjectSchema<Shape>;
    // A spread keeps a replaced key at its first place.
    return new ShapeableInterpretedObjectSchema(
      { ...self._shape, ...shape } as ExtendedShape<Shape, Extra>,
      self._factoryOptions,
    );
  }

  /**
   * A new object schema without the keys `mask` names. Naming a key the
   * shape doesn't declare is a type error, and throws a `TypeError` when the
   * types are bypassed; the value under a key isn't read.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const user = pvl.object({ id: pvl.string(), password: pvl.string() });
   * const publicUser = user.omit({ password: true });
   *
   * publicUser.validate({ id: 'a1', password: 'hunter2' }); // { value: { id: 'a1' } }
   * ```
   */
  omit<Mask extends ExactMask<Shape, Mask>>(
    this: UnmarkedSchema,
    mask: Mask,
  ): ShapeableInterpretedObjectSchema<{
    [Key in keyof Shape as Key extends keyof Mask ? never : Key]: Shape[Key];
  }> {
    return (this as ShapeableInterpretedObjectSchema<Shape>)._withMaskedShape(
      mask,
      PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM.OMIT,
    );
  }

  /**
   * A new object schema with only the keys `mask` names, in shape order.
   * Naming a key the shape doesn't declare is a type error, and throws a
   * `TypeError` when the types are bypassed; the value under a key isn't
   * read.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const user = pvl.object({ id: pvl.string(), name: pvl.string(), password: pvl.string() });
   * const summary = user.pick({ id: true, name: true });
   *
   * summary.validate({ id: 'a1', name: 'Ada', password: 'hunter2' }); // { value: { id: 'a1', name: 'Ada' } }
   * ```
   */
  pick<Mask extends ExactMask<Shape, Mask>>(
    this: UnmarkedSchema,
    mask: Mask,
  ): ShapeableInterpretedObjectSchema<{
    [Key in keyof Shape as Key extends keyof Mask ? Key : never]: Shape[Key];
  }> {
    return (this as ShapeableInterpretedObjectSchema<Shape>)._withMaskedShape(
      mask,
      PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM.PICK,
    );
  }

  /**
   * A new ShapeableInterpretedObjectSchema of what `methodName` keeps of the shape
   * under `mask` (`maskShape`). Throws a `TypeError` at a key of `mask` the
   * shape doesn't declare, as a mistake in the schema's definition
   * (ADR-0057).
   *
   * @internal
   */
  private _withMaskedShape<Derived extends ObjectShape>(
    mask: object,
    methodName: ShapeMaskMethodName,
  ): ShapeableInterpretedObjectSchema<Derived> {
    const masked = maskShape(this._shape, Object.keys(mask), methodName);
    if ('unknownKey' in masked) {
      throw new TypeError(shapeMethodErrorMessage.unknownKey(methodName, masked.unknownKey));
    }
    return new ShapeableInterpretedObjectSchema(masked.shape as Derived, this._factoryOptions);
  }

  /**
   * A copy of this schema on `ObjectInterpretedSchema`'s prototype rather
   * than its own, which every Modifier, `.strict()`, `.passthrough()` and
   * `.standalone()` clone through, so the first of them drops the Shape
   * Methods at runtime as its type does.
   *
   * @internal
   */
  protected override _clone(): this {
    return Object.assign(Object.create(ObjectInterpretedSchema.prototype) as this, this);
  }
}
