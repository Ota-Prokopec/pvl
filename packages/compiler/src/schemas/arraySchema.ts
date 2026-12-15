// `pvl.array(element)`: a composite whose elements each match one Schema,
// read from its argument, compiled by ArraySchemaEmitter.
import { PvlAst } from '../ast/pvlAst.js';
import type { PvlFactoryCall } from '../ast/types.js';
import { ArraySchemaEmitter } from '../emitters/arraySchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { ReadFactoryArgs } from './types/schemaClass.js';
import type { ArraySchemaOptions, SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.array(element)` as read from source, holding its element's Schema.
 *
 * ```ts
 * ArraySchema.readFactoryArgument(<pvl.array(pvl.string())>, args)(options) // <ArraySchema whose element is <StringSchema>>
 * ```
 */
export class ArraySchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.ARRAY;

  public static override readonly emitter = ArraySchemaEmitter;

  public static override readonly factoryOptionsPosition = 1;

  /** The Schema every element matches. */
  public readonly element: Schema;

  /** A Schema holding its element's Schema besides what every Schema does. */
  private constructor({ element, ...options }: ArraySchemaOptions) {
    super(options);
    this.element = element;
  }

  /**
   * Reads the element of the `pvl.array(element)` `link` calls through
   * `readNested`, and returns how its ArraySchema is built from it and what
   * every Schema holds. Throws an UnresolvedNodeException when its element is
   * missing or can't be read.
   */
  public static readFactoryArgument(
    link: PvlFactoryCall,
    { readNested }: ReadFactoryArgs,
  ): (options: SchemaOptions) => ArraySchema {
    const element = readNested(PvlAst.readArgument(link), link.followed);
    return (options: SchemaOptions): ArraySchema => new ArraySchema({ ...options, element });
  }

  /**
   * Its element's Schema.
   *
   * ```ts
   * <pvl.array(pvl.string())>.findChildren() // [<pvl.string()>]
   * ```
   */
  public override findChildren(): ReadonlyArray<Schema> {
    return [this.element];
  }
}
