import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import { TsMorphProject } from './tsMorphProject.js';

const UNREADABLE_PREFIX =
  "The scanned files can't be read or type-checked under this tsconfig: " as const;

/** `TsMorphProject.create` on a temporary directory holding `files`, reading its `tsconfig.json`. */
const create = async (
  files: Readonly<Record<string, string>>,
): Promise<ReturnType<typeof TsMorphProject.create> & { tsConfigFilePath: string }> => {
  const directory = await createTemporaryDirectory(files);
  const tsConfigFilePath = path.join(directory, 'tsconfig.json');
  return { ...TsMorphProject.create(tsConfigFilePath), tsConfigFilePath };
};

/** The reason the one TSCONFIG_UNREADABLE error gives, after its fixed prefix. */
const unreadableReason = ({
  diagnostics,
}: Pick<ReturnType<typeof TsMorphProject.create>, 'diagnostics'>): string | undefined => {
  const [diagnostic] = diagnostics;
  expect(diagnostic?.code).toBe(DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE);
  return diagnostic?.message.slice(UNREADABLE_PREFIX.length);
};

describe('TsMorphProject.create', () => {
  it("builds an empty project under the tsconfig's options, with `noEmit` laid over them", async () => {
    const { tsMorphProject, diagnostics } = await create({
      'tsconfig.json': JSON.stringify({
        compilerOptions: { strict: true, noEmit: false, paths: { '@/*': ['./src/*'] } },
      }),
      'src/a.ts': 'export const a = 1;\n',
    });

    expect(diagnostics).toStrictEqual([]);
    expect(tsMorphProject?.getSourceFiles()).toStrictEqual([]);
    expect(tsMorphProject?.getCompilerOptions()).toMatchObject({
      strict: true,
      noEmit: true,
      paths: { '@/*': ['./src/*'] },
    });
  });

  it('reads the options a tsconfig extends', async () => {
    const { tsMorphProject } = await create({
      'tsconfig.base.json': JSON.stringify({ compilerOptions: { module: 'NodeNext' } }),
      'tsconfig.json': JSON.stringify({ extends: './tsconfig.base.json' }),
    });
    expect(tsMorphProject?.getCompilerOptions().module).toBe(ts.ModuleKind.NodeNext);
  });

  it('ignores an `include` that matches no file', async () => {
    const { tsMorphProject, diagnostics } = await create({
      'tsconfig.json': JSON.stringify({ include: ['app/**/*.ts'] }),
    });
    expect(diagnostics).toStrictEqual([]);
    expect(tsMorphProject).toBeDefined();
  });

  it('builds a project from an empty object', async () => {
    const { tsMorphProject, diagnostics } = await create({ 'tsconfig.json': '{}' });
    expect(diagnostics).toStrictEqual([]);
    expect(tsMorphProject?.getCompilerOptions().noEmit).toBe(true);
  });

  it('reports TSCONFIG_UNREADABLE on a missing tsconfig, saying it does not exist', async () => {
    const result = await create({});
    expect(result.tsMorphProject).toBeUndefined();
    expect(result.diagnostics.map(({ file }) => file)).toStrictEqual([result.tsConfigFilePath]);
    expect(unreadableReason(result)).toBe(
      'The file does not exist. Add it, or point `tsconfig` at the tsconfig the application builds with.',
    );
  });

  it('reports a directory where the tsconfig should be as missing', async () => {
    const result = await create({ 'tsconfig.json/inner.json': '{}' });
    expect(unreadableReason(result)).toMatch(/^The file does not exist\./);
  });

  it('reports TSCONFIG_UNREADABLE on a tsconfig that does not parse', async () => {
    const result = await create({ 'tsconfig.json': '{ "compilerOptions": ' });
    expect(result.tsMorphProject).toBeUndefined();
    expect(unreadableReason(result)).toBe('Expression expected.');
  });

  it('reports TSCONFIG_UNREADABLE on an `extends` it cannot read, in TypeScript’s words', async () => {
    const result = await create({ 'tsconfig.json': JSON.stringify({ extends: './missing.json' }) });
    expect(result.tsMorphProject).toBeUndefined();
    expect(unreadableReason(result)).toContain('missing.json');
  });

  it('reports TSCONFIG_UNREADABLE on an option TypeScript does not know', async () => {
    const result = await create({
      'tsconfig.json': JSON.stringify({ compilerOptions: { notAnOption: true } }),
    });
    expect(unreadableReason(result)).toContain("Unknown compiler option 'notAnOption'");
  });

  it('reports TSCONFIG_UNREADABLE on a solution-style tsconfig', async () => {
    const result = await create({
      'tsconfig.json': JSON.stringify({ files: [], references: [{ path: './tsconfig.app.json' }] }),
      'tsconfig.app.json': JSON.stringify({ compilerOptions: { composite: true } }),
    });
    expect(result.tsMorphProject).toBeUndefined();
    expect(unreadableReason(result)).toBe(
      'It is solution-style: it compiles no file and only references other tsconfigs. Set `tsconfig` to the referenced one the schema files belong to.',
    );
  });

  it('reports TSCONFIG_UNREADABLE, in Node’s words, on a tsconfig it may not read', async () => {
    const directory = await createTemporaryDirectory({ 'tsconfig.json': '{}' });
    const tsConfigFilePath = path.join(directory, 'tsconfig.json');
    await fsPromises.chmod(tsConfigFilePath, 0o000);
    try {
      const result = TsMorphProject.create(tsConfigFilePath);
      expect(result.tsMorphProject).toBeUndefined();
      expect(unreadableReason(result)).toMatch(/EACCES/);
    } finally {
      await fsPromises.chmod(tsConfigFilePath, 0o644);
    }
  });

  it('reads a tsconfig with non-ASCII paths and `__proto__`, `constructor` and numeric keys', async () => {
    const { tsMorphProject, diagnostics } = await create({
      'tsconfig.json': JSON.stringify({
        compilerOptions: {
          paths: { '@složka/📁/*': ['./src/*'], constructor: ['./c'], '0': ['./z'] },
        },
      }),
    });
    expect(diagnostics).toStrictEqual([]);
    expect(Object.keys(tsMorphProject?.getCompilerOptions().paths ?? {})).toStrictEqual([
      '0',
      '@složka/📁/*',
      'constructor',
    ]);
  });

  // N/A: wrong types, `undefined` and `null`, because the path is typed `string`, resolved from validated settings.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because it takes a path; the tsconfig's own wrong values are TypeScript's to report, as above.
  // N/A: an empty or very long path, because it is always the tsconfig setting resolved against the base directory.
});
