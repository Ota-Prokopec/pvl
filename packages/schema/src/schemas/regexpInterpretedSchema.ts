import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { InterpretedSchemaKind } from '../types.js';
import { hasInternalSlot } from '../utils.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

/**
 * The default message of every Issue `RegexpInterpretedSchema` reports, keyed by the method
 * that reports it. `@pcvl/compiler` calls the same functions to write
 * each message into a Compiled Schema as a literal.
 *
 * @internal
 */
export const REGEXP_SCHEMA_ISSUE_MESSAGE = {
  _checkType: (): string => 'Expected regexp',
} as const;

interface RegexpInterpretedSchemaKind extends InterpretedSchemaKind<
  RegexpInterpretedSchema<unknown, unknown>
> {
  readonly type: RegexpInterpretedSchema<this['Input'], this['Output']>;
}

/**
 * Whether `value` is a `RegExp`, from this realm or another, a subclass
 * included: whether it has an `[[OriginalSource]]` slot, which the
 * `RegExp.prototype.source` getter, called on `value` as its receiver,
 * throws without. A Proxy of a RegExp has none; `RegExp.prototype` itself
 * is the getter's one exception.
 */
const isRegexp = (value: unknown): value is RegExp =>
  hasInternalSlot(value, (regexp) => Reflect.get(RegExp.prototype, 'source', regexp));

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
  constructor() {
    super();
  }

  /** @internal */
  _checkType(value: unknown, path: ReadonlyArray<PropertyKey>): Result<RegExp> {
    if (!isRegexp(value)) {
      return {
        issues: [
          new Issue(ISSUE_CODE.INVALID_TYPE, path, REGEXP_SCHEMA_ISSUE_MESSAGE._checkType()),
        ],
      };
    }
    return { value };
  }
}
