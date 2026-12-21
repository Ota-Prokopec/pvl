import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { samplesExcept, samplesOf } from '../testing/samples.js';
import { StringInterpretedSchema } from './stringInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.stringSchema;

const TEXTS = [
  'empty string',
  'string',
  'numeric string',
  'non-ASCII string',
  'very long string',
] as const;

describe('StringInterpretedSchema', () => {
  describe('constructor', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments; `_checkType` walks them through the shared samples.
    it("reports the type check's default message without options", () => {
      expect(new StringInterpretedSchema().validate(1)).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new StringInterpretedSchema({ message: 'Name it' }).validate(1)).toEqual(
        failure('INVALID_TYPE', 'Name it'),
      );
      expect(new StringInterpretedSchema({ message: '' }).validate(1)).toEqual(
        failure('INVALID_TYPE', DEFAULT_MESSAGES.common.empty),
      );
    });

    it("keeps the options' message off the Constraints", () => {
      expect(new StringInterpretedSchema({ message: 'Name it' }).min(2).validate('a')).toEqual(
        failure('TOO_SMALL', MESSAGES.min),
      );
    });
  });

  describe('_checkType', () => {
    it.each(samplesOf(...TEXTS))('accepts the %s', (_, value) => {
      expect(new StringInterpretedSchema()._checkType(value, [])).toEqual({ value });
    });

    it.each(samplesExcept(...TEXTS))('rejects %s with INVALID_TYPE', (_, value) => {
      expect(new StringInterpretedSchema()._checkType(value, [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('rejects a String object', () => {
      expect(new StringInterpretedSchema()._checkType(Object('a'), ['name'])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type, ['name']),
      );
    });
  });

  describe('min', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new StringInterpretedSchema().min(2);

    it('accepts a string exactly as long as the minimum, or longer', () => {
      expect(schema.validate('ab')).toEqual({ value: 'ab' });
      expect(schema.validate('abc')).toEqual({ value: 'abc' });
    });

    it('reports TOO_SMALL one below the minimum, and for an empty string', () => {
      expect(schema.validate('a')).toEqual(failure('TOO_SMALL', MESSAGES.min));
      expect(schema.validate('')).toEqual(failure('TOO_SMALL', MESSAGES.min));
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(
        new StringInterpretedSchema().min(2, { message: 'short' })._validate('a', ['n']),
      ).toEqual(failure('TOO_SMALL', 'short', ['n']));
      expect(new StringInterpretedSchema().min(2, { message: '' }).validate('a')).toEqual(
        failure('TOO_SMALL', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('counts UTF-16 code units, so an emoji counts as two', () => {
      expect(new StringInterpretedSchema().min(2).validate('🐴')).toEqual({ value: '🐴' });
      expect(new StringInterpretedSchema().min(2).validate('é')).toEqual(
        failure('TOO_SMALL', MESSAGES.min),
      );
    });

    it('accepts a very long string', () => {
      const long = 'é'.repeat(10_000);
      expect(schema.validate(long)).toEqual({ value: long });
    });

    it('accepts every string for a minimum of 0, -0 or -Infinity', () => {
      expect(new StringInterpretedSchema().min(0).validate('')).toEqual({ value: '' });
      expect(new StringInterpretedSchema().min(-0).validate('')).toEqual({ value: '' });
      expect(new StringInterpretedSchema().min(Number.NEGATIVE_INFINITY).validate('')).toEqual({
        value: '',
      });
    });

    it('rejects every string for a minimum of NaN or Infinity', () => {
      expect(new StringInterpretedSchema().min(Number.NaN).validate('abc')).toEqual(
        failure('TOO_SMALL', MESSAGES.min),
      );
      expect(new StringInterpretedSchema().min(Number.POSITIVE_INFINITY).validate('abc')).toEqual(
        failure('TOO_SMALL', MESSAGES.min),
      );
    });

    it('never runs after a failed type check', () => {
      expect(schema.validate(undefined)).toEqual(failure('INVALID_TYPE', MESSAGES.type));
    });
  });

  describe('max', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new StringInterpretedSchema().max(2);

    it('accepts a string exactly as long as the maximum, shorter, or empty', () => {
      expect(schema.validate('ab')).toEqual({ value: 'ab' });
      expect(schema.validate('a')).toEqual({ value: 'a' });
      expect(schema.validate('')).toEqual({ value: '' });
    });

    it('reports TOO_BIG one above the maximum, and for a very long string', () => {
      expect(schema.validate('abc')).toEqual(failure('TOO_BIG', MESSAGES.max));
      expect(schema.validate('é'.repeat(10_000))).toEqual(failure('TOO_BIG', MESSAGES.max));
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(new StringInterpretedSchema().max(0, { message: 'long' })._validate('a', [0])).toEqual(
        failure('TOO_BIG', 'long', [0]),
      );
      expect(new StringInterpretedSchema().max(0, { message: '' }).validate('a')).toEqual(
        failure('TOO_BIG', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('counts an emoji as two', () => {
      expect(new StringInterpretedSchema().max(1).validate('🐴')).toEqual(
        failure('TOO_BIG', MESSAGES.max),
      );
    });

    it('accepts every string for a maximum of Infinity, and none for NaN', () => {
      expect(new StringInterpretedSchema().max(Number.POSITIVE_INFINITY).validate('abc')).toEqual({
        value: 'abc',
      });
      expect(new StringInterpretedSchema().max(Number.NaN).validate('')).toEqual(
        failure('TOO_BIG', MESSAGES.max),
      );
    });

    it('accepts only an empty string for a maximum of -0', () => {
      expect(new StringInterpretedSchema().max(-0).validate('')).toEqual({ value: '' });
      expect(new StringInterpretedSchema().max(-0).validate('a')).toEqual(
        failure('TOO_BIG', MESSAGES.max),
      );
    });
  });

  describe('length', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new StringInterpretedSchema().length(2);

    it('accepts a string of exactly the length', () => {
      expect(schema.validate('ab')).toEqual({ value: 'ab' });
      expect(schema.validate('🐴')).toEqual({ value: '🐴' });
    });

    it('reports INVALID_LENGTH one below and one above, and for an empty string', () => {
      expect(schema.validate('a')).toEqual(failure('INVALID_LENGTH', MESSAGES.length));
      expect(schema.validate('abc')).toEqual(failure('INVALID_LENGTH', MESSAGES.length));
      expect(schema.validate('')).toEqual(failure('INVALID_LENGTH', MESSAGES.length));
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(
        new StringInterpretedSchema().length(1, { message: 'one' })._validate('', ['k']),
      ).toEqual(failure('INVALID_LENGTH', 'one', ['k']));
      expect(new StringInterpretedSchema().length(1, { message: '' }).validate('')).toEqual(
        failure('INVALID_LENGTH', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('accepts an empty string for a length of -0, and nothing for NaN, Infinity or a fraction', () => {
      expect(new StringInterpretedSchema().length(-0).validate('')).toEqual({ value: '' });
      for (const length of [Number.NaN, Number.POSITIVE_INFINITY, 1.5]) {
        expect(new StringInterpretedSchema().length(length).validate('a').issues?.[0]?.code).toBe(
          'INVALID_LENGTH',
        );
      }
    });

    it('accepts a very long string of exactly the length', () => {
      const long = 'é'.repeat(10_000);
      expect(new StringInterpretedSchema().length(10_000).validate(long)).toEqual({ value: long });
    });
  });

  describe('coerce', () => {
    it('turns a value into its String() form before the type check', () => {
      const schema = new StringInterpretedSchema().coerce();
      expect(schema.validate(42)).toEqual({ value: '42' });
      expect(schema.validate(-0)).toEqual({ value: '0' });
      expect(schema.validate(Number.NaN)).toEqual({ value: 'NaN' });
      expect(schema.validate(null)).toEqual({ value: 'null' });
      expect(schema.validate(undefined)).toEqual({ value: 'undefined' });
      expect(schema.validate([])).toEqual({ value: '' });
    });

    it('hands the coerced string to the Constraints', () => {
      expect(new StringInterpretedSchema().coerce().min(3).validate(42)).toEqual(
        failure('TOO_SMALL', MESSAGES.min),
      );
    });

    it('leaves undefined to an optional chained before it', () => {
      expect(new StringInterpretedSchema().optional().coerce().validate(undefined)).toEqual({
        value: undefined,
      });
    });

    it.each(samplesOf(...TEXTS))('keeps the %s as it is', (_, value) => {
      expect(new StringInterpretedSchema().coerce().validate(value)).toEqual({ value });
    });

    // A known bug, kept as it is: `String()` throws on a null-prototype object, and `.validate()` throws with it.
    it('throws on a null-prototype object', () => {
      expect(() => new StringInterpretedSchema().coerce().validate(Object.create(null))).toThrow(
        TypeError,
      );
    });

    // N/A: wrong types beyond the above, because `coerceToString`'s own test walks every input.
  });
});
