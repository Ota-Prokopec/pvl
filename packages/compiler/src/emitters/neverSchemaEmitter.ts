// The code a `NeverSchema` compiles to: a base check that always fails, as
// it has no Constraint and no Local Modifier, only the Shared Modifiers it
// inherits, whose `.optional()` and `.nullable()` accept before it runs.
import { DEFAULT_MESSAGES } from '@pcvl/schema';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import type { EmittedCheck } from './types/emittedText.js';
import { emitTypeCheck } from './utils/emittedText.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';

export class NeverSchemaEmitter extends ChainableSchemaEmitter {
  /** `if (true)`, reporting `INVALID_TYPE` for every value that reaches it. */
  public static _emitBaseCheck({ schema, target: { issuePath } }: EmitBaseCheckArgs): EmittedCheck {
    return emitTypeCheck({
      failsWhen: 'true',
      options: schema.factoryOptions,
      defaultMessage: DEFAULT_MESSAGES.neverSchema.type,
      issuePath,
    });
  }
}
