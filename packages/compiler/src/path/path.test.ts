import { describe, expect, it } from 'vitest';
import { createAbsolutePathWithRelative, isOutsideBase } from './path.js';
import type { AbsolutePathWithRelative } from './types.js';

/** A path whose `pathFromBase` is `pathFromBase`, against `/repo/src`. */
const relativeTo = (pathFromBase: string): AbsolutePathWithRelative => ({
  absolutePath: '/repo/src/irrelevant.ts',
  relativePath: { absoluteBase: '/repo/src', pathFromBase },
});

describe('createAbsolutePathWithRelative', () => {
  it('places a directory against its base', () => {
    expect(createAbsolutePathWithRelative('/repo/.pvl', '/repo')).toStrictEqual({
      absolutePath: '/repo/.pvl',
      relativePath: { absoluteBase: '/repo', pathFromBase: '.pvl' },
    });
  });

  it('places a nested file against its base, with `/` separators', () => {
    expect(createAbsolutePathWithRelative('/repo/src/schemas/user.ts', '/repo/src')).toStrictEqual({
      absolutePath: '/repo/src/schemas/user.ts',
      relativePath: { absoluteBase: '/repo/src', pathFromBase: 'schemas/user.ts' },
    });
  });

  it('spells a path outside the base with `..`', () => {
    expect(
      createAbsolutePathWithRelative('/repo/lib/helpers.ts', '/repo/src').relativePath.pathFromBase,
    ).toBe('../lib/helpers.ts');
  });

  it('gives the base itself an empty relative path', () => {
    expect(createAbsolutePathWithRelative('/repo', '/repo').relativePath.pathFromBase).toBe('');
  });

  it('reads a trailing separator on the base as the same directory', () => {
    expect(createAbsolutePathWithRelative('/repo/a.ts', '/repo/').relativePath.pathFromBase).toBe(
      'a.ts',
    );
  });

  it('keeps the absolute path as it was given, unnormalized', () => {
    expect(createAbsolutePathWithRelative('/repo/out/../a.ts', '/repo')).toStrictEqual({
      absolutePath: '/repo/out/../a.ts',
      relativePath: { absoluteBase: '/repo', pathFromBase: 'a.ts' },
    });
  });

  it('keeps `__proto__`, `constructor` and numeric names', () => {
    expect(
      createAbsolutePathWithRelative('/repo/__proto__/constructor/0.ts', '/repo').relativePath
        .pathFromBase,
    ).toBe('__proto__/constructor/0.ts');
  });

  it('keeps non-ASCII and very long names', () => {
    const long = 'a'.repeat(10_000);
    expect(
      createAbsolutePathWithRelative(`/repo/složka/📁/שלום/${long}.ts`, '/repo').relativePath
        .pathFromBase,
    ).toBe(`složka/📁/שלום/${long}.ts`);
  });

  // N/A: wrong types, `undefined` and `null`, because both parameters are typed `string` and only absolute paths reach them.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because it takes strings.
  // N/A: an empty `absolutePath` or `absoluteBase`, because every caller passes an absolute path.
});

describe('isOutsideBase', () => {
  it('is false for a path under its base', () => {
    expect(isOutsideBase(relativeTo('schemas/user.ts'))).toBe(false);
  });

  it('is true for a path up out of its base', () => {
    expect(isOutsideBase(relativeTo('../lib/helpers.ts'))).toBe(true);
  });

  it("is true for the base's parent itself", () => {
    expect(isOutsideBase(relativeTo('..'))).toBe(true);
  });

  it('is true for an absolute path, as on another Windows drive', () => {
    expect(isOutsideBase(relativeTo('/other/lib/helpers.ts'))).toBe(true);
  });

  it('is false for a name that only starts with two dots', () => {
    expect(isOutsideBase(relativeTo('..config.ts'))).toBe(false);
    expect(isOutsideBase(relativeTo('...'))).toBe(false);
  });

  it('is false for the base itself, an empty path', () => {
    expect(isOutsideBase(relativeTo(''))).toBe(false);
  });

  it('is false for `__proto__`, `constructor` and numeric names', () => {
    expect(isOutsideBase(relativeTo('__proto__/constructor/0'))).toBe(false);
  });

  it('is false for non-ASCII and very long names under the base', () => {
    expect(isOutsideBase(relativeTo(`složka/📁/שלום/${'a'.repeat(10_000)}`))).toBe(false);
  });

  // N/A: wrong types, `undefined` and `null`, because it takes an `AbsolutePathWithRelative` that `createAbsolutePathWithRelative` built.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because only `pathFromBase`, a string, is read.
});
