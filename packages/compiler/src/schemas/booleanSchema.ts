// `pvl.boolean()`: a boolean, which reads only its `{ message }`, compiled
// by BooleanSchemaEmitter.
import { BooleanSchemaEmitter } from '../emitters/booleanSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.boolean()` as read from source. Its factory takes only its
 * `{ message }`, which `readSchema` reads (ADR-0060).
 *
 * ```ts
 * BooleanSchema.readFactoryArgument()(options) // <BooleanSchema>, holding `options`
 * ```
 */
export class BooleanSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.BOOLEAN;

  public static override readonly emitter = BooleanSchemaEmitter;

  /** Reads no argument of `pvl.boolean()`: `readSchema` reads its only one, its `{ message }`. Returns how its BooleanSchema is built from what every Schema holds. */
  public static readFactoryArgument(): (options: SchemaOptions) => BooleanSchema {
    return (options: SchemaOptions): BooleanSchema => new BooleanSchema(options);
  }
}
