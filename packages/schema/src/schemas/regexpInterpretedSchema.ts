import { DEFAULT_MESSAGES } from '../consts.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { CheckOptions, InterpretedSchemaKind } from '../types.js';
import { isRegexp } from './isRegexp.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

interface RegexpInterpretedSchemaKind extends InterpretedSchemaKind<
  RegexpInterpretedSchema<unknown, unknown>
> {
  readonly type: RegexpInterpretedSchema<this['Input'], this['Output']>;
}

/**
 * Accepts a JavaScript `RegExp`, from any realm, handing back the same
 * instance. Build one with `pvl.regexp()`.
 *
 * A RegExp is recognised by its internal `[[OriginalSource]]` slot (the
 * `RegExp.prototype.source` getter called on it), never by its prototype or
 * `Symbol.match`, so a RegExp from an iframe or `vm` passes, while a
 * duck-typed object, an object inheriting from `RegExp.prototype` and a
 * Proxy of a RegExp fail `INVALID_TYPE`. `RegExp.prototype` itself passes,
 * as the getter special-cases it. Nothing is said about the pattern's
 * safety (ReDoS). There are no Constraints and no `.coerce()`.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * pvl.regexp().validate(/\d+/u); // { value: /\d+/u }
 * pvl.regexp().validate('\\d+'); // { issues: [{ code: 'INVALID_TYPE', ... }] }
 * ```
 */
export class RegexpInterpretedSchema<
  Input = RegExp,
  Output = RegExp,
> extends ChainableInterpretedSchema<Input, Output> {
  /** @internal */
  declare readonly '~kind': RegexpInterpretedSchemaKind;

  /** @internal */
  constructor(options?: CheckOptions) {
    super(options);
  }

  /** @internal */
  _checkType(value: unknown, path: ReadonlyArray<PropertyKey>): Result<RegExp> {
    if (!isRegexp(value)) {
      return {
        issues: [
          new Issue(
            ISSUE_CODE.INVALID_TYPE,
            path,
            this._pickBaseCheckMessage(DEFAULT_MESSAGES.regexpSchema.type),
          ),
        ],
      };
    }
    return { value };
  }
}
