// How a spelled type is widened by the Modifiers chained onto its Schema.
import { PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM } from '@pcvl/schema';
import { UNDEFINEDNESS } from './enums.js';
import type { SchemaModifierCall } from '../schemas/types/modifierCall.js';
import type { SpelledType } from './types.js';

/**
 * `type` with `| undefined` or `| null` added for each of `calls` naming
 * one of `undefinedMethodNames` or `.nullable()`, in chain order, admitting
 * `undefined` once one of `undefinedMethodNames` is.
 */
export const widenBy = (
  undefinedMethodNames: ReadonlyArray<string>,
  type: SpelledType,
  calls: ReadonlyArray<SchemaModifierCall>,
): SpelledType => {
  return calls.reduce(
    (widened, call): SpelledType =>
      undefinedMethodNames.includes(call.name)
        ? { text: `${widened.text} | undefined`, undefinedness: UNDEFINEDNESS.ALWAYS }
        : call.name === PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM.NULLABLE
          ? { ...widened, text: `${widened.text} | null` }
          : widened,
    type,
  );
};

/**
 * An Output `type` with `| undefined` or `| null` added for each
 * `.optional()` and `.nullable()` in `calls`, in chain order, admitting
 * `undefined` once an `.optional()` is.
 *
 * ```ts
 * widenOutputType({ text: 'string', undefinedness: 'NEVER' }, [nullable(), optional()]) // { text: 'string | null | undefined', undefinedness: 'ALWAYS' }
 * widenOutputType({ text: 'string', undefinedness: 'NEVER' }, [min(3)])                 // { text: 'string', undefinedness: 'NEVER' }
 * widenOutputType({ text: 'string', undefinedness: 'NEVER' }, [default('x')])           // { text: 'string', undefinedness: 'NEVER' }
 * ```
 */
export const widenOutputType = (
  type: SpelledType,
  calls: ReadonlyArray<SchemaModifierCall>,
): SpelledType => widenBy([PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM.OPTIONAL], type, calls);

/**
 * An Input `type` widened as {@link widenOutputType} widens an Output, and
 * with `| undefined` added for each `.default()` too, which accepts it.
 *
 * ```ts
 * widenInputType({ text: 'string', undefinedness: 'NEVER' }, [default('x')]) // { text: 'string | undefined', undefinedness: 'ALWAYS' }
 * ```
 */
export const widenInputType = (
  type: SpelledType,
  calls: ReadonlyArray<SchemaModifierCall>,
): SpelledType =>
  widenBy(
    [PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM.OPTIONAL, PVL_SCHEMA_MODIFIER_METHOD_NAMES_ENUM.DEFAULT],
    type,
    calls,
  );
