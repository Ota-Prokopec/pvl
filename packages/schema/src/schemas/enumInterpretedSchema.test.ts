import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { valueOf } from '../testing/valueOf.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { samplesExcept } from '../testing/samples.js';
import { EnumInterpretedSchema } from './enumInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.enumSchema;

const ROLE = { OWNER: 'OWNER', MEMBER: 'member', CODE: 404 } as const;

describe('EnumInterpretedSchema', () => {
  // N/A for the constructor and each Constraint: wrong types, `null`, collections, special keys,
  // cyclic, frozen and class-instance objects, because each takes typed arguments and a
  // Constraint runs only on a value the type check accepted. `_checkType` walks every item
  // through the shared samples.

  describe('constructor', () => {
    it("reports the type check's default message without options", () => {
      expect(new EnumInterpretedSchema(['a']).validate('b')).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new EnumInterpretedSchema(['a'], { message: 'Pick one' }).validate('b')).toEqual(
        failure('INVALID_VALUE', 'Pick one'),
      );
      expect(new EnumInterpretedSchema(['a'], { message: '' }).validate('b')).toEqual(
        failure('INVALID_VALUE', DEFAULT_MESSAGES.common.empty),
      );
    });

    it("takes an object source's values, not its keys", () => {
      const schema = new EnumInterpretedSchema(ROLE);
      expect(schema.validate('member')).toEqual({ value: 'member' });
      expect(schema.validate('MEMBER')).toEqual(failure('INVALID_VALUE', MESSAGES.type));
    });

    it('accepts nothing from an empty source', () => {
      expect(new EnumInterpretedSchema([]).validate('')).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
      expect(new EnumInterpretedSchema({}).validate(undefined)).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
    });

    it('reads a source with __proto__, constructor and numeric-string keys by its own values', () => {
      const source = JSON.parse('{"__proto__":"a","constructor":"b","0":"c"}') as Record<
        string,
        string
      >;
      const schema = new EnumInterpretedSchema(source);
      for (const value of ['a', 'b', 'c']) {
        expect(schema.validate(value)).toEqual({ value });
      }
      expect(schema.validate('0')).toEqual(failure('INVALID_VALUE', MESSAGES.type));
    });

    it('reads a frozen source', () => {
      expect(new EnumInterpretedSchema(Object.freeze(['a'])).validate('a')).toEqual({ value: 'a' });
    });
  });

  describe('_checkType', () => {
    it('accepts each member, string and number', () => {
      const schema = new EnumInterpretedSchema(ROLE);
      for (const value of ['OWNER', 'member', 404]) {
        expect(schema._checkType(value, [])).toEqual({ value });
      }
    });

    it('accepts an empty-string, a non-ASCII and a very long member', () => {
      const long = 'é'.repeat(10_000);
      const schema = new EnumInterpretedSchema(['', 'Žluťoučký 🐴', long]);
      for (const value of ['', 'Žluťoučký 🐴', long]) {
        expect(schema._checkType(value, [])).toEqual({ value });
      }
    });

    it.each(samplesExcept())('rejects %s, a member of none', (_, value) => {
      expect(new EnumInterpretedSchema(ROLE)._checkType(value, [])).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
    });

    it('rejects a member written with the wrong type, at the path', () => {
      expect(new EnumInterpretedSchema(ROLE)._checkType('404', ['role'])).toEqual(
        failure('INVALID_VALUE', MESSAGES.type, ['role']),
      );
    });

    it('matches with SameValueZero: a 0 member accepts -0, a NaN member matches NaN', () => {
      expect(
        Object.is(valueOf(new EnumInterpretedSchema({ ZERO: 0 })._checkType(-0, [])), -0),
      ).toBe(true);
      expect(
        valueOf(new EnumInterpretedSchema({ NAN: Number.NaN })._checkType(Number.NaN, [])),
      ).toBeNaN();
    });

    it('accepts the infinities only as members', () => {
      const schema = new EnumInterpretedSchema({ UP: Number.POSITIVE_INFINITY });
      expect(schema._checkType(Number.POSITIVE_INFINITY, []).issues).toBeUndefined();
      expect(schema._checkType(Number.NEGATIVE_INFINITY, [])).toEqual(
        failure('INVALID_VALUE', MESSAGES.type),
      );
    });
  });
});
