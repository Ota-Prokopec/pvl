import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { pvl } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

const DIGITS = /\d+/u;

describe('pvl.regexp()', () => {
  describe('{ message }', () => {
    it("replaces the type check's message and keeps its code", () => {
      expect(pvl.regexp({ message: 'custom' }).validate('x').issues).toMatchObject([
        { code: 'INVALID_TYPE', message: 'custom' },
      ]);
    });

    it('falls back to "Invalid type" when empty', () => {
      expect(pvl.regexp({ message: '' }).validate('x').issues?.[0]?.message).toBe('Invalid type');
    });
  });

  it('accepts a RegExp, handing back the same instance', () => {
    const result = pvl.regexp().validate(DIGITS);
    assertSuccess(result);
    expect(result.value).toBe(DIGITS);
  });

  it('accepts a RegExp from another realm', () => {
    const regexp: unknown = vm.runInNewContext('/a/g');
    expect(regexp instanceof RegExp).toBe(false);
    expect(pvl.regexp().validate(regexp).issues).toBeUndefined();
  });

  it('accepts a RegExp subclass instance and RegExp.prototype itself', () => {
    class Pattern extends RegExp {}
    expect(pvl.regexp().validate(new Pattern('a')).issues).toBeUndefined();
    expect(pvl.regexp().validate(RegExp.prototype).issues).toBeUndefined();
  });

  it.each([
    ['a string', '\\d+'],
    ['a number', 1],
    ['null', null],
    ['undefined', undefined],
    ['a plain object', {}],
    ['a duck-typed object with a truthy Symbol.match', { [Symbol.match]: true, source: 'a' }],
    ['an object inheriting from RegExp.prototype', Object.create(RegExp.prototype) as object],
    ['a Proxy of a RegExp', new Proxy(/a/u, {})],
  ])('rejects %s with INVALID_TYPE "Expected regexp"', (_, value) => {
    expect(pvl.regexp().validate(value).issues).toEqual([
      expect.objectContaining({
        code: 'INVALID_TYPE',
        message: 'Expected regexp',
        path: undefined,
      }),
    ]);
  });

  describe('.optional()', () => {
    it('accepts undefined', () => {
      const result = pvl.regexp().optional().validate(undefined);
      assertSuccess(result);
      expect(result.value).toBeUndefined();
    });

    it('still validates a defined value', () => {
      expect(issueCodes(pvl.regexp().optional().validate(null))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.nullable()', () => {
    it('accepts null', () => {
      const result = pvl.regexp().nullable().validate(null);
      assertSuccess(result);
      expect(result.value).toBeNull();
    });

    it('still validates a non-null value', () => {
      expect(issueCodes(pvl.regexp().nullable().validate(undefined))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.default()', () => {
    it('replaces undefined with the default', () => {
      const result = pvl.regexp().default(DIGITS).validate(undefined);
      assertSuccess(result);
      expect(result.value).toBe(DIGITS);
    });

    it('leaves a given RegExp alone', () => {
      const other = /a/u;
      const result = pvl.regexp().default(DIGITS).validate(other);
      assertSuccess(result);
      expect(result.value).toBe(other);
    });
  });

  describe('.refine()', () => {
    it('accepts a RegExp satisfying the predicate', () => {
      const schema = pvl.regexp().refine((value) => value.flags.includes('u'));
      expect(schema.validate(DIGITS).issues).toBeUndefined();
    });

    it('rejects a RegExp failing the predicate with its message', () => {
      const schema = pvl
        .regexp()
        .refine((value) => value.flags.includes('g'), { message: 'must be global' });
      expect(schema.validate(DIGITS).issues?.[0]?.message).toBe('must be global');
    });

    it('never runs the predicate when the base check already failed', () => {
      const schema = pvl.regexp().refine(() => {
        throw new Error('should not be called');
      });
      expect(issueCodes(schema.validate('a'))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.transform()', () => {
    it('converts the accepted RegExp', () => {
      const result = pvl
        .regexp()
        .transform((value) => value.source)
        .validate(DIGITS);
      assertSuccess(result);
      expect(result.value).toBe('\\d+');
    });

    it('still rejects an invalid input without running the transform', () => {
      expect(
        issueCodes(
          pvl
            .regexp()
            .transform((value) => value.source)
            .validate('a'),
        ),
      ).toEqual(['INVALID_TYPE']);
    });
  });

  describe('nested', () => {
    it('reports a failing object field at its key', () => {
      const result = pvl.object({ pattern: pvl.regexp() }).validate({ pattern: 'a' });
      expect(result.issues).toEqual([
        expect.objectContaining({
          code: 'INVALID_TYPE',
          message: 'Expected regexp',
          path: ['pattern'],
        }),
      ]);
    });

    it('reports a failing array item at its index', () => {
      const result = pvl.array(pvl.regexp()).validate([DIGITS, 'a']);
      expect(result.issues).toEqual([
        expect.objectContaining({ code: 'INVALID_TYPE', message: 'Expected regexp', path: [1] }),
      ]);
    });

    it('accepts a RegExp as a union member', () => {
      const schema = pvl.union([pvl.string(), pvl.regexp()]);
      expect(schema.validate(DIGITS).issues).toBeUndefined();
      expect(issueCodes(schema.validate(1))).toEqual([
        'INVALID_UNION',
        'INVALID_TYPE',
        'INVALID_TYPE',
      ]);
    });
  });
});
