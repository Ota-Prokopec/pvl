import { describe, expect, it } from 'vitest';
import {
  coerceToBigint,
  coerceToBoolean,
  coerceToDate,
  coerceToNumber,
  coerceToString,
} from './coercions.js';
import { Point } from './testing/point.js';

const cyclic = (): Record<string, unknown> => {
  const value: Record<string, unknown> = {};
  value['self'] = value;
  return value;
};

describe('coerceToString', () => {
  it('turns every primitive into its String() form', () => {
    expect(coerceToString(42)).toBe('42');
    expect(coerceToString(true)).toBe('true');
    expect(coerceToString(10n)).toBe('10');
    expect(coerceToString(Symbol('id'))).toBe('Symbol(id)');
  });

  it('keeps a string as it is', () => {
    expect(coerceToString('hello')).toBe('hello');
  });

  it('turns undefined and null into their names', () => {
    expect(coerceToString(undefined)).toBe('undefined');
    expect(coerceToString(null)).toBe('null');
  });

  it('prints NaN, the infinities and -0 as String does', () => {
    expect(coerceToString(Number.NaN)).toBe('NaN');
    expect(coerceToString(Number.POSITIVE_INFINITY)).toBe('Infinity');
    expect(coerceToString(Number.NEGATIVE_INFINITY)).toBe('-Infinity');
    expect(coerceToString(-0)).toBe('0');
  });

  it('prints an empty string and empty collections as String does', () => {
    expect(coerceToString('')).toBe('');
    expect(coerceToString([])).toBe('');
    expect(coerceToString({})).toBe('[object Object]');
    expect(coerceToString(new Set())).toBe('[object Set]');
    expect(coerceToString(new Map())).toBe('[object Map]');
  });

  it('reads no key but the conversion methods of an object', () => {
    expect(coerceToString(JSON.parse('{"__proto__":1,"constructor":2,"0":3}'))).toBe(
      '[object Object]',
    );
  });

  it('prints a cyclic, a frozen and a class-instance object as String does', () => {
    expect(coerceToString(cyclic())).toBe('[object Object]');
    expect(coerceToString(Object.freeze({ a: 1 }))).toBe('[object Object]');
    expect(coerceToString(new Point())).toBe('[object Object]');
  });

  it('throws on a null-prototype object, which has no conversion method', () => {
    expect(() => coerceToString(Object.create(null))).toThrow(TypeError);
  });

  it('keeps a non-ASCII and a very long string whole', () => {
    const long = 'é'.repeat(10_000);
    expect(coerceToString('Žluťoučký 🐴 – שלום')).toBe('Žluťoučký 🐴 – שלום');
    expect(coerceToString(long)).toBe(long);
  });
});

describe('coerceToNumber', () => {
  it('turns a numeric string into its number', () => {
    expect(coerceToNumber('42')).toBe(42);
    expect(coerceToNumber('-1.5')).toBe(-1.5);
    expect(coerceToNumber(' 7 ')).toBe(7);
  });

  it('turns a boolean into 1 or 0', () => {
    expect(coerceToNumber(true)).toBe(1);
    expect(coerceToNumber(false)).toBe(0);
  });

  it('turns an unparseable string into NaN', () => {
    expect(coerceToNumber('abc')).toBeNaN();
  });

  it('hands a number through untouched', () => {
    expect(coerceToNumber(3)).toBe(3);
  });

  it('hands every other type through untouched', () => {
    const symbol = Symbol('id');
    expect(coerceToNumber(10n)).toBe(10n);
    expect(coerceToNumber(symbol)).toBe(symbol);
  });

  it('hands undefined and null through untouched', () => {
    expect(coerceToNumber(undefined)).toBeUndefined();
    expect(coerceToNumber(null)).toBeNull();
  });

  it('hands NaN, the infinities and -0 through untouched', () => {
    expect(coerceToNumber(Number.NaN)).toBeNaN();
    expect(coerceToNumber(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
    expect(coerceToNumber(Number.NEGATIVE_INFINITY)).toBe(Number.NEGATIVE_INFINITY);
    expect(coerceToNumber(-0)).toBe(-0);
  });

  it('parses the spelled-out infinities and -0', () => {
    expect(coerceToNumber('Infinity')).toBe(Number.POSITIVE_INFINITY);
    expect(coerceToNumber('-Infinity')).toBe(Number.NEGATIVE_INFINITY);
    expect(coerceToNumber('-0')).toBe(-0);
  });

  it('turns an empty and a blank string into 0', () => {
    expect(coerceToNumber('')).toBe(0);
    expect(coerceToNumber('   ')).toBe(0);
  });

  it('hands an empty collection through as the same value', () => {
    const array: unknown[] = [];
    const object = {};
    const set = new Set();
    const map = new Map();
    expect(coerceToNumber(array)).toBe(array);
    expect(coerceToNumber(object)).toBe(object);
    expect(coerceToNumber(set)).toBe(set);
    expect(coerceToNumber(map)).toBe(map);
  });

  it('hands an object with special keys, a cyclic, a frozen and a class-instance object through', () => {
    const special: unknown = JSON.parse('{"__proto__":1,"constructor":2,"0":3}');
    const loop = cyclic();
    const frozen = Object.freeze({ a: 1 });
    const point = new Point();
    expect(coerceToNumber(special)).toBe(special);
    expect(coerceToNumber(loop)).toBe(loop);
    expect(coerceToNumber(frozen)).toBe(frozen);
    expect(coerceToNumber(point)).toBe(point);
  });

  it('turns a non-ASCII and a very long digit string into NaN or its number', () => {
    expect(coerceToNumber('４２')).toBeNaN();
    expect(coerceToNumber('١٢')).toBeNaN();
    expect(coerceToNumber('9'.repeat(400))).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('coerceToBoolean', () => {
  it('turns a string, a number and a bigint into their truthiness', () => {
    expect(coerceToBoolean('yes')).toBe(true);
    expect(coerceToBoolean(1)).toBe(true);
    expect(coerceToBoolean(0)).toBe(false);
    expect(coerceToBoolean(1n)).toBe(true);
    expect(coerceToBoolean(0n)).toBe(false);
  });

  it("turns 'false' into true, as a non-empty string is truthy", () => {
    expect(coerceToBoolean('false')).toBe(true);
  });

  it('hands a boolean through untouched', () => {
    expect(coerceToBoolean(false)).toBe(false);
  });

  it('hands every other type through untouched', () => {
    const symbol = Symbol('id');
    expect(coerceToBoolean(symbol)).toBe(symbol);
  });

  it('hands undefined and null through untouched', () => {
    expect(coerceToBoolean(undefined)).toBeUndefined();
    expect(coerceToBoolean(null)).toBeNull();
  });

  it('turns NaN and -0 into false and the infinities into true', () => {
    expect(coerceToBoolean(Number.NaN)).toBe(false);
    expect(coerceToBoolean(-0)).toBe(false);
    expect(coerceToBoolean(Number.POSITIVE_INFINITY)).toBe(true);
    expect(coerceToBoolean(Number.NEGATIVE_INFINITY)).toBe(true);
  });

  it('turns an empty string into false', () => {
    expect(coerceToBoolean('')).toBe(false);
  });

  it('hands an empty collection through as the same value', () => {
    const array: unknown[] = [];
    const object = {};
    const set = new Set();
    const map = new Map();
    expect(coerceToBoolean(array)).toBe(array);
    expect(coerceToBoolean(object)).toBe(object);
    expect(coerceToBoolean(set)).toBe(set);
    expect(coerceToBoolean(map)).toBe(map);
  });

  it('hands an object with special keys, a cyclic, a frozen and a class-instance object through', () => {
    const special: unknown = JSON.parse('{"__proto__":1,"constructor":2,"0":3}');
    const loop = cyclic();
    const frozen = Object.freeze({ a: 1 });
    const point = new Point();
    expect(coerceToBoolean(special)).toBe(special);
    expect(coerceToBoolean(loop)).toBe(loop);
    expect(coerceToBoolean(frozen)).toBe(frozen);
    expect(coerceToBoolean(point)).toBe(point);
  });

  it('turns a non-ASCII and a very long string into true', () => {
    expect(coerceToBoolean('ne 🙅')).toBe(true);
    expect(coerceToBoolean('a'.repeat(10_000))).toBe(true);
  });
});

describe('coerceToBigint', () => {
  it('turns an integer string and an integer number into their bigint', () => {
    expect(coerceToBigint('42')).toBe(42n);
    expect(coerceToBigint('-7')).toBe(-7n);
    expect(coerceToBigint(7)).toBe(7n);
  });

  it('reads a hex string and trims blanks, as BigInt does', () => {
    expect(coerceToBigint('0x10')).toBe(16n);
    expect(coerceToBigint(' 5 ')).toBe(5n);
  });

  it('hands a string BigInt refuses through untouched', () => {
    expect(coerceToBigint('12.5')).toBe('12.5');
    expect(coerceToBigint('1e3')).toBe('1e3');
    expect(coerceToBigint('abc')).toBe('abc');
  });

  it('hands a number with a fractional part through untouched', () => {
    expect(coerceToBigint(1.5)).toBe(1.5);
  });

  it('hands a bigint and every other type through untouched', () => {
    const symbol = Symbol('id');
    expect(coerceToBigint(3n)).toBe(3n);
    expect(coerceToBigint(true)).toBe(true);
    expect(coerceToBigint(symbol)).toBe(symbol);
  });

  it('hands undefined and null through untouched', () => {
    expect(coerceToBigint(undefined)).toBeUndefined();
    expect(coerceToBigint(null)).toBeNull();
  });

  it('hands NaN and the infinities through untouched, and turns -0 into 0n', () => {
    expect(coerceToBigint(Number.NaN)).toBeNaN();
    expect(coerceToBigint(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
    expect(coerceToBigint(Number.NEGATIVE_INFINITY)).toBe(Number.NEGATIVE_INFINITY);
    expect(coerceToBigint(-0)).toBe(0n);
  });

  it('turns the largest safe integer and one past it into exact bigints', () => {
    expect(coerceToBigint(Number.MAX_SAFE_INTEGER)).toBe(9_007_199_254_740_991n);
    expect(coerceToBigint('9007199254740993')).toBe(9_007_199_254_740_993n);
  });

  it('turns an empty string into 0n, as BigInt does', () => {
    expect(coerceToBigint('')).toBe(0n);
  });

  it('hands an empty collection through as the same value', () => {
    const array: unknown[] = [];
    const object = {};
    const set = new Set();
    const map = new Map();
    expect(coerceToBigint(array)).toBe(array);
    expect(coerceToBigint(object)).toBe(object);
    expect(coerceToBigint(set)).toBe(set);
    expect(coerceToBigint(map)).toBe(map);
  });

  it('hands an object with special keys, a cyclic, a frozen and a class-instance object through', () => {
    const special: unknown = JSON.parse('{"__proto__":1,"constructor":2,"0":3}');
    const loop = cyclic();
    const frozen = Object.freeze({ a: 1 });
    const point = new Point();
    expect(coerceToBigint(special)).toBe(special);
    expect(coerceToBigint(loop)).toBe(loop);
    expect(coerceToBigint(frozen)).toBe(frozen);
    expect(coerceToBigint(point)).toBe(point);
  });

  it('hands a non-ASCII digit string through and turns a very long digit string into its bigint', () => {
    expect(coerceToBigint('４２')).toBe('４２');
    expect(coerceToBigint('9'.repeat(400))).toBe(10n ** 400n - 1n);
  });
});

describe('coerceToDate', () => {
  it('turns an ISO string and a number into their Date', () => {
    expect(coerceToDate('1970-01-01T00:00:00.000Z')).toEqual(new Date(0));
    expect(coerceToDate(86_400_000)).toEqual(new Date('1970-01-02T00:00:00.000Z'));
  });

  it('turns an unparseable string into an invalid Date', () => {
    const date = coerceToDate('abc');
    expect(date).toBeInstanceOf(Date);
    expect((date as Date).getTime()).toBeNaN();
  });

  it('hands a Date through as the same value', () => {
    const date = new Date(0);
    expect(coerceToDate(date)).toBe(date);
  });

  it('hands every other type through untouched', () => {
    const symbol = Symbol('id');
    expect(coerceToDate(true)).toBe(true);
    expect(coerceToDate(10n)).toBe(10n);
    expect(coerceToDate(symbol)).toBe(symbol);
  });

  it('hands undefined and null through untouched', () => {
    expect(coerceToDate(undefined)).toBeUndefined();
    expect(coerceToDate(null)).toBeNull();
  });

  it('turns NaN and the infinities into an invalid Date, and -0 into the epoch', () => {
    expect((coerceToDate(Number.NaN) as Date).getTime()).toBeNaN();
    expect((coerceToDate(Number.POSITIVE_INFINITY) as Date).getTime()).toBeNaN();
    expect((coerceToDate(Number.NEGATIVE_INFINITY) as Date).getTime()).toBeNaN();
    expect((coerceToDate(-0) as Date).getTime()).toBe(0);
  });

  it('turns the largest and smallest time values into a valid Date, and one past them into an invalid one', () => {
    expect((coerceToDate(8.64e15) as Date).getTime()).toBe(8.64e15);
    expect((coerceToDate(-8.64e15) as Date).getTime()).toBe(-8.64e15);
    expect((coerceToDate(8.64e15 + 1) as Date).getTime()).toBeNaN();
    expect((coerceToDate(-8.64e15 - 1) as Date).getTime()).toBeNaN();
  });

  it('turns an empty string into an invalid Date', () => {
    expect((coerceToDate('') as Date).getTime()).toBeNaN();
  });

  it('hands an empty collection through as the same value', () => {
    const array: unknown[] = [];
    const object = {};
    const set = new Set();
    const map = new Map();
    expect(coerceToDate(array)).toBe(array);
    expect(coerceToDate(object)).toBe(object);
    expect(coerceToDate(set)).toBe(set);
    expect(coerceToDate(map)).toBe(map);
  });

  it('hands an object with special keys, a cyclic, a frozen and a class-instance object through', () => {
    const special: unknown = JSON.parse('{"__proto__":1,"constructor":2,"0":3}');
    const loop = cyclic();
    const frozen = Object.freeze({ a: 1 });
    const point = new Point();
    expect(coerceToDate(special)).toBe(special);
    expect(coerceToDate(loop)).toBe(loop);
    expect(coerceToDate(frozen)).toBe(frozen);
    expect(coerceToDate(point)).toBe(point);
  });

  it('turns a non-ASCII and a very long string into an invalid Date', () => {
    expect((coerceToDate('１９７０年') as Date).getTime()).toBeNaN();
    expect((coerceToDate('1'.repeat(10_000)) as Date).getTime()).toBeNaN();
  });
});
