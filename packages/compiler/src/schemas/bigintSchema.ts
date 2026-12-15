// `pvl.bigint()`: a bigint, which reads only its `{ message }`, compiled
// by BigintSchemaEmitter.
import { BigintSchemaEmitter } from '../emitters/bigintSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.bigint()` as read from source. Its factory takes only its
 * `{ message }`, which `readSchema` reads (ADR-0059).
 *
 * ```ts
 * BigintSchema.readFactoryArgument()(options) // <BigintSchema>, holding `options`
 * ```
 */
export class BigintSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.BIGINT;

  public static override readonly emitter = BigintSchemaEmitter;

  /** Reads no argument of `pvl.bigint()`: `readSchema` reads its only one, its `{ message }`. Returns how its BigintSchema is built from what every Schema holds. */
  public static readFactoryArgument(): (options: SchemaOptions) => BigintSchema {
    return (options: SchemaOptions): BigintSchema => new BigintSchema(options);
  }
}
