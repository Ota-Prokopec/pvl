import { describe, expect, expectTypeOf, it } from 'vitest';
import { pvl } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

const user = pvl.object({ id: pvl.string(), name: pvl.string(), password: pvl.string() });

describe('Shape Methods', () => {
  describe('.extend()', () => {
    it('adds the fields of the shape it is passed', () => {
      const schema = pvl.object({ name: pvl.string() }).extend({ age: pvl.number() });

      const result = schema.validate({ name: 'Ada', age: 36 });
      assertSuccess(result);
      expect(result.value).toEqual({ name: 'Ada', age: 36 });
      expect(issueCodes(schema.validate({ name: 'Ada' }))).toEqual(['INVALID_TYPE']);
    });

    it('replaces a field it is passed again, which keeps its place', () => {
      const schema = user.extend({ id: pvl.number() });

      const result = schema.validate({ password: 'x', name: 'Ada', id: 1 });
      assertSuccess(result);
      expect(Object.keys(result.value)).toEqual(['id', 'name', 'password']);
      expect(schema.validate({ id: 'a', name: 'Ada', password: 'x' }).issues).toBeDefined();

      const failed = schema.validate({ password: 1, name: 2, id: 'a' });
      expect(failed.issues?.map((issue) => issue.path)).toEqual([['id'], ['name'], ['password']]);
    });
  });

  describe('.omit()', () => {
    it('leaves out each key the mask names', () => {
      const schema = user.omit({ password: true });

      const result = schema.validate({ id: 'a', name: 'Ada', password: 'x' });
      assertSuccess(result);
      expect(result.value).toEqual({ id: 'a', name: 'Ada' });
    });

    it("throws a TypeError naming a key the shape doesn't declare", () => {
      // @ts-expect-error — `pasword` isn't a key of the shape
      expect(() => user.omit({ pasword: true })).toThrow(
        new TypeError('.omit() got the key "pasword", which the shape doesn\'t declare.'),
      );
    });
  });

  it('read a masked key with a dot, `constructor`, `prototype` or `__proto__` as a key', () => {
    const schema = pvl.object({
      'a.b': pvl.string(),
      a: pvl.object({ b: pvl.string() }),
      constructor: pvl.string(),
      prototype: pvl.string(),
      ['__proto__']: pvl.string(),
    });

    const omitted = schema
      .omit({ 'a.b': true, constructor: true, prototype: true, ['__proto__']: true })
      .validate({ a: { b: 'x' } });
    assertSuccess(omitted);
    expect(omitted.value).toEqual({ a: { b: 'x' } });

    const picked = schema.pick({
      ['__proto__']: true,
      prototype: true,
      constructor: true,
      'a.b': true,
    });
    const input = JSON.parse(
      '{ "a.b": "x", "constructor": "y", "prototype": "z", "__proto__": "w" }',
    ) as unknown;
    const result = picked.validate(input);
    assertSuccess(result);
    expect(Object.keys(result.value)).toEqual(['a.b', 'constructor', 'prototype', '__proto__']);
  });

  describe('.pick()', () => {
    it('keeps only the keys the mask names, in shape order', () => {
      const schema = user.pick({ name: true, id: true });

      const result = schema.validate({ id: 'a', name: 'Ada', password: 'x' });
      assertSuccess(result);
      expect(Object.keys(result.value)).toEqual(['id', 'name']);
    });

    it("throws a TypeError naming a key the shape doesn't declare", () => {
      // @ts-expect-error — `email` isn't a key of the shape
      expect(() => user.pick({ id: true, email: true })).toThrow(
        new TypeError('.pick() got the key "email", which the shape doesn\'t declare.'),
      );
    });
  });

  it('chain onto one another', () => {
    const schema = user
      .extend({ email: pvl.string() })
      .omit({ password: true })
      .pick({ id: true, email: true });

    const result = schema.validate({ id: 'a', name: 'Ada', password: 'x', email: 'a@b.c' });
    assertSuccess(result);
    expect(result.value).toEqual({ id: 'a', email: 'a@b.c' });
  });

  it("let .strict() after them report the keys the derived shape doesn't declare", () => {
    const schema = user.omit({ password: true }).strict();

    expect(issueCodes(schema.validate({ id: 'a', name: 'Ada', password: 'x' }))).toEqual([
      'UNRECOGNIZED_KEY',
    ]);
    expect(schema.validate({ id: 'a', name: 'Ada' }).issues).toBeUndefined();
  });

  it('let .passthrough() and .refine() follow them', () => {
    const schema = user
      .pick({ id: true })
      .passthrough()
      .refine((value) => value.id !== 'root');

    const result = schema.validate({ id: 'a', extra: 1 });
    assertSuccess(result);
    expect(result.value).toEqual({ id: 'a', extra: 1 });
    expect(issueCodes(schema.validate({ id: 'root' }))).toEqual(['CUSTOM']);
  });

  describe('shape', () => {
    const email = pvl.string().standalone();
    const base = pvl.object({ id: pvl.string().standalone(), email, name: pvl.string() });

    it("keeps the base's and the extending shape's Standalone Keys", () => {
      const age = pvl.number().standalone();
      const schema = base.extend({ age });

      expect(Object.keys(schema.shape)).toEqual(['id', 'email', 'age']);
      expect(schema.shape.age).toBe(age);
      expect(schema.shape.email).toBe(email);
    });

    it('drops an omitted or un-picked Standalone Key', () => {
      expect(Object.keys(base.omit({ id: true }).shape)).toEqual(['email']);
      expect(Object.keys(base.pick({ id: true, name: true }).shape)).toEqual(['id']);
      expectTypeOf(base.omit({ id: true }).shape).toEqualTypeOf<{
        readonly email: typeof email;
      }>();
    });
  });

  describe('after any other call', () => {
    const chained = {
      '.strict()': user.strict(),
      '.passthrough()': user.passthrough(),
      '.optional()': user.optional(),
      '.nullable()': user.nullable(),
      '.default()': user.default({ id: 'a', name: 'Ada', password: 'x' }),
      '.refine()': user.refine(() => true),
      '.standalone()': user.standalone(),
    };

    it.each(Object.entries(chained))('are gone after %s', (_, schema) => {
      expect(schema).not.toHaveProperty('extend');
      expect(schema).not.toHaveProperty('omit');
      expect(schema).not.toHaveProperty('pick');
    });

    it('are a type error, and throw when the types are bypassed', () => {
      // @ts-expect-error — `.strict()` came first
      expect(() => chained['.strict()'].extend({})).toThrow(TypeError);
      // @ts-expect-error — `.passthrough()` came first
      expect(() => chained['.passthrough()'].omit({ id: true })).toThrow(TypeError);
      // @ts-expect-error — `.optional()` came first
      expect(() => chained['.optional()'].pick({ id: true })).toThrow(TypeError);
      // @ts-expect-error — `.nullable()` came first
      expect(() => chained['.nullable()'].extend({})).toThrow(TypeError);
      // @ts-expect-error — `.default()` came first
      expect(() => chained['.default()'].extend({})).toThrow(TypeError);
      // @ts-expect-error — `.refine()` came first
      expect(() => chained['.refine()'].extend({})).toThrow(TypeError);
      // @ts-expect-error — `.standalone()` came first
      expect(() => chained['.standalone()'].extend({})).toThrow(TypeError);
    });
  });
});
