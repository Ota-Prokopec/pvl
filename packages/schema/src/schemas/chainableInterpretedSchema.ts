import { DEFAULT_MESSAGES } from '../consts.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import { MODIFIER_TAG } from '../modifiers/enums.js';
import type { CheckOptions, RefinedOutput, RetypedSchema, ShortCircuitMarker } from '../types.js';
import { InterpretedSchema } from './interpretedSchema.js';
import type { Schema, StandaloneMarkerOf } from './schema.js';

/**
 * The base class every schema a `pvl.*` factory builds extends: a {@link Schema}
 * modifiers can be chained onto. You never construct one directly —
 * `pvl.string()`, `pvl.object()` and the rest hand you a subclass — and every
 * modifier hands back that same subclass, so its own methods stay chainable
 * whatever order you chain them in, `.standalone()` included. `.transform()`
 * is the exception: it ends the chain with a plain {@link Schema}.
 *
 * Modifiers run in the order you chain them, so the order can matter:
 * `pvl.string().coerce().optional()` turns `undefined` into `'undefined'`,
 * while `pvl.string().optional().coerce()` accepts it as `undefined`.
 *
 * @example
 * ```ts
 * import { pvl, type ChainableInterpretedSchema } from '@pcvl/schema';
 *
 * // Still a `StringInterpretedSchema`, so `.min()` is still there.
 * const nickname = pvl.string().optional().min(2);
 * const asBase: ChainableInterpretedSchema<string | undefined, string | undefined> = nickname;
 *
 * const result = asBase.refine((value) => value !== 'admin').validate(undefined);
 * result.issues; // undefined — an absent value is accepted
 * ```
 */
// Only the Shared Modifiers live here; the pipeline they feed and the
// `_with*Modifier` helpers they build on are `InterpretedSchema`'s (ADR-0020).
export abstract class ChainableInterpretedSchema<
  Input = unknown,
  Output = Input,
> extends InterpretedSchema<Input, Output> {
  /**
   * Accepts `undefined` in addition to whatever this schema already accepts.
   * As an object field, it also makes the key itself optional: an omitted key
   * stays omitted from the output rather than becoming an explicit
   * `undefined` property.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const user = pvl.object({ name: pvl.string(), nickname: pvl.string().optional() });
   *
   * user.validate({ name: 'Ada' }); // { value: { name: 'Ada' } }
   * user.validate({ name: 'Ada', nickname: 'Addie' }); // both keys kept
   * ```
   */
  optional(): RetypedSchema<
    this & ShortCircuitMarker<undefined>,
    Input | undefined,
    Output | undefined
  > {
    return this._withPreModifier<Input, Output | undefined>({
      tags: [MODIFIER_TAG.SHORT_CIRCUIT],
      fn: (value) => {
        return value === undefined ? { value: undefined } : null;
      },
    }) as unknown as RetypedSchema<
      this & ShortCircuitMarker<undefined>,
      Input | undefined,
      Output | undefined
    >;
  }

  /**
   * Accepts `null` in addition to whatever this schema already accepts.
   * Unlike `.optional()`, the key stays required — `null` has to be passed
   * explicitly. Chain both to accept either.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const deletedAt = pvl.string().nullable();
   * deletedAt.validate(null); // { value: null }
   *
   * const eitherWay = pvl.string().nullable().optional();
   * ```
   */
  nullable(): RetypedSchema<this & ShortCircuitMarker<null>, Input | null, Output | null> {
    return this._withPreModifier<Input, Output | null>({
      tags: [MODIFIER_TAG.SHORT_CIRCUIT],
      fn: (value) => {
        return value === null ? { value: null } : null;
      },
    }) as unknown as RetypedSchema<this & ShortCircuitMarker<null>, Input | null, Output | null>;
  }

  /**
   * Replaces `undefined`, an omitted object key included, with `value`, and
   * accepts `undefined` on its own, so no `.optional()` is needed. `null` is
   * left as it is. The replaced value is then validated like any other: the
   * type check, every constraint and `.refine()`, wherever they were chained,
   * and `.transform()`, so a default breaking this schema's own rules is
   * reported as an ordinary `Issue`. As an object field, the key may be left
   * out of the input and is always there in the output.
   *
   * Modifiers run in the order you chain them, so an `.optional()` chained
   * before it accepts `undefined` first and the default never applies.
   * `value` is evaluated once, where you write it, and held: mutating an
   * object or array default changes what every later validation defaults
   * to. An object or array schema's type check builds its output afresh, so
   * each result holds a copy of it rather than `value` itself.
   *
   * The schema comes back as the same type it went in as, so a defaulted
   * `object` or `array` schema is still one, with its `shape` or `element`.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const user = pvl.object({ name: pvl.string(), role: pvl.string().default('guest') });
   * user.validate({ name: 'Ada' }); // { value: { name: 'Ada', role: 'guest' } }
   *
   * pvl.string().min(5).default('').validate(undefined); // { issues: [...] } — TOO_SMALL
   *
   * // Dead: `.optional()` accepts `undefined` before the default sees it.
   * pvl.string().optional().default('guest').validate(undefined); // { value: undefined }
   * ```
   */
  // A pre-modifier with no tag, like `.coerce()`: it replaces the value and
  // the pipeline goes on, so the default is validated rather than trusted.
  default(value: Output): RetypedSchema<this, Input | undefined, Output> {
    return this._withPreModifier<unknown, unknown>({
      fn: (current) => {
        return current === undefined ? { value } : null;
      },
    }) as unknown as RetypedSchema<this, Input | undefined, Output>;
  }

  /**
   * Attaches a custom check. The predicate never changes the value; returning
   * `false` produces an `Issue` with code `CUSTOM`. This is where constraints
   * the library has no built-in for — a regex, a cross-field rule — belong.
   *
   * It runs once the value has passed this schema's type check, in the order
   * it was chained among the constraints, so a failing constraint before it
   * does not stop it and both issues are reported. It is skipped for a value
   * `.optional()` or `.nullable()` accepted.
   *
   * When the predicate is a type predicate, written out (`(value): value is T`)
   * or inferred by TypeScript (`(value) => value === 'ahoj'`), the output
   * narrows to its type; a predicate returning a plain `boolean` leaves it as
   * it was. The input never narrows. A `null` or `undefined` that `.nullable()`
   * or `.optional()` chained before lets past the predicate stays in the output.
   *
   * The schema comes back as the same type it went in as, so a refined
   * `object` or `array` schema is still one, with its `shape` or `element`.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const evenNumber = pvl
   *   .number()
   *   .refine((value) => value % 2 === 0, { message: 'must be even' });
   *
   * evenNumber.validate(3); // { issues: [{ code: 'CUSTOM', message: 'must be even' }] }
   *
   * // Output 'ahoj', input still string.
   * const greeting = pvl.string().refine((value) => value === 'ahoj');
   * // Output string | null: a null never reaches the predicate.
   * const name = pvl
   *   .string()
   *   .nullable()
   *   .refine((value) => value !== null);
   *
   * // Still an object schema, so `shape` is still there.
   * const range = pvl
   *   .object({ min: pvl.number().standalone(), max: pvl.number() })
   *   .refine((value) => value.min <= value.max);
   * range.shape.min.validate(1); // { value: 1 }
   * ```
   */
  // `Output` is wider than the predicate ever sees after `.nullable()` or
  // `.optional()`, since a short-circuited value skips it, which is harmless.
  // The same short-circuit is why the narrowed Output keeps them (ADR-0051).
  refine<Refined extends Output = Output>(
    predicate: ((value: Output) => value is Refined) | ((value: Output) => boolean),
    options?: CheckOptions,
  ): RetypedSchema<this, Input, RefinedOutput<this, Output, Refined>> {
    return this._withPostModifier<Output, Output>({
      fn: (value, path) => {
        return predicate(value)
          ? null
          : {
              issues: [
                new Issue(
                  ISSUE_CODE.CUSTOM,
                  path,
                  options?.message ?? DEFAULT_MESSAGES.common.refine,
                ),
              ],
            };
      },
    }) as unknown as RetypedSchema<this, Input, RefinedOutput<this, Output, Refined>>;
  }

  /**
   * Converts an accepted value into a different one, changing the `Output`
   * type to whatever the function returns. It is the last thing to run, and
   * only once nothing has failed, so the function only ever sees a value
   * this schema accepted — unlike `.coerce()`, which runs before the type
   * check. A value `.optional()` or `.nullable()` accepted still reaches it,
   * so the function is typed to receive `undefined` or `null` too.
   *
   * It ends the chain: the result is a plain {@link Schema}, which can
   * validate but takes no further modifier, so chain those before
   * transforming. A transformed object has no `shape`, and a transformed
   * array no `element`: they describe a value the function replaces.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const trimmedLength = pvl.string().transform((value) => value.trim().length);
   *
   * trimmedLength.validate('  hello  '); // { value: 5 }
   * trimmedLength.validate(42); // { issues: [...] } — never reaches the transform
   *
   * const label = pvl.string().nullable().transform((value) => value ?? 'none');
   * label.validate(null); // { value: 'none' }
   * ```
   */
  // A plain Schema without `shape`/`element`, which the function's value
  // needn't have (ADR-0016), still marked if `.standalone()` came before it
  // (ADR-0036).
  transform<NewOutput>(
    fn: (value: Output) => NewOutput,
  ): Schema<Input, NewOutput> & StandaloneMarkerOf<this> {
    return this._withPostModifier<Output, NewOutput>({
      tags: [MODIFIER_TAG.REQUIRES_ALL_PASSED, MODIFIER_TAG.RUNS_AFTER_SHORT_CIRCUIT],
      fn: (value) => {
        return { value: fn(value) };
      },
    }) as unknown as Schema<Input, NewOutput> & StandaloneMarkerOf<this>;
  }
}
