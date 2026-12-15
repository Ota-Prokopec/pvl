// `pvl.symbol()`: a symbol, which reads only its `{ message }`, compiled
// by SymbolSchemaEmitter.
import { SymbolSchemaEmitter } from '../emitters/symbolSchemaEmitter.js';
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { Schema } from './schema.js';
import type { SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.symbol()` as read from source. Its factory takes only its
 * `{ message }`, which `readSchema` reads (ADR-0059).
 *
 * ```ts
 * SymbolSchema.readFactoryArgument()(options) // <SymbolSchema>, holding `options`
 * ```
 */
export class SymbolSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.SYMBOL;

  public static override readonly emitter = SymbolSchemaEmitter;

  /** Reads no argument of `pvl.symbol()`: `readSchema` reads its only one, its `{ message }`. Returns how its SymbolSchema is built from what every Schema holds. */
  public static readFactoryArgument(): (options: SchemaOptions) => SymbolSchema {
    return (options: SchemaOptions): SymbolSchema => new SymbolSchema(options);
  }
}
