import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { pvl } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

const noParameters = (): void => {};
const twoParameters = (a: unknown, b: unknown): unknown => [a, b];
// `fn.length` counts neither the rest parameter nor anything from `b`, the first defaulted one.
const restAndDefault = (a: unknown, b = 1, ...rest: unknown[]): unknown => [a, b, rest];
// A generator can't be an arrow function, which lint requires here.
const generatorFunction: unknown = vm.runInNewContext('(function* generate() {})');

describe('pvl.function()', () => {
  describe('{ message }', () => {
    it("replaces the type check's message and keeps its code", () => {
      expect(pvl.function({ message: 'custom' }).validate('x').issues).toMatchObject([
        { code: 'INVALID_TYPE', message: 'custom' },
      ]);
    });

    it('falls back to "Invalid type" when empty', () => {
      expect(pvl.function({ message: '' }).validate('x').issues?.[0]?.message).toBe('Invalid type');
    });

    it("leaves a Constraint's message alone", () => {
      expect(
        pvl
          .function({ message: 'custom' })
          .min(1)
          .validate(() => {}).issues?.[0]?.message,
      ).toBe('Function declares too few parameters');
    });
  });

  it('accepts a function, handing back the same function', () => {
    const result = pvl.function().validate(twoParameters);
    assertSuccess(result);
    expect(result.value).toBe(twoParameters);
  });

  it.each([
    ['an arrow function', noParameters],
    ['a bound function', twoParameters.bind(null)],
    ['an async function', async (): Promise<void> => {}],
    ['a generator function', generatorFunction],
    ['a class', class User {}],
    ['a Proxy of a function', new Proxy(noParameters, {})],
    ['a function from another realm', vm.runInNewContext('(function (a) {})') as unknown],
  ])('accepts %s', (_, value) => {
    expect(pvl.function().validate(value).issues).toBeUndefined();
  });

  it.each([
    ['a string', 'function'],
    ['a number', 1],
    ['an object with a call method', { call: noParameters, length: 0 }],
    ['null', null],
    ['undefined', undefined],
  ])('rejects %s with INVALID_TYPE "Expected function"', (_, value) => {
    expect(pvl.function().validate(value).issues).toEqual([
      expect.objectContaining({
        code: 'INVALID_TYPE',
        message: 'Expected function',
        path: undefined,
      }),
    ]);
  });

  describe('.min()', () => {
    it('accepts a function declaring exactly the bound, and more', () => {
      expect(pvl.function().min(2).validate(twoParameters).issues).toBeUndefined();
      expect(pvl.function().min(1).validate(twoParameters).issues).toBeUndefined();
    });

    it('rejects a function declaring fewer with TOO_SMALL', () => {
      expect(pvl.function().min(1).validate(noParameters).issues).toEqual([
        expect.objectContaining({
          code: 'TOO_SMALL',
          message: 'Function declares too few parameters',
        }),
      ]);
    });

    it('reports its custom message', () => {
      expect(
        pvl.function().min(1, { message: 'needs a callback argument' }).validate(noParameters)
          .issues?.[0]?.message,
      ).toBe('needs a callback argument');
    });
  });

  describe('.max()', () => {
    it('accepts a function declaring exactly the bound, and fewer', () => {
      expect(pvl.function().max(2).validate(twoParameters).issues).toBeUndefined();
      expect(pvl.function().max(2).validate(noParameters).issues).toBeUndefined();
    });

    it('rejects a function declaring more with TOO_BIG', () => {
      expect(pvl.function().max(1).validate(twoParameters).issues).toEqual([
        expect.objectContaining({
          code: 'TOO_BIG',
          message: 'Function declares too many parameters',
        }),
      ]);
    });

    it('reports its custom message', () => {
      expect(
        pvl.function().max(0, { message: 'takes nothing' }).validate(twoParameters).issues?.[0]
          ?.message,
      ).toBe('takes nothing');
    });
  });

  describe('.length()', () => {
    it('accepts a function declaring exactly the count', () => {
      expect(pvl.function().length(2).validate(twoParameters).issues).toBeUndefined();
    });

    it.each([
      ['fewer', noParameters],
      ['more', (a: unknown, b: unknown, c: unknown): unknown => [a, b, c]],
    ])('rejects a function declaring %s with INVALID_LENGTH', (_, value) => {
      expect(pvl.function().length(2).validate(value).issues).toEqual([
        expect.objectContaining({
          code: 'INVALID_LENGTH',
          message: 'Function declares the wrong number of parameters',
        }),
      ]);
    });

    it('reports its custom message', () => {
      expect(
        pvl.function().length(1, { message: 'one argument' }).validate(noParameters).issues?.[0]
          ?.message,
      ).toBe('one argument');
    });

    it('counts fn.length: no rest parameter, nothing from the first defaulted one, and an override', () => {
      const overridden = Object.defineProperty(noParameters.bind(null), 'length', { value: 3 });
      expect(pvl.function().length(1).validate(restAndDefault).issues).toBeUndefined();
      expect(pvl.function().length(3).validate(overridden).issues).toBeUndefined();
    });
  });

  it('reports every failing Constraint, in chain order', () => {
    expect(issueCodes(pvl.function().min(1).length(2).validate(noParameters))).toEqual([
      'TOO_SMALL',
      'INVALID_LENGTH',
    ]);
  });

  it('runs no Constraint when the base check fails', () => {
    expect(issueCodes(pvl.function().min(1).max(0).validate('f'))).toEqual(['INVALID_TYPE']);
  });

  describe('.optional()', () => {
    it('accepts undefined', () => {
      const result = pvl.function().min(1).optional().validate(undefined);
      assertSuccess(result);
      expect(result.value).toBeUndefined();
    });

    it('still validates a defined value', () => {
      expect(issueCodes(pvl.function().optional().validate(null))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.nullable()', () => {
    it('accepts null', () => {
      const result = pvl.function().nullable().validate(null);
      assertSuccess(result);
      expect(result.value).toBeNull();
    });

    it('still validates a non-null value', () => {
      expect(issueCodes(pvl.function().nullable().validate(undefined))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.default()', () => {
    it('replaces undefined with the default', () => {
      const result = pvl.function().default(noParameters).validate(undefined);
      assertSuccess(result);
      expect(result.value).toBe(noParameters);
    });

    it('validates the default against a Constraint', () => {
      expect(issueCodes(pvl.function().min(1).default(noParameters).validate(undefined))).toEqual([
        'TOO_SMALL',
      ]);
    });
  });

  describe('.refine()', () => {
    it('rejects a function failing the predicate with its message', () => {
      const schema = pvl
        .function()
        .refine((value) => value.name === 'twoParameters', { message: 'wrong function' });
      expect(schema.validate(twoParameters).issues).toBeUndefined();
      expect(schema.validate(noParameters).issues?.[0]?.message).toBe('wrong function');
    });
  });

  describe('.transform()', () => {
    it('hands the accepted function to the transform, which can call it', () => {
      const result = pvl
        .function()
        .transform((value) => value(1, 2))
        .validate(twoParameters);
      assertSuccess(result);
      expect(result.value).toEqual([1, 2]);
    });
  });

  describe('nested', () => {
    it('reports a failing object field at its key', () => {
      const result = pvl.object({ onClick: pvl.function().max(1) }).validate({
        onClick: twoParameters,
      });
      expect(result.issues).toEqual([
        expect.objectContaining({
          code: 'TOO_BIG',
          message: 'Function declares too many parameters',
          path: ['onClick'],
        }),
      ]);
    });

    it('reports a failing array item at its index', () => {
      const result = pvl.array(pvl.function()).validate([noParameters, 'f']);
      expect(result.issues).toEqual([
        expect.objectContaining({ code: 'INVALID_TYPE', message: 'Expected function', path: [1] }),
      ]);
    });

    it('accepts a function as a union member', () => {
      const schema = pvl.union([pvl.string(), pvl.function()]);
      expect(schema.validate(noParameters).issues).toBeUndefined();
      expect(issueCodes(schema.validate(1))).toEqual([
        'INVALID_UNION',
        'INVALID_TYPE',
        'INVALID_TYPE',
      ]);
    });
  });
});
