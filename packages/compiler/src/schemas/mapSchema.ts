// `pvl.map(key, value)`: a composite whose entries' keys each match one
// Schema and values another, read from its two arguments, compiled by
// MapSchemaEmitter.
import { PvlAst } from '../ast/pvlAst.js';
import type { PvlFactoryCall } from '../ast/types.js';
import { MapSchemaEmitter } from '../emitters/mapSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { ReadFactoryArgs } from './types/schemaClass.js';
import type { MapSchemaOptions, SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.map(key, value)` as read from source, holding its key's and its
 * value's Schemas.
 *
 * ```ts
 * MapSchema.readFactoryArgument(<pvl.map(pvl.string(), pvl.number())>, args)(options) // <MapSchema whose key is <StringSchema> and value <NumberSchema>>
 * ```
 */
export class MapSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.MAP;

  public static override readonly emitter = MapSchemaEmitter;

  public static override readonly factoryOptionsPosition = 2;

  /** The Schema every key matches. */
  public readonly key: Schema;

  /** The Schema every value matches. */
  public readonly value: Schema;

  /** A Schema holding its key's and value's Schemas besides what every Schema does. */
  private constructor({ key, value, ...options }: MapSchemaOptions) {
    super(options);
    this.key = key;
    this.value = value;
  }

  /**
   * Reads the key and the value of the `pvl.map(key, value)` `link` calls
   * through `readNested`, and returns how its MapSchema is built from them
   * and what every Schema holds. Throws an UnresolvedNodeException when
   * either is missing or can't be read.
   */
  public static readFactoryArgument(
    link: PvlFactoryCall,
    { readNested }: ReadFactoryArgs,
  ): (options: SchemaOptions) => MapSchema {
    const key = readNested(PvlAst.readArgument(link), link.followed);
    const value = readNested(PvlAst.readArgument(link, 1), link.followed);
    return (options: SchemaOptions): MapSchema => new MapSchema({ ...options, key, value });
  }

  /**
   * Its key's and value's Schemas.
   *
   * ```ts
   * <pvl.map(pvl.string(), pvl.number())>.findChildren() // [<pvl.string()>, <pvl.number()>]
   * ```
   */
  public override findChildren(): ReadonlyArray<Schema> {
    return [this.key, this.value];
  }
}
