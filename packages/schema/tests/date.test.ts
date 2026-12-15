import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { pvl } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

const EPOCH = new Date(0);
const LATER = new Date(1000);

describe('pvl.date()', () => {
  describe('{ message }', () => {
    it("replaces the type check's message and keeps its code", () => {
      expect(pvl.date({ message: 'custom' }).validate('x').issues).toMatchObject([
        { code: 'INVALID_TYPE', message: 'custom' },
      ]);
    });

    it('falls back to "Invalid type" when empty', () => {
      expect(pvl.date({ message: '' }).validate('x').issues?.[0]?.message).toBe('Invalid type');
    });

    it("replaces the invalid date check's message too and keeps its code", () => {
      expect(pvl.date({ message: 'custom' }).validate(new Date(Number.NaN)).issues).toMatchObject([
        { code: 'INVALID_VALUE', message: 'custom' },
      ]);
    });

    it("leaves a Constraint's message alone", () => {
      expect(pvl.date({ message: 'custom' }).min(LATER).validate(EPOCH).issues?.[0]?.message).toBe(
        'Date is too early',
      );
    });
  });

  it('accepts a valid Date, handing back the same instance', () => {
    const date = new Date('2026-12-14T00:00:00.000Z');
    const result = pvl.date().validate(date);
    assertSuccess(result);
    expect(result.value).toBe(date);
  });

  it('accepts a Date from another realm', () => {
    const date: unknown = vm.runInNewContext('new Date(0)');
    expect(date instanceof Date).toBe(false);
    expect(pvl.date().validate(date).issues).toBeUndefined();
  });

  it.each([
    ['a string', '2026-12-14'],
    ['a number', 0],
    ['null', null],
    ['undefined', undefined],
    ['a plain object', {}],
    [
      'a duck-typed object',
      { getTime: (): number => 0, toISOString: (): string => '1970-01-01T00:00:00.000Z' },
    ],
    ['an object inheriting from Date.prototype', Object.create(Date.prototype) as object],
    ['a Proxy of a Date', new Proxy(new Date(0), {})],
  ])('rejects %s with INVALID_TYPE "Expected date"', (_, value) => {
    expect(pvl.date().validate(value).issues).toEqual([
      expect.objectContaining({ code: 'INVALID_TYPE', message: 'Expected date', path: undefined }),
    ]);
  });

  it('rejects an invalid Date with INVALID_VALUE "Invalid date"', () => {
    expect(pvl.date().validate(new Date('not a date')).issues).toEqual([
      expect.objectContaining({ code: 'INVALID_VALUE', message: 'Invalid date', path: undefined }),
    ]);
  });

  describe('.min()', () => {
    it('accepts a Date exactly at the bound, and a later one', () => {
      expect(pvl.date().min(EPOCH).validate(new Date(0)).issues).toBeUndefined();
      expect(pvl.date().min(EPOCH).validate(LATER).issues).toBeUndefined();
    });

    it('rejects an earlier Date with TOO_SMALL', () => {
      expect(pvl.date().min(LATER).validate(EPOCH).issues).toEqual([
        expect.objectContaining({
          code: 'TOO_SMALL',
          message: 'Date is too early',
        }),
      ]);
    });

    it('reports its custom message', () => {
      expect(
        pvl.date().min(LATER, { message: 'too early' }).validate(EPOCH).issues?.[0]?.message,
      ).toBe('too early');
    });
  });

  describe('.max()', () => {
    it('accepts a Date exactly at the bound, and an earlier one', () => {
      expect(pvl.date().max(LATER).validate(new Date(1000)).issues).toBeUndefined();
      expect(pvl.date().max(LATER).validate(EPOCH).issues).toBeUndefined();
    });

    it('rejects a later Date with TOO_BIG', () => {
      expect(pvl.date().max(EPOCH).validate(LATER).issues).toEqual([
        expect.objectContaining({
          code: 'TOO_BIG',
          message: 'Date is too late',
        }),
      ]);
    });

    it('reports its custom message', () => {
      expect(
        pvl.date().max(EPOCH, { message: 'too late' }).validate(LATER).issues?.[0]?.message,
      ).toBe('too late');
    });
  });

  describe('.exact()', () => {
    it('accepts a Date with the same time value, another instance included', () => {
      expect(pvl.date().exact(EPOCH).validate(new Date(0)).issues).toBeUndefined();
    });

    it.each([
      ['one millisecond earlier', new Date(999)],
      ['one millisecond later', new Date(1001)],
    ])('rejects a Date %s with INVALID_VALUE', (_, value) => {
      expect(pvl.date().exact(LATER).validate(value).issues).toEqual([
        expect.objectContaining({
          code: 'INVALID_VALUE',
          message: 'Date is not the expected date',
        }),
      ]);
    });

    it('reports its custom message', () => {
      expect(
        pvl.date().exact(EPOCH, { message: 'not then' }).validate(LATER).issues?.[0]?.message,
      ).toBe('not then');
    });
  });

  it('collects every failing Constraint, and runs none on an invalid Date', () => {
    expect(issueCodes(pvl.date().min(LATER).exact(LATER).validate(EPOCH))).toEqual([
      'TOO_SMALL',
      'INVALID_VALUE',
    ]);
    expect(issueCodes(pvl.date().min(LATER).validate(new Date(Number.NaN)))).toEqual([
      'INVALID_VALUE',
    ]);
  });

  describe('.coerce()', () => {
    it.each([
      ['an ISO string', '1970-01-01T00:00:01.000Z'],
      ['a number', 1000],
    ])('converts %s with new Date()', (_, value) => {
      const result = pvl.date().coerce().validate(value);
      assertSuccess(result);
      expect(result.value).toBeInstanceOf(Date);
      expect(result.value.getTime()).toBe(1000);
    });

    it('hands a valid Date back as the same instance', () => {
      const result = pvl.date().coerce().validate(LATER);
      assertSuccess(result);
      expect(result.value).toBe(LATER);
    });

    it('rejects an unparseable string with INVALID_VALUE "Invalid date"', () => {
      expect(pvl.date().coerce().validate('not a date').issues).toEqual([
        expect.objectContaining({ code: 'INVALID_VALUE', message: 'Invalid date' }),
      ]);
    });

    it.each([
      ['a boolean', true],
      ['null', null],
      ['a bigint', 1n],
    ])('leaves %s alone, for the base check to reject', (_, value) => {
      expect(issueCodes(pvl.date().coerce().validate(value))).toEqual(['INVALID_TYPE']);
    });

    it('runs the Constraints on the converted Date', () => {
      expect(issueCodes(pvl.date().min(LATER).coerce().validate(0))).toEqual(['TOO_SMALL']);
    });
  });

  describe('.optional()', () => {
    it('accepts undefined', () => {
      const result = pvl.date().optional().validate(undefined);
      assertSuccess(result);
      expect(result.value).toBeUndefined();
    });

    it('still validates a defined value', () => {
      expect(issueCodes(pvl.date().optional().validate(null))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.nullable()', () => {
    it('accepts null', () => {
      const result = pvl.date().nullable().validate(null);
      assertSuccess(result);
      expect(result.value).toBeNull();
    });
  });

  describe('.default()', () => {
    it('replaces undefined with the default, then validates it', () => {
      const result = pvl.date().default(EPOCH).validate(undefined);
      assertSuccess(result);
      expect(result.value).toBe(EPOCH);
      expect(issueCodes(pvl.date().min(LATER).default(EPOCH).validate(undefined))).toEqual([
        'TOO_SMALL',
      ]);
    });
  });

  describe('.refine()', () => {
    it('rejects a Date failing the predicate with its message', () => {
      const schema = pvl
        .date()
        .refine((value) => value.getUTCDay() !== 0, { message: 'not on a Sunday' });
      expect(schema.validate(new Date('2026-12-14')).issues).toBeUndefined();
      expect(schema.validate(new Date('2026-12-13')).issues?.[0]?.message).toBe('not on a Sunday');
    });
  });

  describe('.transform()', () => {
    it('converts the accepted Date', () => {
      const result = pvl
        .date()
        .transform((value) => value.toISOString())
        .validate(EPOCH);
      assertSuccess(result);
      expect(result.value).toBe('1970-01-01T00:00:00.000Z');
    });
  });

  describe('nested', () => {
    it('reports a failing object field at its key', () => {
      const result = pvl.object({ at: pvl.date().max(EPOCH) }).validate({ at: LATER });
      expect(result.issues).toEqual([
        expect.objectContaining({
          code: 'TOO_BIG',
          message: 'Date is too late',
          path: ['at'],
        }),
      ]);
    });

    it('reports a failing array item at its index', () => {
      const result = pvl.array(pvl.date()).validate([EPOCH, new Date('x')]);
      expect(result.issues).toEqual([
        expect.objectContaining({ code: 'INVALID_VALUE', message: 'Invalid date', path: [1] }),
      ]);
    });

    it('accepts a Date as a union member', () => {
      const schema = pvl.union([pvl.string(), pvl.date()]);
      expect(schema.validate(EPOCH).issues).toBeUndefined();
      expect(issueCodes(schema.validate(1))).toEqual([
        'INVALID_UNION',
        'INVALID_TYPE',
        'INVALID_TYPE',
      ]);
    });
  });
});
