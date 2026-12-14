import { coerceToString } from '../coercions.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { CheckOptions, InterpretedSchemaKind, RetypedSchema } from '../types.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

/**
 * The default message of every Issue `StringInterpretedSchema` reports, keyed by the method
 * that reports it. Each is a fixed text naming no configured value, which
 * `@pcvl/compiler` writes into a Compiled Schema as a literal.
 *
 * @internal
 */
export const STRING_SCHEMA_ISSUE_MESSAGE = {
  _checkType: 'Expected string',
  min: 'String is too short',
  max: 'String is too long',
  length: 'String has the wrong length',
};

interface StringInterpretedSchemaKind extends InterpretedSchemaKind<
  StringInterpretedSchema<unknown, unknown>
> {
  readonly type: StringInterpretedSchema<this['Input'], this['Output']>;
}

/**
 * Accepts a JavaScript `string`, with optional length constraints. Build one
 * with `pvl.string()`.
 *
 * Constraints are checked in the order they were chained, once the value is a
 * string, and every one that fails is reported — not just the first.
 *
 * Constraints and the shared modifiers chain in any order — a constraint
 * keeps whatever modifiers were already applied.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * const username = pvl.string().min(3).max(20);
 *
 * username.validate('ada'); // { value: 'ada' }
 * username.validate('ad'); // { issues: [{ code: 'TOO_SMALL', ... }] }
 * username.validate(42); // { issues: [{ code: 'INVALID_TYPE', ... }] }
 * ```
 */
export class StringInterpretedSchema<
  Input = string,
  Output = string,
> extends ChainableInterpretedSchema<Input, Output> {
  /** @internal */
  declare readonly '~kind': StringInterpretedSchemaKind;

  /** @internal */
  constructor() {
    super();
  }

  /**
   * Requires at least `minLength` characters. The comparison is on
   * `String.prototype.length`, i.e. UTF-16 code units.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const password = pvl.string().min(8, { message: 'too short' });
   *
   * password.validate('hunter2'); // { issues: [{ code: 'TOO_SMALL', message: 'too short' }] }
   * ```
   */
  min(minLength: number, options?: CheckOptions): this {
    return this._withPostModifier<string, string>({
      fn: (value, path) => {
        return value.length >= minLength
          ? null
          : {
              issues: [
                new Issue(
                  ISSUE_CODE.TOO_SMALL,
                  path,
                  options?.message ?? STRING_SCHEMA_ISSUE_MESSAGE.min,
                ),
              ],
            };
      },
    });
  }

  /**
   * Requires at most `maxLength` characters.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const tweet = pvl.string().max(280);
   *
   * tweet.validate('x'.repeat(281)); // { issues: [{ code: 'TOO_BIG', ... }] }
   * ```
   */
  max(maxLength: number, options?: CheckOptions): this {
    return this._withPostModifier<string, string>({
      fn: (value, path) => {
        return value.length <= maxLength
          ? null
          : {
              issues: [
                new Issue(
                  ISSUE_CODE.TOO_BIG,
                  path,
                  options?.message ?? STRING_SCHEMA_ISSUE_MESSAGE.max,
                ),
              ],
            };
      },
    });
  }

  /**
   * Requires exactly `exactLength` characters.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const countryCode = pvl.string().length(2);
   *
   * countryCode.validate('CZ'); // { value: 'CZ' }
   * countryCode.validate('CZE'); // { issues: [{ code: 'INVALID_LENGTH', ... }] }
   * ```
   */
  length(exactLength: number, options?: CheckOptions): this {
    return this._withPostModifier<string, string>({
      fn: (value, path) => {
        return value.length === exactLength
          ? null
          : {
              issues: [
                new Issue(
                  ISSUE_CODE.INVALID_LENGTH,
                  path,
                  options?.message ?? STRING_SCHEMA_ISSUE_MESSAGE.length,
                ),
              ],
            };
      },
    });
  }

  /**
   * Converts the raw input with `String()` before the type check, so any
   * value can satisfy this schema: `42` becomes `'42'`.
   *
   * It runs where it is chained among `.optional()` and `.nullable()`:
   * `pvl.string().coerce().optional()` turns `undefined` into `'undefined'`,
   * while `pvl.string().optional().coerce()` accepts `undefined` as it is.
   * Constraints always run after the type check, so chaining it after them is
   * fine.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const pin = pvl.string().length(4).coerce();
   *
   * pin.validate(1234); // { value: '1234' }
   * pin.validate(12); // { issues: [{ code: 'INVALID_LENGTH', ... }] }
   * ```
   */
  coerce(): RetypedSchema<this, unknown, Output> {
    return this._withPreModifier<unknown, unknown>({
      fn: (value) => {
        return { value: coerceToString(value) };
      },
    }) as unknown as RetypedSchema<this, unknown, Output>;
  }

  /** @internal */
  _checkType(value: unknown, path: ReadonlyArray<PropertyKey>): Result<string> {
    if (typeof value !== 'string') {
      return {
        issues: [new Issue(ISSUE_CODE.INVALID_TYPE, path, STRING_SCHEMA_ISSUE_MESSAGE._checkType)],
      };
    }
    return { value };
  }
}
