import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { samplesExcept } from '../testing/samples.js';
import { BigintInterpretedSchema } from './bigintInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.bigintSchema;

describe('BigintInterpretedSchema', () => {
  describe('constructor', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments; `_checkType` walks them through the shared samples.
    it("reports the type check's default message without options", () => {
      expect(new BigintInterpretedSchema().validate(1)).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new BigintInterpretedSchema({ message: 'Big' }).validate(1)).toEqual(
        failure('INVALID_TYPE', 'Big'),
      );
      expect(new BigintInterpretedSchema({ message: '' }).validate(1)).toEqual(
        failure('INVALID_TYPE', DEFAULT_MESSAGES.common.empty),
      );
    });
  });

  describe('_checkType', () => {
    it('accepts a bigint, 0n and a negative one', () => {
      for (const value of [10n, 0n, -0n, -5n, 2n ** 100n]) {
        expect(new BigintInterpretedSchema()._checkType(value, [])).toEqual({ value });
      }
    });

    it.each(samplesExcept('bigint'))('rejects %s with INVALID_TYPE', (_, value) => {
      expect(new BigintInterpretedSchema()._checkType(value, [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('rejects a BigInt object at the path', () => {
      expect(new BigintInterpretedSchema()._checkType(Object(1n), ['n'])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type, ['n']),
      );
    });
  });

  describe('min', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new BigintInterpretedSchema().min(2n);

    it('accepts exactly the minimum and above it', () => {
      expect(schema.validate(2n)).toEqual({ value: 2n });
      expect(schema.validate(2n ** 100n)).toEqual({ value: 2n ** 100n });
    });

    it('reports TOO_SMALL one below the minimum', () => {
      expect(schema.validate(1n)).toEqual(failure('TOO_SMALL', MESSAGES.min));
      expect(schema.validate(-(2n ** 100n))).toEqual(failure('TOO_SMALL', MESSAGES.min));
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(
        new BigintInterpretedSchema().min(2n, { message: 'low' })._validate(1n, ['n']),
      ).toEqual(failure('TOO_SMALL', 'low', ['n']));
      expect(new BigintInterpretedSchema().min(2n, { message: '' }).validate(1n)).toEqual(
        failure('TOO_SMALL', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('never runs after a failed type check', () => {
      expect(schema.validate(5)).toEqual(failure('INVALID_TYPE', MESSAGES.type));
    });

    // N/A: NaN, the infinities and -0, because a bigint has none of them.
  });

  describe('max', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new BigintInterpretedSchema().max(2n);

    it('accepts exactly the maximum and below it', () => {
      expect(schema.validate(2n)).toEqual({ value: 2n });
      expect(schema.validate(-(2n ** 100n))).toEqual({ value: -(2n ** 100n) });
    });

    it('reports TOO_BIG one above the maximum', () => {
      expect(schema.validate(3n)).toEqual(failure('TOO_BIG', MESSAGES.max));
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(new BigintInterpretedSchema().max(2n, { message: 'high' })._validate(3n, [0])).toEqual(
        failure('TOO_BIG', 'high', [0]),
      );
      expect(new BigintInterpretedSchema().max(2n, { message: '' }).validate(3n)).toEqual(
        failure('TOO_BIG', DEFAULT_MESSAGES.common.empty),
      );
    });

    // N/A: NaN, the infinities and -0, because a bigint has none of them.
  });

  describe('coerce', () => {
    const schema = new BigintInterpretedSchema().coerce();

    it('turns an integer string and an integer number into a bigint before the type check', () => {
      expect(schema.validate('10')).toEqual({ value: 10n });
      expect(schema.validate('')).toEqual({ value: 0n });
      expect(schema.validate(-0)).toEqual({ value: 0n });
      expect(schema.validate(42)).toEqual({ value: 42n });
    });

    it('reports INVALID_TYPE for what BigInt() cannot convert', () => {
      for (const value of ['12.5', 'abc', 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(schema.validate(value)).toEqual(failure('INVALID_TYPE', MESSAGES.type));
      }
    });

    it('leaves every other type to the type check', () => {
      for (const value of [undefined, null, true, [], {}]) {
        expect(schema.validate(value)).toEqual(failure('INVALID_TYPE', MESSAGES.type));
      }
    });

    it('hands the coerced bigint to the Constraints', () => {
      expect(new BigintInterpretedSchema().coerce().min(5n).validate('4')).toEqual(
        failure('TOO_SMALL', MESSAGES.min),
      );
    });

    // N/A: the remaining inputs, because `coerceToBigint`'s own test walks every one.
  });
});
