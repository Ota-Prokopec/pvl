import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { splitFileExtension, toPosixPath } from './utils.js';

describe('toPosixPath', () => {
  it("replaces the platform's separator with `/`", () => {
    expect(toPosixPath(['src', 'schemas', 'user.ts'].join(path.sep))).toBe('src/schemas/user.ts');
  });

  it('leaves a POSIX path as it is', () => {
    expect(toPosixPath('/repo/src/schemas/user.ts')).toBe('/repo/src/schemas/user.ts');
    expect(toPosixPath('../lib/helpers.ts')).toBe('../lib/helpers.ts');
  });

  it('keeps a backslash that is not the separator, as on macOS and Linux', () => {
    // On POSIX `\` is a valid file-name character, never a separator.
    expect(toPosixPath('src\\user.ts')).toBe(path.sep === '/' ? 'src\\user.ts' : 'src/user.ts');
  });

  it('returns an empty path as empty', () => {
    expect(toPosixPath('')).toBe('');
  });

  it('keeps non-ASCII and very long names', () => {
    const long = 'a'.repeat(10_000);
    expect(toPosixPath(['složka', '📁', 'שלום', long].join(path.sep))).toBe(
      `složka/📁/שלום/${long}`,
    );
  });

  it('keeps `__proto__`, `constructor` and numeric names', () => {
    expect(toPosixPath(['__proto__', 'constructor', '0'].join(path.sep))).toBe(
      '__proto__/constructor/0',
    );
  });

  // N/A: wrong types, `undefined` and `null`, because `filePath` is typed `string` and only paths reach it.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because it takes a string.
});

describe('splitFileExtension', () => {
  it('splits a TypeScript file from its `.ts`', () => {
    expect(splitFileExtension('/repo/src/lib/helpers.ts')).toStrictEqual({
      extensionlessPath: '/repo/src/lib/helpers',
      extension: '.ts',
      declaredExtension: undefined,
    });
  });

  it.each(['.d.ts', '.d.mts', '.d.cts'])(
    'reads a declaration file’s whole `%s` as one extension',
    (suffix) => {
      expect(splitFileExtension(`/repo/src/lib/types${suffix}`)).toStrictEqual({
        extensionlessPath: '/repo/src/lib/types',
        extension: suffix,
        declaredExtension: undefined,
      });
    },
  );

  it('splits any other extension, such as `.json`', () => {
    expect(splitFileExtension('/repo/src/data.json')).toStrictEqual({
      extensionlessPath: '/repo/src/data',
      extension: '.json',
      declaredExtension: undefined,
    });
  });

  it('reads the extension a `.d.<ext>.ts` declares', () => {
    expect(splitFileExtension('/repo/src/styles.d.css.ts')).toStrictEqual({
      extensionlessPath: '/repo/src/styles',
      extension: '.d.css.ts',
      declaredExtension: '.css',
    });
  });

  it('reads a `.d.<ext>.ts` without a directory', () => {
    expect(splitFileExtension('styles.d.css.ts')).toStrictEqual({
      extensionlessPath: 'styles',
      extension: '.d.css.ts',
      declaredExtension: '.css',
    });
  });

  it('reads only `.ts` off a dotted name that declares nothing', () => {
    expect(splitFileExtension('/repo/src/user.schema.ts')).toStrictEqual({
      extensionlessPath: '/repo/src/user.schema',
      extension: '.ts',
      declaredExtension: undefined,
    });
  });

  it('reads `.d.<ext>.tsx` as a `.tsx` file, which declares nothing', () => {
    expect(splitFileExtension('/repo/src/styles.d.css.tsx')).toStrictEqual({
      extensionlessPath: '/repo/src/styles.d.css',
      extension: '.tsx',
      declaredExtension: undefined,
    });
  });

  it('splits nothing off a path without an extension', () => {
    expect(splitFileExtension('/repo/src/Makefile')).toStrictEqual({
      extensionlessPath: '/repo/src/Makefile',
      extension: '',
      declaredExtension: undefined,
    });
  });

  it('reads a dotfile as having no extension', () => {
    expect(splitFileExtension('/repo/.gitignore')).toStrictEqual({
      extensionlessPath: '/repo/.gitignore',
      extension: '',
      declaredExtension: undefined,
    });
  });

  it('splits nothing off an empty path', () => {
    expect(splitFileExtension('')).toStrictEqual({
      extensionlessPath: '',
      extension: '',
      declaredExtension: undefined,
    });
  });

  it('keeps `__proto__`, `constructor` and numeric file names', () => {
    expect(splitFileExtension('/repo/__proto__.ts').extensionlessPath).toBe('/repo/__proto__');
    expect(splitFileExtension('/repo/constructor.d.ts').extensionlessPath).toBe(
      '/repo/constructor',
    );
    expect(splitFileExtension('/repo/0.json').extensionlessPath).toBe('/repo/0');
  });

  it('keeps non-ASCII and very long names', () => {
    const long = 'a'.repeat(10_000);
    expect(splitFileExtension(`/repo/složka/📁${long}.d.ts`)).toStrictEqual({
      extensionlessPath: `/repo/složka/📁${long}`,
      extension: '.d.ts',
      declaredExtension: undefined,
    });
    expect(splitFileExtension('/repo/שלום.d.css.ts').declaredExtension).toBe('.css');
  });

  // N/A: wrong types, `undefined` and `null`, because `filePath` is typed `string` and only paths reach it.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because it takes a string.
});
