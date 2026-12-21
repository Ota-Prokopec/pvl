import { ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { requiresSpelledExtension } from './utils.js';

describe('requiresSpelledExtension', () => {
  it.each([ts.ModuleResolutionKind.Node16, ts.ModuleResolutionKind.NodeNext])(
    'is true under moduleResolution %s',
    (moduleResolution) => {
      expect(requiresSpelledExtension({ moduleResolution })).toBe(true);
    },
  );

  it.each([
    ts.ModuleResolutionKind.Bundler,
    ts.ModuleResolutionKind.Node10,
    ts.ModuleResolutionKind.Classic,
  ])('is false under moduleResolution %s', (moduleResolution) => {
    expect(requiresSpelledExtension({ moduleResolution })).toBe(false);
  });

  it.each([
    ts.ModuleKind.Node16,
    ts.ModuleKind.Node18,
    ts.ModuleKind.Node20,
    ts.ModuleKind.NodeNext,
  ])('is true under module %s, which implies node16 resolution', (module) => {
    expect(requiresSpelledExtension({ module })).toBe(true);
  });

  it.each([ts.ModuleKind.ESNext, ts.ModuleKind.CommonJS, ts.ModuleKind.Preserve])(
    'is false under module %s',
    (module) => {
      expect(requiresSpelledExtension({ module })).toBe(false);
    },
  );

  it('lets an explicit moduleResolution win over the module setting', () => {
    expect(
      requiresSpelledExtension({
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
      }),
    ).toBe(false);
    expect(
      requiresSpelledExtension({
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext,
      }),
    ).toBe(true);
  });

  it('is false with neither set', () => {
    expect(requiresSpelledExtension({})).toBe(false);
  });

  it('is false for a number that is no setting', () => {
    expect(requiresSpelledExtension({ moduleResolution: Number.NaN })).toBe(false);
    expect(requiresSpelledExtension({ module: Number.POSITIVE_INFINITY })).toBe(false);
    expect(requiresSpelledExtension({ module: -0 })).toBe(false);
  });

  it('reads the setting off a frozen options object', () => {
    expect(
      requiresSpelledExtension(Object.freeze({ moduleResolution: ts.ModuleResolutionKind.Node16 })),
    ).toBe(true);
  });

  // N/A: wrong types and `null`, because the options come from ts-morph, which parsed the tsconfig.
  // N/A: object keys, empty strings and collections, non-ASCII and long strings, because only two numeric settings are read.
  // N/A: cyclic and class-instance values, because the options are TypeScript's plain parsed object.
});
