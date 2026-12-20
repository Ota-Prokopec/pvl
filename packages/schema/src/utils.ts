// Small helpers shared across the schema implementations, including any general
// helper a Modifier uses. Internal-only, so it stays out of the barrel.
import type { IssueCode } from './issue/enums.js';
import { Issue } from './issue/issue.js';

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
