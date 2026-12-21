import * as path from 'node:path';
import { Project } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { Destination } from '../destination/destination.js';
import type { ScannedPath } from '../scanner/types.js';
import { findMarkedToCompileSchemas } from '../schemas/readSchema.js';
import type { Schema } from '../schemas/schema.js';
import { SPECIFIER_TARGET_KIND } from '../specifier/enums.js';
import { Specifier } from '../specifier/specifier.js';
import { createModule, createModules } from '../testing/module.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import { COMPILED_SCHEMA_IMPORT, GENERATED_HEADER, STANDALONE_BRAND_IMPORT } from './consts.js';
import { Module } from './module.js';
import type { MirroredPath } from './types.js';

const PVL_IMPORT = "import { pvl } from '@pcvl/schema';" as const;

/** The Marked-to-Compile Schemas of `module` that compile. */
const schemasOf = (module: Module): Schema[] => findMarkedToCompileSchemas(module).schemas;

/** The module's text once its source file is edited. */
const textOf = (module: Module): string => module.moduleFile.getFullText();

type DiskModules = {
  /** The repository's real path. */
  directory: string;
  /** Each scanned file's Module, by its path relative to `src`. */
  modules: Map<string, Module>;
  /** Every scanned file's mirrored path, by its own. */
  mirroredPathByScannedPath: Map<ScannedPath, MirroredPath>;
};

/**
 * Modules on disk, as module specifiers resolve through the real file
 * system: `scanned` and `others` under `src` (the Root Directory) of a
 * repository with a tsconfig of `compilerOptions` mapping `@/*` to `src/*`,
 * only `scanned` read into Modules mirrored into `.pvl`.
 */
const createDiskModules = async (
  scanned: Readonly<Record<string, string>>,
  others: Readonly<Record<string, string>> = {},
  compilerOptions: Record<string, unknown> = { module: 'ESNext', moduleResolution: 'Bundler' },
): Promise<DiskModules> => {
  const files = Object.fromEntries(
    Object.entries({ ...scanned, ...others }).map(([filePath, text]) => [`src/${filePath}`, text]),
  );
  const directory = await createTemporaryDirectory({
    ...files,
    'tsconfig.json': JSON.stringify({
      compilerOptions: { ...compilerOptions, paths: { '@/*': ['./src/*'] } },
    }),
  });
  const tsMorphProject = new Project({
    tsConfigFilePath: path.join(directory, 'tsconfig.json'),
    skipAddingFilesFromTsConfig: true,
  });
  const destination = Destination.resolveDestination(directory, { destination: undefined });
  const modules = new Map(
    Object.keys(scanned).map((filePath) => [
      filePath,
      new Module({
        scannedFilePath: path.join(directory, 'src', filePath) as ScannedPath,
        tsMorphProject,
        rootDirectory: path.join(directory, 'src'),
        destination,
      }),
    ]),
  );
  return {
    directory,
    modules,
    mirroredPathByScannedPath: new Map(
      [...modules.values()].map((module) => [module.path.absolutePath, module.mirroredPath]),
    ),
  };
};

/** The module specifiers `module`'s text holds after `from`, in order. */
const specifiersOf = (text: string): string[] =>
  [...text.matchAll(/from '([^']*)'|import\('([^']*)'\)|require\('([^']*)'\)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? '',
  );

describe('Module.constructor', () => {
  it('places a scanned file against the Root Directory and in the mirror', () => {
    const module = createModule('export const user = 1;\n');
    expect(module.path).toStrictEqual({
      absolutePath: '/repo/src/schemas/user.ts',
      relativePath: { absoluteBase: '/repo/src', pathFromBase: 'schemas/user.ts' },
    });
    expect(module.mirroredPath).toBe('/repo/.pvl/schemas/user.ts');
    expect(module.moduleFile.getFilePath()).toBe('/repo/src/schemas/user.ts');
  });

  it('gives a file outside the Root Directory a `..` path, mirrored outside the destination', () => {
    const module = createModule('export const a = 1;\n', '/repo/lib/helpers.ts');
    expect(module.path.relativePath.pathFromBase).toBe('../lib/helpers.ts');
    expect(module.mirroredPath).toBe('/repo/lib/helpers.ts');
  });

  it('reads an empty file', () => {
    expect(textOf(createModule(''))).toBe('');
  });

  it('places non-ASCII, `__proto__`, `constructor`, numeric and very long names', () => {
    const long = 'a'.repeat(200);
    const module = createModule('', `/repo/src/složka/📁/__proto__/constructor/0/${long}.ts`);
    expect(module.path.relativePath.pathFromBase).toBe(
      `složka/📁/__proto__/constructor/0/${long}.ts`,
    );
    expect(module.mirroredPath).toBe(`/repo/.pvl/složka/📁/__proto__/constructor/0/${long}.ts`);
  });

  it("throws ts-morph's error when the file can't be read", () => {
    expect(
      () =>
        new Module({
          scannedFilePath: '/repo/src/missing.ts' as ScannedPath,
          tsMorphProject: new Project({ useInMemoryFileSystem: true }),
          rootDirectory: '/repo/src',
          destination: Destination.resolveDestination('/repo', { destination: undefined }),
        }),
    ).toThrow(/missing\.ts/);
  });

  // N/A: wrong types, `undefined` and `null`, because every option is built by the run from validated settings.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because it reads paths and a project.
});

describe('Module.compile', () => {
  it('mirrors a module with nothing to compile as it is, behind the generated header', () => {
    const module = createModule('export const user = 1;\n');
    expect(module.compile({ schemas: [], mirroredPathByScannedPath: new Map() })).toStrictEqual({
      relativePath: 'schemas/user.ts',
      text: `${GENERATED_HEADER}\nexport const user = 1;\n`,
    });
  });

  it('mirrors an empty module as the header alone', () => {
    expect(
      createModule('').compile({ schemas: [], mirroredPathByScannedPath: new Map() }).text,
    ).toBe(`${GENERATED_HEADER}\n`);
  });

  it('compiles its Schemas and rewrites its module specifiers', async () => {
    const { modules, mirroredPathByScannedPath } = await createDiskModules(
      {
        'schemas/user.ts': `${PVL_IMPORT}\nimport { tags } from '../lib/tags.js';\nexport const user = pvl.compile(pvl.string());\nexport { tags };\n`,
      },
      { 'lib/tags.ts': 'export const tags = 1;\n' },
    );
    const module = modules.get('schemas/user.ts')!;

    const { relativePath, text } = module.compile({
      schemas: schemasOf(module),
      mirroredPathByScannedPath,
    });

    expect(relativePath).toBe('schemas/user.ts');
    expect(text.startsWith(`${GENERATED_HEADER}\n${PVL_IMPORT}\n`)).toBe(true);
    expect(specifiersOf(text)).toStrictEqual([
      '@pcvl/schema',
      '../../src/lib/tags.js',
      '@pcvl/schema',
    ]);
    expect(text).toContain('class PvlCompiledSchema0');
    expect(text).not.toContain('pvl.compile(');
  });

  // N/A: wrong types, `undefined` and `null`, because the Schemas and the map are built by the run.
  // N/A: numbers, strings, cyclic and class-instance values, because each step's own cases below walk them.
});

describe('Module.contains', () => {
  it('is true for a node written in the module, false for one in another file', () => {
    const [team, user] = createModules({
      '/repo/src/schemas/team.ts': 'export const team = 1;\n',
      '/repo/src/shared/user.ts': 'export const user = 2;\n',
    });
    expect(team!.contains(team!.moduleFile.getStatements()[0]!)).toBe(true);
    expect(team!.contains(user!.moduleFile.getStatements()[0]!)).toBe(false);
  });

  it('is true for the source file itself', () => {
    const module = createModule('');
    expect(module.contains(module.moduleFile)).toBe(true);
  });

  // N/A: wrong types, `undefined` and `null`, because the node is always one the AST helpers found.
  // N/A: numbers, strings, collections, cyclic, frozen and class-instance values, because it compares source files only.
});

describe('Module.spellLocation', () => {
  it("spells a node's line in the module", () => {
    const module = createModule('\n\nexport const team = 1;\n');
    expect(module.spellLocation(module.moduleFile.getStatements()[0]!)).toBe('line 3');
  });

  it("adds another file's path, relative to the module's directory, with `/` separators", () => {
    const [team, user] = createModules({
      '/repo/src/schemas/team.ts': 'export const team = 1;\n',
      '/repo/src/shared/user.ts': '\nexport const user = 2;\n',
    });
    expect(team!.spellLocation(user!.moduleFile.getStatements()[0]!)).toBe(
      'line 2 of ../shared/user.ts',
    );
  });

  it('spells a file in the same directory without `./`', () => {
    const [team, user] = createModules({
      '/repo/src/schemas/team.ts': '',
      '/repo/src/schemas/user.ts': 'export const user = 2;\n',
    });
    expect(team!.spellLocation(user!.moduleFile.getStatements()[0]!)).toBe('line 1 of user.ts');
  });

  it('spells a non-ASCII path as it is', () => {
    const [team, user] = createModules({
      '/repo/src/schemas/team.ts': '',
      '/repo/src/složka/📁.ts': 'export const user = 2;\n',
    });
    expect(team!.spellLocation(user!.moduleFile.getStatements()[0]!)).toBe(
      'line 1 of ../složka/📁.ts',
    );
  });

  // N/A: wrong types, `undefined` and `null`, because the node is always one the AST helpers found.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because only the node's line and file are read.
});

describe('Module.compileSchemas', () => {
  it('does nothing when there is nothing to compile', () => {
    const text = `${PVL_IMPORT}\nexport const user = pvl.string();\n`;
    const module = createModule(text);
    module['compileSchemas']([]);
    expect(textOf(module)).toBe(text);
  });

  it('replaces each Schema with its Compiled Schema, numbered in order, and imports what they implement after the imports', () => {
    const module = createModule(
      `${PVL_IMPORT}\nimport type { X } from './x.js';\nexport const a = pvl.compile(pvl.string());\nexport const b = pvl.compile(pvl.number());\n`,
    );
    module['compileSchemas'](schemasOf(module));
    const text = textOf(module);

    expect(text.split('\n').slice(0, 3)).toStrictEqual([
      PVL_IMPORT,
      "import type { X } from './x.js';",
      COMPILED_SCHEMA_IMPORT,
    ]);
    expect(text.indexOf('class PvlCompiledSchema0')).toBeLessThan(
      text.indexOf('class PvlCompiledSchema1'),
    );
    expect(text).not.toContain('pvl.compile(');
    expect(text).not.toContain(STANDALONE_BRAND_IMPORT);
  });

  it('imports the Standalone brand only when a Compiled Schema is marked `.standalone()`', () => {
    const module = createModule(
      `${PVL_IMPORT}\nexport const a = pvl.compile(pvl.string().standalone());\n`,
    );
    module['compileSchemas'](schemasOf(module));
    expect(textOf(module)).toContain(`${COMPILED_SCHEMA_IMPORT}\n${STANDALONE_BRAND_IMPORT}`);
  });

  it('compiles only the outermost Schema, a nested one inlined into it', () => {
    const module = createModule(
      `${PVL_IMPORT}\nexport const a = pvl.compile(pvl.object({ name: pvl.string() }));\n`,
    );
    const [outer] = schemasOf(module);
    module['compileSchemas']([...outer!.findChildren(), outer!]);
    const text = textOf(module);
    expect(text).toContain('class PvlCompiledSchema0');
    expect(text).not.toContain('class PvlCompiledSchema1');
  });

  it('indents a Compiled Schema to the line it starts on', () => {
    const module = createModule(
      `${PVL_IMPORT}\nexport const get = () => {\n    return pvl.compile(pvl.string());\n};\n`,
    );
    module['compileSchemas'](schemasOf(module));
    const classLines = textOf(module)
      .split('\n')
      .filter((line) => line.trim().startsWith('}'));
    expect(classLines.slice(0, -1).every((line) => line.startsWith('    '))).toBe(true);
  });

  it('hoists a Runtime Argument a top-level `const` the call follows holds', () => {
    const module = createModule(
      `${PVL_IMPORT}\ndeclare const getMax: () => number;\nconst base = pvl.string().max(getMax());\nexport const user = pvl.compile(base);\n`,
    );
    module['compileSchemas'](schemasOf(module));
    expect(textOf(module)).toMatch(
      /const (\w+) = getMax\(\);\nconst base = pvl\.string\(\)\.max\(\1\);/,
    );
  });

  it('throws on two edits that overlap, naming the module', () => {
    const module = createModule(`${PVL_IMPORT}\nexport const a = pvl.compile(pvl.string());\n`);
    const [schema] = schemasOf(module);
    expect(() => module['compileSchemas']([schema!, schema!])).toThrow(
      /^Two edits of \/repo\/src\/schemas\/user\.ts overlap, at \d+ and \d+\.$/,
    );
  });

  it('compiles a Schema with non-ASCII text and keys `__proto__`, `constructor` and `0`', () => {
    const module = createModule(
      `${PVL_IMPORT}\nexport const a = pvl.compile(pvl.object({ ['__proto__']: pvl.literal('žluť 📁'), constructor: pvl.string(), 0: pvl.number() }));\n`,
    );
    module['compileSchemas'](schemasOf(module));
    expect(textOf(module)).toContain('žluť 📁');
  });

  it('compiles from a frozen list of Schemas', () => {
    const module = createModule(`${PVL_IMPORT}\nexport const a = pvl.compile(pvl.string());\n`);
    module['compileSchemas'](Object.freeze(schemasOf(module)));
    expect(textOf(module)).toContain('class PvlCompiledSchema0');
  });

  // N/A: wrong types, `undefined` and `null`, because the Schemas come from `findMarkedToCompileSchemas`.
  // N/A: numbers, cyclic and class-instance values, because a Schema's own values are its emitter's to test.
});

describe('Module.insertAfterImports', () => {
  it('inserts the statement right after the last import', () => {
    const module = createModule(
      `${PVL_IMPORT}\nimport { a } from './a.js';\nexport const user = a;\n`,
    );
    module['insertAfterImports']('const inserted = 1;');
    expect(textOf(module)).toBe(
      `${PVL_IMPORT}\nimport { a } from './a.js';\nconst inserted = 1;\nexport const user = a;\n`,
    );
  });

  it('inserts after an import that follows other statements', () => {
    const module = createModule("const x = 1;\nimport { a } from './a.js';\nexport const y = a;\n");
    module['insertAfterImports']('const inserted = 1;');
    expect(textOf(module).split('\n').slice(0, 3)).toStrictEqual([
      'const x = 1;',
      "import { a } from './a.js';",
      'const inserted = 1;',
    ]);
  });

  it('inserts at the top of a module with no import, or an empty one', () => {
    const module = createModule('export const user = 1;\n');
    module['insertAfterImports']('const inserted = 1;');
    expect(textOf(module)).toBe('const inserted = 1;\nexport const user = 1;\n');
    const empty = createModule('');
    empty['insertAfterImports']('const inserted = 1;');
    expect(textOf(empty)).toBe('const inserted = 1;\n');
  });

  it('inserts a non-ASCII or very long statement as written', () => {
    const statement = `const s = '${'žluť 📁'.repeat(2_000)}';`;
    const module = createModule('');
    module['insertAfterImports'](statement);
    expect(textOf(module)).toBe(`${statement}\n`);
  });

  // N/A: wrong types, `undefined` and `null`, because the statement is always one of the import constants.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because it takes a string.
});

describe('Module.rewriteSpecifiers', () => {
  it('points every kind of module specifier at the right file from the mirror', async () => {
    const { modules, mirroredPathByScannedPath } = await createDiskModules(
      {
        'schemas/order.ts': [
          PVL_IMPORT,
          "import { user } from './user.js';",
          "import { user as u } from '@/schemas/user';",
          "import { trim } from '../lib/helpers.js';",
          "import { trim as t } from '@/lib/helpers';",
          "export * from '../lib/helpers.js';",
          "const heavy = () => import('../lib/heavy.js');",
          "type T = typeof import('../lib/helpers.js');",
          "import fs = require('../lib/helpers.js');",
          "const name = './x.js';\nconst computed = () => import(name);",
          "import { m } from './missing.js';",
          '',
        ].join('\n'),
        'schemas/user.ts': 'export const user = 1;\n',
      },
      { 'lib/helpers.ts': 'export const trim = 1;\n', 'lib/heavy.ts': 'export {};\n' },
    );
    const module = modules.get('schemas/order.ts')!;

    module['rewriteSpecifiers'](mirroredPathByScannedPath);

    expect(specifiersOf(textOf(module))).toStrictEqual([
      '@pcvl/schema',
      './user.js',
      './user',
      '../../src/lib/helpers.js',
      '../../src/lib/helpers',
      '../../src/lib/helpers.js',
      '../../src/lib/heavy.js',
      '../../src/lib/helpers.js',
      '../../src/lib/helpers.js',
      '../../src/schemas/missing.js',
    ]);
    expect(textOf(module)).toContain("const name = './x.js';");
  });

  it('spells the extension an alias leaves out under `nodenext`', async () => {
    const { modules, mirroredPathByScannedPath } = await createDiskModules(
      {
        'schemas/order.ts':
          "import { user } from '@/schemas/user.js';\nimport { trim } from '#lib';\nexport { user, trim };\n",
        'schemas/user.ts': 'export const user = 1;\n',
      },
      { 'lib/helpers.ts': 'export const trim = 1;\n' },
      { module: 'NodeNext', moduleResolution: 'NodeNext' },
    );
    const module = modules.get('schemas/order.ts')!;

    module['rewriteSpecifiers'](mirroredPathByScannedPath);

    expect(specifiersOf(textOf(module))).toStrictEqual(['./user.js', '#lib']);
  });

  it('leaves a module with no specifier, or an empty one, as it is', async () => {
    const { modules } = await createDiskModules({ 'a.ts': 'export const a = 1;\n', 'b.ts': '' });
    modules.get('a.ts')!['rewriteSpecifiers'](new Map());
    modules.get('b.ts')!['rewriteSpecifiers'](new Map());
    expect(textOf(modules.get('a.ts')!)).toBe('export const a = 1;\n');
    expect(textOf(modules.get('b.ts')!)).toBe('');
  });

  it('respells non-ASCII and `__proto__`, `constructor` and numeric file names', async () => {
    const { modules, mirroredPathByScannedPath } = await createDiskModules(
      {
        'schemas/order.ts':
          "import { a } from '../složka/📁.js';\nimport { b } from '../__proto__/constructor/0.js';\nexport { a, b };\n",
      },
      {
        'složka/📁.ts': 'export const a = 1;\n',
        '__proto__/constructor/0.ts': 'export const b = 1;\n',
      },
    );
    const module = modules.get('schemas/order.ts')!;
    module['rewriteSpecifiers'](mirroredPathByScannedPath);
    expect(specifiersOf(textOf(module))).toStrictEqual([
      '../../src/složka/📁.js',
      '../../src/__proto__/constructor/0.js',
    ]);
  });

  // N/A: wrong types, `undefined` and `null`, because the map is built by `compileAll` from the scanned Modules.
  // N/A: numbers, cyclic, frozen and class-instance values, because only path strings are read.
});

/** What `moduleSpecifier`, written in `src/schemas/order.ts`, reaches with `user.ts` scanned. */
const resolveTarget = async (moduleSpecifier: string): Promise<unknown> => {
  const { directory, modules, mirroredPathByScannedPath } = await createDiskModules(
    { 'schemas/order.ts': 'export {};\n', 'schemas/user.ts': 'export const user = 1;\n' },
    { 'lib/helpers.ts': 'export const trim = 1;\n' },
  );
  const module = modules.get('schemas/order.ts')!;
  const target = module['resolveSpecifierTarget'](
    new Specifier(moduleSpecifier),
    module.moduleFile.getProject().getCompilerOptions(),
    mirroredPathByScannedPath,
  );
  return 'path' in target
    ? { kind: target.kind, path: path.relative(directory, target.path.absolutePath) }
    : target;
};

describe('Module.resolveSpecifierTarget', () => {
  it('is the mirrored module of a scanned file', async () => {
    expect(await resolveTarget('./user.js')).toStrictEqual({
      kind: SPECIFIER_TARGET_KIND.MIRRORED,
      path: '.pvl/schemas/user.ts',
    });
    expect(await resolveTarget('@/schemas/user')).toStrictEqual({
      kind: SPECIFIER_TARGET_KIND.MIRRORED,
      path: '.pvl/schemas/user.ts',
    });
  });

  it('is the original file of an unscanned one', async () => {
    expect(await resolveTarget('../lib/helpers.js')).toStrictEqual({
      kind: SPECIFIER_TARGET_KIND.REPOSITORY,
      path: 'src/lib/helpers.ts',
    });
  });

  it('is UNRESOLVED for a package, or no file at all', async () => {
    expect(await resolveTarget('@pcvl/schema')).toStrictEqual({
      kind: SPECIFIER_TARGET_KIND.UNRESOLVED,
    });
    expect(await resolveTarget('./missing.js')).toStrictEqual({
      kind: SPECIFIER_TARGET_KIND.UNRESOLVED,
    });
    expect(await resolveTarget('')).toStrictEqual({ kind: SPECIFIER_TARGET_KIND.UNRESOLVED });
  });

  // N/A: wrong types, `undefined` and `null`, because the options come from the application's parsed tsconfig.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because the map is keyed by path strings only.
});
