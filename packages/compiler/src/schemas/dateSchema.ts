// `pvl.date()`: a valid Date, which reads only its `{ message }`, compiled
// by DateSchemaEmitter.
import { DateSchemaEmitter } from '../emitters/dateSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.date()` as read from source. Its factory takes only its
 * `{ message }`, which `readSchema` reads (ADR-0059).
 *
 * ```ts
 * DateSchema.readFactoryArgument()(options) // <DateSchema>, holding `options`
 * ```
 */
export class DateSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.DATE;

  public static override readonly emitter = DateSchemaEmitter;

  /** Reads no argument of `pvl.date()`: `readSchema` reads its only one, its `{ message }`. Returns how its DateSchema is built from what every Schema holds. */
  public static readFactoryArgument(): (options: SchemaOptions) => DateSchema {
    return (options: SchemaOptions): DateSchema => new DateSchema(options);
  }
}
