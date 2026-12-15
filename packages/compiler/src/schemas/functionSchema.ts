// `pvl.function()`: any callable, which reads only its `{ message }`, compiled
// by FunctionSchemaEmitter.
import { FunctionSchemaEmitter } from '../emitters/functionSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.function()` as read from source. Its factory takes only its
 * `{ message }`, which `readSchema` reads (ADR-0059).
 *
 * ```ts
 * FunctionSchema.readFactoryArgument()(options) // <FunctionSchema>, holding `options`
 * ```
 */
export class FunctionSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.FUNCTION;

  public static override readonly emitter = FunctionSchemaEmitter;

  /** Reads no argument of `pvl.function()`: `readSchema` reads its only one, its `{ message }`. Returns how its FunctionSchema is built from what every Schema holds. */
  public static readFactoryArgument(): (options: SchemaOptions) => FunctionSchema {
    return (options: SchemaOptions): FunctionSchema => new FunctionSchema(options);
  }
}
