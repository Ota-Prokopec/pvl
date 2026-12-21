import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { Point } from '../testing/point.js';
import { isMap } from './isMap.js';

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
