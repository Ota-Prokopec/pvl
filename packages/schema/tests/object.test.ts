import { describe, expect, expectTypeOf, it } from 'vitest';
import fc from 'fast-check';
import { ObjectInterpretedSchema, pvl, type Schema, type StandaloneMarker } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

describe('pvl.object()', () => {
  describe('{ message }', () => {
    it("replaces the type check's message and keeps its code", () => {
      expect(pvl.object({}, { message: 'not a form' }).validate('x').issues).toMatchObject([
        { code: 'INVALID_TYPE', message: 'not a form' },
      ]);
    });

    it('falls back to "Invalid type" when empty', () => {
      expect(pvl.object({}, { message: '' }).validate('x').issues?.[0]?.message).toBe(
        'Invalid type',
      );
    });

    it("leaves a field's and .strict()'s messages alone", () => {
      const schema = pvl.object({ name: pvl.string() }, { message: 'not a form' }).strict();
      expect(schema.validate({ name: 1 }).issues?.[0]?.message).toBe('Expected string');
      expect(schema.validate({ name: 'Ada', extra: 1 }).issues?.[0]?.message).toBe(
        'Unrecognized key',
      );
    });

    it('is kept by .extend(), .omit() and .pick()', () => {
      const user = pvl.object({ id: pvl.string(), name: pvl.string() }, { message: 'not a user' });
      for (const derived of [
        user.extend({ age: pvl.number() }),
        user.omit({ name: true }),
        user.pick({ id: true }),
      ]) {
        expect(derived.validate('x').issues).toMatchObject([
          { code: 'INVALID_TYPE', message: 'not a user' },
        ]);
      }
    });
  });

  it('accepts an object whose every field matches its schema', () => {
    const schema = pvl.object({ name: pvl.string(), age: pvl.number() });
    const result = schema.validate({ name: 'ada', age: 36 });
    assertSuccess(result);
    expect(result.value).toEqual({ name: 'ada', age: 36 });
  });

  it('rejects an object whose field fails its schema', () => {
    const schema = pvl.object({ name: pvl.string() });
    const result = schema.validate({ name: 42 });
    expect(result.issues).toBeDefined();
  });

  it('rejects a missing required field', () => {
    const schema = pvl.object({ name: pvl.string() });
    const result = schema.validate({});
    expect(result.issues).toBeDefined();
  });

  it('accepts an empty shape against an empty object', () => {
    const result = pvl.object({}).validate({});
    assertSuccess(result);
    expect(result.value).toEqual({});
  });

  it('rejects a non-object', () => {
    const schema = pvl.object({ name: pvl.string() });
    expect(schema.validate('nope').issues).toBeDefined();
    expect(schema.validate(42).issues).toBeDefined();
    expect(schema.validate(undefined).issues).toBeDefined();
  });

  it('rejects null', () => {
    const result = pvl.object({ name: pvl.string() }).validate(null);
    expect(result.issues).toBeDefined();
  });

  it('rejects an array', () => {
    const result = pvl.object({ name: pvl.string() }).validate(['ada']);
    expect(result.issues).toBeDefined();
  });

  it.each([
    ['a class instance', new (class User {})()],
    ['a Date', new Date()],
    ['a Map', new Map()],
    ['an object with a non-plain prototype', Object.create({ name: 'ada' })],
    [
      'an array with Object.prototype as its prototype',
      Object.setPrototypeOf([], Object.prototype),
    ],
  ])('rejects %s with one INVALID_TYPE Issue', (_, value) => {
    const result = pvl.object({}).validate(value);
    expect(issueCodes(result)).toEqual(['INVALID_TYPE']);
  });

  it('accepts an object with a null prototype and outputs a plain copy', () => {
    const value: Record<string, unknown> = Object.create(null);
    value.name = 'ada';
    const result = pvl.object({ name: pvl.string() }).validate(value);
    assertSuccess(result);
    expect(result.value).toEqual({ name: 'ada' });
    expect(Object.getPrototypeOf(result.value)).toBe(Object.prototype);
  });

  it('reports one issue per failing field rather than stopping at the first', () => {
    const schema = pvl.object({ name: pvl.string(), age: pvl.number() });
    const result = schema.validate({ name: 42, age: 'old' });
    expect(result.issues).toHaveLength(2);
  });

  describe('unknown keys', () => {
    it('strips unknown keys by default', () => {
      const schema = pvl.object({ name: pvl.string() });
      const result = schema.validate({ name: 'ada', extra: true });
      assertSuccess(result);
      expect(result.value).toEqual({ name: 'ada' });
      expect('extra' in result.value).toBe(false);
    });

    it('reports an unknown key as an Issue under .strict()', () => {
      const schema = pvl.object({ name: pvl.string() }).strict();
      const result = schema.validate({ name: 'ada', extra: true });
      expect(result.issues).toBeDefined();
    });

    it('accepts an exactly-matching object under .strict()', () => {
      const schema = pvl.object({ name: pvl.string() }).strict();
      const result = schema.validate({ name: 'ada' });
      assertSuccess(result);
      expect(result.value).toEqual({ name: 'ada' });
    });

    it('keeps unknown keys under .passthrough()', () => {
      const schema = pvl.object({ name: pvl.string() }).passthrough();
      const result = schema.validate({ name: 'ada', extra: true });
      assertSuccess(result);
      expect(result.value).toEqual({ name: 'ada', extra: true });
    });

    it('still validates known keys under .passthrough()', () => {
      const schema = pvl.object({ name: pvl.string() }).passthrough();
      const result = schema.validate({ name: 42, extra: true });
      expect(result.issues).toBeDefined();
    });

    it('applies only the last-selected unknown-key behavior', () => {
      const schema = pvl.object({ name: pvl.string() }).strict().passthrough();
      const result = schema.validate({ name: 'ada', extra: true });
      assertSuccess(result);
      expect(result.value).toEqual({ name: 'ada', extra: true });
    });

    it('lets a later .strict() undo an earlier .passthrough()', () => {
      const schema = pvl.object({ name: pvl.string() }).passthrough().strict();
      expect(schema.validate({ name: 'ada', extra: true }).issues?.[0]?.code).toBe(
        'UNRECOGNIZED_KEY',
      );
    });

    it('does not mutate the input it strips or passes through', () => {
      const input = { name: 'ada', extra: true };
      pvl.object({ name: pvl.string() }).validate(input);
      pvl.object({ name: pvl.string() }).passthrough().validate(input);
      expect(input).toEqual({ name: 'ada', extra: true });
    });

    it("does not let a passed-through `__proto__` key change the output's prototype", () => {
      const schema = pvl.object({ name: pvl.string() }).passthrough();
      const input = JSON.parse('{"name":"ada","__proto__":{"polluted":true}}') as unknown;
      const result = schema.validate(input);
      assertSuccess(result);
      expect(Object.getPrototypeOf(result.value)).toBe(Object.prototype);
      expect('polluted' in (result.value as Record<string, unknown>)).toBe(false);
    });
  });

  describe('field-level modifiers', () => {
    it('accepts an omitted field whose schema is .optional()', () => {
      const schema = pvl.object({
        name: pvl.string(),
        nickname: pvl.string().optional(),
      });
      const result = schema.validate({ name: 'ada' });
      assertSuccess(result);
      expect(result.value).toEqual({ name: 'ada' });
    });

    it('omits an absent optional field from the output rather than setting it to undefined', () => {
      const schema = pvl.object({ nickname: pvl.string().optional() });
      const result = schema.validate({});
      assertSuccess(result);
      expect(Object.keys(result.value)).toEqual([]);
    });

    it('accepts null for a field whose schema is .nullable()', () => {
      const schema = pvl.object({ nickname: pvl.string().nullable() });
      const result = schema.validate({ nickname: null });
      assertSuccess(result);
      expect(result.value).toEqual({ nickname: null });
    });

    it("applies a field's .transform() to the output", () => {
      const schema = pvl.object({
        name: pvl.string().transform((value) => value.length),
      });
      const result = schema.validate({ name: 'ada' });
      assertSuccess(result);
      expect(result.value).toEqual({ name: 3 });
    });

    it("applies a field's .coerce() before its own check", () => {
      const schema = pvl.object({ age: pvl.number().coerce() });
      const result = schema.validate({ age: '36' });
      assertSuccess(result);
      expect(result.value).toEqual({ age: 36 });
    });

    it('fills in an omitted .default() field in the output', () => {
      const schema = pvl.object({ name: pvl.string(), role: pvl.string().default('guest') });
      const result = schema.validate({ name: 'Ada' });
      assertSuccess(result);
      expect(result.value).toEqual({ name: 'Ada', role: 'guest' });
    });

    it("reports an omitted field's failing .default() at the field's path", () => {
      const schema = pvl.object({ name: pvl.string().min(3).default('') });
      expect(schema.validate({}).issues).toEqual([
        {
          code: 'TOO_SMALL',
          message: 'String is too short',
          path: ['name'],
        },
      ]);
    });

    it("reports a failing field's .refine()", () => {
      const schema = pvl.object({
        name: pvl.string().refine((value) => value.length > 3, {
          message: 'too short',
        }),
      });
      const result = schema.validate({ name: 'ada' });
      expect(result.issues?.[0]?.message).toBe('too short');
    });
  });

  describe('inherited base modifiers', () => {
    it('accepts undefined once .optional()', () => {
      const schema = pvl.object({ name: pvl.string() }).optional();
      const result = schema.validate(undefined);
      assertSuccess(result);
      expect(result.value).toBeUndefined();
    });

    it('accepts null once .nullable()', () => {
      const schema = pvl.object({ name: pvl.string() }).nullable();
      const result = schema.validate(null);
      assertSuccess(result);
      expect(result.value).toBeNull();
    });

    it("rejects an object failing the schema's own .refine()", () => {
      const schema = pvl
        .object({ min: pvl.number(), max: pvl.number() })
        .refine((value) => value.min <= value.max, {
          message: 'min must not exceed max',
        });
      expect(schema.validate({ min: 1, max: 2 }).issues).toBeUndefined();
      expect(schema.validate({ min: 3, max: 2 }).issues?.[0]?.message).toBe(
        'min must not exceed max',
      );
    });

    it("applies the schema's own .transform()", () => {
      const schema = pvl
        .object({ name: pvl.string() })
        .transform((value) => value.name.toUpperCase());
      const result = schema.validate({ name: 'ada' });
      assertSuccess(result);
      expect(result.value).toBe('ADA');
    });

    it('has no .coerce(), having no object-specific conversion', () => {
      expectTypeOf(pvl.object({ name: pvl.string() })).not.toHaveProperty('coerce');
    });

    it('keeps .optional() through a later .strict()', () => {
      const schema = pvl.object({ name: pvl.string() }).optional().strict();
      const result = schema.validate(undefined);
      assertSuccess(result);
      expect(result.value).toBeUndefined();
      expect(schema.validate({ name: 'ada', extra: 1 }).issues?.[0]?.code).toBe('UNRECOGNIZED_KEY');
    });

    it('hands back a distinct, prototype-preserving clone', () => {
      const schema = pvl.object({ name: pvl.string() });
      const refined = schema.refine(() => true);
      expect(refined).not.toBe(schema);
      expect(refined).toBeInstanceOf(ObjectInterpretedSchema);
      expect(schema.optional().nullable()).toBeInstanceOf(ObjectInterpretedSchema);
      // The original is untouched — a modifier never mutates in place.
      expect(schema.validate(undefined).issues).toBeDefined();
    });

    it('keeps .refine() through a later .strict()', () => {
      const schema = pvl
        .object({ name: pvl.string() })
        .refine((value) => value.name !== 'root', { message: 'reserved name' })
        .strict();
      expect(schema.validate({ name: 'root' }).issues?.[0]?.message).toBe('reserved name');
      expect(schema.validate({ name: 'ada', extra: 1 }).issues?.[0]?.code).toBe('UNRECOGNIZED_KEY');
      expect(schema.validate({ name: 'ada' }).issues).toBeUndefined();
    });

    it('exposes Standard Schema conformance', () => {
      const schema = pvl.object({ name: pvl.string() });
      expect(schema['~standard'].version).toBe(1);
      expect(schema['~standard'].vendor).toBe('@pcvl/schema');
      expect(schema['~standard'].validate({ name: 'ada' })).toEqual({
        value: { name: 'ada' },
      });
    });
  });

  // standalone-keys.md: `shape` holds the Standalone Keys only.
  describe('shape', () => {
    it("holds each Standalone Key's own schema, and no other key", () => {
      const name = pvl.string().standalone();
      const age = pvl.number().standalone();
      const schema = pvl.object({ name, nickname: pvl.string(), age });

      expect(Object.keys(schema.shape)).toEqual(['name', 'age']);
      expect(schema.shape.name).toBe(name);
      expect(schema.shape.age).toBe(age);
      expect('nickname' in schema.shape).toBe(false);
    });

    it('holds no key for an object without a Standalone Key', () => {
      expect(Object.keys(pvl.object({}).shape)).toEqual([]);
      expect(Object.keys(pvl.object({ name: pvl.string() }).shape)).toEqual([]);
    });

    it('validates one field on its own, accepting a valid value', () => {
      const schema = pvl.object({ name: pvl.string().min(2).standalone(), age: pvl.number() });
      const result = schema.shape.name.validate('ada');
      assertSuccess(result);
      expect(result.value).toBe('ada');
    });

    it('validates one field on its own, rejecting an invalid value with no key on its path', () => {
      const schema = pvl.object({ name: pvl.string().min(2).standalone(), age: pvl.number() });
      const result = schema.shape.name.validate('a');
      expect(result.issues).toEqual([{ code: 'TOO_SMALL', message: 'String is too short' }]);
    });

    it("carries the field's own modifiers when validated on its own", () => {
      const schema = pvl.object({ nickname: pvl.string().optional().standalone() });
      expect(schema.shape.nickname.validate(undefined).issues).toBeUndefined();
      expect(schema.shape.nickname.validate(42).issues).toBeDefined();
    });

    it('holds a key marked anywhere in its chain, with the modifiers after the marker', () => {
      const schema = pvl.object({ nickname: pvl.string().standalone().min(2).optional() });
      expect(Object.keys(schema.shape)).toEqual(['nickname']);
      expect(schema.shape.nickname.validate(undefined).issues).toBeUndefined();
      expect(issueCodes(schema.shape.nickname.validate('a'))).toStrictEqual(['TOO_SMALL']);
    });

    it("reaches a nested object's shape only through a Standalone Key", () => {
      const city = pvl.string().standalone();
      const schema = pvl.object({
        user: pvl.object({ city, zip: pvl.string() }).standalone(),
        hidden: pvl.object({ city }),
      });
      expect(Object.keys(schema.shape)).toEqual(['user']);
      expect(Object.keys(schema.shape.user.shape)).toEqual(['city']);
      expect(schema.shape.user.shape.city).toBe(city);
      expect(schema.shape.user.shape.city.validate(42).issues).toBeDefined();
    });

    it('reaches a nested array field through its element', () => {
      const tag = pvl.string().standalone();
      const schema = pvl.object({ tags: pvl.array(tag).standalone() });
      expect(schema.shape.tags.element).toBe(tag);
    });

    it('survives .strict(), .passthrough(), the base modifiers, .standalone() and pvl.compile()', () => {
      const name = pvl.string().standalone();
      const base = pvl.object({ name });

      expect(base.strict().shape.name).toBe(name);
      expect(base.passthrough().shape.name).toBe(name);
      expect(base.optional().shape.name).toBe(name);
      expect(base.nullable().shape.name).toBe(name);
      expect(base.refine(() => true).shape.name).toBe(name);
      expect(base.standalone().shape.name).toBe(name);
      expect(pvl.compile(base).shape.name).toBe(name);
      expect(pvl.compile(base).standalone().shape.name).toBe(name);
    });

    it('marks a compiled Schema as a Standalone Key, in either order', () => {
      const address = pvl.object({ city: pvl.string() });
      const schema = pvl.object({
        before: pvl.compile(address.standalone()),
        after: pvl.compile(address).standalone(),
        unmarked: pvl.compile(address),
      });
      expect(Object.keys(schema.shape)).toEqual(['before', 'after']);
    });

    it('leaves validation behaviour untouched', () => {
      const schema = pvl.object({ name: pvl.string().standalone() });
      const before = schema.validate({ name: 'ada', extra: true });

      schema.shape.name.validate(42);

      expect(schema.validate({ name: 'ada', extra: true })).toEqual(before);
    });

    it('rejects a replacement shape, at the type level and at runtime', () => {
      const schema = pvl.object({ name: pvl.string() });
      expect((): void => {
        // @ts-expect-error `shape` is read-only
        schema.shape = { name: pvl.number() };
      }).toThrow(TypeError);
      expect(schema.validate({ name: 'ada' }).issues).toBeUndefined();
    });

    // Not a runtime assertion: per the parent spec, immutability below the
    // accessor is the type system's job, so the only thing to check is that
    // the write does not typecheck. Left unchecked it would be the silent
    // failure — the constructor snapshots the fields, so a per-key write would
    // make `shape` disagree with `validate()`.
    it('rejects a replacement field at the type level', () => {
      const schema = pvl.object({ name: pvl.string().standalone() });
      // @ts-expect-error each key of `shape` is read-only
      schema.shape.name = pvl.string().min(5).standalone();
    });

    it('ignores a later mutation of the object literal it was built with', () => {
      const original = pvl.string().standalone();
      const declared: Record<string, Schema<unknown, unknown> & StandaloneMarker> = {
        name: original,
      };
      const schema = pvl.object(declared);

      declared.name = pvl.number().standalone();

      expect(schema.shape.name).toBe(original);
      expect(schema.validate({ name: 'ada' }).issues).toBeUndefined();
    });
  });

  describe('nested Issue shape (seam 4)', () => {
    it("reports the failing field's key as its path", () => {
      const schema = pvl.object({ name: pvl.string() });
      const result = schema.validate({ name: 42 });
      expect(result.issues).toEqual([
        { code: 'INVALID_TYPE', message: 'Expected string', path: ['name'] },
      ]);
    });

    it('reports the full path for a multi-level-nested failing field', () => {
      const schema = pvl.object({
        user: pvl.object({ address: pvl.object({ city: pvl.string() }) }),
      });
      const result = schema.validate({ user: { address: { city: 42 } } });
      expect(result.issues).toEqual([
        {
          code: 'INVALID_TYPE',
          message: 'Expected string',
          path: ['user', 'address', 'city'],
        },
      ]);
    });

    it('reports the path of a nested object that is not an object at all', () => {
      const schema = pvl.object({ user: pvl.object({ name: pvl.string() }) });
      const result = schema.validate({ user: 'ada' });
      expect(result.issues).toEqual([
        { code: 'INVALID_TYPE', message: 'Expected object', path: ['user'] },
      ]);
    });

    it('omits path for a top-level failure', () => {
      const result = pvl.object({ name: pvl.string() }).validate(42);
      expect(result.issues?.[0]?.path).toBeUndefined();
    });

    it('reports every failing field of a nested object, in shape order', () => {
      const schema = pvl.object({
        user: pvl.object({ name: pvl.string(), age: pvl.number() }),
      });
      const result = schema.validate({ user: { name: 42, age: 'old' } });
      expect(result.issues?.map((issue) => issue.path)).toEqual([
        ['user', 'name'],
        ['user', 'age'],
      ]);
    });

    it("reports an unrecognized key at that key's path, with a default message not naming it, under .strict()", () => {
      const schema = pvl.object({ name: pvl.string() }).strict();
      const result = schema.validate({ name: 'ada', extra: true });
      expect(result.issues).toEqual([
        {
          code: 'UNRECOGNIZED_KEY',
          message: 'Unrecognized key',
          path: ['extra'],
        },
      ]);
    });

    it('reports one issue per unrecognized key under .strict()', () => {
      const schema = pvl.object({ name: pvl.string() }).strict();
      const result = schema.validate({ name: 'ada', a: 1, b: 2 });
      expect(result.issues?.map((issue) => issue.path)).toEqual([['a'], ['b']]);
    });

    it('uses a custom .strict() message for an unrecognized key', () => {
      const schema = pvl
        .object({ name: pvl.string() })
        .strict({ message: 'no extra keys allowed' });
      const result = schema.validate({ name: 'ada', extra: true });
      expect(result.issues?.[0]?.message).toBe('no extra keys allowed');
    });
  });
});

describe('pvl.object() (property-based)', () => {
  it("accepts any object built from its own fields' accepted values", () => {
    fc.assert(
      fc.property(fc.string(), fc.integer(), (name, age) => {
        const schema = pvl.object({ name: pvl.string(), age: pvl.number() });
        return schema.validate({ name, age }).issues === undefined;
      }),
    );
  });

  it("accepts any deeply nested object built from its fields' accepted values", () => {
    const schema = pvl.object({
      user: pvl.object({
        name: pvl.string(),
        address: pvl.object({ city: pvl.string(), zip: pvl.number() }),
      }),
    });
    fc.assert(
      fc.property(
        fc.string(),
        fc.string(),
        fc.integer(),
        (name, city, zip) =>
          schema.validate({ user: { name, address: { city, zip } } }).issues === undefined,
      ),
    );
  });

  it('paths a nested failure to the field that failed, however deep', () => {
    const schema = pvl.object({
      user: pvl.object({ address: pvl.object({ zip: pvl.number() }) }),
    });
    fc.assert(
      fc.property(fc.string(), (zip) => {
        const result = schema.validate({ user: { address: { zip } } });
        return (
          result.issues?.length === 1 &&
          JSON.stringify(result.issues[0]?.path) === JSON.stringify(['user', 'address', 'zip'])
        );
      }),
    );
  });

  it('strips any extra key by default and keeps it under .passthrough()', () => {
    fc.assert(
      fc.property(
        fc.string().filter((key) => key !== 'name' && key !== '__proto__'),
        fc.integer(),
        (key, extra) => {
          const input = { name: 'ada', [key]: extra };
          const stripped = pvl.object({ name: pvl.string() }).validate(input);
          const kept = pvl.object({ name: pvl.string() }).passthrough().validate(input);
          if (stripped.issues || kept.issues) {
            return false;
          }
          return (
            !Object.hasOwn(stripped.value, key) &&
            (kept.value as Record<string, unknown>)[key] === extra
          );
        },
      ),
    );
  });
});
