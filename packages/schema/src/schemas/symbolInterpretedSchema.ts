import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { InterpretedSchemaKind } from '../types.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

/**
 * The default message of every Issue `SymbolInterpretedSchema` reports, keyed by the method
 * that reports it. `@pcvl/compiler` calls the same functions to write
 * each message into a Compiled Schema as a literal.
 *
 * @internal
 */
export const SYMBOL_SCHEMA_ISSUE_MESSAGE = {
  _checkType: (): string => 'Expected symbol',
} as const;

interface SymbolInterpretedSchemaKind extends InterpretedSchemaKind<
  SymbolInterpretedSchema<unknown, unknown>
> {
  readonly type: SymbolInterpretedSchema<this['Input'], this['Output']>;
}

/**
 * Accepts a JavaScript `symbol`: a unique, a registered (`Symbol.for()`) or a
 * well-known one alike. Build one with `pvl.symbol()`.
 *
 * There is nothing to constrain beyond the type itself, so this schema has no
 * check methods of its own, and no `.coerce()`: only the modifiers every
 * schema shares. A boxed symbol (`Object(Symbol())`) is an object, so it is
 * rejected.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * const tag = pvl.symbol();
 *
 * tag.validate(Symbol.iterator); // { value: Symbol(Symbol.iterator) }
 * tag.validate('tag'); // { issues: [{ code: 'INVALID_TYPE', ... }] }
 *
 * // Only one symbol will do:
 * const iterator = pvl.symbol().refine((value) => value === Symbol.iterator);
 * ```
 */
export class SymbolInterpretedSchema<
  Input = symbol,
  Output = symbol,
> extends ChainableInterpretedSchema<Input, Output> {
  /** @internal */
  declare readonly '~kind': SymbolInterpretedSchemaKind;

  /** @internal */
  constructor() {
    super();
  }

  /** @internal */
  _checkType(value: unknown, path: ReadonlyArray<PropertyKey>): Result<symbol> {
    if (typeof value !== 'symbol') {
      return {
        issues: [
          new Issue(ISSUE_CODE.INVALID_TYPE, path, SYMBOL_SCHEMA_ISSUE_MESSAGE._checkType()),
        ],
      };
    }
    return { value };
  }
}
