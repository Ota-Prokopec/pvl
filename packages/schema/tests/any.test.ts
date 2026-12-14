import { describe, expect, it } from 'vitest';
import { pvl } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

type User = { name: string };

const isUser = (value: unknown): value is User =>
  typeof value === 'object' && value !== null && typeof Reflect.get(value, 'name') === 'string';

describe('pvl.any()', () => {
  it.each([
    ['a string', 'text'],
    ['a number', Number.NaN],
    ['a bigint', 1n],
    ['a symbol', Symbol('id')],
    ['a function', (): number => 1],
    ['an object', { name: 'a' }],
    ['an array', [1, 2]],
    ['null', null],
    ['undefined', undefined],
  ])('accepts %s, handing back the same value', (_, value) => {
    const result = pvl.any().validate(value);
    assertSuccess(result);
    expect(result.value).toBe(value);
  });

  describe('.optional() and .nullable()', () => {
    it('accept undefined and null, as the schema already does', () => {
      expect(pvl.any().optional().validate(undefined).issues).toBeUndefined();
      expect(pvl.any().nullable().validate(null).issues).toBeUndefined();
    });

    it('accept any other value too', () => {
      expect(pvl.any().optional().nullable().validate('text').issues).toBeUndefined();
    });
  });

  describe('.default()', () => {
    it('replaces undefined with the default', () => {
      const result = pvl.any().default('fallback').validate(undefined);
      assertSuccess(result);
      expect(result.value).toBe('fallback');
    });

    it('leaves a given value alone, null included', () => {
      const result = pvl.any().default('fallback').validate(null);
      assertSuccess(result);
      expect(result.value).toBeNull();
    });

    it('validates the default against a later .refine()', () => {
      const schema = pvl
        .any()
        .default('fallback')
        .refine((value) => typeof value === 'number');
      expect(issueCodes(schema.validate(undefined))).toEqual(['CUSTOM']);
    });
  });

  describe('.refine()', () => {
    it('accepts a value satisfying the predicate', () => {
      const result = pvl.any().refine(isUser).validate({ name: 'a' });
      assertSuccess(result);
      expect(result.value).toEqual({ name: 'a' });
    });

    it('rejects a value failing the predicate with its message, the only Issue', () => {
      const schema = pvl.any().refine(isUser, { message: 'must be a user' });
      expect(schema.validate({ name: 1 }).issues).toEqual([
        expect.objectContaining({ code: 'CUSTOM', message: 'must be a user', path: undefined }),
      ]);
    });

    it('runs the predicate on null and undefined, as there is no base check before it', () => {
      const schema = pvl.any().refine((value) => value !== null && value !== undefined);
      expect(issueCodes(schema.validate(null))).toEqual(['CUSTOM']);
      expect(issueCodes(schema.validate(undefined))).toEqual(['CUSTOM']);
    });

    it('never runs the predicate on a value .optional() accepted', () => {
      const schema = pvl
        .any()
        .optional()
        .refine(() => {
          throw new Error('should not be called');
        });
      expect(schema.validate(undefined).issues).toBeUndefined();
    });
  });

  describe('.transform()', () => {
    it('converts any value', () => {
      const result = pvl
        .any()
        .transform((value) => typeof value)
        .validate(1n);
      assertSuccess(result);
      expect(result.value).toBe('bigint');
    });

    it('never runs the transform once a .refine() failed', () => {
      const schema = pvl
        .any()
        .refine(isUser)
        .transform(() => {
          throw new Error('should not be called');
        });
      expect(issueCodes(schema.validate('text'))).toEqual(['CUSTOM']);
    });
  });

  describe('nested', () => {
    it('accepts any value as an object field, validating the other fields', () => {
      const schema = pvl.object({ payload: pvl.any(), id: pvl.number() });
      expect(schema.validate({ payload: Symbol('x'), id: 1 }).issues).toBeUndefined();
      expect(schema.validate({ payload: undefined, id: 'x' }).issues).toEqual([
        expect.objectContaining({ code: 'INVALID_TYPE', path: ['id'] }),
      ]);
    });

    it('reports a refined array item failing at its index', () => {
      const result = pvl.array(pvl.any().refine(isUser)).validate([{ name: 'a' }, 'b']);
      expect(result.issues).toEqual([expect.objectContaining({ code: 'CUSTOM', path: [1] })]);
    });

    it('accepts every value as a union member', () => {
      const schema = pvl.union([pvl.string(), pvl.any()]);
      expect(schema.validate(1).issues).toBeUndefined();
    });
  });
});
