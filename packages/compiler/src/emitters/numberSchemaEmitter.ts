// The code a `NumberSchema` compiles to, one method per method of
// `NumberInterpretedSchema` it mirrors: its Constraints, held in its
// `postModifierSteps` table, and `.coerce()`, its conversion, held in its
// `preModifierSteps` table.
import { ISSUE_CODE, DEFAULT_MESSAGES, type NumberInterpretedSchema } from '@pcvl/schema';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import type { EmittedCheck } from './types/emittedText.js';
import type {
  EmitterMethodOf,
  ParameterTypesOf,
  PostModifierStepTable,
  PreModifierStepTable,
} from './types/methodTables.js';
import type { EmittedPreModifierStep } from './types/schemaParts.js';
import { emitArgument } from './utils/arguments.js';
import { emitCoerceToNumber } from './utils/coercions.js';
import { emitCheck, emitTypeCheck } from './utils/emittedText.js';
import { js } from './utils/js.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';
import { emitConstraintIssue } from '../issue/utils.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';

/** `.min(0)` → `field0 < 0`, reporting `TOO_SMALL`. */
const min: EmitterMethodOf<NumberInterpretedSchema['min']> = ({
  target: { value, issuePath },
  args: [minValue, options],
}) => ({
  check: emitCheck({
    failsWhen: js`${value} < ${emitArgument(minValue)}`,
    issue: emitConstraintIssue({
      code: ISSUE_CODE.TOO_SMALL,
      path: issuePath,
      options,
      defaultMessage: DEFAULT_MESSAGES.numberSchema.min,
    }),
  }),
});

/** `.max(9)` → `field0 > 9`, reporting `TOO_BIG`. */
const max: EmitterMethodOf<NumberInterpretedSchema['max']> = ({
  target: { value, issuePath },
  args: [maxValue, options],
}) => ({
  check: emitCheck({
    failsWhen: js`${value} > ${emitArgument(maxValue)}`,
    issue: emitConstraintIssue({
      code: ISSUE_CODE.TOO_BIG,
      path: issuePath,
      options,
      defaultMessage: DEFAULT_MESSAGES.numberSchema.max,
    }),
  }),
});

/** `.int()` → `!Number.isInteger(field0)`, reporting `NOT_INTEGER`. */
const int: EmitterMethodOf<NumberInterpretedSchema['int']> = ({
  target: { value, issuePath },
  args: [options],
}) => ({
  check: emitCheck({
    failsWhen: js`!Number.isInteger(${value})`,
    issue: emitConstraintIssue({
      code: ISSUE_CODE.NOT_INTEGER,
      path: issuePath,
      options,
      defaultMessage: DEFAULT_MESSAGES.numberSchema.int,
    }),
  }),
});

/** `.coerce()` → `field0 = Number(field0)` for a string or a boolean, as `coerceToNumber` converts. */
const coerce: EmitterMethodOf<NumberInterpretedSchema['coerce'], EmittedPreModifierStep> = ({
  target,
}) => ({
  coercion: emitCoerceToNumber(target.value),
});

export class NumberSchemaEmitter extends ChainableSchemaEmitter {
  public static override readonly preModifierSteps = {
    ...ChainableSchemaEmitter.preModifierSteps,
    coerce,
  } satisfies PreModifierStepTable;

  public static override readonly postModifierSteps = {
    ...ChainableSchemaEmitter.postModifierSteps,
    min,
    max,
    int,
  } satisfies PostModifierStepTable;

  public static override readonly parameterTypes: ParameterTypesOf<NumberInterpretedSchema> = {
    min: ['number', CHECK_OPTIONS_TYPE_STRING],
    max: ['number', CHECK_OPTIONS_TYPE_STRING],
    int: [CHECK_OPTIONS_TYPE_STRING],
  };

  /** `typeof field0 !== "number" || Number.isNaN(field0)`, reporting `INVALID_TYPE`. */
  public static _emitBaseCheck({
    schema,
    target: { value, issuePath },
  }: EmitBaseCheckArgs): EmittedCheck {
    return emitTypeCheck({
      failsWhen: js`typeof ${value} !== "number" || Number.isNaN(${value})`,
      options: schema.factoryOptions,
      defaultMessage: DEFAULT_MESSAGES.numberSchema.type,
      issuePath,
    });
  }
}
