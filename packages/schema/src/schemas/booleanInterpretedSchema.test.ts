import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { samplesExcept, samplesOf } from '../testing/samples.js';
import { BooleanInterpretedSchema } from './booleanInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.booleanSchema;

describe('BooleanInterpretedSchema', () => {
  // N/A for the constructor and each Constraint: wrong types, `null`, collections, special keys,
  // cyclic, frozen and class-instance objects, because each takes typed arguments and a
  // Constraint runs only on a value the type check accepted. `_checkType` walks every item
  // through the shared samples.

  describe('constructor', () => {
    it("reports the type check's default message without options", () => {
      expect(new BooleanInterpretedSchema().validate('true')).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new BooleanInterpretedSchema({ message: 'Yes or no' }).validate(1)).toEqual(
        failure('INVALID_TYPE', 'Yes or no'),
      );
      expect(new BooleanInterpretedSchema({ message: '' }).validate(1)).toEqual(
        failure('INVALID_TYPE', DEFAULT_MESSAGES.common.empty),
      );
    });
  });

  describe('_checkType', () => {
    it.each(samplesOf('true', 'false'))('accepts %s', (_, value) => {
      expect(new BooleanInterpretedSchema()._checkType(value, [])).toEqual({ value });
    });

    it.each(samplesExcept('true', 'false'))('rejects %s with INVALID_TYPE', (_, value) => {
      expect(new BooleanInterpretedSchema()._checkType(value, [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('rejects a Boolean object at the path', () => {
      expect(new BooleanInterpretedSchema()._checkType(Object(true), ['b'])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type, ['b']),
      );
    });
  });

  describe('coerce', () => {
    const schema = new BooleanInterpretedSchema().coerce();

    it('turns a string, a number and a bigint into their truthiness', () => {
      expect(schema.validate('false')).toEqual({ value: true });
      expect(schema.validate('')).toEqual({ value: false });
      expect(schema.validate(1)).toEqual({ value: true });
      expect(schema.validate(0)).toEqual({ value: false });
      expect(schema.validate(-0)).toEqual({ value: false });
      expect(schema.validate(Number.NaN)).toEqual({ value: false });
      expect(schema.validate(Number.NEGATIVE_INFINITY)).toEqual({ value: true });
      expect(schema.validate(0n)).toEqual({ value: false });
    });

    it('leaves every other type to the type check', () => {
      for (const value of [undefined, null, [], {}, Symbol('id')]) {
        expect(schema.validate(value)).toEqual(failure('INVALID_TYPE', MESSAGES.type));
      }
    });

    it('keeps a boolean as it is', () => {
      expect(schema.validate(false)).toEqual({ value: false });
    });

    // N/A: the remaining inputs, because `coerceToBoolean`'s own test walks every one.
  });
});
