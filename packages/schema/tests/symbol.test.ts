import { describe, expect, it } from 'vitest';
import { pvl } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

const TAG = Symbol('tag');

describe('pvl.symbol()', () => {
  describe('{ message }', () => {
    it("replaces the type check's message and keeps its code", () => {
      expect(pvl.symbol({ message: 'custom' }).validate('x').issues).toMatchObject([
        { code: 'INVALID_TYPE', message: 'custom' },
      ]);
    });

    it('falls back to "Invalid type" when empty', () => {
      expect(pvl.symbol({ message: '' }).validate('x').issues?.[0]?.message).toBe('Invalid type');
    });
  });

  it('accepts a symbol, handing back the same symbol', () => {
    const result = pvl.symbol().validate(TAG);
    assertSuccess(result);
    expect(result.value).toBe(TAG);
  });

  it('accepts a well-known and a registered symbol', () => {
    expect(pvl.symbol().validate(Symbol.iterator).issues).toBeUndefined();
    expect(pvl.symbol().validate(Symbol.for('app.tag')).issues).toBeUndefined();
  });

  it.each([
    ['a string', 'Symbol(tag)'],
    ['a number', 1],
    ['an object', { description: 'tag' }],
    ['a boxed symbol', Object(TAG) as object],
    ['null', null],
    ['undefined', undefined],
  ])('rejects %s with INVALID_TYPE "Expected symbol"', (_, value) => {
    const result = pvl.symbol().validate(value);
    expect(result.issues).toEqual([
      expect.objectContaining({
        code: 'INVALID_TYPE',
        message: 'Expected symbol',
        path: undefined,
      }),
    ]);
  });

  describe('.optional()', () => {
    it('accepts undefined', () => {
      const result = pvl.symbol().optional().validate(undefined);
      assertSuccess(result);
      expect(result.value).toBeUndefined();
    });

    it('still validates a defined value', () => {
      expect(issueCodes(pvl.symbol().optional().validate(null))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.nullable()', () => {
    it('accepts null', () => {
      const result = pvl.symbol().nullable().validate(null);
      assertSuccess(result);
      expect(result.value).toBeNull();
    });

    it('still validates a non-null value', () => {
      expect(issueCodes(pvl.symbol().nullable().validate(undefined))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.default()', () => {
    it('replaces undefined with the default', () => {
      const result = pvl.symbol().default(TAG).validate(undefined);
      assertSuccess(result);
      expect(result.value).toBe(TAG);
    });

    it('leaves a given symbol alone', () => {
      const other = Symbol('other');
      const result = pvl.symbol().default(TAG).validate(other);
      assertSuccess(result);
      expect(result.value).toBe(other);
    });
  });

  describe('.refine()', () => {
    it('accepts a symbol satisfying the predicate', () => {
      const schema = pvl.symbol().refine((value) => value.description === 'tag');
      expect(schema.validate(TAG).issues).toBeUndefined();
    });

    it('rejects a symbol failing the predicate with its message', () => {
      const schema = pvl
        .symbol()
        .refine((value) => value.description === 'tag', { message: 'must be the tag' });
      expect(schema.validate(Symbol('other')).issues?.[0]?.message).toBe('must be the tag');
    });

    it('never runs the predicate when the base check already failed', () => {
      const schema = pvl.symbol().refine(() => {
        throw new Error('should not be called');
      });
      expect(issueCodes(schema.validate('tag'))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.transform()', () => {
    it('converts the accepted symbol', () => {
      const result = pvl
        .symbol()
        .transform((value) => value.description)
        .validate(TAG);
      assertSuccess(result);
      expect(result.value).toBe('tag');
    });

    it('still rejects an invalid input without running the transform', () => {
      expect(
        issueCodes(
          pvl
            .symbol()
            .transform((value) => value.description)
            .validate('tag'),
        ),
      ).toEqual(['INVALID_TYPE']);
    });
  });

  describe('nested', () => {
    it('reports a failing object field at its key', () => {
      const result = pvl.object({ tag: pvl.symbol() }).validate({ tag: 'tag' });
      expect(result.issues).toEqual([
        expect.objectContaining({
          code: 'INVALID_TYPE',
          message: 'Expected symbol',
          path: ['tag'],
        }),
      ]);
    });

    it('reports a failing array item at its index', () => {
      const result = pvl.array(pvl.symbol()).validate([TAG, 1]);
      expect(result.issues).toEqual([
        expect.objectContaining({ code: 'INVALID_TYPE', message: 'Expected symbol', path: [1] }),
      ]);
    });

    it('accepts a symbol as a union member', () => {
      const schema = pvl.union([pvl.string(), pvl.symbol()]);
      expect(schema.validate(TAG).issues).toBeUndefined();
      expect(issueCodes(schema.validate(1))).toEqual([
        'INVALID_UNION',
        'INVALID_TYPE',
        'INVALID_TYPE',
      ]);
    });
  });
});
