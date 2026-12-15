// `pvl.number()`: a number, which reads only its `{ message }`, compiled
// by NumberSchemaEmitter.
import { NumberSchemaEmitter } from '../emitters/numberSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.number()` as read from source. Its factory takes only its
 * `{ message }`, which `readSchema` reads (ADR-0059).
 *
 * ```ts
 * NumberSchema.readFactoryArgument()(options) // <NumberSchema>, holding `options`
 * ```
 */
export class NumberSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.NUMBER;

  public static override readonly emitter = NumberSchemaEmitter;

  /** Reads no argument of `pvl.number()`: `readSchema` reads its only one, its `{ message }`. Returns how its NumberSchema is built from what every Schema holds. */
  public static readFactoryArgument(): (options: SchemaOptions) => NumberSchema {
    return (options: SchemaOptions): NumberSchema => new NumberSchema(options);
  }
}
