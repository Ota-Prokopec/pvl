import { coerceToDate } from '../coercions.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { CheckOptions, InterpretedSchemaKind, RetypedSchema } from '../types.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

/**
 * The default message of every Issue `DateInterpretedSchema` reports, keyed by the method
 * that reports it. `@pcvl/compiler` calls the same functions to write
 * each message into a Compiled Schema.
 *
 * @internal
 */
export const DATE_SCHEMA_ISSUE_MESSAGE = {
  _checkType: (): string => 'Expected date',
  invalidDate: (): string => 'Invalid date',
  // Each takes its bound's `toISOString()`, which a Compiled Schema reads
  // when it reports the Issue, as a Date argument is never a literal.
  min: (minIsoString: string): string => `Date must be greater than or equal to ${minIsoString}`,
  max: (maxIsoString: string): string => `Date must be less than or equal to ${maxIsoString}`,
  exact: (isoString: string): string => `Date must be exactly ${isoString}`,
} as const;

interface DateInterpretedSchemaKind extends InterpretedSchemaKind<
  DateInterpretedSchema<unknown, unknown>
> {
  readonly type: DateInterpretedSchema<this['Input'], this['Output']>;
}

/**
 * Accepts a valid JavaScript `Date`, from any realm, handing back the same
 * instance. Build one with `pvl.date()`.
 *
 * A Date is recognised by its internal time value (`Date.prototype.getTime`
 * called on it), never by its prototype, so a Date from an iframe or `vm`
 * passes, while an object inheriting from `Date.prototype`, a duck-typed one
 * and a Proxy of a Date fail `INVALID_TYPE`. An invalid Date
 * (`new Date('x')`) fails `INVALID_VALUE`.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * pvl.date().validate(new Date()); // { value: <the same Date> }
 * pvl.date().validate('2026-12-14'); // { issues: [{ code: 'INVALID_TYPE', ... }] }
 * pvl.date().validate(new Date('x')); // { issues: [{ code: 'INVALID_VALUE', ... }] }
 * ```
 */
export class DateInterpretedSchema<Input = Date, Output = Date> extends ChainableInterpretedSchema<
  Input,
  Output
> {
  /** @internal */
  declare readonly '~kind': DateInterpretedSchemaKind;

  /** @internal */
  constructor() {
    super();
  }

  /**
   * Requires a Date at or after `minValue`, compared by time value. The
   * default message names the bound with `toISOString()`.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const future = pvl.date().min(new Date('2027-01-01'));
   *
   * future.validate(new Date('2026-12-14')); // { issues: [{ code: 'TOO_SMALL', ... }] }
   * ```
   */
  min(minValue: Date, options?: CheckOptions): this {
    return this._withPostModifier<Date, Date>({
      fn: (value, path) => {
        return value.getTime() >= minValue.getTime()
          ? null
          : {
              issues: [
                new Issue(
                  ISSUE_CODE.TOO_SMALL,
                  path,
                  options?.message ?? DATE_SCHEMA_ISSUE_MESSAGE.min(minValue.toISOString()),
                ),
              ],
            };
      },
    });
  }

  /**
   * Requires a Date at or before `maxValue`, compared by time value. The
   * default message names the bound with `toISOString()`.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const past = pvl.date().max(new Date('2026-12-14'));
   *
   * past.validate(new Date('2027-01-01')); // { issues: [{ code: 'TOO_BIG', ... }] }
   * ```
   */
  max(maxValue: Date, options?: CheckOptions): this {
    return this._withPostModifier<Date, Date>({
      fn: (value, path) => {
        return value.getTime() <= maxValue.getTime()
          ? null
          : {
              issues: [
                new Issue(
                  ISSUE_CODE.TOO_BIG,
                  path,
                  options?.message ?? DATE_SCHEMA_ISSUE_MESSAGE.max(maxValue.toISOString()),
                ),
              ],
            };
      },
    });
  }

  /**
   * Requires a Date with the same time value as `exactValue`, which needn't be
   * the same instance. The default message names it with `toISOString()`.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const epoch = pvl.date().exact(new Date(0));
   *
   * epoch.validate(new Date(0)); // { value: <the same Date> }
   * epoch.validate(new Date(1)); // { issues: [{ code: 'INVALID_VALUE', ... }] }
   * ```
   */
  exact(exactValue: Date, options?: CheckOptions): this {
    return this._withPostModifier<Date, Date>({
      fn: (value, path) => {
        return value.getTime() === exactValue.getTime()
          ? null
          : {
              issues: [
                new Issue(
                  ISSUE_CODE.INVALID_VALUE,
                  path,
                  options?.message ?? DATE_SCHEMA_ISSUE_MESSAGE.exact(exactValue.toISOString()),
                ),
              ],
            };
      },
    });
  }

  /**
   * Converts a string or a number with `new Date()` before the type check,
   * so a JSON timestamp can satisfy this schema. A string `new Date()` can't
   * parse becomes an invalid Date, rejected with `INVALID_VALUE`. Any other
   * value is left as it is, so a valid Date comes out as the same instance.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const createdAt = pvl.date().coerce();
   *
   * createdAt.validate('2026-12-14T00:00:00.000Z'); // { value: 2026-12-14T00:00:00.000Z }
   * createdAt.validate('not a date'); // { issues: [{ code: 'INVALID_VALUE', ... }] }
   * ```
   */
  coerce(): RetypedSchema<this, unknown, Output> {
    return this._withPreModifier<unknown, unknown>({
      fn: (value) => {
        return { value: coerceToDate(value) };
      },
    }) as unknown as RetypedSchema<this, unknown, Output>;
  }

  /** @internal */
  _checkType(value: unknown, path: ReadonlyArray<PropertyKey>): Result<Date> {
    let time: number;
    try {
      // Throws for anything without a `[[DateValue]]` slot, a Proxy of a Date included.
      time = Date.prototype.getTime.call(value);
    } catch {
      return {
        issues: [new Issue(ISSUE_CODE.INVALID_TYPE, path, DATE_SCHEMA_ISSUE_MESSAGE._checkType())],
      };
    }
    if (Number.isNaN(time)) {
      return {
        issues: [
          new Issue(ISSUE_CODE.INVALID_VALUE, path, DATE_SCHEMA_ISSUE_MESSAGE.invalidDate()),
        ],
      };
    }
    return { value: value as Date };
  }
}
