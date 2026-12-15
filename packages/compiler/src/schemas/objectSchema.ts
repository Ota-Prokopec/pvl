// `pvl.object(shape)`: a composite of named fields, each a Schema of its
// own read from the shape, compiled by ObjectSchemaEmitter.
import { GenericAst } from '../ast/genericAst.js';
import { PvlAst } from '../ast/pvlAst.js';
import type { PvlFactoryCall, ShapeMethodCall } from '../ast/types.js';
import { ShapeMethodUnknownKeyException, UnresolvedNodeException } from '../exceptions/index.js';
import { ObjectSchemaEmitter } from '../emitters/objectSchemaEmitter.js';
import {
  maskShape,
  PVL_FACTORY_NAMES_ENUM,
  PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM,
  PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM,
  PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES,
} from '@pcvl/schema';
import { UNKNOWN_KEYS_MODE, type UnknownKeysMode } from './enums.js';
import { Schema } from './schema.js';
import type { SchemaModifierCall } from './types/modifierCall.js';
import type { ReadFactoryArgs } from './types/schemaClass.js';
import type { ObjectField, ObjectSchemaOptions, SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.object(shape)` as read from source, holding its fields in shape
 * order.
 *
 * ```ts
 * ObjectSchema.readFactoryArgument(<pvl.object({ name: pvl.string() })>, args)(options)
 * // <ObjectSchema whose shape is [{ key: 'name', schema: <StringSchema> }]>
 * ```
 */
export class ObjectSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.OBJECT;

  public static override readonly emitter = ObjectSchemaEmitter;

  public static override readonly factoryOptionsPosition = 1;

  /** Its fields, in shape order. */
  public readonly shape: ReadonlyArray<ObjectField>;

  /** A Schema holding its fields besides what every Schema does. */
  private constructor({ shape, ...options }: ObjectSchemaOptions) {
    super(options);
    this.shape = shape;
  }

  /**
   * Reads the shape of the `pvl.object(shape)` `link` calls, each field
   * through `readNested`, folds `shapeMethods` into it in chain order, and
   * returns how its ObjectSchema is built from the final shape and what
   * every Schema holds, as `pvl.object(finalShape)` would be (ADR-0057).
   * Throws an UnresolvedNodeException when its shape or a Shape Method's
   * argument is missing or isn't an object literal, or a field can't be
   * read, and a ShapeMethodUnknownKeyException at a mask naming a key the
   * shape doesn't declare.
   *
   * ```ts
   * ObjectSchema.readFactoryArgument(<pvl.object({ id: pvl.string(), password: pvl.string() })>, { shapeMethods: [<.omit({ password: true })>], … })(options)
   * // <ObjectSchema whose shape is [{ key: 'id', schema: <StringSchema> }]>
   * ```
   */
  public static readFactoryArgument(
    link: PvlFactoryCall,
    { readNested, readFactoryOptions, shapeMethods }: ReadFactoryArgs,
  ): (options: SchemaOptions) => ObjectSchema {
    const fields = GenericAst.readObject(PvlAst.readArgument(link), readNested, link.followed);
    // Its `{ message }` is written between its shape and its Shape Methods.
    readFactoryOptions();
    const fieldSchemaByKey = shapeMethods.reduce(
      (folded, shapeMethod) => ObjectSchema.foldShapeMethod(folded, shapeMethod, readNested),
      fields,
    );
    const shape = Object.entries(fieldSchemaByKey).map(([key, schema]) => ({ key, schema }));
    return (options: SchemaOptions): ObjectSchema => new ObjectSchema({ ...options, shape });
  }

  /**
   * `fields`, a shape read so far, with `shapeMethod` applied, its argument
   * read as a factory's is, following `const`s: `.extend()`'s fields
   * through `readNested`, added or replacing one in its place, and
   * `.omit()`'s or `.pick()`'s mask for its keys only.
   *
   * ```ts
   * ObjectSchema.foldShapeMethod({ id: <StringSchema> }, <.extend({ id: pvl.number(), age: pvl.number() })>, readNested)
   * // { id: <NumberSchema>, age: <NumberSchema> }
   * ObjectSchema.foldShapeMethod({ id: <StringSchema>, age: <NumberSchema> }, <.pick({ age: true })>, readNested)
   * // { age: <NumberSchema> }
   * ObjectSchema.foldShapeMethod({ id: <StringSchema> }, <.omit({ ID: true })>, readNested) // throws ShapeMethodUnknownKeyException
   * ```
   */
  private static foldShapeMethod(
    fields: Record<string, Schema>,
    shapeMethod: ShapeMethodCall,
    readNested: ReadFactoryArgs['readNested'],
  ): Record<string, Schema> {
    const { call, methodName, followed } = shapeMethod;
    const [argument] = call.getArguments();
    if (argument === undefined) {
      throw new UnresolvedNodeException(call);
    }
    if (methodName === PVL_SCHEMA_SHAPE_METHOD_NAMES_ENUM.EXTEND) {
      // A spread defines each key, `__proto__` included, keeping a replaced one in its place.
      return { ...fields, ...GenericAst.readObject(argument, readNested, followed) };
    }
    const masked = maskShape(
      fields,
      Object.keys(GenericAst.readObject(argument, () => true, followed)),
      methodName,
    );
    if ('unknownKey' in masked) {
      throw new ShapeMethodUnknownKeyException(call, methodName, masked.unknownKey);
    }
    return masked.shape;
  }

  /**
   * The keys its shape declares, in shape order.
   *
   * ```ts
   * <pvl.object({ name: pvl.string(), age: pvl.number() })>.declaredKeys // ['name', 'age']
   * ```
   */
  public get declaredKeys(): ReadonlyArray<string> {
    return this.shape.map(({ key }) => key);
  }

  /**
   * Its unknown-key mode, set by the last of `.strict()` and `.passthrough()`
   * chained, since each removes the other; `STRIP` with neither, as
   * `ObjectInterpretedSchema` strips until one sets its `_keepsUnknownKeys`
   * (ADR-0007).
   *
   * ```ts
   * <pvl.object({}).strict().passthrough()>.unknownKeysMode // 'PASSTHROUGH'
   * <pvl.object({})>.unknownKeysMode                        // 'STRIP'
   * ```
   */
  public get unknownKeysMode(): UnknownKeysMode {
    const name = this.findUnknownKeysCall()?.name;
    if (name === PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM.STRICT) {
      return UNKNOWN_KEYS_MODE.STRICT;
    }
    return name === PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM.PASSTHROUGH
      ? UNKNOWN_KEYS_MODE.PASSTHROUGH
      : UNKNOWN_KEYS_MODE.STRIP;
  }

  /**
   * Its post-modifiers, in chain order, without every `.strict()` but a
   * winning one, as `ObjectInterpretedSchema`'s `.strict()` and
   * `.passthrough()` each remove an earlier `.strict()`'s post-modifier.
   *
   * ```ts
   * <pvl.object({}).strict().refine(isOk).strict(opts)>.postModifierCalls // [refine(isOk), strict(opts)]
   * <pvl.object({}).strict().passthrough()>.postModifierCalls             // [passthrough()]
   * ```
   */
  public override get postModifierCalls(): ReadonlyArray<SchemaModifierCall> {
    const unknownKeysCall = this.findUnknownKeysCall();
    return super.postModifierCalls.filter(
      (call) =>
        call.name !== PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM.STRICT || call === unknownKeysCall,
    );
  }

  /**
   * Whether a post-modifier besides `.strict()`, `.passthrough()` and
   * `.transform()` reads its output, which then has to hold the undeclared
   * keys a winning `.strict()` keeps, as `_checkType` keeps them.
   * `.transform()` runs only once nothing has failed, so after a `.strict()`
   * there is no undeclared key left for it to read.
   *
   * ```ts
   * <pvl.object({}).strict().refine(isOk)>.readsUnknownKeysAfterStrict    // true
   * <pvl.object({}).strict().transform(toUser)>.readsUnknownKeysAfterStrict // false
   * ```
   */
  public get readsUnknownKeysAfterStrict(): boolean {
    return this.postModifierCalls.some(
      (call) =>
        !PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES.has(call.name) &&
        call.name !== PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM.TRANSFORM,
    );
  }

  /** The last of `.strict()` and `.passthrough()` chained onto it, which wins; `undefined` with neither. */
  private findUnknownKeysCall(): SchemaModifierCall | undefined {
    return [...this.calls]
      .reverse()
      .find((call) => PVL_SCHEMA_UNKNOWN_KEYS_METHOD_NAMES.has(call.name));
  }

  /**
   * Its fields' Schemas, in shape order.
   *
   * ```ts
   * <pvl.object({ a: pvl.string(), b: pvl.number() })>.findChildren() // [<pvl.string()>, <pvl.number()>]
   * ```
   */
  public override findChildren(): ReadonlyArray<Schema> {
    return this.shape.map(({ schema }) => schema);
  }
}
