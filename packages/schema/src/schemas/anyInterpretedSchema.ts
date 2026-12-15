import type { Result } from '../result.js';
import type { InterpretedSchemaKind } from '../types.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

interface AnyInterpretedSchemaKind extends InterpretedSchemaKind<
  AnyInterpretedSchema<unknown, unknown>
> {
  readonly type: AnyInterpretedSchema<this['Input'], this['Output']>;
}

/**
 * Accepts every value, with no type check: the escape hatch to build a
 * validation of your own on with `.refine()`. Build one with `pvl.any()`.
 *
 * Despite the name, its Input and Output are `unknown`, never `any`, so a
 * value it hands back is never left untyped. A `.refine()` whose predicate
 * is a type predicate narrows the Output to its type plus `null | undefined`,
 * which an `.optional()` or `.nullable()` before it may let past. It has no
 * check methods of its own and no `.coerce()`, only the modifiers every
 * schema shares.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * pvl.any().validate(Symbol('id')); // { value: Symbol(id) }
 *
 * const user = pvl.any().refine((value): value is User => isUser(value));
 * user.validate({ name: 'Ada' }); // { value: { name: 'Ada' } }, typed User | null | undefined
 * user.validate(undefined); // { issues: [{ code: 'CUSTOM', ... }] }
 * ```
 */
// Typed `unknown` rather than `any` (ADR-0056); a type predicate narrows as ADR-0051 says.
export class AnyInterpretedSchema<
  Input = unknown,
  Output = unknown,
> extends ChainableInterpretedSchema<Input, Output> {
  /** @internal */
  declare readonly '~kind': AnyInterpretedSchemaKind;

  /** @internal */
  constructor() {
    super();
  }

  /** @internal */
  _checkType(value: unknown): Result<unknown> {
    return { value };
  }
}
