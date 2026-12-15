import * as vm from 'node:vm';
import { describe, expect, expectTypeOf, it } from 'vitest';
import fc from 'fast-check';
import { pvl } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

describe('pvl.set()', () => {
  describe('{ message }', () => {
    it("replaces the type check's message and keeps its code", () => {
      expect(pvl.set(pvl.string(), { message: 'custom' }).validate('x').issues).toMatchObject([
        { code: 'INVALID_TYPE', message: 'custom' },
      ]);
    });

    it('falls back to "Invalid type" when empty', () => {
      expect(pvl.set(pvl.string(), { message: '' }).validate('x').issues?.[0]?.message).toBe(
        'Invalid type',
      );
    });

    it("leaves an item's message alone", () => {
      expect(
        pvl.set(pvl.string(), { message: 'custom' }).validate(new Set([1])).issues,
      ).toMatchObject([{ path: [0], message: 'Expected string' }]);
    });
  });

  it('accepts a Set whose every item matches the item schema', () => {
    const result = pvl.set(pvl.string()).validate(new Set(['a', 'b']));
    assertSuccess(result);
    expect(result.value).toEqual(new Set(['a', 'b']));
  });

  it('accepts an empty Set', () => {
    const result = pvl.set(pvl.string()).validate(new Set());
    assertSuccess(result);
    expect(result.value).toEqual(new Set());
  });

  it('outputs a new Set, not the input one', () => {
    const input = new Set(['a']);
    const result = pvl.set(pvl.string()).validate(input);
    assertSuccess(result);
    expect(result.value).not.toBe(input);
  });

  it('rejects a non-Set with INVALID_TYPE "Expected set"', () => {
    const schema = pvl.set(pvl.string());
    for (const value of [['a'], { size: 0 }, new Map(), new WeakSet(), 'a', 42, null, undefined]) {
      expect(schema.validate(value).issues).toEqual([
        { code: 'INVALID_TYPE', message: 'Expected set' },
      ]);
    }
  });

  it('accepts a Set from another realm', () => {
    const foreign: unknown = vm.runInNewContext('new Set(["a", "b"])');
    const result = pvl.set(pvl.string()).validate(foreign);
    assertSuccess(result);
    expect([...result.value]).toEqual(['a', 'b']);
  });

  it('accepts a subclass of Set', () => {
    class Tags extends Set<string> {}
    expect(pvl.set(pvl.string()).validate(new Tags(['a'])).issues).toBeUndefined();
  });

  it('rejects a Proxy of a Set, which has no [[SetData]] slot', () => {
    const result = pvl.set(pvl.string()).validate(new Proxy(new Set(['a']), {}));
    expect(issueCodes(result)).toEqual(['INVALID_TYPE']);
  });

  it('rejects an object whose prototype is Set.prototype but has no [[SetData]] slot', () => {
    const fake: unknown = Object.create(Set.prototype);
    expect(issueCodes(pvl.set(pvl.string()).validate(fake))).toEqual(['INVALID_TYPE']);
  });

  it('reports every failing item at its iteration index', () => {
    const result = pvl.set(pvl.string()).validate(new Set([1, 'ok', 2]));
    expect(result.issues).toEqual([
      { code: 'INVALID_TYPE', message: 'Expected string', path: [0] },
      { code: 'INVALID_TYPE', message: 'Expected string', path: [2] },
    ]);
  });

  it("outputs each item's own Output", () => {
    const result = pvl
      .set(pvl.string().transform((value) => value.length))
      .validate(new Set(['a', 'bb']));
    assertSuccess(result);
    expect(result.value).toEqual(new Set([1, 2]));
  });

  it('strips an object item, as the item schema outputs it', () => {
    const result = pvl
      .set(pvl.object({ id: pvl.string() }))
      .validate(new Set([{ id: 'a', extra: true }]));
    assertSuccess(result);
    expect([...result.value]).toEqual([{ id: 'a' }]);
  });

  it('has no .coerce() and no size Constraints', () => {
    const schema = pvl.set(pvl.string());
    expectTypeOf(schema).not.toHaveProperty('coerce');
    expectTypeOf(schema).not.toHaveProperty('min');
    expectTypeOf(schema).not.toHaveProperty('max');
  });

  describe('Shared Modifiers', () => {
    it('accepts undefined once .optional() and null once .nullable()', () => {
      expect(pvl.set(pvl.string()).optional().validate(undefined)).toEqual({ value: undefined });
      expect(pvl.set(pvl.string()).nullable().validate(null)).toEqual({ value: null });
    });

    it('defaults undefined to a validated copy of the default', () => {
      const tags = new Set(['a']);
      const schema = pvl.set(pvl.string()).default(tags);
      const result = schema.validate(undefined);
      assertSuccess(result);
      expect(result.value).toEqual(tags);
      expect(result.value).not.toBe(tags);
      expect(
        issueCodes(
          pvl
            .set(pvl.string())
            .default(new Set([1] as never))
            .validate(undefined),
        ),
      ).toEqual(['INVALID_TYPE']);
    });

    it('runs .refine() on the output Set once every item passed', () => {
      const schema = pvl
        .set(pvl.number())
        .refine((value) => value.size > 1, { message: 'needs two' });
      expect(schema.validate(new Set([1, 2])).issues).toBeUndefined();
      expect(schema.validate(new Set([1])).issues?.[0]?.message).toBe('needs two');
      expect(issueCodes(schema.validate(new Set(['x'])))).toEqual(['INVALID_TYPE']);
    });

    it('applies .transform() to the output Set', () => {
      const result = pvl
        .set(pvl.number())
        .transform((value) => [...value])
        .validate(new Set([1, 2]));
      expect(result).toEqual({ value: [1, 2] });
    });

    it('nests as an object field, an array item and a union member', () => {
      expect(
        pvl.object({ tags: pvl.set(pvl.string()) }).validate({ tags: new Set(['a']) }),
      ).toEqual({ value: { tags: new Set(['a']) } });
      expect(pvl.array(pvl.set(pvl.number())).validate([new Set([1])])).toEqual({
        value: [new Set([1])],
      });
      const union = pvl.union([pvl.string(), pvl.set(pvl.string())]);
      expect(union.validate(new Set(['a']))).toEqual({ value: new Set(['a']) });
    });
  });

  describe('element', () => {
    it('exposes the item schema when it is marked .standalone(), and is undefined otherwise', () => {
      const item = pvl.string().min(2).standalone();
      expect(pvl.set(item).element).toBe(item);
      expect(pvl.set(pvl.string()).element).toBeUndefined();
    });

    it('validates one item on its own', () => {
      const schema = pvl.set(pvl.string().min(2).standalone());
      expect(schema.element.validate('ab')).toEqual({ value: 'ab' });
      expect(issueCodes(schema.element.validate('a'))).toEqual(['TOO_SMALL']);
    });

    it('survives every Modifier, .standalone() and pvl.compile(), but not .transform()', () => {
      const item = pvl.string().standalone();
      const base = pvl.set(item);
      expect(base.optional().element).toBe(item);
      expect(base.nullable().element).toBe(item);
      expect(base.default(new Set()).element).toBe(item);
      expect(base.refine(() => true).element).toBe(item);
      expect(base.standalone().element).toBe(item);
      expect(pvl.compile(base).element).toBe(item);
      expectTypeOf(base.transform((value) => value)).not.toHaveProperty('element');
    });
  });

  describe('nested Issue shape (seam 4)', () => {
    it("composes a field key with a failing item's index", () => {
      const schema = pvl.object({ tags: pvl.set(pvl.string()) });
      expect(schema.validate({ tags: new Set(['a', 42]) }).issues).toEqual([
        { code: 'INVALID_TYPE', message: 'Expected string', path: ['tags', 1] },
      ]);
    });

    it('reports a non-Set field at its key', () => {
      const schema = pvl.object({ tags: pvl.set(pvl.string()) });
      expect(schema.validate({ tags: ['a'] }).issues).toEqual([
        { code: 'INVALID_TYPE', message: 'Expected set', path: ['tags'] },
      ]);
    });

    it("composes an item's index with an object item's key", () => {
      const schema = pvl.set(pvl.object({ name: pvl.string() }));
      expect(schema.validate(new Set([{ name: 'a' }, { name: 1 }])).issues).toEqual([
        { code: 'INVALID_TYPE', message: 'Expected string', path: [1, 'name'] },
      ]);
    });
  });
});

describe('pvl.set() (property-based)', () => {
  it('accepts any Set of accepted items, outputting an equal Set', () => {
    fc.assert(
      fc.property(fc.array(fc.string()), (values) => {
        const input = new Set(values);
        const result = pvl.set(pvl.string()).validate(input);
        return result.issues === undefined && [...result.value].join() === [...input].join();
      }),
    );
  });
});
