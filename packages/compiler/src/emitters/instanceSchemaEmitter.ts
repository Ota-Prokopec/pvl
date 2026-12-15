// The code an `InstanceSchema` compiles to: its `instanceof` check against
// its class, a Runtime Argument the Compiled Schema's constructor takes, as
// it has no Constraint and no Local Modifier. The class is never a literal,
// so its failure message is built from the class's `name` when the Issue is
// reported, as the interpreted path builds it.
import { INSTANCE_SCHEMA_ISSUE_MESSAGE, ISSUE_CODE } from '@pcvl/schema';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import type { EmittedCheck } from './types/emittedText.js';
import type { SpellTypesArgs } from './types/hookArgs.js';
import { emitCheck } from './utils/emittedText.js';
import { js } from './utils/js.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';
import { emitConstraintIssue, emitMessageAroundValue } from '../issue/utils.js';
import type { RuntimeArgument } from '../runtimeArgument/runtimeArgument.js';
import type { InstanceSchema } from '../schemas/instanceSchema.js';
import type { SchemaTypes, SpelledParameterType, SpelledType } from '../spelledType/types.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';

/**
 * The type parameter a Compiled Schema is generic in for the instance type
 * of the class `pvl.instance()` is passed, its Input and Output.
 *
 * ```ts
 * spellInstanceTypeParameterName(<Runtime Argument User, the 1st>) // 'TArg0Instance'
 * ```
 */
const spellInstanceTypeParameterName = ({ index }: RuntimeArgument): string =>
  `TArg${String(index)}Instance`;

export class InstanceSchemaEmitter extends ChainableSchemaEmitter {
  /**
   * The class's type, passed to `pvl.instance()`, as a constructor of the
   * type parameter it names, which the root's Compiled Schema declares, so
   * TypeScript infers the instance type from the class, an abstract one
   * included.
   *
   * ```ts
   * InstanceSchemaEmitter._spellFactoryParameterTypes({ schema: <pvl.instance(User)> })
   * // [{ text: 'abstract new (...args: never) => TArg0Instance', typeParameter: 'TArg0Instance = unknown' }]
   * ```
   */
  public static override _spellFactoryParameterTypes({
    schema,
  }: SpellTypesArgs<InstanceSchema>): ReadonlyArray<SpelledParameterType> {
    const typeParameterName = spellInstanceTypeParameterName(schema.classArgument);
    return [
      {
        text: `abstract new (...args: never) => ${typeParameterName}`,
        typeParameter: `${typeParameterName} = unknown`,
      },
    ];
  }

  /** The class's instance type, its type parameter, which `pvl.instance()`'s Input and Output start as. */
  public static override _spellFactoryTypes({
    schema,
  }: SpellTypesArgs<InstanceSchema>): SchemaTypes {
    const type: SpelledType = {
      text: spellInstanceTypeParameterName(schema.classArgument),
      undefinedness: UNDEFINEDNESS.NEVER,
    };
    return { input: type, output: type };
  }

  /** `!(field0 instanceof this.arg0)`, reporting `INVALID_TYPE` with a message naming `this.arg0.name`. */
  public static _emitBaseCheck({
    schema,
    target: { value, issuePath },
  }: EmitBaseCheckArgs<InstanceSchema>): EmittedCheck {
    const classReading = schema.classArgument.emitReading();
    return emitCheck({
      failsWhen: js`!(${value} instanceof ${classReading})`,
      issue: emitConstraintIssue({
        code: ISSUE_CODE.INVALID_TYPE,
        path: issuePath,
        options: undefined,
        defaultMessage: emitMessageAroundValue(
          INSTANCE_SCHEMA_ISSUE_MESSAGE._checkType,
          js`${classReading}.name`,
        ),
      }),
    });
  }
}
