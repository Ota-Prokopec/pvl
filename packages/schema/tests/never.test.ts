import { describe, expect, it } from 'vitest';
import { pvl } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

describe('pvl.never()', () => {
  describe('{ message }', () => {
    it("replaces the type check's message and keeps its code", () => {
      expect(pvl.never({ message: 'custom' }).validate('x').issues).toMatchObject([
        { code: 'INVALID_TYPE', message: 'custom' },
      ]);
    });

    it('falls back to "Invalid type" when empty', () => {
      expect(pvl.never({ message: '' }).validate('x').issues?.[0]?.message).toBe('Invalid type');
    });

    it('still lets the value a Modifier short-circuits past', () => {
      expect(pvl.never({ message: 'custom' }).optional().validate(undefined)).toStrictEqual({
        value: undefined,
      });
    });
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a string', 'x'],
    ['a number', 0],
    ['a boolean', false],
    ['an object', {}],
    ['an array', []],
    ['a symbol', Symbol('x')],
  ])('rejects %s with INVALID_TYPE "Expected never"', (_, value) => {
    expect(pvl.never().validate(value).issues).toEqual([
      expect.objectContaining({ code: 'INVALID_TYPE', message: 'Expected never', path: undefined }),
    ]);
  });

  describe('.optional()', () => {
    it('accepts undefined, the undefined Schema', () => {
      const result = pvl.never().optional().validate(undefined);
      assertSuccess(result);
      expect(result.value).toBeUndefined();
    });

    it('rejects null and every other value', () => {
      expect(issueCodes(pvl.never().optional().validate(null))).toEqual(['INVALID_TYPE']);
      expect(issueCodes(pvl.never().optional().validate(''))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.nullable()', () => {
    it('accepts null, the null Schema', () => {
      const result = pvl.never().nullable().validate(null);
      assertSuccess(result);
      expect(result.value).toBeNull();
    });

    it('rejects undefined and every other value', () => {
      expect(issueCodes(pvl.never().nullable().validate(undefined))).toEqual(['INVALID_TYPE']);
      expect(issueCodes(pvl.never().nullable().validate(0))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.optional().nullable()', () => {
    it('accepts undefined and null, and nothing else', () => {
      const schema = pvl.never().optional().nullable();
      expect(schema.validate(undefined).issues).toBeUndefined();
      expect(schema.validate(null).issues).toBeUndefined();
      expect(issueCodes(schema.validate(false))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.default()', () => {
    it('fails on undefined, as the default is validated', () => {
      expect(
        issueCodes(
          pvl
            .never()
            .default('x' as never)
            .validate(undefined),
        ),
      ).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.refine()', () => {
    it('never runs the predicate, as the base check always fails', () => {
      const schema = pvl.never().refine(() => {
        throw new Error('should not be called');
      });
      expect(issueCodes(schema.validate(1))).toEqual(['INVALID_TYPE']);
    });

    it('does not run the predicate on a value .nullable() accepted', () => {
      const schema = pvl
        .never()
        .nullable()
        .refine(() => false);
      expect(schema.validate(null).issues).toBeUndefined();
    });
  });

  describe('.transform()', () => {
    it('runs on the value .optional() accepted', () => {
      const result = pvl
        .never()
        .optional()
        .transform((value) => value ?? 'absent')
        .validate(undefined);
      assertSuccess(result);
      expect(result.value).toBe('absent');
    });

    it('does not run on a rejected value', () => {
      const schema = pvl.never().transform(() => {
        throw new Error('should not be called');
      });
      expect(issueCodes(schema.validate('x'))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('nested', () => {
    it('reports a present object field at its key, and accepts an omitted optional one', () => {
      const schema = pvl.object({ id: pvl.string(), legacy: pvl.never().optional() });
      expect(schema.validate({ id: 'a' }).issues).toBeUndefined();
      expect(schema.validate({ id: 'a', legacy: 1 }).issues).toEqual([
        expect.objectContaining({
          code: 'INVALID_TYPE',
          message: 'Expected never',
          path: ['legacy'],
        }),
      ]);
    });

    it('reports a failing array item at its index', () => {
      const result = pvl.array(pvl.never().nullable()).validate([null, 'x']);
      expect(result.issues).toEqual([
        expect.objectContaining({ code: 'INVALID_TYPE', message: 'Expected never', path: [1] }),
      ]);
    });

    it('adds nothing to a union as a member, but its Modifiers do', () => {
      const schema = pvl.union([pvl.string(), pvl.never().nullable()]);
      expect(schema.validate(null).issues).toBeUndefined();
      expect(issueCodes(schema.validate(1))).toEqual([
        'INVALID_UNION',
        'INVALID_TYPE',
        'INVALID_TYPE',
      ]);
    });
  });
});
