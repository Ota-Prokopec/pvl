import { describe, expect, it } from 'vitest';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import { Point } from '../testing/point.js';
import { unknownKeysStrictModifier } from './objectStrictModifier.js';

describe('unknownKeysStrictModifier', () => {
  it('is stamped with its own factory as its shape', () => {
    expect(unknownKeysStrictModifier(new Set()).shape).toBe(unknownKeysStrictModifier);
  });

  it('accepts an object whose keys are all declared, or a subset of them', () => {
    const modifier = unknownKeysStrictModifier(new Set(['a', 'b']));
    expect(modifier.fn({ a: 1, b: 2 }, [])).toBeNull();
    expect(modifier.fn({ a: 1 }, [])).toBeNull();
  });

  it('reports one UNRECOGNIZED_KEY per undeclared key, in key order, under the path', () => {
    expect(unknownKeysStrictModifier(new Set(['a'])).fn({ b: 1, a: 1, c: 2 }, ['user'])).toEqual({
      issues: [
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['user', 'b'], 'Unrecognized key'),
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['user', 'c'], 'Unrecognized key'),
      ],
    });
  });

  it('puts its custom message on every Issue', () => {
    expect(
      unknownKeysStrictModifier(new Set(), { message: 'no extras' }).fn({ a: 1, b: 2 }, []),
    ).toEqual({
      issues: [
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['a'], 'no extras'),
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['b'], 'no extras'),
      ],
    });
  });

  it('falls back to the empty-message default for an empty custom message', () => {
    expect(unknownKeysStrictModifier(new Set(), { message: '' }).fn({ a: 1 }, [])).toEqual({
      issues: [new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['a'], 'Invalid type')],
    });
  });

  it('accepts an empty object, with or without declared keys', () => {
    expect(unknownKeysStrictModifier(new Set()).fn({}, [])).toBeNull();
    expect(unknownKeysStrictModifier(new Set(['a'])).fn({}, [])).toBeNull();
  });

  it('reports __proto__, constructor and numeric-string keys unless declared', () => {
    const input: unknown = JSON.parse('{"__proto__":1,"constructor":2,"0":3}');
    expect(unknownKeysStrictModifier(new Set()).fn(input, [])).toEqual({
      issues: [
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['0'], 'Unrecognized key'),
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['__proto__'], 'Unrecognized key'),
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['constructor'], 'Unrecognized key'),
      ],
    });
    expect(
      unknownKeysStrictModifier(new Set(['__proto__', 'constructor', '0'])).fn(input, []),
    ).toBeNull();
  });

  it('reads a cyclic, a frozen and a class-instance object by their own keys', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    const modifier = unknownKeysStrictModifier(new Set(['self', 'a']));
    expect(modifier.fn(loop, [])).toBeNull();
    expect(modifier.fn(Object.freeze({ a: 1 }), [])).toBeNull();
    expect(modifier.fn(new Point(), [])).toEqual({
      issues: [new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['x'], 'Unrecognized key')],
    });
  });

  it('compares an empty-string, a non-ASCII and a very long key exactly', () => {
    const long = 'k'.repeat(10_000);
    expect(
      unknownKeysStrictModifier(new Set(['jméno 🐴'])).fn({ 'jméno 🐴': 1, '': 2, [long]: 3 }, []),
    ).toEqual({
      issues: [
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, [''], 'Unrecognized key'),
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, [long], 'Unrecognized key'),
      ],
    });
  });

  // N/A: wrong types, `undefined` and `null`, because `.strict()` runs it only once the object type check accepted the value.
  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it compares no number.
});
