import * as vm from 'node:vm';
import { describe, expect, expectTypeOf, it } from 'vitest';
import fc from 'fast-check';
import { pvl } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

describe('pvl.map()', () => {
  describe('{ message }', () => {
    it("replaces the type check's message and keeps its code", () => {
      expect(
        pvl.map(pvl.string(), pvl.number(), { message: 'custom' }).validate('x').issues,
      ).toMatchObject([{ code: 'INVALID_TYPE', message: 'custom' }]);
    });

    it('falls back to "Invalid type" when empty', () => {
      expect(
        pvl.map(pvl.string(), pvl.number(), { message: '' }).validate('x').issues?.[0]?.message,
      ).toBe('Invalid type');
    });

    it("leaves a key's and a value's messages alone", () => {
      expect(
        pvl.map(pvl.string(), pvl.number(), { message: 'custom' }).validate(new Map([[1, 'a']]))
          .issues,
      ).toMatchObject([
        { path: [0, 'key'], message: 'Expected string' },
        { path: [0, 'value'], message: 'Expected number' },
      ]);
    });
  });

  it('accepts a Map whose every key and value match their schemas', () => {
    const result = pvl.map(pvl.string(), pvl.number()).validate(new Map([['a', 1]]));
    assertSuccess(result);
    expect(result.value).toEqual(new Map([['a', 1]]));
  });

  it('accepts an empty Map', () => {
    expect(pvl.map(pvl.string(), pvl.number()).validate(new Map())).toEqual({ value: new Map() });
  });

  it('outputs a new Map, not the input one', () => {
    const input = new Map([['a', 1]]);
    const result = pvl.map(pvl.string(), pvl.number()).validate(input);
    assertSuccess(result);
    expect(result.value).not.toBe(input);
  });

  it('rejects a non-Map with INVALID_TYPE "Expected map"', () => {
    const schema = pvl.map(pvl.string(), pvl.number());
    for (const value of [
      [['a', 1]],
      { a: 1 },
      new Set(),
      new WeakMap(),
      'a',
      42,
      null,
      undefined,
    ]) {
      expect(schema.validate(value).issues).toEqual([
        { code: 'INVALID_TYPE', message: 'Expected map' },
      ]);
    }
  });

  it('accepts a Map from another realm', () => {
    const foreign: unknown = vm.runInNewContext('new Map([["a", 1]])');
    const result = pvl.map(pvl.string(), pvl.number()).validate(foreign);
    assertSuccess(result);
    expect([...result.value]).toEqual([['a', 1]]);
  });

  it('accepts a subclass of Map', () => {
    class Scores extends Map<string, number> {}
    const result = pvl.map(pvl.string(), pvl.number()).validate(new Scores([['a', 1]]));
    expect(result.issues).toBeUndefined();
  });

  it('rejects a Proxy of a Map, which has no [[MapData]] slot', () => {
    const result = pvl.map(pvl.string(), pvl.number()).validate(new Proxy(new Map(), {}));
    expect(issueCodes(result)).toEqual(['INVALID_TYPE']);
  });

  it('rejects an object whose prototype is Map.prototype but has no [[MapData]] slot', () => {
    const fake: unknown = Object.create(Map.prototype);
    expect(issueCodes(pvl.map(pvl.string(), pvl.number()).validate(fake))).toEqual([
      'INVALID_TYPE',
    ]);
  });

  it("reports every failing key at [i, 'key'] and value at [i, 'value']", () => {
    const result = pvl.map(pvl.string(), pvl.number()).validate(
      new Map<unknown, unknown>([
        ['ok', 1],
        [{}, 'x'],
        ['ok2', 'y'],
      ]),
    );
    expect(result.issues).toEqual([
      { code: 'INVALID_TYPE', message: 'Expected string', path: [1, 'key'] },
      { code: 'INVALID_TYPE', message: 'Expected number', path: [1, 'value'] },
      { code: 'INVALID_TYPE', message: 'Expected number', path: [2, 'value'] },
    ]);
  });

  it("outputs each key's and value's own Output", () => {
    const result = pvl
      .map(
        pvl.string().transform((key) => key.length),
        pvl.number().transform((value) => String(value)),
      )
      .validate(new Map([['ab', 1]]));
    assertSuccess(result);
    expect(result.value).toEqual(new Map([[2, '1']]));
  });

  it('has no .coerce() and no size Constraints', () => {
    const schema = pvl.map(pvl.string(), pvl.number());
    expectTypeOf(schema).not.toHaveProperty('coerce');
    expectTypeOf(schema).not.toHaveProperty('min');
    expectTypeOf(schema).not.toHaveProperty('max');
  });

  describe('Shared Modifiers', () => {
    it('accepts undefined once .optional() and null once .nullable()', () => {
      const schema = pvl.map(pvl.string(), pvl.number());
      expect(schema.optional().validate(undefined)).toEqual({ value: undefined });
      expect(schema.nullable().validate(null)).toEqual({ value: null });
    });

    it('defaults undefined to a validated copy of the default', () => {
      const scores = new Map([['a', 1]]);
      const result = pvl.map(pvl.string(), pvl.number()).default(scores).validate(undefined);
      assertSuccess(result);
      expect(result.value).toEqual(scores);
      expect(result.value).not.toBe(scores);
      expect(
        issueCodes(
          pvl
            .map(pvl.string(), pvl.number())
            .default(new Map([['a', 'x']]) as never)
            .validate(undefined),
        ),
      ).toEqual(['INVALID_TYPE']);
    });

    it('runs .refine() on the output Map once every entry passed', () => {
      const schema = pvl
        .map(pvl.string(), pvl.number())
        .refine((value) => value.size > 1, { message: 'needs two' });
      expect(
        schema.validate(
          new Map([
            ['a', 1],
            ['b', 2],
          ]),
        ).issues,
      ).toBeUndefined();
      expect(schema.validate(new Map([['a', 1]])).issues?.[0]?.message).toBe('needs two');
      expect(issueCodes(schema.validate(new Map([['a', 'x']])))).toEqual(['INVALID_TYPE']);
    });

    it('applies .transform() to the output Map', () => {
      const result = pvl
        .map(pvl.string(), pvl.number())
        .transform((value) => Object.fromEntries(value))
        .validate(new Map([['a', 1]]));
      expect(result).toEqual({ value: { a: 1 } });
    });

    it('nests as an object field, an array item and a union member', () => {
      const scores = new Map([['a', 1]]);
      expect(
        pvl.object({ scores: pvl.map(pvl.string(), pvl.number()) }).validate({ scores }),
      ).toEqual({ value: { scores } });
      expect(pvl.array(pvl.map(pvl.string(), pvl.number())).validate([scores])).toEqual({
        value: [scores],
      });
      const union = pvl.union([pvl.string(), pvl.map(pvl.string(), pvl.number())]);
      expect(union.validate(scores)).toEqual({ value: scores });
    });
  });

  describe('key and value', () => {
    it('expose their schemas when marked .standalone(), and are undefined otherwise', () => {
      const key = pvl.string().standalone();
      const value = pvl.number().standalone();
      expect(pvl.map(key, value).key).toBe(key);
      expect(pvl.map(key, value).value).toBe(value);
      expect(pvl.map(pvl.string(), value).key).toBeUndefined();
      expect(pvl.map(key, pvl.number()).value).toBeUndefined();
    });

    it('validate one key or one value on its own', () => {
      const schema = pvl.map(pvl.string().min(2).standalone(), pvl.number().int().standalone());
      expect(schema.key.validate('ab')).toEqual({ value: 'ab' });
      expect(issueCodes(schema.key.validate('a'))).toEqual(['TOO_SMALL']);
      expect(issueCodes(schema.value.validate(1.5))).toEqual(['NOT_INTEGER']);
    });

    it('survive every Modifier, .standalone() and pvl.compile(), but not .transform()', () => {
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
      expectTypeOf(base.transform((map) => map)).not.toHaveProperty('key');
      expectTypeOf(base.transform((map) => map)).not.toHaveProperty('value');
    });
  });

  describe('nested Issue shape (seam 4)', () => {
    it("composes a field key with a failing entry's index and 'key' or 'value'", () => {
      const schema = pvl.object({ scores: pvl.map(pvl.string(), pvl.number()) });
      const scores = new Map<unknown, unknown>([
        ['a', 1],
        [2, 'x'],
      ]);
      expect(schema.validate({ scores }).issues).toEqual([
        { code: 'INVALID_TYPE', message: 'Expected string', path: ['scores', 1, 'key'] },
        { code: 'INVALID_TYPE', message: 'Expected number', path: ['scores', 1, 'value'] },
      ]);
    });

    it('reports a non-Map field at its key', () => {
      const schema = pvl.object({ scores: pvl.map(pvl.string(), pvl.number()) });
      expect(schema.validate({ scores: {} }).issues).toEqual([
        { code: 'INVALID_TYPE', message: 'Expected map', path: ['scores'] },
      ]);
    });

    it("composes an entry's path with an object key's and value's own keys", () => {
      const schema = pvl.map(pvl.object({ id: pvl.string() }), pvl.object({ n: pvl.number() }));
      expect(schema.validate(new Map([[{ id: 1 }, { n: 'x' }]])).issues).toEqual([
        { code: 'INVALID_TYPE', message: 'Expected string', path: [0, 'key', 'id'] },
        { code: 'INVALID_TYPE', message: 'Expected number', path: [0, 'value', 'n'] },
      ]);
    });
  });
});

describe('pvl.map() (property-based)', () => {
  it('accepts any Map of accepted entries, outputting an equal Map', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.string(), fc.integer())), (entries) => {
        const input = new Map(entries);
        const result = pvl.map(pvl.string(), pvl.number()).validate(input);
        return (
          result.issues === undefined &&
          JSON.stringify([...result.value]) === JSON.stringify([...input])
        );
      }),
    );
  });
});
