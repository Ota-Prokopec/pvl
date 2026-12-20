// What a corpus row's `toStrictEqual` can't see: which objects a Schema hands
// back. A composite's output and its `.default()` value are fresh copies, an
// input is never changed, any other Schema hands back the very object it got
// or defaults to, and a Modifier returns a new Schema of the same class,
// leaving the one it was called on as it was.
import { ObjectInterpretedSchema, pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { assertSuccess } from '../testing/results.js';

describe('a composite schema', () => {
  it('outputs a new Set or Map, not the input one', () => {
    const set = new Set(['a']);
    const map = new Map([['a', 1]]);

    const setResult = pvl.set(pvl.string()).validate(set);
    const mapResult = pvl.map(pvl.string(), pvl.number()).validate(map);

    assertSuccess(setResult);
    assertSuccess(mapResult);
    expect(setResult.value).not.toBe(set);
    expect(mapResult.value).not.toBe(map);
  });

  it('changes nothing on the input it strips or passes through', () => {
    const input = { name: 'ada', extra: true };

    pvl.object({ name: pvl.string() }).validate(input);
    pvl.object({ name: pvl.string() }).passthrough().validate(input);

    expect(input).toStrictEqual({ name: 'ada', extra: true });
  });

  const tags = ['a'];
  const meta = { id: 'a' };
  const set = new Set(['a']);
  const map = new Map([['a', 1]]);

  it.each([
    ['an array', tags, pvl.array(pvl.string()).default(tags)],
    ['an object', meta, pvl.object({ id: pvl.string() }).default(meta)],
    ['a Set', set, pvl.set(pvl.string()).default(set)],
    ['a Map', map, pvl.map(pvl.string(), pvl.number()).default(map)],
  ])('defaults %s to a fresh copy of its default each time', (_, defaultValue, schema) => {
    const first = schema.validate(undefined);
    const second = schema.validate(undefined);

    assertSuccess<unknown>(first);
    assertSuccess<unknown>(second);
    expect(first.value).toStrictEqual(defaultValue);
    expect(first.value).not.toBe(defaultValue);
    expect(first.value).not.toBe(second.value);
  });
});

describe('a non-composite schema', () => {
  class User {}
  const date = new Date(0);
  const regexp = /a/g;
  const fn = Math.max;
  const user = new User();
  const object = { a: 1 };

  it.each([
    ['a Date', pvl.date(), date],
    ['a coerced Date', pvl.date().coerce(), date],
    ['a RegExp', pvl.regexp(), regexp],
    ['a function', pvl.function(), fn],
    ['an instance', pvl.instance(User), user],
    ['an object, to pvl.any()', pvl.any(), object],
  ])('hands back %s as the same object', (_, schema, input) => {
    const result = schema.validate(input);

    assertSuccess<unknown>(result);
    expect(result.value).toBe(input);
  });

  it.each([
    ['a Date', pvl.date().default(date), date],
    ['an instance', pvl.instance(User).default(user), user],
    ['an object, to pvl.any()', pvl.any().default(object), object],
  ])('defaults to %s as the same object', (_, schema, defaultValue) => {
    const result = schema.validate(undefined);

    assertSuccess<unknown>(result);
    expect(result.value).toBe(defaultValue);
  });
});

describe('a Modifier', () => {
  it('hands back a new Schema of the same class, leaving the one it was called on as it was', () => {
    const schema = pvl.object({ name: pvl.string() });
    const refined = schema.refine(() => true);

    expect(refined).not.toBe(schema);
    expect(refined).toBeInstanceOf(ObjectInterpretedSchema);
    expect(schema.optional().nullable()).toBeInstanceOf(ObjectInterpretedSchema);
    expect(schema.validate(undefined).issues).toBeDefined();
  });
});
