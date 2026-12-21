import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { samplesExcept } from '../testing/samples.js';
import { isRegexp } from './isRegexp.js';

// A real RegExp from another realm, built from source text, as no regex
// literal may be written here (no-regex).
const foreign = (): unknown => vm.runInNewContext('/a/g');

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
