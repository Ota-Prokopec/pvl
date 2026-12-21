import { describe, expect, it } from 'vitest';
import { assertSuccess } from '../testing/assertSuccess.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import { samplesExcept, samplesOf } from '../testing/samples.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

// The smallest concrete chainable schema: its type check accepts a string.
class TextSchema extends ChainableInterpretedSchema<string> {
  _checkType(value: unknown, path: ReadonlyArray<PropertyKey>): Result<string> {
    return typeof value === 'string'
      ? { value }
      : { issues: [new Issue(ISSUE_CODE.INVALID_TYPE, path, 'Expected text')] };
  }
}

// A chainable schema whose type check accepts anything, so a value reaches a
// Modifier exactly as it went in.
class AnythingSchema extends ChainableInterpretedSchema<unknown> {
  _checkType(value: unknown): Result<unknown> {
    return { value };
  }
}

const TYPE_ISSUE = { code: 'INVALID_TYPE', message: 'Expected text', path: undefined };

const customIssue = (
  message: string,
  path?: ReadonlyArray<PropertyKey>,
): { code: string; message: string; path?: ReadonlyArray<PropertyKey> } => ({
  code: 'CUSTOM',
  message,
  path,
});

const TEXTS = [
  'empty string',
  'string',
  'numeric string',
  'non-ASCII string',
  'very long string',
] as const;

describe('ChainableInterpretedSchema', () => {
  describe('optional', () => {
    it('accepts undefined, skipping the type check', () => {
      expect(new TextSchema().optional().validate(undefined)).toEqual({ value: undefined });
    });

    it('skips every post-modifier but a transform for undefined', () => {
      const schema = new TextSchema()
        .optional()
        .refine(() => false)
        .transform((value) => value ?? 'none');
      expect(schema.validate(undefined)).toEqual({ value: 'none' });
    });

    it('hands every other value to the type check', () => {
      expect(new TextSchema().optional().validate('a')).toEqual({ value: 'a' });
      expect(new TextSchema().optional().validate(null)).toEqual({ issues: [TYPE_ISSUE] });
    });

    it('leaves the schema it was called on rejecting undefined', () => {
      const schema = new TextSchema();
      schema.optional();
      expect(schema.validate(undefined)).toEqual({ issues: [TYPE_ISSUE] });
    });

    it.each(samplesExcept('undefined'))('hands %s on untouched', (_, value) => {
      expect(Object.is(assertSuccess(new AnythingSchema().optional().validate(value)), value)).toBe(
        true,
      );
    });
  });

  describe('nullable', () => {
    it('accepts null, skipping the type check', () => {
      expect(new TextSchema().nullable().validate(null)).toEqual({ value: null });
    });

    it('skips every post-modifier but a transform for null', () => {
      const schema = new TextSchema()
        .nullable()
        .refine(() => false)
        .transform((value) => value ?? 'none');
      expect(schema.validate(null)).toEqual({ value: 'none' });
    });

    it('hands every other value to the type check', () => {
      expect(new TextSchema().nullable().validate('a')).toEqual({ value: 'a' });
      expect(new TextSchema().nullable().validate(undefined)).toEqual({ issues: [TYPE_ISSUE] });
    });

    it('accepts both with optional chained too', () => {
      const schema = new TextSchema().nullable().optional();
      expect(schema.validate(null)).toEqual({ value: null });
      expect(schema.validate(undefined)).toEqual({ value: undefined });
    });

    it('leaves the schema it was called on rejecting null', () => {
      const schema = new TextSchema();
      schema.nullable();
      expect(schema.validate(null)).toEqual({ issues: [TYPE_ISSUE] });
    });

    it.each(samplesExcept('null'))('hands %s on untouched', (_, value) => {
      expect(Object.is(assertSuccess(new AnythingSchema().nullable().validate(value)), value)).toBe(
        true,
      );
    });
  });

  describe('default', () => {
    it('replaces undefined with the default', () => {
      expect(new TextSchema().default('x').validate(undefined)).toEqual({ value: 'x' });
    });

    it('validates the default: the type check, and a refine chained before or after', () => {
      expect(new TextSchema().default(1 as unknown as string).validate(undefined)).toEqual({
        issues: [TYPE_ISSUE],
      });
      expect(
        new TextSchema()
          .refine((value) => value.length > 1)
          .default('')
          .validate(undefined),
      ).toEqual({ issues: [customIssue(DEFAULT_MESSAGES.common.refine)] });
      expect(
        new TextSchema()
          .default('')
          .refine((value) => value.length > 1)
          .validate(undefined),
      ).toEqual({ issues: [customIssue(DEFAULT_MESSAGES.common.refine)] });
    });

    it('accepts an empty-string default', () => {
      expect(new TextSchema().default('').validate(undefined)).toEqual({ value: '' });
    });

    it('leaves null to the type check', () => {
      expect(new TextSchema().default('x').validate(null)).toEqual({ issues: [TYPE_ISSUE] });
    });

    it('never applies after an optional, which accepts undefined first', () => {
      expect(new TextSchema().optional().default('x').validate(undefined)).toEqual({
        value: undefined,
      });
    });

    it('applies before an optional chained after it', () => {
      expect(new TextSchema().default('x').optional().validate(undefined)).toEqual({ value: 'x' });
    });

    it('hands the same default on every validation, by reference', () => {
      const tags = ['a'];
      const schema = new AnythingSchema().default(tags);
      expect(assertSuccess(schema.validate(undefined))).toBe(tags);
      expect(assertSuccess(schema.validate(undefined))).toBe(tags);
    });

    it.each(samplesExcept('undefined'))('hands back a default of %s as it is', (_, value) => {
      expect(
        Object.is(assertSuccess(new AnythingSchema().default(value).validate(undefined)), value),
      ).toBe(true);
    });

    it.each(samplesExcept('undefined'))('leaves a defined %s untouched', (_, value) => {
      expect(
        Object.is(assertSuccess(new AnythingSchema().default('x').validate(value)), value),
      ).toBe(true);
    });
  });

  describe('refine', () => {
    it('accepts a value the predicate passes', () => {
      expect(new TextSchema().refine((value) => value === 'a').validate('a')).toEqual({
        value: 'a',
      });
    });

    it('reports CUSTOM with the default message at the path for a value it fails', () => {
      expect(new TextSchema().refine(() => false)._validate('a', ['name', 0])).toEqual({
        issues: [customIssue(DEFAULT_MESSAGES.common.refine, ['name', 0])],
      });
    });

    it('reports a custom message, and the empty-message default for an empty one', () => {
      expect(
        new TextSchema().refine(() => false, { message: 'must be even' }).validate('a'),
      ).toEqual({ issues: [customIssue('must be even')] });
      expect(new TextSchema().refine(() => false, { message: '' }).validate('a')).toEqual({
        issues: [customIssue(DEFAULT_MESSAGES.common.empty)],
      });
    });

    it('runs only once the type check passed', () => {
      expect(new TextSchema().refine(() => false).validate(1)).toEqual({ issues: [TYPE_ISSUE] });
    });

    it('runs after a failed check chained before it, in chain order', () => {
      const schema = new TextSchema()
        .refine(() => false, { message: 'first' })
        .refine(() => false, { message: 'second' });
      expect(schema.validate('a')).toEqual({
        issues: [customIssue('first'), customIssue('second')],
      });
    });

    it('never changes the value', () => {
      expect(new TextSchema().refine(() => true).validate('a')).toEqual({ value: 'a' });
    });

    it('leaves the schema it was called on unrefined', () => {
      const schema = new TextSchema();
      schema.refine(() => false);
      expect(schema.validate('a')).toEqual({ value: 'a' });
    });

    it('throws what the predicate throws', () => {
      const schema = new TextSchema().refine(() => {
        throw new RangeError('boom');
      });
      expect(() => schema.validate('a')).toThrow(RangeError);
    });

    it.each(samplesExcept())('hands the predicate %s as it is', (_, value) => {
      const schema = new AnythingSchema().refine((received) => Object.is(received, value));
      expect(schema.validate(value).issues).toBeUndefined();
    });

    it.each(samplesOf(...TEXTS))('reports CUSTOM for a rejected %s', (_, value) => {
      expect(new TextSchema().refine(() => false).validate(value)).toEqual({
        issues: [customIssue(DEFAULT_MESSAGES.common.refine)],
      });
    });
  });

  describe('transform', () => {
    it('hands back what the function returns', () => {
      expect(new TextSchema().transform((value) => value.length).validate('abc')).toEqual({
        value: 3,
      });
    });

    it('runs only once nothing failed', () => {
      const schema = new TextSchema().refine(() => false).transform((value) => value.length);
      expect(schema.validate('abc')).toEqual({
        issues: [customIssue(DEFAULT_MESSAGES.common.refine)],
      });
      expect(new TextSchema().transform((value) => value.length).validate(1)).toEqual({
        issues: [TYPE_ISSUE],
      });
    });

    it('runs on a value optional or nullable accepted', () => {
      expect(
        new TextSchema()
          .optional()
          .transform((value) => value === undefined)
          .validate(undefined),
      ).toEqual({ value: true });
      expect(
        new TextSchema()
          .nullable()
          .transform((value) => value === null)
          .validate(null),
      ).toEqual({
        value: true,
      });
    });

    it('hands back undefined, NaN and -0 the function returns', () => {
      expect(new TextSchema().transform(() => undefined).validate('a')).toEqual({
        value: undefined,
      });
      expect(assertSuccess(new TextSchema().transform(() => Number.NaN).validate('a'))).toBeNaN();
      expect(Object.is(assertSuccess(new TextSchema().transform(() => -0).validate('a')), -0)).toBe(
        true,
      );
    });

    it('keeps a standalone mark chained before it', () => {
      expect(new TextSchema().standalone().transform((value) => value)._standalone).toBe(true);
    });

    it('throws what the function throws', () => {
      const schema = new TextSchema().transform(() => {
        throw new RangeError('boom');
      });
      expect(() => schema.validate('a')).toThrow(RangeError);
    });

    it.each(samplesExcept())('hands the function %s as it is', (_, value) => {
      const schema = new AnythingSchema().transform((received) => Object.is(received, value));
      expect(schema.validate(value)).toEqual({ value: true });
    });
  });
});
