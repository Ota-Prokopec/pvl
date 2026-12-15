// The code a `DateSchema` compiles to, one method per method of
// `DateInterpretedSchema` it mirrors: its Constraints, held in its
// `postModifierSteps` table, and `.coerce()`, its conversion, held in its
// `preModifierSteps` table. A Date argument is never a literal, so each
// Constraint's default message is built from its bound's `toISOString()`
// when the Issue is reported, as the interpreted path builds it.
import {
  DATE_SCHEMA_ISSUE_MESSAGE,
  type DateInterpretedSchema,
  ISSUE_CODE,
  type IssueCode,
} from '@pcvl/schema';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import type { EmittedCheck } from './types/emittedText.js';
import type {
  EmitterArgs,
  EmitterMethodOf,
  ParameterTypesOf,
  PostModifierStepTable,
  PreModifierStepTable,
} from './types/methodTables.js';
import type { EmittedPostModifierStep, EmittedPreModifierStep } from './types/schemaParts.js';
import { RuntimeArgument } from '../runtimeArgument/runtimeArgument.js';
import { emitCoerceToDate } from './utils/coercions.js';
import { emitCheck, emitSlotCheck, emitTypeCheck } from './utils/emittedText.js';
import { js } from './utils/js.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';
import { emitConstraintIssue, emitMessageAroundValue } from '../issue/utils.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import type { SchemaTypes, SpelledType } from '../spelledType/types.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import type { CheckingTarget } from './types/schemaParts.js';

/** What {@link emitBoundCheck} writes a Constraint from: its target and arguments, the operator its value's time value passes against the bound's under, and the Issue it reports otherwise. */
type EmitBoundCheckArgs = {
  target: CheckingTarget;
  args: EmitterArgs<Parameters<DateInterpretedSchema['min']>>;
  passesWhenOperator: '>=' | '<=' | '===';
  code: IssueCode;
  messageOf: (isoString: string) => string;
};

/**
 * A Constraint comparing the value's time value with its bound's, its
 * default message naming the bound's `toISOString()`.
 *
 * ```ts
 * emitBoundCheck({ target, args: [<the 1st Runtime Argument>], passesWhenOperator: '>=', code: 'TOO_SMALL', messageOf })
 * // 'if (!((field0 as Date).getTime() >= this.arg0.getTime())) {\n  issues.push({ …, message: `Date must be … ${this.arg0.toISOString()}`, … });\n}'
 * ```
 */
const emitBoundCheck = ({
  target: { value, issuePath },
  args: [bound, options],
  passesWhenOperator,
  code,
  messageOf,
}: EmitBoundCheckArgs): EmittedPostModifierStep => {
  // A Date is never written as a literal, so the bound is always a Runtime Argument.
  // Negated as the interpreted check is written, so an invalid bound's `NaN` fails every value too.
  const boundReading = RuntimeArgument.assert(bound).emitReading();
  return {
    check: emitCheck({
      failsWhen: js`!((${value} as Date).getTime() ${passesWhenOperator} ${boundReading}.getTime())`,
      issue: emitConstraintIssue({
        code,
        path: issuePath,
        options,
        defaultMessage: emitMessageAroundValue(messageOf, js`${boundReading}.toISOString()`),
      }),
    }),
  };
};

/** `.min(EARLIEST)` → `!((field0 as Date).getTime() >= this.arg0.getTime())`, reporting `TOO_SMALL`. */
const min: EmitterMethodOf<DateInterpretedSchema['min']> = ({ target, args }) =>
  emitBoundCheck({
    target,
    args,
    passesWhenOperator: '>=',
    code: ISSUE_CODE.TOO_SMALL,
    messageOf: DATE_SCHEMA_ISSUE_MESSAGE.min,
  });

/** `.max(LATEST)` → `!((field0 as Date).getTime() <= this.arg0.getTime())`, reporting `TOO_BIG`. */
const max: EmitterMethodOf<DateInterpretedSchema['max']> = ({ target, args }) =>
  emitBoundCheck({
    target,
    args,
    passesWhenOperator: '<=',
    code: ISSUE_CODE.TOO_BIG,
    messageOf: DATE_SCHEMA_ISSUE_MESSAGE.max,
  });

/** `.exact(EPOCH)` → `!((field0 as Date).getTime() === this.arg0.getTime())`, reporting `INVALID_VALUE`. */
const exact: EmitterMethodOf<DateInterpretedSchema['exact']> = ({ target, args }) =>
  emitBoundCheck({
    target,
    args,
    passesWhenOperator: '===',
    code: ISSUE_CODE.INVALID_VALUE,
    messageOf: DATE_SCHEMA_ISSUE_MESSAGE.exact,
  });

/** `.coerce()` → `field0 = new Date(field0)` for a string or a number, as `coerceToDate` converts. */
const coerce: EmitterMethodOf<DateInterpretedSchema['coerce'], EmittedPreModifierStep> = ({
  target,
}) => ({
  coercion: emitCoerceToDate(target.value),
});

export class DateSchemaEmitter extends ChainableSchemaEmitter {
  public static override readonly preModifierSteps = {
    ...ChainableSchemaEmitter.preModifierSteps,
    coerce,
  } satisfies PreModifierStepTable;

  public static override readonly postModifierSteps = {
    ...ChainableSchemaEmitter.postModifierSteps,
    min,
    max,
    exact,
  } satisfies PostModifierStepTable;

  public static override readonly parameterTypes: ParameterTypesOf<DateInterpretedSchema> = {
    min: ['Date', CHECK_OPTIONS_TYPE_STRING],
    max: ['Date', CHECK_OPTIONS_TYPE_STRING],
    exact: ['Date', CHECK_OPTIONS_TYPE_STRING],
  };

  /** `Date`, the type `pvl.date()`'s Input and Output start as. */
  public static override _spellFactoryTypes(): SchemaTypes {
    const type: SpelledType = { text: 'Date', undefinedness: UNDEFINEDNESS.NEVER };
    return { input: type, output: type };
  }

  /**
   * The value's time value read with `Date.prototype.getTime`, which throws
   * for anything without a `[[DateValue]]` slot, reporting `INVALID_TYPE`
   * then and `INVALID_VALUE` for an invalid Date's `NaN`, as `_checkType`
   * does. Read into a local `Scope` names.
   *
   * ```ts
   * DateSchemaEmitter._emitBaseCheck({ target: { value: 'field0', … }, scope })
   * // 'let time0: number | undefined;\ntry { … } catch { … }\nif (time0 === undefined) { … } else if (Number.isNaN(time0)) { … }'
   * ```
   */
  public static _emitBaseCheck({
    target: { value, issuePath },
    scope,
  }: EmitBaseCheckArgs): EmittedCheck {
    const time = scope.nextLocal('time');
    return emitSlotCheck({
      local: time,
      localType: 'number',
      probe: js`Date.prototype.getTime.call(${value})`,
      slot: '[[DateValue]]',
      message: DATE_SCHEMA_ISSUE_MESSAGE._checkType(),
      issuePath,
      elseCheck: emitTypeCheck({
        failsWhen: js`Number.isNaN(${time})`,
        message: DATE_SCHEMA_ISSUE_MESSAGE.invalidDate(),
        issuePath,
        issueCode: ISSUE_CODE.INVALID_VALUE,
      }),
    });
  }
}
