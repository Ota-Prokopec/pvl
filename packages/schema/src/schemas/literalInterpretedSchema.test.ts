import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { valueOf } from '../testing/valueOf.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { samplesExcept, samplesOf } from '../testing/samples.js';
import { LiteralInterpretedSchema } from './literalInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.literalSchema;

describe('LiteralInterpretedSchema', () => {
  // N/A for the constructor and each Constraint: wrong types, `null`, collections, special keys,
  // cyclic, frozen and class-instance objects, because each takes typed arguments and a
  // Constraint runs only on a value the type check accepted. `_checkType` walks every item
  // through the shared samples.

  describe('constructor', () => {
    it("reports the type check's default message without options", () => {
      expect(new LiteralInterpretedSchema('a').validate('b')).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new LiteralInterpretedSchema('a', { message: 'Only a' }).validate('b')).toEqual(
        failure('INVALID_VALUE', 'Only a'),
      );
      expect(new LiteralInterpretedSchema('a', { message: '' }).validate('b')).toEqual(
        failure('INVALID_VALUE', DEFAULT_MESSAGES.common.empty),
      );
    });
  });

  describe('_checkType', () => {
    it.each(
      samplesOf(
        'empty string',
        'string',
        'non-ASCII string',
        'very long string',
        'integer',
        'fraction',
        'Infinity',
        '-Infinity',
        'true',
        'false',
        'bigint',
      ),
    )('accepts exactly its own literal %s', (_, value) => {
      const literal = value as string | number | boolean | bigint;
      expect(new LiteralInterpretedSchema(literal)._checkType(value, [])).toEqual({ value });
    });

    it.each(samplesExcept('string'))("rejects %s for the literal 'abc'", (_, value) => {
      expect(new LiteralInterpretedSchema('abc')._checkType(value, [])).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
    });

    it('rejects a right-shaped value of the wrong type, at the path', () => {
      expect(new LiteralInterpretedSchema(42)._checkType('42', ['k'])).toEqual(
        failure('INVALID_VALUE', MESSAGES.type, ['k']),
      );
      expect(new LiteralInterpretedSchema(10n)._checkType(10, [])).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
      expect(new LiteralInterpretedSchema(true)._checkType(1, [])).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
    });

    it('compares with Object.is: 0 rejects -0, -0 rejects 0, NaN matches NaN', () => {
      expect(new LiteralInterpretedSchema(0)._checkType(-0, [])).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
      expect(new LiteralInterpretedSchema(-0)._checkType(0, [])).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
      expect(
        valueOf(new LiteralInterpretedSchema(Number.NaN)._checkType(Number.NaN, [])),
      ).toBeNaN();
    });

    it('matches a non-ASCII string by its exact code units', () => {
      expect(new LiteralInterpretedSchema('é')._checkType('é', [])).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
    });
  });

  describe('coerce', () => {
    it('converts to a string literal’s type', () => {
      expect(new LiteralInterpretedSchema('42').coerce().validate(42)).toEqual({ value: '42' });
      expect(new LiteralInterpretedSchema('null').coerce().validate(null)).toEqual({
        value: 'null',
      });
    });

    it('converts to a number literal’s type', () => {
      expect(new LiteralInterpretedSchema(42).coerce().validate('42')).toEqual({ value: 42 });
      expect(new LiteralInterpretedSchema(1).coerce().validate(true)).toEqual({ value: 1 });
      expect(new LiteralInterpretedSchema(0).coerce().validate('')).toEqual({ value: 0 });
    });

    it('converts to a boolean literal’s type', () => {
      expect(new LiteralInterpretedSchema(true).coerce().validate('false')).toEqual({
        value: true,
      });
      expect(new LiteralInterpretedSchema(false).coerce().validate(0)).toEqual({ value: false });
    });

    it('converts to a bigint literal’s type', () => {
      expect(new LiteralInterpretedSchema(10n).coerce().validate('10')).toEqual({ value: 10n });
      expect(new LiteralInterpretedSchema(10n).coerce().validate(10)).toEqual({ value: 10n });
    });

    it('reports INVALID_VALUE for a converted value that is not the literal', () => {
      expect(new LiteralInterpretedSchema(42).coerce().validate('43')).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
      expect(new LiteralInterpretedSchema(10n).coerce().validate('1.5')).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
      expect(valueOf(new LiteralInterpretedSchema(Number.NaN).coerce().validate('abc'))).toBeNaN();
    });

    it('leaves what a coercion cannot convert to the check', () => {
      expect(new LiteralInterpretedSchema(42).coerce().validate(undefined)).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
      expect(new LiteralInterpretedSchema(true).coerce().validate(null)).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
    });

    // N/A: the remaining inputs, because each coercion's own test walks every one.
  });
});
