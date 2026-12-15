// `pvl.regexp()`: a RegExp, which reads no argument, compiled by
// RegexpSchemaEmitter.
import { RegexpSchemaEmitter } from '../emitters/regexpSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.regexp()` as read from source. It reads no argument, so any it is
 * given is ignored.
 *
 * ```ts
 * RegexpSchema.readFactoryArgument()(options) // <RegexpSchema>, holding `options`
 * ```
 */
export class RegexpSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.REGEXP;

  public static override readonly emitter = RegexpSchemaEmitter;

  /** Reads no argument of `pvl.regexp()`, and returns how its RegexpSchema is built from what every Schema holds. */
  public static readFactoryArgument(): (options: SchemaOptions) => RegexpSchema {
    return (options: SchemaOptions): RegexpSchema => new RegexpSchema(options);
  }
}
