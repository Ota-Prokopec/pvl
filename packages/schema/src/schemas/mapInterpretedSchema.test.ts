import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { assertSuccess } from '../testing/assertSuccess.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import { pvl } from '../pvl.js';
import { MapInterpretedSchema } from './mapInterpretedSchema.js';
import { Point } from '../testing/point.js';

const scores = new MapInterpretedSchema(pvl.string(), pvl.number());

const typeIssue = (path: ReadonlyArray<PropertyKey>, message = 'Expected map'): Issue =>
  new Issue(ISSUE_CODE.INVALID_TYPE, path, message);

describe('MapInterpretedSchema key', () => {
  it('is the key schema when it is standalone', () => {
    const key = pvl.string().standalone();
    expect(new MapInterpretedSchema(key, pvl.number()).key).toBe(key);
  });

  it('is undefined when the key schema is not standalone', () => {
    expect(scores.key).toBeUndefined();
  });

  // N/A: every wrong-values item, because it reads only the typed key schema.
});

describe('MapInterpretedSchema value', () => {
  it('is the value schema when it is standalone', () => {
    const value = pvl.number().standalone();
    expect(new MapInterpretedSchema(pvl.string(), value).value).toBe(value);
  });

  it('is undefined when the value schema is not standalone', () => {
    expect(scores.value).toBeUndefined();
  });

  // N/A: every wrong-values item, because it reads only the typed value schema.
});

describe('MapInterpretedSchema _checkType', () => {
  it("returns a new Map of each entry's key and value output, in insertion order", () => {
    const input = new Map([
      ['b', 2],
      ['a', 1],
    ]);
    const result = scores._checkType(input, []);
    expect(result).toEqual({ value: input });
    expect(assertSuccess(result)).not.toBe(input);
    expect([...assertSuccess(result).keys()]).toEqual(['b', 'a']);
  });

  it('merges entries whose key outputs are equal, the later value winning', () => {
    const lower = new MapInterpretedSchema(
      pvl.string().transform((value) => value.toLowerCase()),
      pvl.number(),
    );
    expect(
      lower._checkType(
        new Map([
          ['A', 1],
          ['a', 2],
        ]),
        [],
      ),
    ).toEqual({ value: new Map([['a', 2]]) });
  });

  it("collects each entry's key Issues then value Issues, under its index and 'key' or 'value'", () => {
    expect(
      scores._checkType(
        new Map<unknown, unknown>([
          ['a', 1],
          [1, 'x'],
          ['b', 'y'],
        ]),
        ['scores'],
      ),
    ).toEqual({
      issues: [
        new Issue(ISSUE_CODE.INVALID_TYPE, ['scores', 1, 'key'], 'Expected string'),
        new Issue(ISSUE_CODE.INVALID_TYPE, ['scores', 1, 'value'], 'Expected number'),
        new Issue(ISSUE_CODE.INVALID_TYPE, ['scores', 2, 'value'], 'Expected number'),
      ],
    });
  });

  it('keeps a nested value’s full path', () => {
    const nested = new MapInterpretedSchema(pvl.string(), pvl.object({ name: pvl.string() }));
    expect(nested._checkType(new Map([['ada', { name: 2 }]]), ['users'])).toEqual({
      issues: [
        new Issue(ISSUE_CODE.INVALID_TYPE, ['users', 0, 'value', 'name'], 'Expected string'),
      ],
    });
  });

  it('rejects every non-Map with INVALID_TYPE, a Proxy of a Map and a WeakMap included', () => {
    for (const value of [
      'ab',
      42,
      true,
      10n,
      Symbol('id'),
      (): number => 1,
      [['a', 1]],
      { a: 1 },
      new Set(),
      new WeakMap(),
      new Proxy(new Map(), {}),
      new Point(),
    ]) {
      expect(scores._checkType(value, ['scores'])).toEqual({ issues: [typeIssue(['scores'])] });
    }
  });

  it("puts the factory's message on the INVALID_TYPE Issue", () => {
    expect(
      new MapInterpretedSchema(pvl.string(), pvl.number(), { message: 'need a map' })._checkType(
        {},
        [],
      ),
    ).toEqual({ issues: [typeIssue([], 'need a map')] });
  });

  it('rejects undefined and null', () => {
    expect(scores._checkType(undefined, [])).toEqual({ issues: [typeIssue([])] });
    expect(scores._checkType(null, [])).toEqual({ issues: [typeIssue([])] });
  });

  it('accepts a Map from another realm', () => {
    expect(scores._checkType(vm.runInNewContext('new Map([["a", 1]])'), [])).toEqual({
      value: new Map([['a', 1]]),
    });
  });

  it('accepts a Map subclass, returning a plain Map', () => {
    class Registry extends Map<string, number> {}
    const output = assertSuccess(scores._checkType(new Registry([['a', 1]]), []));
    expect(output).toEqual(new Map([['a', 1]]));
    expect(Object.getPrototypeOf(output)).toBe(Map.prototype);
  });

  it('keeps NaN, the infinities and -0 as keys and values', () => {
    const any = new MapInterpretedSchema(pvl.any(), pvl.any());
    const input = new Map<unknown, unknown>([
      [Number.NaN, Number.NaN],
      [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
      ['zero', -0],
    ]);
    const output = assertSuccess(any._checkType(input, []));
    expect(output).toEqual(input);
    expect(Object.is(output?.get('zero'), -0)).toBe(true);
  });

  it('accepts an empty Map and entries with empty keys and values', () => {
    expect(scores._checkType(new Map(), [])).toEqual({ value: new Map() });
    const any = new MapInterpretedSchema(pvl.any(), pvl.any());
    const input = new Map<unknown, unknown>([
      ['', []],
      [{}, new Set()],
    ]);
    expect(any._checkType(input, [])).toEqual({ value: input });
  });

  it('keeps __proto__, constructor and numeric-string keys as Map keys', () => {
    const input = new Map([
      ['__proto__', 1],
      ['constructor', 2],
      ['0', 3],
    ]);
    const output = assertSuccess(scores._checkType(input, []));
    expect(output).toEqual(input);
    expect(output?.get('__proto__')).toBe(1);
  });

  it('accepts a cyclic and a frozen Map, returning an unfrozen copy', () => {
    const loop = new Map<unknown, unknown>();
    loop.set(loop, loop);
    const any = new MapInterpretedSchema(pvl.any(), pvl.any());
    expect(assertSuccess(any._checkType(loop, [])).get(loop)).toBe(loop);
    const frozen = assertSuccess(scores._checkType(Object.freeze(new Map([['a', 1]])), []));
    expect(frozen).toEqual(new Map([['a', 1]]));
    expect(Object.isFrozen(frozen)).toBe(false);
  });

  it('keeps non-ASCII and very long keys whole', () => {
    const long = 'é'.repeat(10_000);
    const input = new Map([
      ['Žluťoučký 🐴', 1],
      ['שלום', 2],
      [long, 3],
    ]);
    expect(scores._checkType(input, [])).toEqual({ value: input });
  });

  // N/A: off-by-one boundaries, because it has no size constraint and compares no number.
});
