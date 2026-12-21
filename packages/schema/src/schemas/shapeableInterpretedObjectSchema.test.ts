import { describe, expect, it } from 'vitest';
import { assertSuccess } from '../testing/assertSuccess.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import { pvl } from '../pvl.js';
import { ObjectInterpretedSchema } from './objectInterpretedSchema.js';
import { maskShape, ShapeableInterpretedObjectSchema } from './shapeableInterpretedObjectSchema.js';

const a = pvl.string();
const b = pvl.number();
const c = pvl.boolean();

describe('maskShape', () => {
  it('omits the masked keys, keeping the rest by reference in shape order', () => {
    const masked = maskShape({ a, b, c }, ['b'], 'omit');
    expect(masked).toEqual({ shape: { a, c } });
    expect('shape' in masked && masked.shape['a']).toBe(a);
  });

  it('picks the masked keys in shape order, not mask order', () => {
    const masked = maskShape({ a, b, c }, ['c', 'a'], 'pick');
    expect(masked).toEqual({ shape: { a, c } });
    expect(Object.keys('shape' in masked ? masked.shape : {})).toEqual(['a', 'c']);
  });

  it('returns the first key the shape does not declare', () => {
    expect(maskShape({ a }, ['a', 'x', 'y'], 'omit')).toEqual({ unknownKey: 'x' });
    expect(maskShape({ a }, ['y'], 'pick')).toEqual({ unknownKey: 'y' });
  });

  it('returns a new shape and leaves the given one alone', () => {
    const shape = { a, b };
    const masked = maskShape(shape, ['a'], 'omit');
    expect('shape' in masked && masked.shape).not.toBe(shape);
    expect(shape).toEqual({ a, b });
  });

  it('omits nothing and picks nothing for an empty mask', () => {
    expect(maskShape({ a, b }, [], 'omit')).toEqual({ shape: { a, b } });
    expect(maskShape({ a, b }, [], 'pick')).toEqual({ shape: {} });
  });

  it('masks an empty shape only with an empty mask', () => {
    expect(maskShape({}, [], 'pick')).toEqual({ shape: {} });
    expect(maskShape({}, ['a'], 'omit')).toEqual({ unknownKey: 'a' });
  });

  it('handles a key listed twice as once', () => {
    expect(maskShape({ a, b }, ['a', 'a'], 'omit')).toEqual({ shape: { b } });
    expect(maskShape({ a, b }, ['a', 'a'], 'pick')).toEqual({ shape: { a } });
  });

  it('treats inherited keys as undeclared', () => {
    expect(maskShape({ a }, ['constructor'], 'omit')).toEqual({ unknownKey: 'constructor' });
    expect(maskShape({ a }, ['__proto__'], 'pick')).toEqual({ unknownKey: '__proto__' });
    expect(maskShape({ a }, ['toString'], 'pick')).toEqual({ unknownKey: 'toString' });
  });

  it('masks declared __proto__, constructor and numeric-string keys as own keys', () => {
    const shape = { ['__proto__']: a, constructor: b, '0': c };
    const picked = maskShape(shape, ['__proto__', '0'], 'pick');
    const pickedShape = 'shape' in picked ? picked.shape : {};
    expect(Object.getPrototypeOf(pickedShape)).toBe(Object.prototype);
    expect(Object.keys(pickedShape)).toEqual(['0', '__proto__']);
    expect(Object.getOwnPropertyDescriptor(pickedShape, '__proto__')?.value).toBe(a);
    expect(maskShape(shape, ['__proto__', 'constructor'], 'omit')).toEqual({ shape: { '0': c } });
  });

  it('keeps a frozen field and reads a frozen shape', () => {
    const frozenField = Object.freeze(pvl.string());
    expect(maskShape(Object.freeze({ a: frozenField, b }), ['b'], 'omit')).toEqual({
      shape: { a: frozenField },
    });
  });

  it('matches an empty-string, a non-ASCII and a very long key exactly', () => {
    const long = 'k'.repeat(10_000);
    const shape = { '': a, 'jméno 🐴': b, [long]: c };
    expect(maskShape(shape, ['jméno 🐴', long], 'pick')).toEqual({
      shape: { 'jméno 🐴': b, [long]: c },
    });
    expect(maskShape(shape, ['Jméno 🐴'], 'pick')).toEqual({ unknownKey: 'Jméno 🐴' });
  });

  // N/A: wrong types, `undefined` and `null`, because the shape, keys and method name are typed.
  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it compares no number.
  // N/A: cyclic and class-instance objects, because a shape holds only Schemas, which are kept by reference.
});

describe('ShapeableInterpretedObjectSchema extend', () => {
  const base = new ShapeableInterpretedObjectSchema({ a, b });

  it('adds the new fields after the existing ones', () => {
    expect(base.extend({ c }).validate({ a: 'x', b: 1, c: true })).toEqual({
      value: { a: 'x', b: 1, c: true },
    });
    expect(base.extend({ c }).validate({ a: 'x', b: 1 })).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, ['c'], 'Expected boolean')],
    });
  });

  it('replaces a field the extension declares again', () => {
    expect(base.extend({ a: pvl.number() }).validate({ a: 1, b: 1 })).toEqual({
      value: { a: 1, b: 1 },
    });
  });

  it('returns a new shapeable schema and leaves the original alone', () => {
    const extended = base.extend({ c });
    expect(extended).toBeInstanceOf(ShapeableInterpretedObjectSchema);
    expect(extended).not.toBe(base);
    expect(base.validate({ a: 'x', b: 1, c: 'kept out' })).toEqual({ value: { a: 'x', b: 1 } });
  });

  it("keeps the factory's message", () => {
    const withMessage = new ShapeableInterpretedObjectSchema({ a }, { message: 'need an object' });
    expect(withMessage.extend({ b }).validate(null)).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, [], 'need an object')],
    });
  });

  it('builds from the shape alone, dropping the unknown-key mode', () => {
    const extended = new ShapeableInterpretedObjectSchema({ a }).extend({});
    expect(extended.validate({ a: 'x', b: 1 })).toEqual({ value: { a: 'x' } });
  });

  it('keeps the standalone fields of both shapes', () => {
    const email = pvl.string().standalone();
    const age = pvl.number().standalone();
    expect(new ShapeableInterpretedObjectSchema({ email }).extend({ age }).shape).toEqual({
      email,
      age,
    });
  });

  it('extends with an empty shape and an empty base', () => {
    expect(base.extend({}).validate({ a: 'x', b: 1 })).toEqual({ value: { a: 'x', b: 1 } });
    expect(new ShapeableInterpretedObjectSchema({}).extend({ a }).validate({ a: 'x' })).toEqual({
      value: { a: 'x' },
    });
  });

  it('adds __proto__, constructor and numeric-string fields as own keys', () => {
    const extended = new ShapeableInterpretedObjectSchema({}).extend({
      ['__proto__']: pvl.string(),
      constructor: pvl.string(),
      '0': pvl.number(),
    });
    const output = assertSuccess(
      extended.validate(JSON.parse('{"__proto__":"p","constructor":"c","0":1}')),
    ) as Record<string, unknown>;
    expect(Object.getPrototypeOf(output)).toBe(Object.prototype);
    expect(Object.keys(output)).toEqual(['0', '__proto__', 'constructor']);
  });

  it('adds a non-ASCII and a very long field name', () => {
    const long = 'k'.repeat(10_000);
    expect(
      base
        .extend({ 'jméno 🐴': c, [long]: c })
        .validate({ a: 'x', b: 1, 'jméno 🐴': true, [long]: false }),
    ).toEqual({
      value: { a: 'x', b: 1, 'jméno 🐴': true, [long]: false },
    });
  });

  // N/A: wrong types, `undefined` and `null`, because the extension is a typed shape of Schemas.
  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it compares no number.
  // N/A: cyclic, frozen and class-instance objects, because a shape holds only Schemas.
});

describe('ShapeableInterpretedObjectSchema omit', () => {
  const base = new ShapeableInterpretedObjectSchema({ a, b, c });

  it('leaves the masked fields out, keeping the factory message', () => {
    const omitted = new ShapeableInterpretedObjectSchema({ a, b }, { message: 'object!' }).omit({
      b: true,
    });
    expect(omitted.validate({ a: 'x', b: 'stripped' })).toEqual({ value: { a: 'x' } });
    expect(omitted.validate(1)).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, [], 'object!')],
    });
  });

  it('returns a new shapeable schema and leaves the original alone', () => {
    const omitted = base.omit({ a: true });
    expect(omitted).toBeInstanceOf(ShapeableInterpretedObjectSchema);
    expect(base.validate({ b: 1, c: true })).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, ['a'], 'Expected string')],
    });
  });

  it('omits nothing for an empty mask', () => {
    expect(base.omit({}).validate({ a: 'x', b: 1, c: true })).toEqual({
      value: { a: 'x', b: 1, c: true },
    });
  });

  it('throws a TypeError naming an undeclared key', () => {
    expect(() => base.omit({ x: true } as never)).toThrow(
      new TypeError('.omit() got the key "x", which the shape doesn\'t declare.'),
    );
  });

  it('throws for an inherited __proto__ or constructor key in the mask', () => {
    expect(() => base.omit(JSON.parse('{"__proto__":true}') as never)).toThrow(
      new TypeError('.omit() got the key "__proto__", which the shape doesn\'t declare.'),
    );
    expect(() => base.omit({ constructor: true } as never)).toThrow(
      new TypeError('.omit() got the key "constructor", which the shape doesn\'t declare.'),
    );
  });

  // N/A: wrong types, `undefined` and `null`, because the mask is typed against the shape.
  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it compares no number.
  // N/A: non-ASCII and very long keys, cyclic, frozen and class-instance masks, because only the mask's own keys are read; covered under maskShape.
});

describe('ShapeableInterpretedObjectSchema pick', () => {
  const base = new ShapeableInterpretedObjectSchema({ a, b, c });

  it('keeps only the masked fields, keeping the factory message', () => {
    const picked = new ShapeableInterpretedObjectSchema({ a, b }, { message: 'object!' }).pick({
      a: true,
    });
    expect(picked.validate({ a: 'x', b: 'stripped' })).toEqual({ value: { a: 'x' } });
    expect(picked.validate(1)).toEqual({
      issues: [new Issue(ISSUE_CODE.INVALID_TYPE, [], 'object!')],
    });
  });

  it('returns a new shapeable schema and leaves the original alone', () => {
    const picked = base.pick({ a: true });
    expect(picked).toBeInstanceOf(ShapeableInterpretedObjectSchema);
    expect(base.validate({ a: 'x' })).toEqual({
      issues: [
        new Issue(ISSUE_CODE.INVALID_TYPE, ['b'], 'Expected number'),
        new Issue(ISSUE_CODE.INVALID_TYPE, ['c'], 'Expected boolean'),
      ],
    });
  });

  it('keeps nothing for an empty mask', () => {
    expect(base.pick({}).validate({ a: 'x', b: 1 })).toEqual({ value: {} });
  });

  it('throws a TypeError naming an undeclared key', () => {
    expect(() => base.pick({ x: true } as never)).toThrow(
      new TypeError('.pick() got the key "x", which the shape doesn\'t declare.'),
    );
  });

  // N/A: wrong types, `undefined` and `null`, because the mask is typed against the shape.
  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it compares no number.
  // N/A: special, non-ASCII and very long keys, cyclic, frozen and class-instance masks, because only the mask's own keys are read; covered under maskShape and omit.
});

describe('ShapeableInterpretedObjectSchema _withMaskedShape', () => {
  const base = new ShapeableInterpretedObjectSchema({ a, b });

  it('builds a shapeable schema from the masked shape', () => {
    const omitted = base['_withMaskedShape']({ b: true }, 'omit');
    expect(omitted).toBeInstanceOf(ShapeableInterpretedObjectSchema);
    expect(omitted.validate({ a: 'x', b: 1 })).toEqual({ value: { a: 'x' } });
    expect(base['_withMaskedShape']({ b: true }, 'pick').validate({ a: 'x', b: 1 })).toEqual({
      value: { b: 1 },
    });
  });

  it('reads only the mask’s keys, whatever their values', () => {
    expect(base['_withMaskedShape']({ b: false }, 'omit').validate({ a: 'x', b: 1 })).toEqual({
      value: { a: 'x' },
    });
  });

  it('throws a TypeError naming the method and the first undeclared key', () => {
    expect(() => base['_withMaskedShape']({ x: true, y: true }, 'pick')).toThrow(
      new TypeError('.pick() got the key "x", which the shape doesn\'t declare.'),
    );
  });

  it('reads no keys from an empty mask, a class instance or an array’s indices', () => {
    class Mask {
      public a = true;
    }
    expect(base['_withMaskedShape']({}, 'omit').validate({ a: 'x', b: 1 })).toEqual({
      value: { a: 'x', b: 1 },
    });
    expect(base['_withMaskedShape'](new Mask(), 'pick').validate({ a: 'x', b: 1 })).toEqual({
      value: { a: 'x' },
    });
    expect(() => base['_withMaskedShape'](['a'], 'pick')).toThrow(
      new TypeError('.pick() got the key "0", which the shape doesn\'t declare.'),
    );
  });

  it('reads a cyclic and a frozen mask by their own keys', () => {
    const loop: Record<string, unknown> = { a: true };
    loop['b'] = loop;
    expect(base['_withMaskedShape'](loop, 'omit').validate({ a: 'x', b: 1 })).toEqual({
      value: {},
    });
    expect(
      base['_withMaskedShape'](Object.freeze({ a: true }), 'omit').validate({ a: 'x', b: 1 }),
    ).toEqual({ value: { b: 1 } });
  });

  it('names a non-ASCII and a very long undeclared key whole', () => {
    const long = 'k'.repeat(10_000);
    expect(() => base['_withMaskedShape']({ 'jméno 🐴': true }, 'omit')).toThrow(
      new TypeError('.omit() got the key "jméno 🐴", which the shape doesn\'t declare.'),
    );
    expect(() => base['_withMaskedShape']({ [long]: true }, 'omit')).toThrow(
      new TypeError(`.omit() got the key "${long}", which the shape doesn't declare.`),
    );
  });

  // N/A: wrong types, `undefined` and `null`, because the mask is typed as an object.
  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it compares no number.
});

describe('ShapeableInterpretedObjectSchema _clone', () => {
  it('returns a plain object schema without the Shape Methods, validating the same', () => {
    const base = new ShapeableInterpretedObjectSchema({ a });
    const clone = base['_clone']();
    expect(clone).toBeInstanceOf(ObjectInterpretedSchema);
    expect(clone).not.toBeInstanceOf(ShapeableInterpretedObjectSchema);
    expect(clone).not.toBe(base);
    expect(clone.validate({ a: 'x', b: 1 })).toEqual({ value: { a: 'x' } });
  });

  it('is what a chained modifier returns', () => {
    const strict = new ShapeableInterpretedObjectSchema({ a }).strict();
    expect(strict).not.toBeInstanceOf(ShapeableInterpretedObjectSchema);
    expect('extend' in strict).toBe(false);
  });

  // N/A: every wrong-values item, because it takes no argument.
});
