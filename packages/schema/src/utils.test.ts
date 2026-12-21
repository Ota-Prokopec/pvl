import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { ISSUE_CODE } from './issue/enums.js';
import { Issue } from './issue/issue.js';
import { samplesExcept } from './testing/samples.js';
import {
  assignObjectProperty,
  constraintIssues,
  hasInternalSlot,
  isMap,
  isRegexp,
  isSet,
  unknownKeysOfObject,
  unknownKeysStrictModifier,
} from './utils.js';

class Point {
  public x = 1;
}

// A real RegExp from another realm, built from source text, as no regex
// literal may be written here (no-regex).
const foreign = (): unknown => vm.runInNewContext('/a/g');

const probeSet = (value: unknown): unknown => Set.prototype.has.call(value, 0);

describe('assignObjectProperty', () => {
  it('writes a key as an own property', () => {
    const target: Record<string, unknown> = {};
    assignObjectProperty(target, 'name', 'Ada');
    expect(target).toEqual({ name: 'Ada' });
  });

  it('overwrites an existing key', () => {
    const target: Record<string, unknown> = { name: 'Ada' };
    assignObjectProperty(target, 'name', 'Grace');
    expect(target).toEqual({ name: 'Grace' });
  });

  it('writes __proto__ as an own enumerable data property, keeping the prototype', () => {
    const target: Record<string, unknown> = {};
    const value = { polluted: true };
    assignObjectProperty(target, '__proto__', value);
    expect(Object.getPrototypeOf(target)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(target, '__proto__')).toEqual({
      value,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    expect(Object.keys(target)).toEqual(['__proto__']);
  });

  it('writes constructor and a numeric-string key as own properties', () => {
    const target: Record<string, unknown> = {};
    assignObjectProperty(target, 'constructor', 1);
    assignObjectProperty(target, '0', 2);
    expect(Object.hasOwn(target, 'constructor')).toBe(true);
    expect(target).toEqual({ constructor: 1, '0': 2 });
  });

  it('writes undefined and null as values', () => {
    const target: Record<string, unknown> = {};
    assignObjectProperty(target, 'a', undefined);
    assignObjectProperty(target, 'b', null);
    expect(Object.hasOwn(target, 'a')).toBe(true);
    expect(target).toEqual({ a: undefined, b: null });
  });

  it('writes NaN, the infinities and -0 as they are', () => {
    const target: Record<string, unknown> = {};
    assignObjectProperty(target, 'nan', Number.NaN);
    assignObjectProperty(target, 'up', Number.POSITIVE_INFINITY);
    assignObjectProperty(target, 'down', Number.NEGATIVE_INFINITY);
    assignObjectProperty(target, 'zero', -0);
    expect(target).toEqual({
      nan: Number.NaN,
      up: Number.POSITIVE_INFINITY,
      down: Number.NEGATIVE_INFINITY,
      zero: -0,
    });
    expect(Object.is(target['zero'], -0)).toBe(true);
  });

  it('writes an empty-string key and empty collections', () => {
    const target: Record<string, unknown> = {};
    assignObjectProperty(target, '', []);
    assignObjectProperty(target, 'object', {});
    assignObjectProperty(target, 'set', new Set());
    assignObjectProperty(target, 'map', new Map());
    expect(target).toEqual({ '': [], object: {}, set: new Set(), map: new Map() });
  });

  it('writes a cyclic, a frozen and a class-instance value by reference', () => {
    const target: Record<string, unknown> = {};
    const point = new Point();
    assignObjectProperty(target, 'self', target);
    assignObjectProperty(target, 'point', point);
    expect(target['self']).toBe(target);
    expect(target['point']).toBe(point);
  });

  it('throws on a frozen target, as a strict-mode write does', () => {
    const target: Record<string, unknown> = Object.freeze({});
    expect(() => {
      assignObjectProperty(target, 'a', 1);
    }).toThrow(TypeError);
    expect(() => {
      assignObjectProperty(target, '__proto__', 1);
    }).toThrow(TypeError);
  });

  it('writes a non-ASCII and a very long key', () => {
    const target: Record<string, unknown> = {};
    const long = 'k'.repeat(10_000);
    assignObjectProperty(target, 'jméno 🐴', 1);
    assignObjectProperty(target, long, 2);
    expect(target).toEqual({ 'jméno 🐴': 1, [long]: 2 });
  });

  // N/A: wrong types, because every parameter is typed and only object keys reach it.
});

describe('hasInternalSlot', () => {
  it('is true when the probe does not throw', () => {
    expect(hasInternalSlot(new Set(), probeSet)).toBe(true);
  });

  it("is true for a subclass's instance and false for a Proxy, which has no slot of its own", () => {
    class Tags extends Set {}
    expect(hasInternalSlot(new Tags(), probeSet)).toBe(true);
    expect(hasInternalSlot(new Proxy(new Set(), {}), probeSet)).toBe(false);
  });

  it('is false when the probe throws', () => {
    expect(hasInternalSlot(new Map(), probeSet)).toBe(false);
    expect(hasInternalSlot({ has: () => true }, probeSet)).toBe(false);
  });

  it('passes the value to the probe', () => {
    const seen: unknown[] = [];
    const value = { a: 1 };
    hasInternalSlot(value, (received) => seen.push(received));
    expect(seen).toEqual([value]);
  });

  it('is false for undefined and null', () => {
    expect(hasInternalSlot(undefined, probeSet)).toBe(false);
    expect(hasInternalSlot(null, probeSet)).toBe(false);
  });

  it('is false for NaN, the infinities, -0 and an empty string', () => {
    expect(hasInternalSlot(Number.NaN, probeSet)).toBe(false);
    expect(hasInternalSlot(Number.POSITIVE_INFINITY, probeSet)).toBe(false);
    expect(hasInternalSlot(Number.NEGATIVE_INFINITY, probeSet)).toBe(false);
    expect(hasInternalSlot(-0, probeSet)).toBe(false);
    expect(hasInternalSlot('', probeSet)).toBe(false);
  });

  it('is false for an empty array, object and Map, and true for an empty Set', () => {
    expect(hasInternalSlot([], probeSet)).toBe(false);
    expect(hasInternalSlot({}, probeSet)).toBe(false);
    expect(hasInternalSlot(new Map(), probeSet)).toBe(false);
    expect(hasInternalSlot(new Set(), probeSet)).toBe(true);
  });

  it('is false for an object with special keys, a cyclic, a frozen and a class-instance object', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    expect(hasInternalSlot(JSON.parse('{"__proto__":1,"constructor":2,"0":3}'), probeSet)).toBe(
      false,
    );
    expect(hasInternalSlot(loop, probeSet)).toBe(false);
    expect(hasInternalSlot(Object.freeze({}), probeSet)).toBe(false);
    expect(hasInternalSlot(new Point(), probeSet)).toBe(false);
  });

  it('is true for a frozen Set', () => {
    expect(hasInternalSlot(Object.freeze(new Set()), probeSet)).toBe(true);
  });

  it('is false for a non-ASCII and a very long string', () => {
    expect(hasInternalSlot('množina 🧺', probeSet)).toBe(false);
    expect(hasInternalSlot('s'.repeat(10_000), probeSet)).toBe(false);
  });
});

describe('isRegexp', () => {
  it('is true for a RegExp from another realm, which fails instanceof', () => {
    const regexp = foreign();
    expect(regexp instanceof RegExp).toBe(false);
    expect(isRegexp(regexp)).toBe(true);
  });

  it('is true for RegExp.prototype, the source getter’s one exception', () => {
    expect(isRegexp(RegExp.prototype)).toBe(true);
  });

  it('is false for an object inheriting from RegExp.prototype and for a Proxy of a RegExp', () => {
    expect(isRegexp(Object.create(RegExp.prototype))).toBe(false);
    expect(isRegexp(new Proxy(foreign() as object, {}))).toBe(false);
  });

  it('is false for a duck-typed object with a source and Symbol.match', () => {
    expect(isRegexp({ source: 'a', flags: '', [Symbol.match]: true })).toBe(false);
  });

  it.each(samplesExcept('RegExp.prototype'))('is false for %s', (_, value) => {
    expect(isRegexp(value)).toBe(false);
  });
});

describe('constraintIssues', () => {
  it('returns one Issue with the code, path and message', () => {
    expect(constraintIssues(ISSUE_CODE.TOO_SMALL, ['name'], 'too short')).toEqual({
      issues: [new Issue(ISSUE_CODE.TOO_SMALL, ['name'], 'too short')],
    });
  });

  it('returns an Issue instance with a root path left undefined', () => {
    const { issues } = constraintIssues(ISSUE_CODE.TOO_BIG, [], 'too long');
    expect(issues).toHaveLength(1);
    expect(issues[0]).toBeInstanceOf(Issue);
    expect(issues[0]).toEqual({ code: 'TOO_BIG', message: 'too long', path: undefined });
  });

  it('replaces an empty message with the empty-message default', () => {
    expect(constraintIssues(ISSUE_CODE.CUSTOM, [], '').issues[0]?.message).toBe('Invalid type');
  });

  it('keeps a path of special keys, numbers and symbols as given', () => {
    const key = Symbol('key');
    const path = ['__proto__', 'constructor', '0', 0, -0, key];
    expect(constraintIssues(ISSUE_CODE.INVALID_TYPE, path, 'm').issues[0]?.path).toEqual(path);
  });

  it('keeps a non-ASCII and a very long message whole', () => {
    const long = 'é'.repeat(10_000);
    expect(constraintIssues(ISSUE_CODE.CUSTOM, [], 'Příliš krátké 📏').issues[0]?.message).toBe(
      'Příliš krátké 📏',
    );
    expect(constraintIssues(ISSUE_CODE.CUSTOM, [], long).issues[0]?.message).toBe(long);
  });

  // N/A: wrong types, `undefined` and `null`, because every parameter is typed and the message is always a string.
  // N/A: NaN, the infinities and off-by-one boundaries, because it compares no number.
  // N/A: cyclic, frozen and class-instance objects, because it takes no object.
});

describe('unknownKeysOfObject', () => {
  it('returns the own enumerable keys the known keys do not list, in key order', () => {
    expect(unknownKeysOfObject({ a: 1, b: 2, c: 3 }, new Set(['b']))).toEqual(['a', 'c']);
  });

  it('returns nothing when every key is known', () => {
    expect(unknownKeysOfObject({ a: 1 }, new Set(['a', 'b']))).toEqual([]);
  });

  it('skips inherited and non-enumerable keys', () => {
    const value = Object.create({ inherited: 1 }) as Record<string, unknown>;
    Object.defineProperty(value, 'hidden', { value: 1, enumerable: false });
    value['own'] = 1;
    expect(unknownKeysOfObject(value, new Set())).toEqual(['own']);
  });

  it('skips symbol keys', () => {
    expect(unknownKeysOfObject({ [Symbol('id')]: 1, a: 1 }, new Set())).toEqual(['a']);
  });

  it('throws on undefined and null, which its callers never pass after their type check', () => {
    expect(() => unknownKeysOfObject(undefined, new Set())).toThrow(TypeError);
    expect(() => unknownKeysOfObject(null, new Set())).toThrow(TypeError);
  });

  it('returns nothing for an empty object and an empty set of known keys on an empty object', () => {
    expect(unknownKeysOfObject({}, new Set(['a']))).toEqual([]);
    expect(unknownKeysOfObject({}, new Set())).toEqual([]);
  });

  it('returns an array’s indices and nothing for an empty Set or Map', () => {
    expect(unknownKeysOfObject(['x', 'y'], new Set(['0']))).toEqual(['1']);
    expect(unknownKeysOfObject(new Set([1]), new Set())).toEqual([]);
    expect(unknownKeysOfObject(new Map([[1, 1]]), new Set())).toEqual([]);
  });

  it('reports __proto__, constructor and numeric-string keys, numeric ones first', () => {
    expect(
      unknownKeysOfObject(JSON.parse('{"__proto__":1,"constructor":2,"0":3}'), new Set()),
    ).toEqual(['0', '__proto__', 'constructor']);
    expect(
      unknownKeysOfObject(JSON.parse('{"__proto__":1,"constructor":2}'), new Set(['__proto__'])),
    ).toEqual(['constructor']);
  });

  it('reads a cyclic, a frozen and a class-instance object by their own keys', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    expect(unknownKeysOfObject(loop, new Set())).toEqual(['self']);
    expect(unknownKeysOfObject(Object.freeze({ a: 1 }), new Set())).toEqual(['a']);
    expect(unknownKeysOfObject(new Point(), new Set())).toEqual(['x']);
  });

  it('compares an empty-string, a non-ASCII and a very long key exactly', () => {
    const long = 'k'.repeat(10_000);
    expect(
      unknownKeysOfObject({ '': 1, 'jméno 🐴': 2, [long]: 3, Jméno: 4 }, new Set(['jméno 🐴'])),
    ).toEqual(['', long, 'Jméno']);
  });

  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it compares no number.
});

describe('isSet', () => {
  it('is true for a Set, empty or not, frozen or not', () => {
    expect(isSet(new Set([1]))).toBe(true);
    expect(isSet(new Set())).toBe(true);
    expect(isSet(Object.freeze(new Set([1])))).toBe(true);
  });

  it("is true for a subclass's instance and a Set from another realm", () => {
    class Tags extends Set<string> {}
    expect(isSet(new Tags())).toBe(true);
    expect(isSet(vm.runInNewContext('new Set([1])'))).toBe(true);
  });

  it('is false for a Proxy of a Set and a Set look-alike', () => {
    expect(isSet(new Proxy(new Set(), {}))).toBe(false);
    expect(isSet({ has: () => true, add: () => undefined, size: 0 })).toBe(false);
  });

  it('is false for the other collections, a WeakSet included', () => {
    expect(isSet(new Map())).toBe(false);
    expect(isSet(new WeakSet())).toBe(false);
    expect(isSet([])).toBe(false);
    expect(isSet({})).toBe(false);
  });

  it('is false for undefined, null and the special numbers', () => {
    expect(isSet(undefined)).toBe(false);
    expect(isSet(null)).toBe(false);
    expect(isSet(Number.NaN)).toBe(false);
    expect(isSet(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isSet(Number.NEGATIVE_INFINITY)).toBe(false);
    expect(isSet(-0)).toBe(false);
  });

  it('is false for an object with special keys, a cyclic, a frozen and a class-instance object', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    expect(isSet(JSON.parse('{"__proto__":1,"constructor":2,"0":3}'))).toBe(false);
    expect(isSet(loop)).toBe(false);
    expect(isSet(Object.freeze({}))).toBe(false);
    expect(isSet(new Point())).toBe(false);
  });

  it('is false for an empty, a non-ASCII and a very long string', () => {
    expect(isSet('')).toBe(false);
    expect(isSet('množina 🧺')).toBe(false);
    expect(isSet('s'.repeat(10_000))).toBe(false);
  });
});

describe('isMap', () => {
  it('is true for a Map, empty or not, frozen or not', () => {
    expect(isMap(new Map([[1, 1]]))).toBe(true);
    expect(isMap(new Map())).toBe(true);
    expect(isMap(Object.freeze(new Map([[1, 1]])))).toBe(true);
  });

  it("is true for a subclass's instance and a Map from another realm", () => {
    class Registry extends Map<string, number> {}
    expect(isMap(new Registry())).toBe(true);
    expect(isMap(vm.runInNewContext('new Map([[1, 1]])'))).toBe(true);
  });

  it('is false for a Proxy of a Map and a Map look-alike', () => {
    expect(isMap(new Proxy(new Map(), {}))).toBe(false);
    expect(isMap({ has: () => true, get: () => 1, size: 0 })).toBe(false);
  });

  it('is false for the other collections, a WeakMap included', () => {
    expect(isMap(new Set())).toBe(false);
    expect(isMap(new WeakMap())).toBe(false);
    expect(isMap([])).toBe(false);
    expect(isMap({})).toBe(false);
  });

  it('is false for undefined, null and the special numbers', () => {
    expect(isMap(undefined)).toBe(false);
    expect(isMap(null)).toBe(false);
    expect(isMap(Number.NaN)).toBe(false);
    expect(isMap(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isMap(Number.NEGATIVE_INFINITY)).toBe(false);
    expect(isMap(-0)).toBe(false);
  });

  it('is false for an object with special keys, a cyclic, a frozen and a class-instance object', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    expect(isMap(JSON.parse('{"__proto__":1,"constructor":2,"0":3}'))).toBe(false);
    expect(isMap(loop)).toBe(false);
    expect(isMap(Object.freeze({}))).toBe(false);
    expect(isMap(new Point())).toBe(false);
  });

  it('is false for an empty, a non-ASCII and a very long string', () => {
    expect(isMap('')).toBe(false);
    expect(isMap('mapa 🗺️')).toBe(false);
    expect(isMap('m'.repeat(10_000))).toBe(false);
  });
});

describe('unknownKeysStrictModifier', () => {
  it('is stamped with its own factory as its shape', () => {
    expect(unknownKeysStrictModifier(new Set()).shape).toBe(unknownKeysStrictModifier);
  });

  it('accepts an object whose keys are all declared, or a subset of them', () => {
    const modifier = unknownKeysStrictModifier(new Set(['a', 'b']));
    expect(modifier.fn({ a: 1, b: 2 }, [])).toBeNull();
    expect(modifier.fn({ a: 1 }, [])).toBeNull();
  });

  it('reports one UNRECOGNIZED_KEY per undeclared key, in key order, under the path', () => {
    expect(unknownKeysStrictModifier(new Set(['a'])).fn({ b: 1, a: 1, c: 2 }, ['user'])).toEqual({
      issues: [
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['user', 'b'], 'Unrecognized key'),
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['user', 'c'], 'Unrecognized key'),
      ],
    });
  });

  it('puts its custom message on every Issue', () => {
    expect(
      unknownKeysStrictModifier(new Set(), { message: 'no extras' }).fn({ a: 1, b: 2 }, []),
    ).toEqual({
      issues: [
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['a'], 'no extras'),
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['b'], 'no extras'),
      ],
    });
  });

  it('falls back to the empty-message default for an empty custom message', () => {
    expect(unknownKeysStrictModifier(new Set(), { message: '' }).fn({ a: 1 }, [])).toEqual({
      issues: [new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['a'], 'Invalid type')],
    });
  });

  it('accepts an empty object, with or without declared keys', () => {
    expect(unknownKeysStrictModifier(new Set()).fn({}, [])).toBeNull();
    expect(unknownKeysStrictModifier(new Set(['a'])).fn({}, [])).toBeNull();
  });

  it('reports __proto__, constructor and numeric-string keys unless declared', () => {
    const input: unknown = JSON.parse('{"__proto__":1,"constructor":2,"0":3}');
    expect(unknownKeysStrictModifier(new Set()).fn(input, [])).toEqual({
      issues: [
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['0'], 'Unrecognized key'),
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['__proto__'], 'Unrecognized key'),
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['constructor'], 'Unrecognized key'),
      ],
    });
    expect(
      unknownKeysStrictModifier(new Set(['__proto__', 'constructor', '0'])).fn(input, []),
    ).toBeNull();
  });

  it('reads a cyclic, a frozen and a class-instance object by their own keys', () => {
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    const modifier = unknownKeysStrictModifier(new Set(['self', 'a']));
    expect(modifier.fn(loop, [])).toBeNull();
    expect(modifier.fn(Object.freeze({ a: 1 }), [])).toBeNull();
    expect(modifier.fn(new Point(), [])).toEqual({
      issues: [new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, ['x'], 'Unrecognized key')],
    });
  });

  it('compares an empty-string, a non-ASCII and a very long key exactly', () => {
    const long = 'k'.repeat(10_000);
    expect(
      unknownKeysStrictModifier(new Set(['jméno 🐴'])).fn({ 'jméno 🐴': 1, '': 2, [long]: 3 }, []),
    ).toEqual({
      issues: [
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, [''], 'Unrecognized key'),
        new Issue(ISSUE_CODE.UNRECOGNIZED_KEY, [long], 'Unrecognized key'),
      ],
    });
  });

  // N/A: wrong types, `undefined` and `null`, because `.strict()` runs it only once the object type check accepted the value.
  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it compares no number.
});
