// The code a `FunctionSchema` compiles to, one method per method of
// `FunctionInterpretedSchema` it mirrors: its Constraints on the declared
// parameter count, `fn.length`, held in its `postModifierSteps` table.
import {
  FUNCTION_SCHEMA_ISSUE_MESSAGE,
  type FunctionInterpretedSchema,
  ISSUE_CODE,
  type IssueCode,
} from '@pcvl/schema';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import { FUNCTION_ARGUMENT_MESSAGES } from './consts/argumentMessages.js';
import type { EmittedCheck } from './types/emittedText.js';
import type {
  EmitterArgs,
  EmitterMethodOf,
  ParameterTypesOf,
  PostModifierStepTable,
} from './types/methodTables.js';
import type { CheckingTarget, EmittedPostModifierStep } from './types/schemaParts.js';
import { emitArgument } from './utils/arguments.js';
import { emitCheck, emitTypeCheck } from './utils/emittedText.js';
import { js } from './utils/js.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';
import { emitConstraintIssue, emitDefaultMessage } from '../issue/utils.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import type { SchemaTypes, SpelledType } from '../spelledType/types.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';

/** What {@link emitCountCheck} writes a Constraint from: its target and arguments, the operator the parameter count fails against the bound under, and the Issue it reports then. */
type EmitCountCheckArgs = {
  target: CheckingTarget;
  args: EmitterArgs<Parameters<FunctionInterpretedSchema['min']>>;
  failsWhenOperator: '<' | '>' | '!==';
  code: IssueCode;
  method: keyof typeof FUNCTION_ARGUMENT_MESSAGES;
};

/**
 * A Constraint comparing the function's declared parameter count,
 * `fn.length`, with its bound, its default message the one `method`'s
 * argument message builds.
 *
 * ```ts
 * emitCountCheck({ target, args: [1], failsWhenOperator: '<', code: 'TOO_SMALL', method: 'min' })
 * // 'if (field0.length < 1) {\n  issues.push({ code: "TOO_SMALL", message: "Function must declare at least 1 parameter(s)", … });\n}'
 * ```
 */
const emitCountCheck = ({
  target: { value, issuePath },
  args: [count, options],
  failsWhenOperator,
  code,
  method,
}: EmitCountCheckArgs): EmittedPostModifierStep => ({
  check: emitCheck({
    failsWhen: js`${value}.length ${failsWhenOperator} ${emitArgument(count)}`,
    issue: emitConstraintIssue({
      code,
      path: issuePath,
      options,
      defaultMessage: emitDefaultMessage(FUNCTION_ARGUMENT_MESSAGES[method], count),
    }),
  }),
});

/** `.min(1)` → `field0.length < 1`, reporting `TOO_SMALL`. */
const min: EmitterMethodOf<FunctionInterpretedSchema['min']> = ({ target, args }) =>
  emitCountCheck({
    target,
    args,
    failsWhenOperator: '<',
    code: ISSUE_CODE.TOO_SMALL,
    method: 'min',
  });

/** `.max(2)` → `field0.length > 2`, reporting `TOO_BIG`. */
const max: EmitterMethodOf<FunctionInterpretedSchema['max']> = ({ target, args }) =>
  emitCountCheck({ target, args, failsWhenOperator: '>', code: ISSUE_CODE.TOO_BIG, method: 'max' });

/** `.length(1)` → `field0.length !== 1`, reporting `INVALID_LENGTH`. */
const length: EmitterMethodOf<FunctionInterpretedSchema['length']> = ({ target, args }) =>
  emitCountCheck({
    target,
    args,
    failsWhenOperator: '!==',
    code: ISSUE_CODE.INVALID_LENGTH,
    method: 'length',
  });

export class FunctionSchemaEmitter extends ChainableSchemaEmitter {
  public static override readonly postModifierSteps = {
    ...ChainableSchemaEmitter.postModifierSteps,
    min,
    max,
    length,
  } satisfies PostModifierStepTable;

  public static override readonly parameterTypes: ParameterTypesOf<FunctionInterpretedSchema> = {
    min: ['number', CHECK_OPTIONS_TYPE_STRING],
    max: ['number', CHECK_OPTIONS_TYPE_STRING],
    length: ['number', CHECK_OPTIONS_TYPE_STRING],
  };

  public static override readonly argumentMessages = FUNCTION_ARGUMENT_MESSAGES;

  /**
   * The type `pvl.function()`'s Input and Output start as, parenthesised so
   * a Modifier widening it (`| undefined`) widens the function type, not its
   * return type.
   *
   * ```ts
   * FunctionSchemaEmitter._spellFactoryTypes() // { input: { text: '((...args: unknown[]) => unknown)', undefinedness: 'NEVER' }, output: <the same> }
   * ```
   */
  public static override _spellFactoryTypes(): SchemaTypes {
    const type: SpelledType = {
      text: '((...args: unknown[]) => unknown)',
      undefinedness: UNDEFINEDNESS.NEVER,
    };
    return { input: type, output: type };
  }

  /** `typeof field0 !== "function"`, reporting `INVALID_TYPE`. */
  public static _emitBaseCheck({ target: { value, issuePath } }: EmitBaseCheckArgs): EmittedCheck {
    return emitTypeCheck({
      failsWhen: js`typeof ${value} !== "function"`,
      message: FUNCTION_SCHEMA_ISSUE_MESSAGE._checkType(),
      issuePath,
    });
  }
}
