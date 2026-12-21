import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { assertSuccess } from '../testing/assertSuccess.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import { pvl } from '../pvl.js';
import { ArrayInterpretedSchema } from './arrayInterpretedSchema.js';
import { Point } from '../testing/point.js';

const strings = new ArrayInterpretedSchema(pvl.string());

const typeIssue = (path: ReadonlyArray<PropertyKey>, message = 'Expected array'): Issue =>
  new Issue(ISSUE_CODE.INVALID_TYPE, path, message);

describe('ArrayInterpretedSchema element', () => {
  it('is the item schema when it is standalone', () => {
    const item = pvl.string().standalone();
    expect(new ArrayInterpretedSchema(item).element).toBe(item);
  });

  it('is undefined when the item schema is not standalone', () => {
    expect(strings.element).toBeUndefined();
  });

  // N/A: every wrong-values item, because it reads only the typed item schema.
});

describe('ArrayInterpretedSchema min', () => {
  const atLeastTwo = strings.min(2);

  it('accepts exactly min and more, and rejects one below with TOO_SMALL', () => {
    expect(atLeastTwo.validate(['a', 'b'])).toEqual({ value: ['a', 'b'] });
    expect(atLeastTwo.validate(['a', 'b', 'c'])).toEqual({ value: ['a', 'b', 'c'] });
    expect(atLeastTwo.validate(['a'])).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_SMALL, [], 'Array has too few elements')],
    });
  });

  it('rejects an empty array unless min is 0, -0 or below', () => {
    expect(atLeastTwo.validate([])).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_SMALL, [], 'Array has too few elements')],
    });
    expect(strings.min(0).validate([])).toEqual({ value: [] });
    expect(strings.min(-0).validate([])).toEqual({ value: [] });
    expect(strings.min(-1).validate([])).toEqual({ value: [] });
  });

  it('puts its custom message on the Issue', () => {
    expect(strings.min(1, { message: 'add one' }).validate([])).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_SMALL, [], 'add one')],
    });
  });

  it('rejects every array for a NaN or Infinity min, and none for -Infinity', () => {
    expect(strings.min(Number.NaN).validate(['a'])).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_SMALL, [], 'Array has too few elements')],
    });
    expect(strings.min(Number.POSITIVE_INFINITY).validate(['a'])).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_SMALL, [], 'Array has too few elements')],
    });
    expect(strings.min(Number.NEGATIVE_INFINITY).validate([])).toEqual({ value: [] });
  });

  it('is skipped once an item or the type check failed', () => {
    expect(atLeastTwo.validate([1])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, [0], 'Expected string')],
    });
    expect(atLeastTwo.validate(undefined)).toEqual({ issues: [typeIssue([])] });
    expect(atLeastTwo.validate(null)).toEqual({ issues: [typeIssue([])] });
  });

  it('leaves the original schema without the constraint', () => {
    expect(strings.validate([])).toEqual({ value: [] });
  });

  // N/A: special keys, cyclic, frozen and class-instance objects and strings, because it compares only the array's length; the items are covered under _checkType.
});

describe('ArrayInterpretedSchema max', () => {
  const atMostTwo = strings.max(2);

  it('accepts exactly max and fewer, and rejects one above with TOO_BIG', () => {
    expect(atMostTwo.validate(['a', 'b'])).toEqual({ value: ['a', 'b'] });
    expect(atMostTwo.validate([])).toEqual({ value: [] });
    expect(atMostTwo.validate(['a', 'b', 'c'])).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_BIG, [], 'Array has too many elements')],
    });
  });

  it('accepts only an empty array for max 0 or -0', () => {
    expect(strings.max(0).validate([])).toEqual({ value: [] });
    expect(strings.max(-0).validate(['a'])).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_BIG, [], 'Array has too many elements')],
    });
  });

  it('puts its custom message on the Issue', () => {
    expect(strings.max(0, { message: 'too many' }).validate(['a'])).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_BIG, [], 'too many')],
    });
  });

  it('rejects every array for a NaN or -Infinity max, and none for Infinity', () => {
    expect(strings.max(Number.NaN).validate([])).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_BIG, [], 'Array has too many elements')],
    });
    expect(strings.max(Number.NEGATIVE_INFINITY).validate([])).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_BIG, [], 'Array has too many elements')],
    });
    expect(strings.max(Number.POSITIVE_INFINITY).validate(['a', 'b'])).toEqual({
      value: ['a', 'b'],
    });
  });

  it('is skipped once an item or the type check failed', () => {
    expect(strings.max(2).validate(['a', 2, 3])).toEqual({
      issues: [
        new Issue(ISSUE_CODE.INVALID_TYPE, [1], 'Expected string'),
        new Issue(ISSUE_CODE.INVALID_TYPE, [2], 'Expected string'),
      ],
    });
    expect(atMostTwo.validate(undefined)).toEqual({ issues: [typeIssue([])] });
    expect(atMostTwo.validate(null)).toEqual({ issues: [typeIssue([])] });
  });

  // N/A: special keys, cyclic, frozen and class-instance objects and strings, because it compares only the array's length; the items are covered under _checkType.
});

describe('ArrayInterpretedSchema length', () => {
  const exactlyTwo = strings.length(2);

  it('accepts exactly the length, and rejects one below and one above with INVALID_LENGTH', () => {
    expect(exactlyTwo.validate(['a', 'b'])).toEqual({ value: ['a', 'b'] });
    expect(exactlyTwo.validate(['a'])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_LENGTH, [], 'Array has the wrong length')],
    });
    expect(exactlyTwo.validate(['a', 'b', 'c'])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_LENGTH, [], 'Array has the wrong length')],
    });
  });

  it('accepts an empty array for length 0 and -0', () => {
    expect(strings.length(0).validate([])).toEqual({ value: [] });
    expect(strings.length(-0).validate([])).toEqual({ value: [] });
    expect(exactlyTwo.validate([])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_LENGTH, [], 'Array has the wrong length')],
    });
  });

  it('puts its custom message on the Issue', () => {
    expect(strings.length(1, { message: 'one, please' }).validate([])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_LENGTH, [], 'one, please')],
    });
  });

  it('rejects every array for a NaN or infinite length', () => {
    for (const length of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(strings.length(length).validate([])).toEqual({
        issues: [new Issue(ISSUE_CODE.INVALID_LENGTH, [], 'Array has the wrong length')],
      });
    }
  });

  it('is skipped once an item or the type check failed', () => {
    expect(exactlyTwo.validate([1])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, [0], 'Expected string')],
    });
    expect(exactlyTwo.validate(undefined)).toEqual({ issues: [typeIssue([])] });
    expect(exactlyTwo.validate(null)).toEqual({ issues: [typeIssue([])] });
  });

  // N/A: special keys, cyclic, frozen and class-instance objects and strings, because it compares only the array's length; the items are covered under _checkType.
});

describe('ArrayInterpretedSchema _checkType', () => {
  it("returns a new array of each item's output", () => {
    const input = ['a', 'b'];
    const result = strings._checkType(input, []);
    expect(result).toEqual({ value: ['a', 'b'] });
    expect(assertSuccess(result)).not.toBe(input);
    expect(
      new ArrayInterpretedSchema(pvl.string().transform((value) => value.length))._checkType(
        ['ab', 'c'],
        [],
      ),
    ).toEqual({ value: [2, 1] });
  });

  it("collects every item's Issues, each under its index", () => {
    expect(strings._checkType(['a', 1, 'b', null], ['tags'])).toEqual({
      issues: [
        new Issue(ISSUE_CODE.INVALID_TYPE, ['tags', 1], 'Expected string'),
        new Issue(ISSUE_CODE.INVALID_TYPE, ['tags', 3], 'Expected string'),
      ],
    });
  });

  it('keeps a nested item’s full path', () => {
    const nested = new ArrayInterpretedSchema(pvl.object({ name: pvl.string() }));
    expect(nested._checkType([{ name: 'a' }, { name: 2 }], ['users'])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, ['users', 1, 'name'], 'Expected string')],
    });
  });

  it('rejects every non-array with INVALID_TYPE', () => {
    for (const value of [
      'ab',
      42,
      true,
      10n,
      Symbol('id'),
      (): number => 1,
      {},
      { length: 0 },
      new Set(['a']),
      new Map(),
      new Uint8Array(1),
      new Point(),
    ]) {
      expect(strings._checkType(value, ['tags'])).toEqual({ issues: [typeIssue(['tags'])] });
    }
  });

  it("puts the factory's message on the INVALID_TYPE Issue", () => {
    expect(
      new ArrayInterpretedSchema(pvl.string(), { message: 'need a list' })._checkType('a', []),
    ).toEqual({ issues: [typeIssue([], 'need a list')] });
  });

  it('rejects undefined and null', () => {
    expect(strings._checkType(undefined, [])).toEqual({ issues: [typeIssue([])] });
    expect(strings._checkType(null, [])).toEqual({ issues: [typeIssue([])] });
  });

  it('accepts an array from another realm', () => {
    expect(strings._checkType(vm.runInNewContext('["a"]'), [])).toEqual({ value: ['a'] });
  });

  it('accepts an Array subclass, returning a plain array', () => {
    class Tags extends Array<string> {}
    const tags = Tags.from(['a']);
    const subclassOutput = assertSuccess(strings._checkType(tags, []));
    expect(subclassOutput).toEqual(['a']);
    expect(Object.getPrototypeOf(subclassOutput)).toBe(Array.prototype);
  });

  it('validates a hole as undefined', () => {
    const sparse: unknown[] = ['a'];
    sparse[2] = 'b';
    expect(strings._checkType(sparse, [])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, [1], 'Expected string')],
    });
    expect(assertSuccess(new ArrayInterpretedSchema(pvl.any())._checkType(sparse, []))).toEqual([
      'a',
      undefined,
      'b',
    ]);
  });

  it('keeps NaN, the infinities and -0 an item accepts', () => {
    const output = assertSuccess(
      new ArrayInterpretedSchema(pvl.any())._checkType(
        [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0],
        [],
      ),
    ) as unknown[];
    expect(output).toEqual([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0]);
    expect(Object.is(output[3], -0)).toBe(true);
  });

  it('accepts an empty array and an array of empty items', () => {
    expect(strings._checkType([], [])).toEqual({ value: [] });
    expect(strings._checkType([''], [])).toEqual({ value: [''] });
  });

  it('drops non-index properties, __proto__ and constructor ones included', () => {
    const input = Object.assign(['a'], JSON.parse('{"__proto__":1,"constructor":2,"extra":3}'));
    const output = assertSuccess(strings._checkType(input, [])) as unknown[];
    expect(Object.keys(output)).toEqual(['0']);
    expect(Object.getPrototypeOf(output)).toBe(Array.prototype);
  });

  it('accepts a cyclic and a frozen array, returning an unfrozen copy', () => {
    const loop: unknown[] = [];
    loop.push(loop);
    expect(assertSuccess(new ArrayInterpretedSchema(pvl.any())._checkType(loop, []))[0]).toBe(loop);
    const frozen = assertSuccess(strings._checkType(Object.freeze(['a']), []));
    expect(frozen).toEqual(['a']);
    expect(Object.isFrozen(frozen)).toBe(false);
  });

  it('keeps non-ASCII and very long items whole', () => {
    const long = 'é'.repeat(10_000);
    expect(strings._checkType(['Žluťoučký 🐴', 'שלום', long], [])).toEqual({
      value: ['Žluťoučký 🐴', 'שלום', long],
    });
  });

  // N/A: off-by-one boundaries, because the type check compares no number; see min, max and length.
});
