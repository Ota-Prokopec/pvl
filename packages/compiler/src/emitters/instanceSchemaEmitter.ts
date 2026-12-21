// The code an `InstanceSchema` compiles to: its `instanceof` check against
// its class, a Runtime Argument the Compiled Schema's constructor takes, as
// it has no Constraint and no Local Modifier.
import { DEFAULT_MESSAGES } from '@pcvl/schema';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import type { EmittedCheck } from './types/emittedText.js';
import type { SpellTypesArgs } from './types/hookArgs.js';
import { emitTypeCheck } from './utils/emittedText.js';
import { js } from './utils/js.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';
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
export const spellInstanceTypeParameterName = ({ index }: RuntimeArgument): string =>
  `TArg${String(index)}Instance`;

export class InstanceSchemaEmitter extends ChainableSchemaEmitter {
  /**
   * The class's type, passed to `pvl.instance()`, as a constructor of the
   * type parameter it names, which the root's Compiled Schema declares, so
   * TypeScript infers the instance type from the class, an abstract one
   * included, then its `{ message }`'s, as Check Options.
   *
   * ```ts
   * InstanceSchemaEmitter._spellFactoryParameterTypes({ schema: <pvl.instance(User)> })
   * // [{ text: 'abstract new (...args: never) => TArg0Instance', typeParameter: 'TArg0Instance = unknown' }, '{ message?: string } | undefined']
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
      CHECK_OPTIONS_TYPE_STRING,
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

  /** `!(field0 instanceof this.arg0)`, reporting `INVALID_TYPE`. */
  public static _emitBaseCheck({
    schema,
    target: { value, issuePath },
  }: EmitBaseCheckArgs<InstanceSchema>): EmittedCheck {
    return emitTypeCheck({
      failsWhen: js`!(${value} instanceof ${schema.classArgument.emitReading()})`,
      options: schema.factoryOptions,
      defaultMessage: DEFAULT_MESSAGES.instanceSchema.type,
      issuePath,
    });
  }
}
