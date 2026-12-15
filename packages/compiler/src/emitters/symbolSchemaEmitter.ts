// The code a `SymbolSchema` compiles to: its type check alone, as it has no
// Constraint and no Local Modifier, only the Shared Modifiers it inherits.
import { DEFAULT_MESSAGES } from '@pcvl/schema';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import type { EmittedCheck } from './types/emittedText.js';
import { emitTypeCheck } from './utils/emittedText.js';
import { js } from './utils/js.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';

export class SymbolSchemaEmitter extends ChainableSchemaEmitter {
  /** `typeof field0 !== "symbol"`, reporting `INVALID_TYPE`. */
  public static _emitBaseCheck({
    schema,
    target: { value, issuePath },
  }: EmitBaseCheckArgs): EmittedCheck {
    return emitTypeCheck({
      failsWhen: js`typeof ${value} !== "symbol"`,
      options: schema.factoryOptions,
      defaultMessage: DEFAULT_MESSAGES.symbolSchema.type,
      issuePath,
    });
  }
}
