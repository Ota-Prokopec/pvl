// `pvl.any()`: every value, which reads no argument, compiled by
// AnySchemaEmitter.
import { AnySchemaEmitter } from '../emitters/anySchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.any()` as read from source. It reads no argument, so any it is
 * given is ignored.
 *
 * ```ts
 * AnySchema.readFactoryArgument()(options) // <AnySchema>, holding `options`
 * ```
 */
export class AnySchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.ANY;

  public static override readonly emitter = AnySchemaEmitter;

  public static override readonly factoryOptionsPosition = undefined;

  /** Reads no argument of `pvl.any()`, and returns how its AnySchema is built from what every Schema holds. */
  public static readFactoryArgument(): (options: SchemaOptions) => AnySchema {
    return (options: SchemaOptions): AnySchema => new AnySchema(options);
  }
}
