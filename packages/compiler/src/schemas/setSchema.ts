// `pvl.set(element)`: a composite whose items each match one Schema,
// read from its argument, compiled by SetSchemaEmitter.
import { PvlAst } from '../ast/pvlAst.js';
import type { PvlFactoryCall } from '../ast/types.js';
import { SetSchemaEmitter } from '../emitters/setSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { ReadFactoryArgs } from './types/schemaClass.js';
import type { SetSchemaOptions, SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.set(element)` as read from source, holding its element's Schema.
 *
 * ```ts
 * SetSchema.readFactoryArgument(<pvl.set(pvl.string())>, args)(options) // <SetSchema whose element is <StringSchema>>
 * ```
 */
export class SetSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.SET;

  public static override readonly emitter = SetSchemaEmitter;

  public static override readonly factoryOptionsPosition = 1;

  /** The Schema every item matches. */
  public readonly element: Schema;

  /** A Schema holding its element's Schema besides what every Schema does. */
  private constructor({ element, ...options }: SetSchemaOptions) {
    super(options);
    this.element = element;
  }

  /**
   * Reads the element of the `pvl.set(element)` `link` calls through
   * `readNested`, and returns how its SetSchema is built from it and what
   * every Schema holds. Throws an UnresolvedNodeException when its element is
   * missing or can't be read.
   */
  public static readFactoryArgument(
    link: PvlFactoryCall,
    { readNested }: ReadFactoryArgs,
  ): (options: SchemaOptions) => SetSchema {
    const element = readNested(PvlAst.readArgument(link), link.followed);
    return (options: SchemaOptions): SetSchema => new SetSchema({ ...options, element });
  }

  /**
   * Its element's Schema.
   *
   * ```ts
   * <pvl.set(pvl.string())>.findChildren() // [<pvl.string()>]
   * ```
   */
  public override findChildren(): ReadonlyArray<Schema> {
    return [this.element];
  }
}
