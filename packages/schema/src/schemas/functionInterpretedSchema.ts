import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { CheckOptions, InterpretedSchemaKind, UnknownFunction } from '../types.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

/**
 * The default message of every Issue `FunctionInterpretedSchema` reports, keyed by the method
 * that reports it. `@pcvl/compiler` calls the same functions to write
 * each message into a Compiled Schema as a literal.
 *
 * @internal
 */
export const FUNCTION_SCHEMA_ISSUE_MESSAGE = {
  _checkType: (): string => 'Expected function',
  min: (minCount: number): string => `Function must declare at least ${minCount} parameter(s)`,
  max: (maxCount: number): string => `Function must declare at most ${maxCount} parameter(s)`,
  length: (exactCount: number): string =>
    `Function must declare exactly ${exactCount} parameter(s)`,
} as const;

interface FunctionInterpretedSchemaKind extends InterpretedSchemaKind<
  FunctionInterpretedSchema<unknown, unknown>
> {
  readonly type: FunctionInterpretedSchema<this['Input'], this['Output']>;
}

/**
 * Accepts any callable value (`typeof value === 'function'`): an arrow, a
 * bound, an async or a generator function, a class, or a Proxy of a
 * function. Build one with `pvl.function()`. Its arguments and return value
 * aren't validated, so it is typed `(...args: unknown[]) => unknown`.
 *
 * The Constraints compare the declared parameter count, `fn.length`, which
 * excludes a rest parameter and every parameter from the first one with a
 * default onwards, and which a function can override:
 * `((a, b = 1, ...rest) => {}).length` is `1`.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * const onChange = pvl.function().max(1);
 *
 * onChange.validate((value: string) => value); // { value: [Function] }
 * onChange.validate((a: string, b: string) => a + b); // { issues: [{ code: 'TOO_BIG', ... }] }
 * onChange.validate('handler'); // { issues: [{ code: 'INVALID_TYPE', ... }] }
 * ```
 */
export class FunctionInterpretedSchema<
  Input = UnknownFunction,
  Output = UnknownFunction,
> extends ChainableInterpretedSchema<Input, Output> {
  /** @internal */
  declare readonly '~kind': FunctionInterpretedSchemaKind;

  /** @internal */
  constructor() {
    super();
  }

  /**
   * Requires the function to declare at least `minCount` parameters
   * (`fn.length`).
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const reducer = pvl.function().min(2);
   *
   * reducer.validate((sum: number, item: number) => sum + item); // { value: [Function] }
   * reducer.validate(() => 0); // { issues: [{ code: 'TOO_SMALL', ... }] }
   * ```
   */
  min(minCount: number, options?: CheckOptions): this {
    return this._withPostModifier<UnknownFunction, UnknownFunction>({
      fn: (value, path) => {
        return value.length >= minCount
          ? null
          : {
              issues: [
                new Issue(
                  ISSUE_CODE.TOO_SMALL,
                  path,
                  options?.message ?? FUNCTION_SCHEMA_ISSUE_MESSAGE.min(minCount),
                ),
              ],
            };
      },
    });
  }

  /**
   * Requires the function to declare at most `maxCount` parameters
   * (`fn.length`).
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const callback = pvl.function().max(1);
   *
   * callback.validate((a: string, b: string) => a + b); // { issues: [{ code: 'TOO_BIG', ... }] }
   * ```
   */
  max(maxCount: number, options?: CheckOptions): this {
    return this._withPostModifier<UnknownFunction, UnknownFunction>({
      fn: (value, path) => {
        return value.length <= maxCount
          ? null
          : {
              issues: [
                new Issue(
                  ISSUE_CODE.TOO_BIG,
                  path,
                  options?.message ?? FUNCTION_SCHEMA_ISSUE_MESSAGE.max(maxCount),
                ),
              ],
            };
      },
    });
  }

  /**
   * Requires the function to declare exactly `exactCount` parameters
   * (`fn.length`).
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const handler = pvl.function().length(1);
   *
   * handler.validate((event: unknown) => event); // { value: [Function] }
   * handler.validate(() => undefined); // { issues: [{ code: 'INVALID_LENGTH', ... }] }
   * ```
   */
  length(exactCount: number, options?: CheckOptions): this {
    return this._withPostModifier<UnknownFunction, UnknownFunction>({
      fn: (value, path) => {
        return value.length === exactCount
          ? null
          : {
              issues: [
                new Issue(
                  ISSUE_CODE.INVALID_LENGTH,
                  path,
                  options?.message ?? FUNCTION_SCHEMA_ISSUE_MESSAGE.length(exactCount),
                ),
              ],
            };
      },
    });
  }

  /** @internal */
  _checkType(value: unknown, path: ReadonlyArray<PropertyKey>): Result<UnknownFunction> {
    if (typeof value !== 'function') {
      return {
        issues: [
          new Issue(ISSUE_CODE.INVALID_TYPE, path, FUNCTION_SCHEMA_ISSUE_MESSAGE._checkType()),
        ],
      };
    }
    return { value: value as UnknownFunction };
  }
}
