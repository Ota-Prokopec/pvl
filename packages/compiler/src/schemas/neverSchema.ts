// `pvl.never()`, which accepts no value and reads no argument, compiled by
// NeverSchemaEmitter.
import { NeverSchemaEmitter } from '../emitters/neverSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.never()` as read from source. It reads no argument, so any it is
 * given is ignored.
 *
 * ```ts
 * NeverSchema.readFactoryArgument()(options) // <NeverSchema>, holding `options`
 * ```
 */
export class NeverSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.NEVER;

  public static override readonly emitter = NeverSchemaEmitter;

  /** Reads no argument of `pvl.never()`, and returns how its NeverSchema is built from what every Schema holds. */
  public static readFactoryArgument(): (options: SchemaOptions) => NeverSchema {
    return (options: SchemaOptions): NeverSchema => new NeverSchema(options);
  }
}
