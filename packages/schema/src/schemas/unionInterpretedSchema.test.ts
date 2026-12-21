import { describe, expect, it } from 'vitest';
import { assertSuccess } from '../testing/assertSuccess.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import { pvl } from '../pvl.js';
import { UnionInterpretedSchema } from './unionInterpretedSchema.js';
import { Point } from '../testing/point.js';

const stringOrNumber = new UnionInterpretedSchema([pvl.string(), pvl.number()]);

const unionIssue = (
  path: ReadonlyArray<PropertyKey>,
  message = 'Value matches no union member',
): Issue => new Issue(ISSUE_CODE.INVALID_UNION, path, message);

describe('UnionInterpretedSchema _checkType', () => {
  it('returns the output of the first member that accepts the value', () => {
    expect(stringOrNumber._checkType('a', [])).toEqual({ value: 'a' });
    expect(stringOrNumber._checkType(1, [])).toEqual({ value: 1 });
  });

  it('stops at the first accepting member, so member order decides the output', () => {
    const length = pvl.string().transform((value) => value.length);
    const upper = pvl.string().transform((value) => value.toUpperCase());
    expect(new UnionInterpretedSchema([length, upper])._checkType('ab', [])).toEqual({
      value: 2,
    });
    expect(new UnionInterpretedSchema([upper, length])._checkType('ab', [])).toEqual({
      value: 'AB',
    });
  });

  it("reports INVALID_UNION then every member's Issues, in member order, at the same path", () => {
    expect(stringOrNumber._checkType(true, ['id'])).toEqual({
      issues: [
        unionIssue(['id']),
        new Issue(ISSUE_CODE.INVALID_TYPE, ['id'], 'Expected string'),
        new Issue(ISSUE_CODE.INVALID_TYPE, ['id'], 'Expected number'),
      ],
    });
  });

  it("keeps a nested member's full path", () => {
    const union = new UnionInterpretedSchema([pvl.object({ name: pvl.string() })]);
    expect(union._checkType({ name: 1 }, ['user'])).toEqual({
      issues: [
        unionIssue(['user']),
        new Issue(ISSUE_CODE.INVALID_TYPE, ['user', 'name'], 'Expected string'),
      ],
    });
  });

  it("puts the factory's message on the INVALID_UNION Issue only", () => {
    expect(
      new UnionInterpretedSchema([pvl.string()], { message: 'pick one' })._checkType(1, []),
    ).toEqual({
      issues: [
        unionIssue([], 'pick one'),
        new Issue(ISSUE_CODE.INVALID_TYPE, [], 'Expected string'),
      ],
    });
  });

  it('rejects every value with INVALID_UNION alone when it has no members', () => {
    expect(new UnionInterpretedSchema([])._checkType('a', [])).toEqual({
      issues: [unionIssue([])],
    });
  });

  it('rejects every wrong type, a class instance included', () => {
    for (const value of [
      true,
      10n,
      Symbol('id'),
      (): number => 1,
      [],
      {},
      new Set(),
      new Point(),
    ]) {
      expect(stringOrNumber._checkType(value, [])).toEqual({
        issues: [
          unionIssue([]),
          new Issue(ISSUE_CODE.INVALID_TYPE, [], 'Expected string'),
          new Issue(ISSUE_CODE.INVALID_TYPE, [], 'Expected number'),
        ],
      });
    }
  });

  it('accepts undefined and null only through a member that does', () => {
    expect(stringOrNumber._checkType(undefined, [])).toEqual({
      issues: [
        unionIssue([]),
        new Issue(ISSUE_CODE.INVALID_TYPE, [], 'Expected string'),
        new Issue(ISSUE_CODE.INVALID_TYPE, [], 'Expected number'),
      ],
    });
    const nullable = new UnionInterpretedSchema([pvl.number(), pvl.string().nullable()]);
    expect(nullable._checkType(null, [])).toEqual({ value: null });
  });

  it('accepts the infinities and -0 through a member that does, and NaN only through one that does', () => {
    for (const value of [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(stringOrNumber._checkType(value, [])).toEqual({ value });
    }
    expect(Object.is(assertSuccess(stringOrNumber._checkType(-0, [])), -0)).toBe(true);
    expect(stringOrNumber._checkType(Number.NaN, [])).toEqual({
      issues: [
        unionIssue([]),
        new Issue(ISSUE_CODE.INVALID_TYPE, [], 'Expected string'),
        new Issue(ISSUE_CODE.INVALID_TYPE, [], 'Expected number'),
      ],
    });
    expect(
      new UnionInterpretedSchema([pvl.string(), pvl.any()])._checkType(Number.NaN, []),
    ).toEqual({ value: Number.NaN });
  });

  it("collects a later member's boundary failure, off by one", () => {
    const shortOrSmall = new UnionInterpretedSchema([pvl.string().max(1), pvl.number().max(1)]);
    expect(shortOrSmall._checkType(1, [])).toEqual({ value: 1 });
    expect(shortOrSmall._checkType(2, [])).toEqual({
      issues: [
        unionIssue([]),
        new Issue(ISSUE_CODE.INVALID_TYPE, [], 'Expected string'),
        new Issue(ISSUE_CODE.TOO_BIG, [], 'Number is too big'),
      ],
    });
  });

  it('accepts an empty string and empty collections through a member that does', () => {
    expect(stringOrNumber._checkType('', [])).toEqual({ value: '' });
    const collections = new UnionInterpretedSchema([pvl.array(pvl.any()), pvl.object({})]);
    expect(collections._checkType([], [])).toEqual({ value: [] });
    expect(collections._checkType({}, [])).toEqual({ value: {} });
  });

  it("returns an object member's output, keeping __proto__, constructor and numeric keys own", () => {
    const union = new UnionInterpretedSchema([pvl.object({}).passthrough()]);
    const output = assertSuccess(
      union._checkType(JSON.parse('{"__proto__":1,"constructor":2,"0":3}'), []),
    ) as Record<string, unknown>;
    expect(Object.getPrototypeOf(output)).toBe(Object.prototype);
    expect(Object.keys(output)).toEqual(['0', '__proto__', 'constructor']);
  });

  it('passes a cyclic and a frozen value to its members as they are', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    const any = new UnionInterpretedSchema([pvl.number(), pvl.any()]);
    expect(assertSuccess(any._checkType(loop, []))).toBe(loop);
    const frozen = Object.freeze({ a: 1 });
    expect(assertSuccess(any._checkType(frozen, []))).toBe(frozen);
  });

  it('keeps non-ASCII and very long strings whole', () => {
    const long = 'é'.repeat(10_000);
    expect(stringOrNumber._checkType('Žluťoučký 🐴 שלום', [])).toEqual({
      value: 'Žluťoučký 🐴 שלום',
    });
    expect(stringOrNumber._checkType(long, [])).toEqual({ value: long });
  });
});
