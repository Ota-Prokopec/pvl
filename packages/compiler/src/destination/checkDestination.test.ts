import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import { checkDestination } from './checkDestination.js';
import { GENERATED_MARKER_FILE_NAME } from './consts.js';

/** Each diagnostic as a plain object, so `toStrictEqual` compares its fields alone. */
const plain = (diagnostics: ReadonlyArray<Diagnostic>): object[] =>
  diagnostics.map((diagnostic) => ({ ...diagnostic }));

describe('checkDestination', () => {
  it('reports nothing for an absent destination', async () => {
    const directory = await createTemporaryDirectory();
    expect(await checkDestination(path.join(directory, '.pvl'))).toStrictEqual([]);
  });

  it('reports nothing for an absent destination whose parents are absent too', async () => {
    const directory = await createTemporaryDirectory();
    expect(await checkDestination(path.join(directory, 'a/b/.pvl'))).toStrictEqual([]);
  });

  it('reports nothing for an empty directory', async () => {
    expect(await checkDestination(await createTemporaryDirectory())).toStrictEqual([]);
  });

  it('reports nothing for a directory a previous run wrote', async () => {
    const directory = await createTemporaryDirectory({
      [GENERATED_MARKER_FILE_NAME]: '',
      'schemas/user.ts': '',
    });
    expect(await checkDestination(directory)).toStrictEqual([]);
  });

  it('reports DESTINATION_NOT_EMPTY for a directory holding files but no marker', async () => {
    const directory = await createTemporaryDirectory({ 'index.ts': '' });
    expect(plain(await checkDestination(directory))).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.DESTINATION_NOT_EMPTY,
        severity: SEVERITY.ERROR,
        message: `${directory} holds files the compiler didn't write, so it won't be replaced. Point destination at a new or empty directory.`,
        file: directory,
      },
    ]);
  });

  it('reports DESTINATION_UNWRITABLE for a file', async () => {
    const directory = await createTemporaryDirectory({ 'notes.md': 'notes' });
    const filePath = path.join(directory, 'notes.md');
    expect(plain(await checkDestination(filePath))).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.DESTINATION_UNWRITABLE,
        severity: SEVERITY.ERROR,
        message: `Can't write the Destination Directory to ${filePath}: it is a file, and destination names a directory.`,
        file: filePath,
      },
    ]);
  });

  it('reads a symlink to a directory as that directory', async () => {
    const directory = await createTemporaryDirectory({ 'target/index.ts': '' });
    const linkPath = path.join(directory, 'linked');
    await fsPromises.symlink(path.join(directory, 'target'), linkPath);
    expect((await checkDestination(linkPath)).map(({ code }) => code)).toStrictEqual([
      DIAGNOSTIC_CODE.DESTINATION_NOT_EMPTY,
    ]);
  });

  it('leaves a parent that is a file to the writer, reporting nothing', async () => {
    const directory = await createTemporaryDirectory({ 'notes.md': '' });
    expect(await checkDestination(path.join(directory, 'notes.md', '.pvl'))).toStrictEqual([]);
  });

  it('rejects with EACCES for a directory it may not list', async () => {
    // Reported, not fixed: this escapes the run as INTERNAL_ERROR rather than a diagnostic.
    const directory = await createTemporaryDirectory({ 'locked/index.ts': '' });
    const lockedPath = path.join(directory, 'locked');
    await fsPromises.chmod(lockedPath, 0o000);
    try {
      await expect(checkDestination(lockedPath)).rejects.toThrow(/EACCES/);
    } finally {
      await fsPromises.chmod(lockedPath, 0o755);
    }
  });

  it('reports nothing for a non-ASCII or very long absent path', async () => {
    const directory = await createTemporaryDirectory();
    expect(await checkDestination(path.join(directory, 'výstup/📁/שלום'))).toStrictEqual([]);
    expect(await checkDestination(path.join(directory, 'a'.repeat(10_000)))).toStrictEqual([]);
  });

  it('reports DESTINATION_NOT_EMPTY for a directory holding `__proto__`, `constructor` and `0`', async () => {
    // Computed, as a literal `__proto__:` would set the prototype rather than a key.
    const directory = await createTemporaryDirectory({ ['__proto__']: '', constructor: '', 0: '' });
    expect((await checkDestination(directory)).map(({ code }) => code)).toStrictEqual([
      DIAGNOSTIC_CODE.DESTINATION_NOT_EMPTY,
    ]);
  });

  // N/A: wrong types, `undefined` and `null`, because `absoluteDestinationPath` is typed `string` and is always a resolved Destination's path.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because it takes a path string.
  // N/A: an empty path, because a resolved Destination's path is absolute.
});
