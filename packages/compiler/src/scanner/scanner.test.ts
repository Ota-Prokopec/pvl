import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Destination } from '../destination/destination.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import { Scanner } from './scanner.js';
import type { ScanPayload } from './types.js';

type Scan = { files: string[]; diagnostics: Array<{ code: string; file?: string }> };

/** `filePath` relative to `baseDirectory`, with `/` separators. */
const relativeTo = (baseDirectory: string, filePath: string): string =>
  path.relative(baseDirectory, filePath).split(path.sep).join('/');

/** What scanning `baseDirectory` with `include` finds, its paths relative to `baseDirectory`. */
const scan = async (
  baseDirectory: string,
  include: ReadonlyArray<string>,
  destination = 'gen',
): Promise<Scan> => {
  const { scannedFilePaths, diagnostics }: ScanPayload = await Scanner.scan({
    baseDirectory,
    include,
    destination: Destination.resolveDestination(baseDirectory, { destination }),
  });
  return {
    files: scannedFilePaths.map((filePath) => relativeTo(baseDirectory, filePath)),
    diagnostics: diagnostics.map(({ code, file }) =>
      file === undefined ? { code } : { code, file: relativeTo(baseDirectory, file) },
    ),
  };
};

describe('Scanner.scan', () => {
  it('finds every file a pattern matches, as sorted absolute paths', async () => {
    const baseDirectory = await createTemporaryDirectory({
      'src/b/c.ts': '',
      'src/a.ts': '',
      'lib/d.ts': '',
    });

    const { scannedFilePaths } = await Scanner.scan({
      baseDirectory,
      include: ['src/**/*.ts'],
      destination: Destination.resolveDestination(baseDirectory, { destination: 'gen' }),
    });

    expect(scannedFilePaths).toStrictEqual([
      path.join(baseDirectory, 'src/a.ts'),
      path.join(baseDirectory, 'src/b/c.ts'),
    ]);
  });

  it('lists a file two patterns match once', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'src/a.ts': '' });
    expect(await scan(baseDirectory, ['./src/*.ts', 'src/a.ts'])).toStrictEqual({
      files: ['src/a.ts'],
      diagnostics: [],
    });
  });

  it('drops a matched directory', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'src/a.ts': '', 'src/b/c.ts': '' });
    expect((await scan(baseDirectory, ['src/*'])).files).toStrictEqual(['src/a.ts']);
  });

  it('finds nothing, raising nothing, when no file matches', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'src/a.ts': '' });
    expect(await scan(baseDirectory, ['lib/*.ts'])).toStrictEqual({ files: [], diagnostics: [] });
  });

  it('finds nothing for an empty include', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'src/a.ts': '' });
    expect(await scan(baseDirectory, [])).toStrictEqual({ files: [], diagnostics: [] });
  });

  it('never enters node_modules, at any depth', async () => {
    const baseDirectory = await createTemporaryDirectory({
      'node_modules/pkg/index.ts': '',
      'src/node_modules/pkg/index.ts': '',
      'src/a.ts': '',
    });
    expect((await scan(baseDirectory, ['**/*.ts'])).files).toStrictEqual(['src/a.ts']);
  });

  it('never enters the destination or its sibling directories, raising DESTINATION_INSIDE_INCLUDE', async () => {
    const baseDirectory = await createTemporaryDirectory({
      'gen/a.ts': '',
      'gen.pvl-tmp/a.ts': '',
      'gen.pvl-old/a.ts': '',
      'src/a.ts': '',
    });
    expect(await scan(baseDirectory, ['**/*.ts'])).toStrictEqual({
      files: ['src/a.ts'],
      diagnostics: [{ code: DIAGNOSTIC_CODE.DESTINATION_INSIDE_INCLUDE, file: 'gen' }],
    });
  });

  it('raises DESTINATION_INSIDE_INCLUDE once per pattern reaching the destination, in their order', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'src/a.ts': '' });
    expect(
      (await scan(baseDirectory, ['src/**', 'lib/*.ts', 'src/gen/*.ts'], 'src/gen')).diagnostics,
    ).toStrictEqual([
      { code: DIAGNOSTIC_CODE.DESTINATION_INSIDE_INCLUDE, file: 'src/gen' },
      { code: DIAGNOSTIC_CODE.DESTINATION_INSIDE_INCLUDE, file: 'src/gen' },
    ]);
  });

  it('drops a matched file symlink, warning SYMLINK_SKIPPED on it', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'src/a.ts': '' });
    await fsPromises.symlink(
      path.join(baseDirectory, 'src/a.ts'),
      path.join(baseDirectory, 'src/linked.ts'),
    );
    expect(await scan(baseDirectory, ['src/*.ts'])).toStrictEqual({
      files: ['src/a.ts'],
      diagnostics: [{ code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED, file: 'src/linked.ts' }],
    });
  });

  it('drops a dangling symlink, warning SYMLINK_SKIPPED on it', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'src/a.ts': '' });
    await fsPromises.symlink(
      path.join(baseDirectory, 'src/missing.ts'),
      path.join(baseDirectory, 'src/dangling.ts'),
    );
    expect((await scan(baseDirectory, ['src/*.ts'])).diagnostics).toStrictEqual([
      { code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED, file: 'src/dangling.ts' },
    ]);
  });

  it('drops the files a pattern reaches through a symlinked directory, warning once on the directory', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'lib/a.ts': '', 'lib/b.ts': '' });
    await fsPromises.mkdir(path.join(baseDirectory, 'src'));
    await fsPromises.symlink(
      path.join(baseDirectory, 'lib'),
      path.join(baseDirectory, 'src/linked'),
    );

    expect(await scan(baseDirectory, ['src/linked/*.ts'])).toStrictEqual({
      files: [],
      diagnostics: [{ code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED, file: 'src/linked' }],
    });
  });

  it('sorts the SYMLINK_SKIPPED warnings by path, after DESTINATION_INSIDE_INCLUDE', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'a.ts': '' });
    await fsPromises.symlink(path.join(baseDirectory, 'a.ts'), path.join(baseDirectory, 'z.ts'));
    await fsPromises.symlink(path.join(baseDirectory, 'a.ts'), path.join(baseDirectory, 'b.ts'));

    expect((await scan(baseDirectory, ['*.ts', 'out/**'], 'out')).diagnostics).toStrictEqual([
      { code: DIAGNOSTIC_CODE.DESTINATION_INSIDE_INCLUDE, file: 'out' },
      { code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED, file: 'b.ts' },
      { code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED, file: 'z.ts' },
    ]);
  });

  it('finds files outside the base directory a `..` pattern reaches', async () => {
    const holder = await createTemporaryDirectory({ 'base/a.ts': '', 'shared/b.ts': '' });
    expect((await scan(path.join(holder, 'base'), ['../shared/*.ts'])).files).toStrictEqual([
      '../shared/b.ts',
    ]);
  });

  it('sorts files by code unit, upper case before lower', async () => {
    // Names that differ by more than case, as macOS's file system ignores case.
    const baseDirectory = await createTemporaryDirectory({ 'c.ts': '', 'B.ts': '', 'a.ts': '' });
    expect((await scan(baseDirectory, ['*.ts'], 'out')).files).toStrictEqual([
      'B.ts',
      'a.ts',
      'c.ts',
    ]);
  });

  it('finds files named `__proto__`, `constructor` and `0`', async () => {
    const baseDirectory = await createTemporaryDirectory({
      'src/__proto__.ts': '',
      'src/constructor.ts': '',
      'src/0.ts': '',
    });
    expect((await scan(baseDirectory, ['src/*.ts'])).files).toStrictEqual([
      'src/0.ts',
      'src/__proto__.ts',
      'src/constructor.ts',
    ]);
  });

  it('finds files with non-ASCII and long names', async () => {
    const long = 'a'.repeat(200);
    const baseDirectory = await createTemporaryDirectory({
      'src/složka/📁.ts': '',
      'src/שלום.ts': '',
      [`src/${long}.ts`]: '',
    });
    expect((await scan(baseDirectory, ['src/**/*.ts'])).files).toStrictEqual([
      `src/${long}.ts`,
      'src/složka/📁.ts',
      'src/שלום.ts',
    ]);
  });

  it('reads a frozen include', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'src/a.ts': '' });
    expect((await scan(baseDirectory, Object.freeze(['src/*.ts']))).files).toStrictEqual([
      'src/a.ts',
    ]);
  });

  // N/A: wrong types, `undefined` and `null`, because the scope is built by `runCompilation` from validated settings.
  // N/A: numbers, cyclic and class-instance values, because it reads only path strings and a resolved Destination.
});
