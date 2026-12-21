import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { Point } from '../testing/point.js';
import { isSet } from './isSet.js';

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
