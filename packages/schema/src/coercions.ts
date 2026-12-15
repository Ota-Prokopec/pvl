// The per-primitive `.coerce()` conversions, shared by the primitive schemas
// and by `LiteralInterpretedSchema` (whose literal pins it to exactly one of
// them), and `pvl.date()`'s. Each
// except `coerceToString` returns the input unchanged when it cannot convert,
// so the schema's own check is what ultimately rejects it — a coercion never
// produces an `Issue` of its own.

/**
 * The conversion `pvl.string().coerce()` applies before its own check: every
 * input becomes its `String()` form, so the string check always passes —
 * including for `undefined`, `null` and objects, which become `'undefined'`,
 * `'null'` and `'[object Object]'`. Chain `.optional()` or `.nullable()`
 * before `.coerce()` to keep `undefined` or `null` as they are.
 *
 * @example
 * ```ts
 * import { coerceToString } from '@pcvl/schema';
 *
 * coerceToString(42); // '42'
 * coerceToString(true); // 'true'
 * coerceToString(undefined); // 'undefined'
 * ```
 */
// `String()` rather than a template literal: a template literal throws on a
// `Symbol`, and `.validate()` never throws for an invalid value.
export const coerceToString = (value: unknown): unknown => String(value);

/**
 * The conversion `pvl.number().coerce()` applies before its own check:
 * `string` and `boolean` inputs become their `Number()` form, and anything
 * else is handed through untouched. An unparseable string becomes `NaN`,
 * which the number check rejects.
 *
 * @example
 * ```ts
 * import { coerceToNumber } from '@pcvl/schema';
 *
 * coerceToNumber('42'); // 42
 * coerceToNumber(true); // 1
 * coerceToNumber('abc'); // NaN — rejected by the number check
 * ```
 */
export const coerceToNumber = (value: unknown): unknown =>
  typeof value === 'string' || typeof value === 'boolean' ? Number(value) : value;

/**
 * The conversion `pvl.boolean().coerce()` applies before its own check:
 * `string`, `number` and `bigint` inputs become their `Boolean()` form. This
 * is JavaScript truthiness, so every non-empty string is `true` — including
 * `'false'`.
 *
 * @example
 * ```ts
 * import { coerceToBoolean } from '@pcvl/schema';
 *
 * coerceToBoolean(1); // true
 * coerceToBoolean(''); // false
 * coerceToBoolean('false'); // true — a non-empty string is truthy
 * ```
 */
export const coerceToBoolean = (value: unknown): unknown =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint'
    ? Boolean(value)
    : value;

// `BigInt()` throws on a malformed string (`"12.5"`) or a non-integer number
// (`1.5`); that's caught here so the value falls through unchanged and fails
// the normal base-type check instead of propagating.
/**
 * The conversion `pvl.bigint().coerce()` applies before its own check:
 * `string` and `number` inputs go through native `BigInt()`. An input
 * `BigInt()` refuses — a malformed string, or a number with a fractional part
 * — is handed through untouched and rejected by the bigint check rather than
 * throwing.
 *
 * @example
 * ```ts
 * import { coerceToBigint } from '@pcvl/schema';
 *
 * coerceToBigint('42'); // 42n
 * coerceToBigint(7); // 7n
 * coerceToBigint('12.5'); // '12.5' — unchanged, and so still not a bigint
 * ```
 */
export const coerceToBigint = (value: unknown): unknown => {
  if (typeof value === 'string' || typeof value === 'number') {
    try {
      return BigInt(value);
    } catch {
      return value;
    }
  }
  return value;
};

/**
 * The conversion `pvl.date().coerce()` applies before its own check: a
 * `string` or a `number` becomes `new Date(value)`, and anything else, a
 * Date included, is handed through untouched. An unparseable string becomes
 * an invalid Date, which the date check rejects.
 *
 * @example
 * ```ts
 * import { coerceToDate } from '@pcvl/schema';
 *
 * coerceToDate('1970-01-01T00:00:00.000Z'); // 1970-01-01T00:00:00.000Z
 * coerceToDate(0); // 1970-01-01T00:00:00.000Z
 * coerceToDate('abc'); // Invalid Date — rejected by the date check
 * ```
 */
export const coerceToDate = (value: unknown): unknown =>
  typeof value === 'string' || typeof value === 'number' ? new Date(value) : value;
