import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { assertSuccess } from '../testing/assertSuccess.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { samplesExcept, samplesOf } from '../testing/samples.js';
import { NumberInterpretedSchema } from './numberInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.numberSchema;

const NUMBERS = ['Infinity', '-Infinity', '-0', 'integer', 'fraction'] as const;

describe('NumberInterpretedSchema', () => {
  describe('constructor', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments; `_checkType` walks them through the shared samples.
    it("reports the type check's default message without options", () => {
      expect(new NumberInterpretedSchema().validate('1')).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new NumberInterpretedSchema({ message: 'Count it' }).validate('1')).toEqual(
        failure('INVALID_TYPE', 'Count it'),
      );
      expect(new NumberInterpretedSchema({ message: '' }).validate('1')).toEqual(
        failure('INVALID_TYPE', DEFAULT_MESSAGES.common.empty),
      );
    });
  });

  describe('_checkType', () => {
    it.each(samplesOf(...NUMBERS))('accepts %s', (_, value) => {
      expect(
        Object.is(assertSuccess(new NumberInterpretedSchema()._checkType(value, [])), value),
      ).toBe(true);
    });

    it.each(samplesExcept(...NUMBERS))('rejects %s with INVALID_TYPE', (_, value) => {
      expect(new NumberInterpretedSchema()._checkType(value, [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('rejects a Number object at the path', () => {
      expect(new NumberInterpretedSchema()._checkType(Object(1), ['n'])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type, ['n']),
      );
    });
  });

  describe('min', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new NumberInterpretedSchema().min(2);

    it('accepts exactly the minimum and above it, Infinity included', () => {
      expect(schema.validate(2)).toEqual({ value: 2 });
      expect(schema.validate(2.5)).toEqual({ value: 2.5 });
      expect(schema.validate(Number.POSITIVE_INFINITY)).toEqual({
        value: Number.POSITIVE_INFINITY,
      });
    });

    it('reports TOO_SMALL just below the minimum and for -Infinity', () => {
      expect(schema.validate(1.999)).toEqual(failure('TOO_SMALL', MESSAGES.min));
      expect(schema.validate(1)).toEqual(failure('TOO_SMALL', MESSAGES.min));
      expect(schema.validate(Number.NEGATIVE_INFINITY)).toEqual(failure('TOO_SMALL', MESSAGES.min));
    });

    it('takes -0 as equal to a minimum of 0', () => {
      expect(Object.is(assertSuccess(new NumberInterpretedSchema().min(0).validate(-0)), -0)).toBe(
        true,
      );
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(new NumberInterpretedSchema().min(2, { message: 'low' })._validate(1, ['n'])).toEqual(
        failure('TOO_SMALL', 'low', ['n']),
      );
      expect(new NumberInterpretedSchema().min(2, { message: '' }).validate(1)).toEqual(
        failure('TOO_SMALL', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('rejects every number for a minimum of NaN', () => {
      expect(new NumberInterpretedSchema().min(Number.NaN).validate(1)).toEqual(
        failure('TOO_SMALL', MESSAGES.min),
      );
    });

    it('never runs after a failed type check, so NaN reports INVALID_TYPE only', () => {
      expect(schema.validate(Number.NaN)).toEqual(failure('INVALID_TYPE', MESSAGES.type));
    });
  });

  describe('max', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new NumberInterpretedSchema().max(2);

    it('accepts exactly the maximum and below it, -Infinity included', () => {
      expect(schema.validate(2)).toEqual({ value: 2 });
      expect(schema.validate(-1)).toEqual({ value: -1 });
      expect(schema.validate(Number.NEGATIVE_INFINITY)).toEqual({
        value: Number.NEGATIVE_INFINITY,
      });
    });

    it('reports TOO_BIG just above the maximum and for Infinity', () => {
      expect(schema.validate(2.001)).toEqual(failure('TOO_BIG', MESSAGES.max));
      expect(schema.validate(3)).toEqual(failure('TOO_BIG', MESSAGES.max));
      expect(schema.validate(Number.POSITIVE_INFINITY)).toEqual(failure('TOO_BIG', MESSAGES.max));
    });

    it('takes 0 as equal to a maximum of -0', () => {
      expect(new NumberInterpretedSchema().max(-0).validate(0)).toEqual({ value: 0 });
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(new NumberInterpretedSchema().max(2, { message: 'high' })._validate(3, [1])).toEqual(
        failure('TOO_BIG', 'high', [1]),
      );
      expect(new NumberInterpretedSchema().max(2, { message: '' }).validate(3)).toEqual(
        failure('TOO_BIG', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('rejects every number for a maximum of NaN', () => {
      expect(new NumberInterpretedSchema().max(Number.NaN).validate(1)).toEqual(
        failure('TOO_BIG', MESSAGES.max),
      );
    });
  });

  describe('int', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new NumberInterpretedSchema().int();

    it('accepts an integer, 0, -0 and the largest safe integer', () => {
      expect(schema.validate(42)).toEqual({ value: 42 });
      expect(schema.validate(0)).toEqual({ value: 0 });
      expect(Object.is(assertSuccess(schema.validate(-0)), -0)).toBe(true);
      expect(schema.validate(Number.MAX_SAFE_INTEGER)).toEqual({ value: Number.MAX_SAFE_INTEGER });
    });

    it('reports NOT_INTEGER for a fraction and for the infinities', () => {
      expect(schema.validate(1.5)).toEqual(failure('NOT_INTEGER', MESSAGES.int));
      expect(schema.validate(Number.POSITIVE_INFINITY)).toEqual(
        failure('NOT_INTEGER', MESSAGES.int),
      );
      expect(schema.validate(Number.NEGATIVE_INFINITY)).toEqual(
        failure('NOT_INTEGER', MESSAGES.int),
      );
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(new NumberInterpretedSchema().int({ message: 'whole' })._validate(0.5, ['n'])).toEqual(
        failure('NOT_INTEGER', 'whole', ['n']),
      );
      expect(new NumberInterpretedSchema().int({ message: '' }).validate(0.5)).toEqual(
        failure('NOT_INTEGER', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('collects every failed Constraint in chain order', () => {
      expect(new NumberInterpretedSchema().min(2).int().validate(1.5)).toEqual({
        issues: [
          { code: 'TOO_SMALL', message: MESSAGES.min, path: undefined },
          { code: 'NOT_INTEGER', message: MESSAGES.int, path: undefined },
        ],
      });
    });
  });

  describe('coerce', () => {
    const schema = new NumberInterpretedSchema().coerce();

    it('turns a numeric string and a boolean into a number before the type check', () => {
      expect(schema.validate('42')).toEqual({ value: 42 });
      expect(assertSuccess(schema.validate('-0'))).toBe(-0);
      expect(schema.validate('Infinity')).toEqual({ value: Number.POSITIVE_INFINITY });
      expect(schema.validate('')).toEqual({ value: 0 });
      expect(schema.validate(true)).toEqual({ value: 1 });
    });

    it('reports INVALID_TYPE for a string that parses to NaN', () => {
      expect(schema.validate('abc')).toEqual(failure('INVALID_TYPE', MESSAGES.type));
      expect(schema.validate('Žluťoučký 🐴')).toEqual(failure('INVALID_TYPE', MESSAGES.type));
    });

    it('leaves every other type to the type check', () => {
      expect(schema.validate(undefined)).toEqual(failure('INVALID_TYPE', MESSAGES.type));
      expect(schema.validate(null)).toEqual(failure('INVALID_TYPE', MESSAGES.type));
      expect(schema.validate(10n)).toEqual(failure('INVALID_TYPE', MESSAGES.type));
      expect(schema.validate([])).toEqual(failure('INVALID_TYPE', MESSAGES.type));
    });

    it('hands the coerced number to the Constraints', () => {
      expect(new NumberInterpretedSchema().coerce().int().validate('1.5')).toEqual(
        failure('NOT_INTEGER', MESSAGES.int),
      );
    });

    // N/A: the remaining inputs, because `coerceToNumber`'s own test walks every one.
  });
});
