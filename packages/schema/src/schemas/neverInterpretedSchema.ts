import { DEFAULT_MESSAGES } from '../consts.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { CheckOptions, InterpretedSchemaKind } from '../types.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

interface NeverInterpretedSchemaKind extends InterpretedSchemaKind<
  NeverInterpretedSchema<unknown, unknown>
> {
  readonly type: NeverInterpretedSchema<this['Input'], this['Output']>;
}

/**
 * Accepts no value at all. Build one with `pvl.never()`.
 *
 * Its Shared Modifiers are what make it useful: `.optional()` makes it the
 * schema of `undefined` alone, `.nullable()` the schema of `null` alone, and
 * both chained accept either. It has no check methods of its own and no
 * `.coerce()`, and a `.default()` always fails, since the default is
 * validated like any value.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * pvl.never().validate('x'); // { issues: [{ code: 'INVALID_TYPE', ... }] }
 * pvl.never().optional().validate(undefined); // { value: undefined }
 * pvl.never().nullable().validate(null); // { value: null }
 * ```
 */
export class NeverInterpretedSchema<
  Input = never,
  Output = never,
> extends ChainableInterpretedSchema<Input, Output> {
  /** @internal */
  declare readonly '~kind': NeverInterpretedSchemaKind;

  /** @internal */
  constructor(options?: CheckOptions) {
    super(options);
  }

  /** @internal */
  _checkType(_value: unknown, path: ReadonlyArray<PropertyKey>): Result<never> {
    return {
      issues: [
        new Issue(
          ISSUE_CODE.INVALID_TYPE,
          path,
          this._pickBaseCheckMessage(DEFAULT_MESSAGES.neverSchema.type),
        ),
      ],
    };
  }
}
