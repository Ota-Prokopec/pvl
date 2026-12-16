import * as path from 'node:path';
import { Project } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { Destination } from '../destination/destination.js';
import { Module } from '../module/module.js';
import type { ScannedPath } from '../scanner/types.js';
import { findMarkedToCompileSchemas, type ModuleCompilation } from '../schemas/readSchema.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import { compileAll } from './compileAll.js';

/**
 * The compilations of `scanned`, each a path under the Root Directory `src`
 * of a temporary directory that also holds `others`, which aren't scanned.
 * On disk, as the mirror resolves module specifiers through the real file system.
 */
const compile = async (
  scanned: Readonly<Record<string, string>>,
  others: Readonly<Record<string, string>> = {},
): Promise<ModuleCompilation[]> => {
  const files = Object.fromEntries(
    Object.entries({ ...scanned, ...others }).map(([filePath, text]) => [`src/${filePath}`, text]),
  );
  const baseDirectory = await createTemporaryDirectory(files);
  const rootDirectory = path.join(baseDirectory, 'src');
  const tsMorphProject = new Project();
  const destination = Destination.resolveDestination(baseDirectory, { destination: undefined });
  return Object.keys(scanned).map((filePath) =>
    findMarkedToCompileSchemas(
      new Module({
        scannedFilePath: path.join(rootDirectory, filePath) as ScannedPath,
        tsMorphProject,
        rootDirectory,
        destination,
      }),
    ),
  );
};

/** The text a mirrored file holds after its `@generated` header. */
const body = (text: string | undefined): string | undefined => text?.slice(text.indexOf('\n') + 1);

describe('compileAll', () => {
  it('mirrors each scanned module at its path under the Root Directory, behind the generated header', async () => {
    const files = compileAll(await compile({ 'schemas/user.ts': 'export const user = 1;\n' }));

    expect(files.map(({ relativePath }) => relativePath)).toEqual(['schemas/user.ts']);
    expect(files[0]?.text).toMatch(/^\/\/.*@generated/);
    expect(body(files[0]?.text)).toBe('export const user = 1;\n');
  });

  it('sorts the files by path, code unit by code unit, whatever order they were scanned in', async () => {
    const files = compileAll(
      await compile({
        'schemas/user.ts': 'export const user = 1;\n',
        'schemas/order.ts': 'export const order = 1;\n',
        'a.ts': 'export const a = 1;\n',
        'schemas/Zeta.ts': 'export const zeta = 1;\n',
      }),
    );

    expect(files.map(({ relativePath }) => relativePath)).toEqual([
      'a.ts',
      'schemas/Zeta.ts',
      'schemas/order.ts',
      'schemas/user.ts',
    ]);
  });

  it('keeps an import of another scanned module pointing at its mirror', async () => {
    const files = compileAll(
      await compile({
        'schemas/user.ts': "import { tag } from './tag.js';\nexport const user = tag;\n",
        'schemas/tag.ts': 'export const tag = 1;\n',
      }),
    );

    expect(
      body(files.find(({ relativePath }) => relativePath === 'schemas/user.ts')?.text),
    ).toContain("from './tag.js'");
  });

  it('points an import of a module that was not scanned back at the source', async () => {
    const files = compileAll(
      await compile(
        { 'schemas/user.ts': "import { tag } from './tag.js';\nexport const user = tag;\n" },
        { 'schemas/tag.ts': 'export const tag = 1;\n' },
      ),
    );

    expect(body(files[0]?.text)).toContain("from '../../src/schemas/tag.js'");
  });

  it('compiles a Marked-to-Compile Schema into its Compiled Schema', async () => {
    const files = compileAll(
      await compile({
        'schemas/user.ts':
          "import { pvl } from '@pcvl/schema';\nexport const name = pvl.compile(pvl.string());\n",
      }),
    );

    expect(body(files[0]?.text)).not.toContain('pvl.compile(');
  });

  it('returns no file for no compilation', () => {
    expect(compileAll([])).toEqual([]);
  });

  it('keeps non-ASCII and very long paths', async () => {
    const long = 'a'.repeat(200);
    const files = compileAll(
      await compile({
        'schémata/uživatel.ts': 'export const u = 1;\n',
        [`${long}.ts`]: 'export const l = 1;\n',
      }),
    );

    expect(files.map(({ relativePath }) => relativePath)).toEqual([
      `${long}.ts`,
      'schémata/uživatel.ts',
    ]);
  });

  it('reads a frozen array of compilations', async () => {
    expect(
      compileAll(Object.freeze(await compile({ 'a.ts': 'export const a = 1;\n' }))),
    ).toHaveLength(1);
  });

  // N/A: wrong types, `undefined` and `null`, because the compilations are typed and built by `runCompilation`.
  // N/A: numbers, special keys, cyclic and class-instance objects, because it takes only an array of compilations, each read through its typed fields.
});
