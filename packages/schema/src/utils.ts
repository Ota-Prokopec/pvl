// Small helpers shared across the schema implementations, including any general
// helper a Modifier uses. Internal-only, so it stays out of the barrel.
import { DEFAULT_MESSAGES } from './consts.js';
import { ISSUE_CODE, type IssueCode } from './issue/enums.js';
import { Issue } from './issue/issue.js';
import type { Modifier } from './modifiers/modifiers.js';
import type { Result } from './result.js';
import type { CheckOptions } from './types.js';

// Plain `target[key] = value` would hit `Object.prototype`'s `__proto__`
// setter for that one key name — which `JSON.parse('{"__proto__":{}}')`
// produces as a real own property — silently reparenting the output instead of
// copying the key. `defineProperty` writes it as the own data property it was.
export const assignObjectProperty = (
  target: Record<string, unknown>,
  key: string,
  value: unknown,
): void => {
  if (key === '__proto__') {
    Object.defineProperty(target, key, {
      value,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    return;
  }
  target[key] = value;
};

// Whether `probe`, calling a built-in's own method on `value`, doesn't throw:
// one throws for a receiver without the internal slot it reads, a Proxy of
// one included, from any realm. `probe` takes `value` rather than closing
// over it, so a non-capturing one is allocated once.
export const hasInternalSlot = (value: unknown, probe: (value: unknown) => unknown): boolean => {
  try {
    probe(value);
    return true;
  } catch {
    return false;
  }
};

// Whether `value` is a `RegExp`, from this realm or another, a subclass
// included: whether it has an `[[OriginalSource]]` slot, which the
// `RegExp.prototype.source` getter, called on `value` as its receiver,
// throws without. A Proxy of a RegExp has none; `RegExp.prototype` itself
// is the getter's one exception.
export const isRegexp = (value: unknown): value is RegExp =>
  hasInternalSlot(value, (regexp) => Reflect.get(RegExp.prototype, 'source', regexp));

// What a failed Constraint returns: its one Issue.
export const constraintIssues = (
  code: IssueCode,
  path: ReadonlyArray<PropertyKey>,
  message: string,
): { issues: Issue[] } => ({ issues: [new Issue(code, path, message)] });

// The own enumerable keys of `value` that `knownKeys` does not list.
export const unknownKeysOfObject = (value: unknown, knownKeys: ReadonlySet<string>): string[] =>
  Object.keys(value as object).filter((key) => !knownKeys.has(key));

// Whether `value` is a `Set`, from this realm or another, a subclass
// included: whether it has a `[[SetData]]` slot, which
// `Set.prototype.has` throws without. A Proxy of a Set has none.
export const isSet = (value: unknown): value is ReadonlySet<unknown> =>
  hasInternalSlot(value, (set) => Set.prototype.has.call(set, undefined));

// Whether `value` is a `Map`, from this realm or another, a subclass
// included: whether it has a `[[MapData]]` slot, which
// `Map.prototype.has` throws without. A Proxy of a Map has none.
export const isMap = (value: unknown): value is ReadonlyMap<unknown, unknown> =>
  hasInternalSlot(value, (map) => Map.prototype.has.call(map, undefined));

// `.strict()`'s post-modifier, which runs once `_checkType` has accepted the
// value with the undeclared keys kept (`_keepsUnknownKeys`); no post-modifier
// replaces it before this one (`.refine()` only reports).
export const unknownKeysStrictModifier = (
  declaredKeys: ReadonlySet<string>,
  options?: CheckOptions,
): Modifier<unknown, unknown> => ({
  shape: unknownKeysStrictModifier,
  fn: (value, path): Result<unknown> | null => {
    const issues = unknownKeysOfObject(value, declaredKeys).map(
      (key) =>
        new Issue(
          ISSUE_CODE.UNRECOGNIZED_KEY,
          [...path, key],
          options?.message ?? DEFAULT_MESSAGES.objectSchema.strict,
        ),
    );
    return issues.length > 0 ? { issues } : null;
  },
});
