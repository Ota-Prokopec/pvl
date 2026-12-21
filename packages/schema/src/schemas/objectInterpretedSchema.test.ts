import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { assertSuccess } from '../testing/assertSuccess.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import { pvl } from '../pvl.js';
import { ObjectInterpretedSchema } from './objectInterpretedSchema.js';
import { Point } from '../testing/point.js';

const typeIssue = (path: ReadonlyArray<PropertyKey>, message = 'Expected object'): Issue =>
  new Issue(ISSUE_CODE.INVALID_TYPE, path, message);

const unknownKeyIssue = (path: ReadonlyArray<PropertyKey>, message = 'Unrecognized key'): Issue =>
  new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, path, message);

describe('ObjectInterpretedSchema constructor', () => {
  it('copies the shape, so a later change to the passed one is not seen', () => {
    const shape: Record<string, ReturnType<typeof pvl.string>> = { a: pvl.string() };
    const schema = new ObjectInterpretedSchema(shape);
    shape['b'] = pvl.string();
    expect(schema.validate({ a: 'x' })).toEqual({ value: { a: 'x' } });
  });

  it('builds a schema for an empty shape', () => {
    expect(new ObjectInterpretedSchema({}).validate({})).toEqual({ value: {} });
  });

  // N/A: wrong types, `undefined` and `null`, because the shape is typed and every field is a Schema.
  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it compares no number.
});

describe('ObjectInterpretedSchema shape', () => {
  it('holds only the standalone fields, by reference', () => {
    const email = pvl.string().standalone();
    const schema = new ObjectInterpretedSchema({ email, age: pvl.number() });
    expect(schema.shape).toEqual({ email });
    expect(schema.shape.email).toBe(email);
  });

  it('is empty for an empty shape and for one with no standalone field', () => {
    expect(new ObjectInterpretedSchema({}).shape).toEqual({});
    expect(new ObjectInterpretedSchema({ a: pvl.string() }).shape).toEqual({});
  });

  it('keeps __proto__, constructor and numeric-string fields as own keys', () => {
    const field = pvl.string().standalone();
    const shape = { ['__proto__']: field, constructor: field, '0': field };
    const standalone = new ObjectInterpretedSchema(shape).shape as Record<string, unknown>;
    expect(Object.getPrototypeOf(standalone)).toBe(Object.prototype);
    expect(Object.keys(standalone)).toEqual(['0', '__proto__', 'constructor']);
    expect(Object.getOwnPropertyDescriptor(standalone, '__proto__')?.value).toBe(field);
  });

  it('keeps a non-ASCII and a very long field name', () => {
    const field = pvl.string().standalone();
    const long = 'k'.repeat(10_000);
    expect(new ObjectInterpretedSchema({ 'jméno 🐴': field, [long]: field }).shape).toEqual({
      'jméno 🐴': field,
      [long]: field,
    });
  });

  // N/A: wrong types, `undefined`, `null` and numbers, because it reads a typed shape of Schemas.
  // N/A: cyclic, frozen and class-instance objects, because a shape holds only Schemas.
});

describe('ObjectInterpretedSchema strict', () => {
  const schema = new ObjectInterpretedSchema({ a: pvl.string() });

  it('accepts an object with only declared keys', () => {
    expect(schema.strict().validate({ a: 'x' })).toEqual({ value: { a: 'x' } });
  });

  it('reports one UNRECOGNIZED_KEY per undeclared key, leaving the original schema stripping', () => {
    expect(schema.strict().validate({ a: 'x', b: 1, c: 2 })).toEqual({
      issues: [unknownKeyIssue(['b']), unknownKeyIssue(['c'])],
    });
    expect(schema.validate({ a: 'x', b: 1 })).toEqual({ value: { a: 'x' } });
  });

  it('puts its custom message on the Issue', () => {
    expect(schema.strict({ message: 'no extras' }).validate({ a: 'x', b: 1 })).toEqual({
      issues: [unknownKeyIssue(['b'], 'no extras')],
    });
  });

  it('reports nothing about extra keys once a field failed', () => {
    expect(schema.strict().validate({ a: 1, b: 2 })).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, ['a'], 'Expected string')],
    });
  });

  it('replaces an earlier .strict(), so each key is reported once with the last message', () => {
    expect(schema.strict().strict({ message: 'last' }).validate({ a: 'x', b: 1 })).toEqual({
      issues: [unknownKeyIssue(['b'], 'last')],
    });
  });

  it('replaces an earlier .passthrough()', () => {
    expect(schema.passthrough().strict().validate({ a: 'x', b: 1 })).toEqual({
      issues: [unknownKeyIssue(['b'])],
    });
  });

  it('rejects a non-object with INVALID_TYPE only', () => {
    expect(schema.strict().validate(undefined)).toEqual({ issues: [typeIssue([])] });
    expect(schema.strict().validate(null)).toEqual({ issues: [typeIssue([])] });
  });

  it('accepts an empty object, and rejects every key of a strict empty shape', () => {
    expect(new ObjectInterpretedSchema({}).strict().validate({})).toEqual({ value: {} });
    expect(new ObjectInterpretedSchema({}).strict().validate({ a: 1 })).toEqual({
      issues: [unknownKeyIssue(['a'])],
    });
  });

  it('reports undeclared __proto__, constructor and numeric-string keys', () => {
    expect(
      new ObjectInterpretedSchema({})
        .strict()
        .validate(JSON.parse('{"__proto__":1,"constructor":2,"0":3}')),
    ).toEqual({
      issues: [
        unknownKeyIssue(['0']),
        unknownKeyIssue(['__proto__']),
        unknownKeyIssue(['constructor']),
      ],
    });
  });

  it('accepts a frozen object and a cyclic one with only declared keys', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    const selfSchema = new ObjectInterpretedSchema({ self: pvl.any() }).strict();
    expect(schema.strict().validate(Object.freeze({ a: 'x' }))).toEqual({ value: { a: 'x' } });
    expect(selfSchema.validate(loop)).toEqual({ value: { self: loop } });
  });

  it('reports a non-ASCII and a very long undeclared key exactly', () => {
    const long = 'k'.repeat(10_000);
    expect(schema.strict().validate({ a: 'x', 'jméno 🐴': 1, [long]: 2 })).toEqual({
      issues: [unknownKeyIssue(['jméno 🐴']), unknownKeyIssue([long])],
    });
  });

  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it compares no number.
  // N/A: class instances, because the object type check rejects them before `.strict()` runs (see _checkType).
});

describe('ObjectInterpretedSchema passthrough', () => {
  const schema = new ObjectInterpretedSchema({ a: pvl.string() });

  it('keeps the undeclared keys by reference, after the declared ones', () => {
    const extra = { deep: true };
    const result = schema.passthrough().validate({ b: extra, a: 'x' });
    expect(result).toEqual({ value: { a: 'x', b: extra } });
    expect(Object.keys(assertSuccess(result))).toEqual(['a', 'b']);
    expect((assertSuccess(result) as Record<string, unknown>)['b']).toBe(extra);
  });

  it('leaves the original schema stripping', () => {
    schema.passthrough();
    expect(schema.validate({ a: 'x', b: 1 })).toEqual({ value: { a: 'x' } });
  });

  it('removes an earlier .strict()', () => {
    expect(schema.strict().passthrough().validate({ a: 'x', b: 1 })).toEqual({
      value: { a: 'x', b: 1 },
    });
  });

  it('keeps nothing when a field failed', () => {
    expect(schema.passthrough().validate({ a: 1, b: 2 })).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, ['a'], 'Expected string')],
    });
  });

  it('rejects undefined and null', () => {
    expect(schema.passthrough().validate(undefined)).toEqual({ issues: [typeIssue([])] });
    expect(schema.passthrough().validate(null)).toEqual({ issues: [typeIssue([])] });
  });

  it('keeps NaN, the infinities and -0 as they are', () => {
    const result = new ObjectInterpretedSchema({}).passthrough().validate({
      nan: Number.NaN,
      up: Number.POSITIVE_INFINITY,
      down: Number.NEGATIVE_INFINITY,
      zero: -0,
    });
    expect(result).toEqual({
      value: {
        nan: Number.NaN,
        up: Number.POSITIVE_INFINITY,
        down: Number.NEGATIVE_INFINITY,
        zero: -0,
      },
    });
    expect(Object.is((assertSuccess(result) as Record<string, unknown>)['zero'], -0)).toBe(true);
  });

  it('keeps an empty-string key and empty collections', () => {
    const input = { '': '', list: [], object: {}, set: new Set(), map: new Map() };
    expect(new ObjectInterpretedSchema({}).passthrough().validate(input)).toEqual({ value: input });
  });

  it('keeps __proto__ as an own key without reparenting the output, and constructor and numeric keys', () => {
    const result = new ObjectInterpretedSchema({})
      .passthrough()
      .validate(JSON.parse('{"__proto__":{"polluted":true},"constructor":2,"0":3}'));
    const output = assertSuccess(result) as Record<string, unknown>;
    expect(Object.getPrototypeOf(output)).toBe(Object.prototype);
    expect(Object.keys(output)).toEqual(['0', '__proto__', 'constructor']);
    expect(Object.getOwnPropertyDescriptor(output, '__proto__')?.value).toEqual({ polluted: true });
    expect(output['constructor']).toBe(2);
  });

  it('skips non-enumerable and symbol keys', () => {
    const input: Record<PropertyKey, unknown> = { a: 'x', [Symbol('id')]: 1 };
    Object.defineProperty(input, 'hidden', { value: 1, enumerable: false });
    expect(schema.passthrough().validate(input)).toEqual({ value: { a: 'x' } });
  });

  it('copies a cyclic object one level deep, and a frozen one into an unfrozen output', () => {
    const loop: Record<string, unknown> = { a: 'x' };
    loop['self'] = loop;
    const cyclic = assertSuccess(schema.passthrough().validate(loop)) as Record<string, unknown>;
    expect(cyclic).not.toBe(loop);
    expect(cyclic['self']).toBe(loop);
    const frozen = assertSuccess(schema.passthrough().validate(Object.freeze({ a: 'x', b: 1 })));
    expect(frozen).toEqual({ a: 'x', b: 1 });
    expect(Object.isFrozen(frozen)).toBe(false);
  });

  it('keeps a non-ASCII and a very long key and value', () => {
    const long = 'k'.repeat(10_000);
    const input = { a: 'x', 'jméno 🐴': 'שלום', [long]: long };
    expect(schema.passthrough().validate(input)).toEqual({ value: input });
  });

  // N/A: class instances, because the object type check rejects them before keys are copied (see _checkType).
});

describe('ObjectInterpretedSchema _withKeptUnknownKeys', () => {
  it('returns a copy that keeps undeclared keys, leaving the original stripping', () => {
    const schema = new ObjectInterpretedSchema({ a: pvl.string() });
    expect(schema['_withKeptUnknownKeys']().validate({ a: 'x', b: 1 })).toEqual({
      value: { a: 'x', b: 1 },
    });
    expect(schema.validate({ a: 'x', b: 1 })).toEqual({ value: { a: 'x' } });
  });

  it('drops a .strict() and keeps every other modifier', () => {
    const schema = new ObjectInterpretedSchema({ a: pvl.string() })
      .refine((value) => 'b' in value, { message: 'needs b' })
      .strict();
    const kept = schema['_withKeptUnknownKeys']();
    expect(kept.validate({ a: 'x', b: 1 })).toEqual({ value: { a: 'x', b: 1 } });
    expect(kept.validate({ a: 'x' })).toEqual({
      issues: [new Issue(ISSUE_CODE.CUSTOM, [], 'needs b')],
    });
  });

  // N/A: every wrong-values item, because it takes no argument; the values its copy validates are covered under passthrough.
});

describe('ObjectInterpretedSchema _checkType', () => {
  const schema = new ObjectInterpretedSchema({ a: pvl.string(), b: pvl.number() });

  it('returns a new object holding each field’s output', () => {
    const input = { a: 'x', b: 1 };
    const result = schema._checkType(input, []);
    expect(result).toEqual({ value: { a: 'x', b: 1 } });
    expect(assertSuccess(result)).not.toBe(input);
  });

  it("uses a field's transformed and defaulted output", () => {
    const transformed = new ObjectInterpretedSchema({
      name: pvl.string().transform((value) => value.length),
      role: pvl.string().default('guest'),
    });
    expect(transformed._checkType({ name: 'Ada' }, [])).toEqual({
      value: { name: 3, role: 'guest' },
    });
  });

  it('strips the undeclared keys', () => {
    expect(schema._checkType({ a: 'x', b: 1, c: 2 }, [])).toEqual({ value: { a: 'x', b: 1 } });
  });

  it("collects every field's Issues in shape order, under the path", () => {
    expect(schema._checkType({ b: 'one', a: 1 }, ['user'])).toEqual({
      issues: [
        new Issue(ISSUE_CODE.INVALID_TYPE, ['user', 'a'], 'Expected string'),
        new Issue(ISSUE_CODE.INVALID_TYPE, ['user', 'b'], 'Expected number'),
      ],
    });
  });

  it('keeps a nested field’s full path', () => {
    const nested = new ObjectInterpretedSchema({
      user: new ObjectInterpretedSchema({ tags: pvl.array(pvl.string()) }),
    });
    expect(nested._checkType({ user: { tags: ['a', 1] } }, ['root'])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, ['root', 'user', 'tags', 1], 'Expected string')],
    });
  });

  it('rejects every non-object, an array and a non-plain object with INVALID_TYPE', () => {
    for (const value of [
      'abc',
      42,
      true,
      10n,
      Symbol('id'),
      (): number => 1,
      [],
      new Date(0),
      new Set(),
      new Map(),
      new Point(),
    ]) {
      expect(schema._checkType(value, ['user'])).toEqual({ issues: [typeIssue(['user'])] });
    }
  });

  it('rejects an object from another realm, whose prototype is not this realm’s', () => {
    expect(schema._checkType(vm.runInNewContext('({ a: "x", b: 1 })'), [])).toEqual({
      issues: [typeIssue([])],
    });
  });

  it('accepts a null-prototype object, returning a plain one', () => {
    const input = Object.assign(Object.create(null) as object, { a: 'x', b: 1 });
    const output = assertSuccess(schema._checkType(input, []));
    expect(output).toEqual({ a: 'x', b: 1 });
    expect(Object.getPrototypeOf(output)).toBe(Object.prototype);
  });

  it("puts the factory's message on the INVALID_TYPE Issue", () => {
    expect(
      new ObjectInterpretedSchema({}, { message: 'need an object' })._checkType(1, []),
    ).toEqual({ issues: [typeIssue([], 'need an object')] });
  });

  it('rejects undefined and null', () => {
    expect(schema._checkType(undefined, [])).toEqual({ issues: [typeIssue([])] });
    expect(schema._checkType(null, [])).toEqual({ issues: [typeIssue([])] });
  });

  it('leaves a missing optional field out, and keeps one present as undefined', () => {
    const optional = new ObjectInterpretedSchema({ a: pvl.string().optional() });
    expect(Object.keys(assertSuccess(optional._checkType({}, [])))).toEqual([]);
    const present = assertSuccess(optional._checkType({ a: undefined }, []));
    expect(Object.keys(present)).toEqual(['a']);
  });

  it('reports a missing required field as undefined at its key', () => {
    expect(schema._checkType({ a: 'x' }, [])).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, ['b'], 'Expected number')],
    });
  });

  it('keeps NaN, the infinities and -0 a field accepts', () => {
    const numbers = new ObjectInterpretedSchema({
      nan: pvl.any(),
      up: pvl.any(),
      down: pvl.any(),
      zero: pvl.any(),
    });
    const output = assertSuccess(
      numbers._checkType(
        {
          nan: Number.NaN,
          up: Number.POSITIVE_INFINITY,
          down: Number.NEGATIVE_INFINITY,
          zero: -0,
        },
        [],
      ),
    ) as Record<string, unknown>;
    expect(output).toEqual({
      nan: Number.NaN,
      up: Number.POSITIVE_INFINITY,
      down: Number.NEGATIVE_INFINITY,
      zero: -0,
    });
    expect(Object.is(output['zero'], -0)).toBe(true);
  });

  it('accepts an empty object for an empty shape, and strips every key', () => {
    const empty = new ObjectInterpretedSchema({});
    expect(empty._checkType({}, [])).toEqual({ value: {} });
    expect(empty._checkType({ a: 1 }, [])).toEqual({ value: {} });
  });

  it('reads and writes declared __proto__, constructor and numeric-string fields as own keys', () => {
    const special = new ObjectInterpretedSchema({
      ['__proto__']: pvl.string(),
      constructor: pvl.string(),
      '0': pvl.number(),
    });
    const output = assertSuccess(
      special._checkType(JSON.parse('{"__proto__":"p","constructor":"c","0":1}'), []),
    ) as Record<string, unknown>;
    expect(Object.getPrototypeOf(output)).toBe(Object.prototype);
    expect(Object.keys(output)).toEqual(['0', '__proto__', 'constructor']);
    expect(Object.getOwnPropertyDescriptor(output, '__proto__')?.value).toBe('p');
    expect(output['constructor']).toBe('c');
  });

  it('reads a declared __proto__ or constructor field the input only inherits', () => {
    const special = new ObjectInterpretedSchema({
      ['__proto__']: pvl.string().optional(),
      constructor: pvl.string().optional(),
    });
    expect(special._checkType({}, [])).toEqual({
      issues: [
        new Issue(ISSUE_CODE.INVALID_TYPE, ['__proto__'], 'Expected string'),
        new Issue(ISSUE_CODE.INVALID_TYPE, ['constructor'], 'Expected string'),
      ],
    });
  });

  it('accepts a cyclic and a frozen object', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    expect(new ObjectInterpretedSchema({ self: pvl.any() })._checkType(loop, [])).toEqual({
      value: { self: loop },
    });
    const frozen = assertSuccess(schema._checkType(Object.freeze({ a: 'x', b: 1 }), []));
    expect(frozen).toEqual({ a: 'x', b: 1 });
    expect(Object.isFrozen(frozen)).toBe(false);
  });

  it('reads a non-ASCII, an empty-string and a very long field name', () => {
    const long = 'k'.repeat(10_000);
    const names = new ObjectInterpretedSchema({
      'jméno 🐴': pvl.string(),
      '': pvl.string(),
      [long]: pvl.string(),
    });
    const input = { 'jméno 🐴': 'שלום', '': '', [long]: long };
    expect(names._checkType(input, [])).toEqual({ value: input });
  });

  // N/A: off-by-one boundaries, because it compares no number.
});
