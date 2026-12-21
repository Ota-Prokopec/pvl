import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { assertSuccess } from '../testing/assertSuccess.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import { pvl } from '../pvl.js';
import { SetInterpretedSchema } from './setInterpretedSchema.js';
import { Point } from '../testing/point.js';

const strings = new SetInterpretedSchema(pvl.string());

const typeIssue = (path: ReadonlyArray<PropertyKey>, message = 'Expected set'): Issue =>
  new Issue(ISSUE_CODE.INVALID_TYPE, path, message);

describe('SetInterpretedSchema element', () => {
  it('is the element schema when it is standalone', () => {
    const element = pvl.string().standalone();
    expect(new SetInterpretedSchema(element).element).toBe(element);
  });

  it('is undefined when the element schema is not standalone', () => {
    expect(strings.element).toBeUndefined();
  });

  // N/A: every wrong-values item, because it reads only the typed element schema.
});

describe('SetInterpretedSchema _checkType', () => {
  it("returns a new Set of each element's output, in insertion order", () => {
    const input = new Set(['b', 'a']);
    const result = strings._checkType(input, []);
    expect(result).toEqual({ value: new Set(['b', 'a']) });
    expect(assertSuccess(result)).not.toBe(input);
    expect([...assertSuccess(result)]).toEqual(['b', 'a']);
  });

  it('merges elements whose outputs are equal', () => {
    const lower = new SetInterpretedSchema(pvl.string().transform((value) => value.toLowerCase()));
    expect(lower._checkType(new Set(['A', 'a', 'b']), [])).toEqual({ value: new Set(['a', 'b']) });
  });

  it("collects every element's Issues, each under its insertion index", () => {
    expect(strings._checkType(new Set(['a', 1, 'b', null]), ['tags'])).toEqual({
      issues: [
        new Issue(ISSUE_CODE.INVALID_TYPE, ['tags', 1], 'Expected string'),
        new Issue(ISSUE_CODE.INVALID_TYPE, ['tags', 3], 'Expected string'),
      ],
    });
  });

  it('keeps a nested element’s full path', () => {
    const nested = new SetInterpretedSchema(pvl.object({ name: pvl.string() }));
    expect(nested._checkType(new Set([{ name: 2 }]), ['users'])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, ['users', 0, 'name'], 'Expected string')],
    });
  });

  it('rejects every non-Set with INVALID_TYPE, a Proxy of a Set and a WeakSet included', () => {
    for (const value of [
      'ab',
      42,
      true,
      10n,
      Symbol('id'),
      (): number => 1,
      ['a'],
      {},
      new Map(),
      new WeakSet(),
      new Proxy(new Set(), {}),
      new Point(),
    ]) {
      expect(strings._checkType(value, ['tags'])).toEqual({ issues: [typeIssue(['tags'])] });
    }
  });

  it("puts the factory's message on the INVALID_TYPE Issue", () => {
    expect(
      new SetInterpretedSchema(pvl.string(), { message: 'need a set' })._checkType([], []),
    ).toEqual({ issues: [typeIssue([], 'need a set')] });
  });

  it('rejects undefined and null', () => {
    expect(strings._checkType(undefined, [])).toEqual({ issues: [typeIssue([])] });
    expect(strings._checkType(null, [])).toEqual({ issues: [typeIssue([])] });
  });

  it('accepts a Set from another realm', () => {
    expect(strings._checkType(vm.runInNewContext('new Set(["a"])'), [])).toEqual({
      value: new Set(['a']),
    });
  });

  it('accepts a Set subclass, returning a plain Set', () => {
    class Tags extends Set<string> {}
    const output = assertSuccess(strings._checkType(new Tags(['a']), []));
    expect(output).toEqual(new Set(['a']));
    expect(Object.getPrototypeOf(output)).toBe(Set.prototype);
  });

  it('keeps NaN and the infinities, and -0 as the Set stores it', () => {
    const output = assertSuccess(
      new SetInterpretedSchema(pvl.any())._checkType(
        new Set([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0]),
        [],
      ),
    );
    expect(output).toEqual(
      new Set([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0]),
    );
  });

  it('accepts an empty Set and a Set of empty elements', () => {
    expect(strings._checkType(new Set(), [])).toEqual({ value: new Set() });
    expect(new SetInterpretedSchema(pvl.any())._checkType(new Set(['', [], {}]), [])).toEqual({
      value: new Set(['', [], {}]),
    });
  });

  it('keeps an element object with __proto__, constructor and numeric-string keys', () => {
    const element: unknown = JSON.parse('{"__proto__":1,"constructor":2,"0":3}');
    const output = assertSuccess(
      new SetInterpretedSchema(pvl.any())._checkType(new Set([element]), []),
    );
    expect([...output][0]).toBe(element);
  });

  it('accepts a cyclic and a frozen Set, returning an unfrozen copy', () => {
    const loop = new Set<unknown>();
    loop.add(loop);
    expect(assertSuccess(new SetInterpretedSchema(pvl.any())._checkType(loop, [])).has(loop)).toBe(
      true,
    );
    const frozen = assertSuccess(strings._checkType(Object.freeze(new Set(['a'])), []));
    expect(frozen).toEqual(new Set(['a']));
    expect(Object.isFrozen(frozen)).toBe(false);
  });

  it('keeps non-ASCII and very long elements whole', () => {
    const long = 'é'.repeat(10_000);
    expect(strings._checkType(new Set(['Žluťoučký 🐴', 'שלום', long]), [])).toEqual({
      value: new Set(['Žluťoučký 🐴', 'שלום', long]),
    });
  });

  // N/A: off-by-one boundaries, because it has no size constraint and compares no number.
});
