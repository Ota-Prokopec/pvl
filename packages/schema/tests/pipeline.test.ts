import { describe, expect, it, vi } from 'vitest';
import { pvl, type Issue } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

// Whether `value` is even: the `.refine()` predicate the pipeline cases
// chain, so a case can tell whether the refinement ran (`isEven(2.5)` is
// false, and fails the refinement) or was skipped.
const isEven = (value: number): boolean => value % 2 === 0;

// The reference cases for `InterpretedSchema._validate`'s steps (ADR-0010): pre-modifiers
// and post-modifiers each run in chain order around the type check, every
// Issue is collected, and a short-circuit skips everything but a Transform.
describe('the modifier pipeline', () => {
  it('collects every failing Constraint rather than stopping at the first', () => {
    const result = pvl.string().min(5).length(3).validate('ab');
    expect(issueCodes(result)).toEqual(['TOO_SMALL', 'INVALID_LENGTH']);
  });

  it('runs no post-modifier once the type check fails', () => {
    const result = pvl.string().min(5).validate(42);
    expect(issueCodes(result)).toEqual(['INVALID_TYPE']);
  });

  it('runs no composite Constraint once a child fails, reporting every failing child', () => {
    const result = pvl.array(pvl.string()).max(2).validate(['a', 2, 3]);
    expect(result.issues?.map((issue: Issue) => [issue.path, issue.code])).toEqual([
      [[1], 'INVALID_TYPE'],
      [[2], 'INVALID_TYPE'],
    ]);
  });

  it('runs no .strict() once a field fails', () => {
    const result = pvl.object({ a: pvl.string() }).strict().validate({ a: 1, b: 2 });
    expect(result.issues?.map((issue: Issue) => [issue.path, issue.code])).toEqual([
      [['a'], 'INVALID_TYPE'],
    ]);
  });

  it('reports an undeclared key under .strict() once every field passes', () => {
    const result = pvl.object({ a: pvl.string() }).strict().validate({ a: 'x', b: 2 });
    expect(result.issues?.map((issue: Issue) => [issue.path, issue.code])).toEqual([
      [['b'], 'UNRECOGNIZED_KEY'],
    ]);
  });

  it('collects a Refinement and a Constraint in chain order', () => {
    const result = pvl.number().refine(isEven, { message: 'must be even' }).int().validate(2.5);
    expect(result.issues?.map((issue: Issue) => [issue.code, issue.message])).toEqual([
      ['CUSTOM', 'must be even'],
      ['NOT_INTEGER', 'Number must be an integer'],
    ]);
  });

  it('coerces before .optional() can short-circuit when chained first', () => {
    const result = pvl.string().coerce().optional().validate(undefined);
    assertSuccess(result);
    expect(result.value).toBe('undefined');
  });

  it('short-circuits before .coerce() runs when .optional() is chained first', () => {
    const result = pvl.string().optional().coerce().validate(undefined);
    assertSuccess(result);
    expect(result.value).toBeUndefined();
  });

  it('leaves undefined alone for .optional() when a date .coerce() is chained first', () => {
    const result = pvl.date().coerce().optional().validate(undefined);
    assertSuccess(result);
    expect(result.value).toBeUndefined();
  });

  it('converts a defined value when .optional() is chained before a date .coerce()', () => {
    const result = pvl.date().optional().coerce().validate(0);
    assertSuccess(result);
    expect(result.value).toEqual(new Date(0));
  });

  it('accepts undefined for pvl.never().optional(), short-circuiting the type check', () => {
    const result = pvl.never().optional().validate(undefined);
    assertSuccess(result);
    expect(result.value).toBeUndefined();
  });

  it('accepts null for pvl.never().nullable(), short-circuiting the type check', () => {
    const result = pvl.never().nullable().validate(null);
    assertSuccess(result);
    expect(result.value).toBeNull();
  });

  it('still runs a .transform() after .nullable() short-circuits', () => {
    const transform = vi.fn((value: string | null) => (value === null ? 'none' : value));
    const result = pvl.string().nullable().transform(transform).validate(null);
    assertSuccess(result);
    expect(transform).toHaveBeenCalledWith(null);
    expect(result.value).toBe('none');
  });

  it('skips a .refine() after .nullable() short-circuits', () => {
    const predicate = vi.fn((): boolean => false);
    const result = pvl.string().nullable().refine(predicate).validate(null);
    assertSuccess(result);
    expect(result.value).toBeNull();
    expect(predicate).not.toHaveBeenCalled();
  });

  it('lets a .refine() chained after .passthrough() see the undeclared keys', () => {
    const schema = pvl
      .object({ id: pvl.string() })
      .passthrough()
      .refine((value) => 'meta' in value);
    expect(schema.validate({ id: 'a', meta: 1 }).issues).toBeUndefined();
  });

  it('lets a .refine() chained before .passthrough() see the undeclared keys too', () => {
    const schema = pvl
      .object({ id: pvl.string() })
      .refine((value) => 'meta' in value)
      .passthrough();
    expect(schema.validate({ id: 'a', meta: 1 }).issues).toBeUndefined();
  });

  it('lets a .refine() chained after .strict() see the undeclared keys', () => {
    const schema = pvl
      .object({ id: pvl.string() })
      .strict()
      .refine((value) => 'meta' in value);
    const result = schema.validate({ id: 'a', meta: 1 });
    expect(result.issues?.map((issue: Issue) => [issue.path, issue.code])).toEqual([
      [['meta'], 'UNRECOGNIZED_KEY'],
    ]);
  });

  it('lets a .refine() chained before .strict() see the undeclared keys too', () => {
    const schema = pvl
      .object({ id: pvl.string() })
      .refine((value) => 'meta' in value)
      .strict();
    const result = schema.validate({ id: 'a', meta: 1 });
    expect(result.issues?.map((issue: Issue) => [issue.path, issue.code])).toEqual([
      [['meta'], 'UNRECOGNIZED_KEY'],
    ]);
  });

  it('runs a .refine() on the stripped value by default', () => {
    const schema = pvl.object({ id: pvl.string() }).refine((value) => 'meta' in value);
    expect(issueCodes(schema.validate({ id: 'a', meta: 1 }))).toEqual(['CUSTOM']);
  });

  it('skips a .transform() once any Issue has been collected', () => {
    const transform = vi.fn((value: string) => value.length);
    const result = pvl.string().min(5).transform(transform).validate('ab');
    expect(issueCodes(result)).toEqual(['TOO_SMALL']);
    expect(transform).not.toHaveBeenCalled();
  });
  it('replaces undefined with the .default() value', () => {
    const result = pvl.string().default('x').validate(undefined);
    assertSuccess(result);
    expect(result.value).toBe('x');
  });
  it('defaults a union, validating the default against its members', () => {
    const schema = pvl.union([pvl.string(), pvl.number()]).default(0);
    expect(schema.validate(undefined)).toEqual({ value: 0 });
    const refined = pvl
      .union([pvl.string(), pvl.number()])
      .refine((value) => value !== 0)
      .default(0);
    expect(issueCodes(refined.validate(undefined))).toEqual(['CUSTOM']);
  });

  it('validates the .default() value, by a post-modifier chained before it too', () => {
    const result = pvl.string().min(5).default('').validate(undefined);
    expect(issueCodes(result)).toEqual(['TOO_SMALL']);
  });

  it('short-circuits before .default() runs when .optional() is chained first', () => {
    const result = pvl.string().optional().default('x').validate(undefined);
    assertSuccess(result);
    expect(result.value).toBeUndefined();
  });

  it('defaults before .optional() can short-circuit when chained first', () => {
    const result = pvl.string().default('x').optional().validate(undefined);
    assertSuccess(result);
    expect(result.value).toBe('x');
  });

  it('coerces undefined before .default() sees it when .coerce() is chained first', () => {
    const result = pvl.string().coerce().default('x').validate(undefined);
    assertSuccess(result);
    expect(result.value).toBe('undefined');
  });

  it('hands the .default() value to .transform()', () => {
    const transform = vi.fn((value: string) => value.length);
    const result = pvl.string().default('xyz').transform(transform).validate(undefined);
    assertSuccess(result);
    expect(transform).toHaveBeenCalledWith('xyz');
    expect(result.value).toBe(3);
  });

  it('leaves null to the type check under .default()', () => {
    const result = pvl.string().default('x').validate(null);
    expect(issueCodes(result)).toEqual(['INVALID_TYPE']);
  });

  it('hands back a fresh copy of an array or object .default() value, built by its type check', () => {
    const tags = ['a'];
    const meta = { id: 'a' };
    const list = pvl.array(pvl.string()).default(tags);
    const object = pvl.object({ id: pvl.string() }).default(meta);
    const [first, second] = [list.validate(undefined), list.validate(undefined)];
    const [third, fourth] = [object.validate(undefined), object.validate(undefined)];
    assertSuccess(first);
    assertSuccess(second);
    assertSuccess(third);
    assertSuccess(fourth);
    const values = [first.value, second.value, third.value, fourth.value];
    expect(values).toEqual([tags, tags, meta, meta]);
    expect(values[0]).not.toBe(tags);
    expect(values[0]).not.toBe(values[1]);
    expect(values[2]).not.toBe(meta);
    expect(values[2]).not.toBe(values[3]);
  });
});
