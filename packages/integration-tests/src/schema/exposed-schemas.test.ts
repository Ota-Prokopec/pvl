// What a composite exposes of the Schemas it was built with
// (standalone-keys.md): an object's `shape` holds its Standalone Keys only, an
// array's or a Set's `element` and a Map's `key` and `value` their marked
// child, each the very Schema it was given, through every Modifier and
// `pvl.compile()`. How each validates on its own is a corpus case.
import { pvl, type Schema, type StandaloneMarker } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';

describe('an object schema shape', () => {
  it("holds each Standalone Key's own schema, and no other key", () => {
    const name = pvl.string().standalone();
    const age = pvl.number().standalone();
    const schema = pvl.object({ name, nickname: pvl.string(), age });

    expect(Object.keys(schema.shape)).toStrictEqual(['name', 'age']);
    expect(schema.shape.name).toBe(name);
    expect(schema.shape.age).toBe(age);
  });

  it('holds no key for an object without a Standalone Key', () => {
    expect(Object.keys(pvl.object({}).shape)).toStrictEqual([]);
    expect(Object.keys(pvl.object({ name: pvl.string() }).shape)).toStrictEqual([]);
  });

  it('holds a key marked anywhere in its chain, .transform() included', () => {
    const schema = pvl.object({
      nickname: pvl.string().standalone().min(2).optional(),
      length: pvl
        .string()
        .transform((value) => value.length)
        .standalone(),
      twice: pvl.number().standalone().standalone(),
    });

    expect(Object.keys(schema.shape)).toStrictEqual(['nickname', 'length', 'twice']);
  });

  it("reaches a nested object's shape and an array field's element only through a Standalone Key", () => {
    const city = pvl.string().standalone();
    const tag = pvl.string().standalone();
    const schema = pvl.object({
      user: pvl.object({ city, zip: pvl.string() }).standalone(),
      hidden: pvl.object({ city }),
      tags: pvl.array(tag).standalone(),
    });

    expect(Object.keys(schema.shape)).toStrictEqual(['user', 'tags']);
    expect(Object.keys(schema.shape.user.shape)).toStrictEqual(['city']);
    expect(schema.shape.user.shape.city).toBe(city);
    expect(schema.shape.tags.element).toBe(tag);
  });

  it('survives .strict(), .passthrough(), the base Modifiers, .standalone() and pvl.compile()', () => {
    const name = pvl.string().standalone();
    const base = pvl.object({ name });

    for (const schema of [
      base.strict(),
      base.passthrough(),
      base.optional(),
      base.nullable(),
      base.refine(() => true),
      base.standalone(),
      pvl.compile(base),
      pvl.compile(base).standalone(),
    ]) {
      expect(schema.shape.name).toBe(name);
    }
  });

  it('marks a compiled Schema as a Standalone Key, in either order', () => {
    const address = pvl.object({ city: pvl.string() });
    const schema = pvl.object({
      before: pvl.compile(address.standalone()),
      after: pvl.compile(address).standalone(),
      unmarked: pvl.compile(address),
    });

    expect(Object.keys(schema.shape)).toStrictEqual(['before', 'after']);
  });

  it('keeps the Standalone Keys of the base and of .extend(), less those .omit() or .pick() drop', () => {
    const id = pvl.string().standalone();
    const email = pvl.string().standalone();
    const age = pvl.number().standalone();
    const base = pvl.object({ id, email, name: pvl.string() });

    const extended = base.extend({ age });
    expect(Object.keys(extended.shape)).toStrictEqual(['id', 'email', 'age']);
    expect(extended.shape.age).toBe(age);
    expect(extended.shape.email).toBe(email);
    expect(Object.keys(base.omit({ id: true }).shape)).toStrictEqual(['email']);
    expect(Object.keys(base.pick({ id: true, name: true }).shape)).toStrictEqual(['id']);
  });

  it('leaves validation untouched when a Standalone Key is validated on its own', () => {
    const schema = pvl.object({ name: pvl.string().standalone() });
    const before = schema.validate({ name: 'ada', extra: true });

    schema.shape.name.validate(42);

    expect(schema.validate({ name: 'ada', extra: true })).toStrictEqual(before);
  });

  it('changes neither what an object accepts nor the Issues it reports', () => {
    const marked = pvl.object({ name: pvl.string().min(2).standalone(), age: pvl.number().int() });
    const unmarked = pvl.object({ name: pvl.string().min(2), age: pvl.number().int() });

    for (const value of [{ name: 'Ada', age: 36 }, { name: 'A', age: 1.5 }, { extra: 1 }, 'x']) {
      expect(marked.validate(value)).toStrictEqual(unmarked.validate(value));
    }
  });

  it('throws a TypeError on a replacement shape, and keeps validating as before', () => {
    const schema = pvl.object({ name: pvl.string() });

    expect((): void => {
      // @ts-expect-error `shape` is read-only
      schema.shape = { name: pvl.number() };
    }).toThrow(TypeError);
    expect(schema.validate({ name: 'ada' })).toStrictEqual({ value: { name: 'ada' } });
  });

  it('ignores a later change to the object literal it was built with', () => {
    const original = pvl.string().standalone();
    const declared: Record<string, Schema & StandaloneMarker> = { name: original };
    const schema = pvl.object(declared);

    declared.name = pvl.number().standalone();

    expect(schema.shape.name).toBe(original);
    expect(schema.validate({ name: 'ada' })).toStrictEqual({ value: { name: 'ada' } });
  });
});

describe('an array schema element', () => {
  it('is the item schema it was built with when the item is marked, and undefined otherwise', () => {
    const item = pvl.string().standalone();

    expect(pvl.array(item).element).toBe(item);
    expect(pvl.array(pvl.string()).element).toBeUndefined();
  });

  it("reaches a nested array's item, and an object item's shape, only when each level is marked", () => {
    const inner = pvl.number().standalone();
    const name = pvl.string().standalone();

    expect(pvl.array(pvl.array(inner).standalone()).element.element).toBe(inner);
    expect(pvl.array(pvl.array(inner)).element).toBeUndefined();
    expect(pvl.array(pvl.object({ name }).standalone()).element.shape.name).toBe(name);
  });

  it('survives the length Constraints, the base Modifiers, .standalone() and pvl.compile()', () => {
    const item = pvl.string().standalone();
    const base = pvl.array(item);

    for (const schema of [
      base.min(1),
      base.max(5),
      base.length(2),
      base.optional(),
      base.nullable(),
      base.refine(() => true),
      base.standalone(),
      pvl.compile(base),
    ]) {
      expect(schema.element).toBe(item);
    }
  });

  it('leaves validation untouched when the element is validated on its own', () => {
    const schema = pvl.array(pvl.string().standalone());
    const before = schema.validate(['a', 42]);

    schema.element.validate(42);

    expect(schema.validate(['a', 42])).toStrictEqual(before);
    expect(pvl.array(pvl.string()).validate(['a', 42])).toStrictEqual(before);
  });

  it('throws a TypeError on a replacement element, and keeps validating as before', () => {
    const schema = pvl.array(pvl.string().standalone());

    expect((): void => {
      // @ts-expect-error `element` is read-only
      schema.element = pvl.string().standalone();
    }).toThrow(TypeError);
    expect(schema.validate(['a'])).toStrictEqual({ value: ['a'] });
  });
});

describe('a Set schema element', () => {
  it('is the item schema it was built with when the item is marked, and undefined otherwise', () => {
    const item = pvl.string().min(2).standalone();

    expect(pvl.set(item).element).toBe(item);
    expect(pvl.set(pvl.string()).element).toBeUndefined();
  });

  it('survives every Modifier, .standalone() and pvl.compile()', () => {
    const item = pvl.string().standalone();
    const base = pvl.set(item);

    for (const schema of [
      base.optional(),
      base.nullable(),
      base.default(new Set()),
      base.refine(() => true),
      base.standalone(),
      pvl.compile(base),
    ]) {
      expect(schema.element).toBe(item);
    }
  });
});

describe('a Map schema key and value', () => {
  it('are the schemas it was built with when marked, and undefined otherwise', () => {
    const key = pvl.string().standalone();
    const value = pvl.number().standalone();

    expect(pvl.map(key, value).key).toBe(key);
    expect(pvl.map(key, value).value).toBe(value);
    expect(pvl.map(pvl.string(), value).key).toBeUndefined();
    expect(pvl.map(key, pvl.number()).value).toBeUndefined();
  });

  it('survive every Modifier, .standalone() and pvl.compile()', () => {
    const key = pvl.string().standalone();
    const value = pvl.number().standalone();
    const base = pvl.map(key, value);

    for (const schema of [
      base.optional(),
      base.nullable(),
      base.default(new Map()),
      base.refine(() => true),
      base.standalone(),
      pvl.compile(base),
    ]) {
      expect(schema.key).toBe(key);
      expect(schema.value).toBe(value);
    }
  });
});
