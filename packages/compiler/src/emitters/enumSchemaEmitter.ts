// The code an `EnumSchema` compiles to: its membership check, as it has no
// Constraint.
import { DEFAULT_MESSAGES, ISSUE_CODE } from '@pcvl/schema';
import type { EnumSchema } from '../schemas/enumSchema.js';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import type { EmittedCheck } from './types/emittedText.js';
import type { SpellTypesArgs } from './types/hookArgs.js';
import { emitTypeCheck } from './utils/emittedText.js';
import { js } from './utils/js.js';
import { emitLiteral, spellLiteralType } from './utils/literal.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';
import type { SchemaTypes, SpelledType } from '../spelledType/types.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';

export class EnumSchemaEmitter extends ChainableSchemaEmitter {
  /**
   * `pvl.enum(['A', 'B'])` → `field0 !== "A" && field0 !== "B"`, reporting
   * `INVALID_VALUE`.
   */
  public static _emitBaseCheck({
    target: { value, issuePath },
    schema,
  }: EmitBaseCheckArgs<EnumSchema>): EmittedCheck {
    return emitTypeCheck({
      failsWhen: schema.members
        .map((member) => js`${value} !== ${emitLiteral(member)}`)
        .join(' && '),
      options: schema.factoryOptions,
      defaultMessage: DEFAULT_MESSAGES.enumSchema.type,
      issuePath,
      issueCode: ISSUE_CODE.INVALID_VALUE,
    });
  }

  /**
   * The union of the members' types.
   *
   * ```ts
   * EnumSchemaEmitter._spellFactoryTypes({ schema: <pvl.enum(['A', 'B'])> }) // { input: { text: '"A" | "B"', undefinedness: 'NEVER' }, output: <the same> }
   * ```
   */
  public static override _spellFactoryTypes({ schema }: SpellTypesArgs<EnumSchema>): SchemaTypes {
    const type: SpelledType = {
      text: schema.members.map((member) => spellLiteralType(member)).join(' | '),
      undefinedness: UNDEFINEDNESS.NEVER,
    };
    return { input: type, output: type };
  }
}
