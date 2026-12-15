// `pvl.boolean()`: a boolean, which reads no argument, compiled by
// BooleanSchemaEmitter.
import { BooleanSchemaEmitter } from '../emitters/booleanSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.boolean()` as read from source. It reads no argument, so any it is
 * given is ignored.
 *
 * ```ts
 * BooleanSchema.readFactoryArgument()(options) // <BooleanSchema>, holding `options`
 * ```
 */
export class BooleanSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.BOOLEAN;

  public static override readonly emitter = BooleanSchemaEmitter;

  public static override readonly factoryOptionsPosition = 0;

  /** Reads no argument of `pvl.boolean()`, and returns how its BooleanSchema is built from what every Schema holds. */
  public static readFactoryArgument(): (options: SchemaOptions) => BooleanSchema {
    return (options: SchemaOptions): BooleanSchema => new BooleanSchema(options);
  }
}
