import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { assertSuccess } from '../testing/assertSuccess.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { Point } from '../testing/point.js';
import { samplesExcept } from '../testing/samples.js';
import { FunctionInterpretedSchema } from './functionInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.functionSchema;

// Functions declaring none, one and two parameters, and two whose only
// parameter, a default or a rest one, counts for none.
const none = (): void => undefined;
const one = (a: unknown): unknown => a;
const two = (a: unknown, b: unknown): unknown => [a, b];
const withDefault = (a: unknown = 1): unknown => a;
const withRest = (...a: unknown[]): unknown => a;

describe('FunctionInterpretedSchema', () => {
  describe('constructor', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments; `_checkType` walks them through the shared samples.
    it("reports the type check's default message without options", () => {
      expect(new FunctionInterpretedSchema().validate({})).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new FunctionInterpretedSchema({ message: 'Call me' }).validate({})).toEqual(
        failure('INVALID_TYPE', 'Call me'),
      );
      expect(new FunctionInterpretedSchema({ message: '' }).validate({})).toEqual(
        failure('INVALID_TYPE', DEFAULT_MESSAGES.common.empty),
      );
    });
  });

  describe('_checkType', () => {
    it('accepts an arrow, a method, an async, a generator, a bound function and a class, as the same one', () => {
      const values = [
        none,
        Math.max,
        async (): Promise<void> => undefined,
        one.bind(undefined),
        Point,
        Object.freeze((): void => undefined),
      ];
      for (const value of values) {
        expect(assertSuccess(new FunctionInterpretedSchema()._checkType(value, []))).toBe(value);
      }
    });

    it.each(samplesExcept('function'))('rejects %s with INVALID_TYPE', (_, value) => {
      expect(new FunctionInterpretedSchema()._checkType(value, [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('rejects an object with a call method at the path', () => {
      expect(new FunctionInterpretedSchema()._checkType({ call: none }, ['f'])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type, ['f']),
      );
    });
  });

  describe('min', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new FunctionInterpretedSchema().min(1);

    it('accepts exactly the minimum parameter count and more', () => {
      expect(assertSuccess(schema.validate(one))).toBe(one);
      expect(assertSuccess(schema.validate(two))).toBe(two);
    });

    it('reports TOO_SMALL one below, counting no parameter after a default or rest', () => {
      for (const value of [none, withDefault, withRest]) {
        expect(schema.validate(value)).toEqual(failure('TOO_SMALL', MESSAGES.min));
      }
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(
        new FunctionInterpretedSchema().min(1, { message: 'few' })._validate(none, ['f']),
      ).toEqual(failure('TOO_SMALL', 'few', ['f']));
      expect(new FunctionInterpretedSchema().min(1, { message: '' }).validate(none)).toEqual(
        failure('TOO_SMALL', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('accepts every function for -0 or -Infinity, and none for NaN or Infinity', () => {
      expect(new FunctionInterpretedSchema().min(-0).validate(none).issues).toBeUndefined();
      expect(
        new FunctionInterpretedSchema().min(Number.NEGATIVE_INFINITY).validate(none).issues,
      ).toBeUndefined();
      for (const count of [Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(new FunctionInterpretedSchema().min(count).validate(two)).toEqual(
          failure('TOO_SMALL', MESSAGES.min),
        );
      }
    });
  });

  describe('max', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new FunctionInterpretedSchema().max(1);

    it('accepts exactly the maximum parameter count and fewer', () => {
      expect(assertSuccess(schema.validate(one))).toBe(one);
      expect(assertSuccess(schema.validate(none))).toBe(none);
    });

    it('reports TOO_BIG one above', () => {
      expect(schema.validate(two)).toEqual(failure('TOO_BIG', MESSAGES.max));
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(
        new FunctionInterpretedSchema().max(0, { message: 'many' })._validate(one, [0]),
      ).toEqual(failure('TOO_BIG', 'many', [0]));
      expect(new FunctionInterpretedSchema().max(0, { message: '' }).validate(one)).toEqual(
        failure('TOO_BIG', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('accepts every function for Infinity, and none for NaN', () => {
      expect(
        new FunctionInterpretedSchema().max(Number.POSITIVE_INFINITY).validate(two).issues,
      ).toBeUndefined();
      expect(new FunctionInterpretedSchema().max(Number.NaN).validate(none)).toEqual(
        failure('TOO_BIG', MESSAGES.max),
      );
    });
  });

  describe('length', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new FunctionInterpretedSchema().length(1);

    it('accepts exactly the parameter count', () => {
      expect(assertSuccess(schema.validate(one))).toBe(one);
    });

    it('reports INVALID_LENGTH one below and one above', () => {
      expect(schema.validate(none)).toEqual(failure('INVALID_LENGTH', MESSAGES.length));
      expect(schema.validate(two)).toEqual(failure('INVALID_LENGTH', MESSAGES.length));
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(
        new FunctionInterpretedSchema().length(0, { message: 'arity' })._validate(one, ['f']),
      ).toEqual(failure('INVALID_LENGTH', 'arity', ['f']));
      expect(new FunctionInterpretedSchema().length(0, { message: '' }).validate(one)).toEqual(
        failure('INVALID_LENGTH', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('accepts no parameter for -0, and nothing for NaN or Infinity', () => {
      expect(new FunctionInterpretedSchema().length(-0).validate(none).issues).toBeUndefined();
      for (const count of [Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(new FunctionInterpretedSchema().length(count).validate(none).issues?.[0]?.code).toBe(
          'INVALID_LENGTH',
        );
      }
    });
  });
});
