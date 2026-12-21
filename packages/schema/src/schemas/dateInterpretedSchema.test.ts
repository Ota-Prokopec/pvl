import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { assertSuccess } from '../testing/assertSuccess.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { samplesExcept } from '../testing/samples.js';
import { DateInterpretedSchema } from './dateInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.dateSchema;

const at = (time: number): Date => new Date(time);

describe('DateInterpretedSchema', () => {
  describe('constructor', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments; `_checkType` walks them through the shared samples.
    it("reports the type check's default messages without options", () => {
      expect(new DateInterpretedSchema().validate(0)).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
      expect(new DateInterpretedSchema().validate(at(Number.NaN))).toEqual(
        failure('INVALID_VALUE', MESSAGES.invalidDate),
      );
    });

    it("reports the options' message for both, and the empty-message default for an empty one", () => {
      const schema = new DateInterpretedSchema({ message: 'When?' });
      expect(schema.validate(0)).toEqual(failure('INVALID_TYPE', 'When?'));
      expect(schema.validate(at(Number.NaN))).toEqual(failure('INVALID_VALUE', 'When?'));
      expect(new DateInterpretedSchema({ message: '' }).validate(0)).toEqual(
        failure('INVALID_TYPE', DEFAULT_MESSAGES.common.empty),
      );
    });
  });

  describe('_checkType', () => {
    it('accepts a Date, handing back the same instance', () => {
      const date = at(0);
      expect(assertSuccess(new DateInterpretedSchema()._checkType(date, []))).toBe(date);
    });

    it('accepts a frozen Date, a subclass instance and a Date from another realm', () => {
      class Day extends Date {}
      const foreign = vm.runInNewContext('new Date(0)');
      expect(foreign instanceof Date).toBe(false);
      for (const value of [Object.freeze(at(1)), new Day(0), foreign]) {
        expect(new DateInterpretedSchema()._checkType(value, []).issues).toBeUndefined();
      }
    });

    it('accepts the earliest and latest valid dates', () => {
      for (const time of [-8.64e15, 8.64e15]) {
        expect(new DateInterpretedSchema()._checkType(at(time), []).issues).toBeUndefined();
      }
    });

    it('reports INVALID_VALUE for an invalid Date, one past the latest included', () => {
      expect(new DateInterpretedSchema()._checkType(at(Number.NaN), ['d'])).toEqual(
        failure('INVALID_VALUE', MESSAGES.invalidDate, ['d']),
      );
      expect(new DateInterpretedSchema()._checkType(at(8.64e15 + 1), [])).toEqual(
        failure('INVALID_VALUE', MESSAGES.invalidDate),
      );
    });

    it.each(samplesExcept('date', 'invalid date'))('rejects %s with INVALID_TYPE', (_, value) => {
      expect(new DateInterpretedSchema()._checkType(value, [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('rejects an object inheriting from Date.prototype and a Proxy of a Date', () => {
      for (const value of [Object.create(Date.prototype), new Proxy(at(0), {})]) {
        expect(new DateInterpretedSchema()._checkType(value, [])).toEqual(
          failure('INVALID_TYPE', MESSAGES.type),
        );
      }
    });
  });

  describe('min', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new DateInterpretedSchema().min(at(1000));

    it('accepts exactly the minimum and later', () => {
      expect(schema.validate(at(1000)).issues).toBeUndefined();
      expect(schema.validate(at(1001)).issues).toBeUndefined();
    });

    it('reports TOO_SMALL one millisecond earlier', () => {
      expect(schema.validate(at(999))).toEqual(failure('TOO_SMALL', MESSAGES.min));
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(
        new DateInterpretedSchema().min(at(1), { message: 'early' })._validate(at(0), ['d']),
      ).toEqual(failure('TOO_SMALL', 'early', ['d']));
      expect(new DateInterpretedSchema().min(at(1), { message: '' }).validate(at(0))).toEqual(
        failure('TOO_SMALL', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('rejects every date for an invalid minimum', () => {
      expect(new DateInterpretedSchema().min(at(Number.NaN)).validate(at(0))).toEqual(
        failure('TOO_SMALL', MESSAGES.min),
      );
    });

    it('never runs on an invalid date', () => {
      expect(schema.validate(at(Number.NaN))).toEqual(
        failure('INVALID_VALUE', MESSAGES.invalidDate),
      );
    });
  });

  describe('max', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new DateInterpretedSchema().max(at(1000));

    it('accepts exactly the maximum and earlier', () => {
      expect(schema.validate(at(1000)).issues).toBeUndefined();
      expect(schema.validate(at(-1000)).issues).toBeUndefined();
    });

    it('reports TOO_BIG one millisecond later', () => {
      expect(schema.validate(at(1001))).toEqual(failure('TOO_BIG', MESSAGES.max));
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(
        new DateInterpretedSchema().max(at(0), { message: 'late' })._validate(at(1), [0]),
      ).toEqual(failure('TOO_BIG', 'late', [0]));
      expect(new DateInterpretedSchema().max(at(0), { message: '' }).validate(at(1))).toEqual(
        failure('TOO_BIG', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('rejects every date for an invalid maximum', () => {
      expect(new DateInterpretedSchema().max(at(Number.NaN)).validate(at(0))).toEqual(
        failure('TOO_BIG', MESSAGES.max),
      );
    });
  });

  describe('exact', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments and runs only on a value the type check accepted.
    const schema = new DateInterpretedSchema().exact(at(1000));

    it('accepts the same moment in another Date instance', () => {
      expect(schema.validate(at(1000)).issues).toBeUndefined();
    });

    it('reports INVALID_VALUE one millisecond either side', () => {
      expect(schema.validate(at(999))).toEqual(failure('INVALID_VALUE', MESSAGES.exact));
      expect(schema.validate(at(1001))).toEqual(failure('INVALID_VALUE', MESSAGES.exact));
    });

    it('reports at the path, with a custom message or the empty-message default', () => {
      expect(
        new DateInterpretedSchema().exact(at(0), { message: 'then' })._validate(at(1), ['d']),
      ).toEqual(failure('INVALID_VALUE', 'then', ['d']));
      expect(new DateInterpretedSchema().exact(at(0), { message: '' }).validate(at(1))).toEqual(
        failure('INVALID_VALUE', DEFAULT_MESSAGES.common.empty),
      );
    });

    it('rejects every date for an invalid exact date', () => {
      expect(new DateInterpretedSchema().exact(at(Number.NaN)).validate(at(0))).toEqual(
        failure('INVALID_VALUE', MESSAGES.exact),
      );
    });
  });

  describe('coerce', () => {
    const schema = new DateInterpretedSchema().coerce();

    it('turns a number and a string into a Date before the type check', () => {
      expect(schema.validate(0)).toEqual({ value: at(0) });
      expect(schema.validate(-0)).toEqual({ value: at(0) });
      expect(schema.validate('1970-01-01T00:00:00.001Z')).toEqual({ value: at(1) });
    });

    it('reports INVALID_VALUE for a number or string giving an invalid Date', () => {
      for (const value of [Number.NaN, Number.POSITIVE_INFINITY, '', 'abc', 'Žluťoučký 🐴']) {
        expect(schema.validate(value)).toEqual(failure('INVALID_VALUE', MESSAGES.invalidDate));
      }
    });

    it('leaves every other type to the type check, undefined included', () => {
      for (const value of [undefined, null, true, 10n, [], {}]) {
        expect(schema.validate(value)).toEqual(failure('INVALID_TYPE', MESSAGES.type));
      }
    });

    it('keeps a Date as the same instance', () => {
      const date = at(0);
      expect(assertSuccess(schema.validate(date))).toBe(date);
    });

    // N/A: the remaining inputs, because `coerceToDate`'s own test walks every one.
  });
});
