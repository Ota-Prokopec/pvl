// The code a `RegexpSchema` compiles to: its slot check alone, as it has no
// Constraint and no Local Modifier, only the Shared Modifiers it inherits.
import { DEFAULT_MESSAGES } from '@pcvl/schema';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import type { EmittedCheck } from './types/emittedText.js';
import { emitSlotCheck } from './utils/emittedText.js';
import { js } from './utils/js.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';
import type { SchemaTypes, SpelledType } from '../spelledType/types.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';

export class RegexpSchemaEmitter extends ChainableSchemaEmitter {
  /** `RegExp`, the type `pvl.regexp()`'s Input and Output start as. */
  public static override _spellFactoryTypes(): SchemaTypes {
    const type: SpelledType = { text: 'RegExp', undefinedness: UNDEFINEDNESS.NEVER };
    return { input: type, output: type };
  }

  /**
   * Whether the `RegExp.prototype.source` getter throws on the value, which
   * has no `[[OriginalSource]]` slot then, reporting `INVALID_TYPE`:
   * inlined, as the emitted code imports nothing at runtime, as
   * `RegexpInterpretedSchema`'s `isRegexp` checks.
   */
  public static _emitBaseCheck({
    schema,
    target: { value, issuePath },
    scope,
  }: EmitBaseCheckArgs): EmittedCheck {
    return emitSlotCheck({
      local: scope.nextLocal('probe'),
      localType: 'string',
      probe: js`Reflect.get(RegExp.prototype, "source", ${value})`,
      slot: '[[OriginalSource]]',
      options: schema.factoryOptions,
      defaultMessage: DEFAULT_MESSAGES.regexpSchema.type,
      issuePath,
    });
  }
}
