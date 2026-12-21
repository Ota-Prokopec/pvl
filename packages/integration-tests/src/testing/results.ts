// Turns what a Schema's `validate()` does into plain data the suites compare
// with `toStrictEqual`, or narrows it to its success branch.
import * as util from 'node:util';
import type { Issue, Result } from '@pcvl/schema';
import type { ValidationOutcome } from './types.js';

/**
 * `result` with each Issue as a plain `{ code, message, path }`, so an
 * interpreted Issue (an `Issue` instance) and a compiled one (an object
 * literal) compare equal, while the value keeps its prototype.
 *
 * ```ts
 * toPlainResult(pvl.string().validate('ab')) // { value: 'ab' }
 * toPlainResult(pvl.string().validate(1))
 * // { issues: [{ code: 'INVALID_TYPE', message: 'Expected string', path: undefined }] }
 * ```
 */
export const toPlainResult = (result: Result<unknown>): Result<unknown> => {
  if (result.issues) {
    // `.map` resolves to the spec's overload, whose Issue has no `code`, so the callback names pvl's.
    return {
      issues: result.issues.map(({ code, message, path }: Issue) => ({ code, message, path })),
    };
  }
  return { value: result.value };
};

/**
 * Every own key of `value`, in order, or a Set's elements and a Map's keys in
 * insertion order, with the keys of each value under it, which
 * `toStrictEqual` doesn't compare.
 *
 * ```ts
 * listKeyOrder({ b: 1, a: { c: 2 } })  // [['b', undefined], ['a', [['c', undefined]]]]
 * listKeyOrder(new Set(['b', 'a']))    // [['b', undefined], ['a', undefined]]
 * listKeyOrder('ab')                   // undefined
 * ```
 */
// shortcut: recurses without a seen-set, so a cyclic output overflows the stack; add one once a case outputs a cycle.
export const listKeyOrder = (value: unknown): unknown => {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  // `util.types` reads the internal slot, so a Proxy of a Set, which can't be iterated, falls through to its own keys.
  if (util.types.isSet(value)) {
    return [...value].map((element) => [element, listKeyOrder(element)]);
  }
  if (util.types.isMap(value)) {
    return [...value].map(([key, element]) => [key, listKeyOrder(element)]);
  }
  return Reflect.ownKeys(value).map((key) => [
    key,
    listKeyOrder((value as Record<PropertyKey, unknown>)[key]),
  ]);
};

/**
 * What validating `input` with `schema` does: its plain Result
 * ({@link toPlainResult}) and its value's key order, or the error it throws.
 *
 * ```ts
 * validateCapturingThrow(pvl.string(), 'ab')
 * // { result: { value: 'ab' }, keyOrder: undefined }
 * validateCapturingThrow(pvl.string().transform(() => { throw new Error('x'); }), 'ab')
 * // { thrown: Error('x') }
 * ```
 */
export const validateCapturingThrow = (
  schema: { readonly validate: (input: unknown) => Result<unknown> },
  input: unknown,
): ValidationOutcome => {
  try {
    const result = schema.validate(input);
    return {
      result: toPlainResult(result),
      keyOrder: result.issues ? undefined : listKeyOrder(result.value),
    };
  } catch (error) {
    return { thrown: error };
  }
};

/**
 * Narrows `result` to its success branch, failing the test with the Issues it
 * carried when it isn't one. Annotated on the binding, as an `asserts`
 * predicate needs.
 *
 * ```ts
 * const result = pvl.string().validate('ab');
 * assertSuccess(result);
 * result.value // 'ab'
 * ```
 */
export const assertSuccess: <Output>(
  result: Result<Output>,
) => asserts result is { value: Output; issues?: undefined } = (result) => {
  if (result.issues) {
    throw new Error(`Expected a success Result, got issues: ${JSON.stringify(result.issues)}`);
  }
};
