import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { Project, type ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import type { AbsolutePath } from '../path/types.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import { SPECIFIER_TARGET_KIND } from './enums.js';
import { Specifier } from './specifier.js';
import type { SpecifierTarget } from './types.js';

const IMPORTER: AbsolutePath = { absolutePath: '/repo/src/schemas/order.ts' };
const OUTPUT_DIRECTORY: AbsolutePath = { absolutePath: '/repo/.pvl/schemas' };

type Repository = {
  /** The repository's real path. */
  directory: string;
  /** Its tsconfig's options, `paths` included. */
  compilerOptions: ts.CompilerOptions;
  /** Where `src/schemas/order.ts`, the importer, is. */
  importerPath: { absolutePath: string };
};

/**
 * A repository on disk, as TypeScript resolves module specifiers through the
 * real file system: `src/` holds the application, `node_modules/pkg` a
 * package that `paths` also maps to a local file, and `@/*` maps to `src/*`.
 */
const createRepository = async (
  compilerOptions: Record<string, unknown> = { module: 'ESNext', moduleResolution: 'Bundler' },
): Promise<Repository> => {
  const directory = await createTemporaryDirectory({
    'tsconfig.json': JSON.stringify({
      compilerOptions: {
        ...compilerOptions,
        paths: { '@/*': ['./src/*'], pkg: ['./src/pkgSource.ts'] },
      },
    }),
    'src/schemas/order.ts': '',
    'src/schemas/user.ts': '',
    'src/lib/helpers.ts': '',
    'src/lib/types.d.ts': '',
    'src/data.json': '{}',
    'src/pkgSource.ts': '',
    'node_modules/pkg/package.json': JSON.stringify({ name: 'pkg', types: 'index.d.ts' }),
    'node_modules/pkg/index.d.ts': 'export {};\n',
  });
  const project = new Project({
    tsConfigFilePath: path.join(directory, 'tsconfig.json'),
    skipAddingFilesFromTsConfig: true,
  });
  return {
    directory,
    compilerOptions: project.getCompilerOptions(),
    importerPath: { absolutePath: path.join(directory, 'src/schemas/order.ts') },
  };
};

/** What `moduleSpecifier`, written in the repository's importer, resolves to as an application file, relative to the repository. */
const resolveIn = (
  { directory, compilerOptions, importerPath }: Repository,
  moduleSpecifier: string,
): string | undefined => {
  const resolved = new Specifier(moduleSpecifier).resolveApplicationFile({
    importerPath,
    compilerOptions,
  });
  return resolved === undefined ? undefined : path.relative(directory, resolved.absolutePath);
};

/** `moduleSpecifier` rewritten from `IMPORTER` to `OUTPUT_DIRECTORY`, reaching `target`. */
const rewrite = (
  moduleSpecifier: string,
  target: SpecifierTarget,
  requiresExtension = false,
): string =>
  new Specifier(moduleSpecifier).rewrite({
    target,
    importerPath: IMPORTER,
    outputDirectory: OUTPUT_DIRECTORY,
    requiresExtension,
  }).moduleSpecifierAsString;

/** A target of `kind` at `absolutePath`. */
const at = (
  kind: typeof SPECIFIER_TARGET_KIND.MIRRORED | typeof SPECIFIER_TARGET_KIND.REPOSITORY,
  absolutePath: string,
): SpecifierTarget => ({ kind, path: { absolutePath } });

const UNRESOLVED: SpecifierTarget = { kind: SPECIFIER_TARGET_KIND.UNRESOLVED };

describe('Specifier.constructor', () => {
  it('holds the module specifier as written', () => {
    expect(new Specifier('../lib/helpers.js').moduleSpecifierAsString).toBe('../lib/helpers.js');
    expect(new Specifier('').moduleSpecifierAsString).toBe('');
  });

  // N/A: the rest of the wrong-values checklist, because it only stores the string `GenericAst` read off a literal.
});

describe('Specifier.fromRelativePath', () => {
  it('starts a path into the directory with `./`', () => {
    expect(Specifier['fromRelativePath']('schemas/user.js').moduleSpecifierAsString).toBe(
      './schemas/user.js',
    );
  });

  it('keeps a path that already starts with a dot', () => {
    expect(Specifier['fromRelativePath']('../lib/helpers.js').moduleSpecifierAsString).toBe(
      '../lib/helpers.js',
    );
    expect(Specifier['fromRelativePath']('./a.js').moduleSpecifierAsString).toBe('./a.js');
  });

  it('keeps a dotfile name as it is, which then reads as relative-looking', () => {
    expect(Specifier['fromRelativePath']('.pvl/user.js').moduleSpecifierAsString).toBe(
      '.pvl/user.js',
    );
  });

  it('turns an empty path into `./`', () => {
    expect(Specifier['fromRelativePath']('').moduleSpecifierAsString).toBe('./');
  });

  it('keeps `__proto__`, `constructor`, numeric, non-ASCII and very long names', () => {
    const long = 'a'.repeat(10_000);
    expect(
      Specifier['fromRelativePath'](`__proto__/constructor/0/složka/📁/${long}.js`)
        .moduleSpecifierAsString,
    ).toBe(`./__proto__/constructor/0/složka/📁/${long}.js`);
  });

  // N/A: wrong types, `undefined` and `null`, because it takes the string `path.relative` returns.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because it takes a string.
});

describe('Specifier.isRelative', () => {
  it.each(['./user.js', '../helpers.js', './', '../'])('is true for `%s`', (moduleSpecifier) => {
    expect(new Specifier(moduleSpecifier)['isRelative']()).toBe(true);
  });

  it.each([
    '/repo/src/a.js',
    '@/schemas/user',
    '@pcvl/schema',
    'pkg',
    '.',
    '..',
    '.pvl/a',
    '',
    '.\\a',
  ])('is false for `%s`', (moduleSpecifier) => {
    expect(new Specifier(moduleSpecifier)['isRelative']()).toBe(false);
  });

  // N/A: wrong types, `undefined` and `null`, because the specifier is a string read off a literal.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because only the string's start is read.
});

describe('Specifier.isPath', () => {
  it.each(['./user.js', '../helpers.js', '/repo/src/a.js'])(
    'is true for `%s`',
    (moduleSpecifier) => {
      expect(new Specifier(moduleSpecifier).isPath()).toBe(true);
    },
  );

  it.each(['@pcvl/schema', '@/schemas/user', 'pkg', 'node:fs', '', '.', '__proto__', 'složka/📁'])(
    'is false for `%s`',
    (moduleSpecifier) => {
      expect(new Specifier(moduleSpecifier).isPath()).toBe(false);
    },
  );

  // N/A: wrong types, `undefined` and `null`, because the specifier is a string read off a literal.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because only the string is read.
});

describe('Specifier.resolveModule', () => {
  it('resolves a relative path to its TypeScript file', async () => {
    const repository = await createRepository();
    const resolved = new Specifier('./user.js')['resolveModule'](repository);
    expect(resolved?.resolvedFileName).toBe(path.join(repository.directory, 'src/schemas/user.ts'));
    expect(resolved?.isExternalLibraryImport).toBe(false);
  });

  it('resolves a bare specifier through `paths` first', async () => {
    const repository = await createRepository();
    expect(new Specifier('pkg')['resolveModule'](repository)?.resolvedFileName).toBe(
      path.join(repository.directory, 'src/pkgSource.ts'),
    );
  });

  it('resolves a package through node_modules once `paths` is set aside', async () => {
    const repository = await createRepository();
    const resolved = new Specifier('pkg')['resolveModule']({
      ...repository,
      compilerOptions: { ...repository.compilerOptions, paths: undefined },
    });
    expect(resolved?.isExternalLibraryImport).toBe(true);
  });

  it('is undefined for what resolves to no file', async () => {
    const repository = await createRepository();
    expect(new Specifier('./missing.js')['resolveModule'](repository)).toBeUndefined();
    expect(new Specifier('')['resolveModule'](repository)).toBeUndefined();
  });

  // N/A: wrong types, `undefined` and `null`, because the options come from the application's parsed tsconfig.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because TypeScript reads the specifier and options.
});

describe('Specifier.resolveApplicationFile', () => {
  it.each([
    ['./user.js', 'src/schemas/user.ts'],
    ['./user', 'src/schemas/user.ts'],
    ['../lib/helpers.js', 'src/lib/helpers.ts'],
    ['@/lib/helpers', 'src/lib/helpers.ts'],
    ['@/lib/types', 'src/lib/types.d.ts'],
  ])('resolves `%s` to %s', async (moduleSpecifier, expected) => {
    expect(resolveIn(await createRepository(), moduleSpecifier)).toBe(expected);
  });

  it('resolves an absolute path', async () => {
    const repository = await createRepository();
    expect(resolveIn(repository, path.join(repository.directory, 'src/lib/helpers.js'))).toBe(
      'src/lib/helpers.ts',
    );
  });

  it('is undefined for a package node_modules holds, even when `paths` maps it to a local file', async () => {
    expect(resolveIn(await createRepository(), 'pkg')).toBeUndefined();
  });

  it('is undefined for a package that does not exist, or a path to no file', async () => {
    const repository = await createRepository();
    expect(resolveIn(repository, 'not-installed')).toBeUndefined();
    expect(resolveIn(repository, './missing.js')).toBeUndefined();
    expect(resolveIn(repository, '@/lib/missing')).toBeUndefined();
  });

  it('is undefined for an empty specifier', async () => {
    expect(resolveIn(await createRepository(), '')).toBeUndefined();
  });

  it('resolves a JSON file under `resolveJsonModule`', async () => {
    const repository = await createRepository({
      module: 'ESNext',
      moduleResolution: 'Bundler',
      resolveJsonModule: true,
    });
    expect(resolveIn(repository, '@/data.json')).toBe('src/data.json');
  });

  it('resolves a `.js` specifier to its TypeScript file under `nodenext`', async () => {
    const repository = await createRepository({ module: 'NodeNext', moduleResolution: 'NodeNext' });
    expect(resolveIn(repository, './user.js')).toBe('src/schemas/user.ts');
  });

  it('resolves a file named with non-ASCII, `__proto__` and numeric names', async () => {
    const repository = await createRepository();
    for (const name of ['složka📁', '__proto__', '0']) {
      await fsPromises.writeFile(path.join(repository.directory, `src/schemas/${name}.ts`), '');
    }
    expect(resolveIn(repository, './složka📁.js')).toBe('src/schemas/složka📁.ts');
    expect(resolveIn(repository, './__proto__.js')).toBe('src/schemas/__proto__.ts');
    expect(resolveIn(repository, './0.js')).toBe('src/schemas/0.ts');
  });

  // N/A: wrong types, `undefined` and `null`, because the options come from the application's parsed tsconfig.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because TypeScript reads the specifier and options.
});

/** `moduleSpecifier` rebased from `IMPORTER` to `OUTPUT_DIRECTORY`. */
const rebase = (moduleSpecifier: string): string =>
  new Specifier(moduleSpecifier)['rebase']({
    importerPath: IMPORTER,
    outputDirectory: OUTPUT_DIRECTORY,
  }).moduleSpecifierAsString;

describe('Specifier.rebase', () => {
  it('respells a relative path to reach the same file, keeping its extension spelling', () => {
    expect(rebase('../lib/helpers.js')).toBe('../../src/lib/helpers.js');
    expect(rebase('./tags')).toBe('../../src/schemas/tags');
  });

  it('respells an absolute path relative to the output directory', () => {
    expect(rebase('/repo/src/lib/helpers.js')).toBe('../../src/lib/helpers.js');
  });

  it('starts a path into the output directory with `./`', () => {
    expect(rebase('/repo/.pvl/schemas/inner/a.js')).toBe('./inner/a.js');
  });

  it('respells an empty specifier as the importer’s directory', () => {
    expect(rebase('')).toBe('../../src/schemas');
  });

  it('keeps non-ASCII and very long names', () => {
    const long = 'a'.repeat(10_000);
    expect(rebase(`./složka/📁/${long}.js`)).toBe(`../../src/schemas/složka/📁/${long}.js`);
  });

  // N/A: wrong types, `undefined` and `null`, because it is only called on a path specifier with the Module's paths.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because only path strings are read.
});

/** `moduleSpecifier` respelled to reach `targetPath` from `OUTPUT_DIRECTORY`. */
const toRelative = (
  moduleSpecifier: string,
  targetPath: string,
  requiresExtension = false,
): string =>
  new Specifier(moduleSpecifier)['toRelative']({
    targetPath: { absolutePath: targetPath },
    outputDirectory: OUTPUT_DIRECTORY,
    requiresExtension,
  }).moduleSpecifierAsString;

describe('Specifier.toRelative', () => {
  it('keeps the extension the specifier spelled', () => {
    expect(toRelative('@/schemas/user.js', '/repo/.pvl/schemas/user.ts')).toBe('./user.js');
    expect(toRelative('@/schemas/user.ts', '/repo/.pvl/schemas/user.ts')).toBe('./user.ts');
  });

  it('spells none when the specifier spelled none', () => {
    expect(toRelative('@/lib/helpers', '/repo/src/lib/helpers.ts')).toBe('../../src/lib/helpers');
  });

  it.each([
    ['/repo/src/lib/helpers.ts', '../../src/lib/helpers.js'],
    ['/repo/src/lib/view.tsx', '../../src/lib/view.js'],
    ['/repo/src/lib/types.d.ts', '../../src/lib/types.js'],
    ['/repo/src/lib/limits.mts', '../../src/lib/limits.mjs'],
    ['/repo/src/lib/limits.d.mts', '../../src/lib/limits.mjs'],
    ['/repo/src/lib/legacy.cts', '../../src/lib/legacy.cjs'],
    ['/repo/src/lib/legacy.d.cts', '../../src/lib/legacy.cjs'],
    ['/repo/src/lib/plain.js', '../../src/lib/plain.js'],
  ])('spells the build output’s extension for %s when one is required', (targetPath, expected) => {
    expect(toRelative('limits', targetPath, true)).toBe(expected);
  });

  it('keeps an extension it does not know as part of the name', () => {
    expect(toRelative('@/lib/helpers.v2', '/repo/src/lib/helpers.v2.ts')).toBe(
      '../../src/lib/helpers.v2',
    );
    expect(toRelative('@/lib/helpers.v2', '/repo/src/lib/helpers.v2.ts', true)).toBe(
      '../../src/lib/helpers.v2.js',
    );
  });

  it('keeps a `.json` extension', () => {
    expect(toRelative('@/data.json', '/repo/src/data.json')).toBe('../../src/data.json');
  });

  it('spells the extension a `.d.<ext>.ts` declares, whatever else applies', () => {
    expect(toRelative('@/styles.css', '/repo/src/styles.d.css.ts')).toBe('../../src/styles.css');
    expect(toRelative('@/styles', '/repo/src/styles.d.css.ts', true)).toBe('../../src/styles.css');
  });

  it('spells nothing for a target without an extension, even when required', () => {
    expect(toRelative('@/bin/run', '/repo/src/bin/run', true)).toBe('../../src/bin/run');
  });

  it('spells the empty target extension of an empty specifier', () => {
    expect(toRelative('', '/repo/.pvl/schemas/user.ts')).toBe('./user');
  });

  it('keeps non-ASCII and very long names', () => {
    const long = 'a'.repeat(10_000);
    expect(toRelative('@/x.js', `/repo/src/složka/📁${long}.ts`)).toBe(
      `../../src/složka/📁${long}.js`,
    );
  });

  // N/A: wrong types, `undefined` and `null`, because the target is a path `resolveApplicationFile` or the mirror built.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because only path strings are read.
});

describe('Specifier.rewrite', () => {
  const MIRRORED_USER = at(SPECIFIER_TARGET_KIND.MIRRORED, '/repo/.pvl/schemas/user.ts');
  const REPOSITORY_HELPERS = at(SPECIFIER_TARGET_KIND.REPOSITORY, '/repo/src/lib/helpers.ts');

  it('keeps a relative path to a mirrored module, which the mirror lays out alike', () => {
    const specifier = new Specifier('./user.js');
    expect(
      specifier.rewrite({
        target: MIRRORED_USER,
        importerPath: IMPORTER,
        outputDirectory: OUTPUT_DIRECTORY,
        requiresExtension: true,
      }),
    ).toBe(specifier);
  });

  it('respells an alias or absolute path to a mirrored module relative to it', () => {
    expect(rewrite('@/schemas/user.js', MIRRORED_USER)).toBe('./user.js');
    expect(rewrite('/repo/src/schemas/user.js', MIRRORED_USER)).toBe('./user.js');
    expect(rewrite('@/schemas/user', MIRRORED_USER)).toBe('./user');
    expect(rewrite('@/schemas/user', MIRRORED_USER, true)).toBe('./user.js');
  });

  it('points a path to an unscanned file back at the original, as written', () => {
    expect(rewrite('../lib/helpers.js', REPOSITORY_HELPERS)).toBe('../../src/lib/helpers.js');
    expect(rewrite('../lib/helpers', REPOSITORY_HELPERS, true)).toBe('../../src/lib/helpers');
    expect(rewrite('/repo/src/lib/helpers.js', REPOSITORY_HELPERS)).toBe(
      '../../src/lib/helpers.js',
    );
  });

  it('respells an alias to an unscanned file relative to the file it resolves to', () => {
    expect(rewrite('@/lib/helpers', REPOSITORY_HELPERS)).toBe('../../src/lib/helpers');
    expect(rewrite('@/lib/helpers', REPOSITORY_HELPERS, true)).toBe('../../src/lib/helpers.js');
  });

  it('keeps a package, or an alias that resolves to nothing, as written', () => {
    const specifier = new Specifier('@pcvl/schema');
    expect(
      specifier.rewrite({
        target: UNRESOLVED,
        importerPath: IMPORTER,
        outputDirectory: OUTPUT_DIRECTORY,
        requiresExtension: true,
      }),
    ).toBe(specifier);
    expect(rewrite('@/lib/missing', UNRESOLVED)).toBe('@/lib/missing');
  });

  it('rebases a path that resolves to nothing, so it points where it did', () => {
    expect(rewrite('../lib/missing.js', UNRESOLVED)).toBe('../../src/lib/missing.js');
    expect(rewrite('/repo/src/missing.js', UNRESOLVED)).toBe('../../src/missing.js');
  });

  it('keeps an empty specifier as written', () => {
    expect(rewrite('', UNRESOLVED)).toBe('');
  });

  it('respells non-ASCII and very long names', () => {
    const long = 'a'.repeat(10_000);
    expect(rewrite(`../složka/📁${long}.js`, UNRESOLVED)).toBe(`../../src/složka/📁${long}.js`);
  });

  it('reads a frozen target', () => {
    expect(rewrite('@/schemas/user.js', Object.freeze(MIRRORED_USER))).toBe('./user.js');
  });

  // N/A: wrong types, `undefined` and `null`, because every argument is built by `Module`.
  // N/A: numbers, object keys, collections, cyclic and class-instance values, because only path strings are read.
});
