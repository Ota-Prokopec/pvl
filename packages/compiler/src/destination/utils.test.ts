import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import { GENERATED_MARKER_FILE_NAME } from './consts.js';
import {
  createDestinationUnwritableDiagnostic,
  isReplaceableDirectory,
  statOrUndefined,
} from './utils.js';

describe('statOrUndefined', () => {
  it('reads a directory', async () => {
    const directory = await createTemporaryDirectory();
    expect((await statOrUndefined(directory))?.isDirectory()).toBe(true);
  });

  it('reads a file', async () => {
    const directory = await createTemporaryDirectory({ 'notes.md': '' });
    expect((await statOrUndefined(path.join(directory, 'notes.md')))?.isFile()).toBe(true);
  });

  it('is undefined when nothing is there', async () => {
    const directory = await createTemporaryDirectory();
    expect(await statOrUndefined(path.join(directory, 'absent'))).toBeUndefined();
  });

  it('is undefined when a parent on the way is a file', async () => {
    const directory = await createTemporaryDirectory({ 'notes.md': '' });
    expect(await statOrUndefined(path.join(directory, 'notes.md', 'inner'))).toBeUndefined();
  });

  it('follows a symlink to what it points to, and is undefined for a dangling one', async () => {
    const directory = await createTemporaryDirectory({ 'target/a.ts': '' });
    await fsPromises.symlink(path.join(directory, 'target'), path.join(directory, 'linked'));
    await fsPromises.symlink(path.join(directory, 'missing'), path.join(directory, 'dangling'));
    expect((await statOrUndefined(path.join(directory, 'linked')))?.isDirectory()).toBe(true);
    expect(await statOrUndefined(path.join(directory, 'dangling'))).toBeUndefined();
  });

  it('is undefined for an empty path, which no file has', async () => {
    expect(await statOrUndefined('')).toBeUndefined();
  });

  it('reads non-ASCII names', async () => {
    const directory = await createTemporaryDirectory({ 'výstup/📁/שלום.ts': '' });
    expect((await statOrUndefined(path.join(directory, 'výstup/📁/שלום.ts')))?.isFile()).toBe(true);
  });

  it('is undefined for a name too long for the file system', async () => {
    const directory = await createTemporaryDirectory();
    expect(await statOrUndefined(path.join(directory, 'a'.repeat(10_000)))).toBeUndefined();
  });

  // N/A: wrong types, `undefined` and `null`, because `filePath` is typed `string` and is always a resolved Destination's path.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because it takes a path string.
});

describe('createDestinationUnwritableDiagnostic', () => {
  it('is a DESTINATION_UNWRITABLE error on the destination, naming the reason', () => {
    expect({
      ...createDestinationUnwritableDiagnostic('/repo/.pvl', 'it is a file'),
    }).toStrictEqual({
      code: DIAGNOSTIC_CODE.DESTINATION_UNWRITABLE,
      severity: SEVERITY.ERROR,
      message: "Can't write the Destination Directory to /repo/.pvl: it is a file.",
      file: '/repo/.pvl',
    });
  });

  it('writes an empty reason as it is', () => {
    expect(createDestinationUnwritableDiagnostic('/repo/.pvl', '').message).toBe(
      "Can't write the Destination Directory to /repo/.pvl: .",
    );
  });

  it('writes non-ASCII and very long paths and reasons as they are', () => {
    const reason = `přístup odepřen 📁 ${'x'.repeat(10_000)}`;
    const diagnostic = createDestinationUnwritableDiagnostic('/repo/výstup', reason);
    expect(diagnostic.message).toBe(
      `Can't write the Destination Directory to /repo/výstup: ${reason}.`,
    );
    expect(diagnostic.file).toBe('/repo/výstup');
  });

  // N/A: wrong types, `undefined` and `null`, because both parameters are typed `string`, the reason an `errorMessage`.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because it takes two strings.
});

describe('isReplaceableDirectory', () => {
  it('is true for an empty directory', async () => {
    expect(await isReplaceableDirectory(await createTemporaryDirectory())).toBe(true);
  });

  it('is true for a directory holding the marker, whatever else it holds', async () => {
    const directory = await createTemporaryDirectory({
      [GENERATED_MARKER_FILE_NAME]: '',
      'index.ts': '',
      'schemas/user.ts': '',
    });
    expect(await isReplaceableDirectory(directory)).toBe(true);
  });

  it('is false for a directory holding files but no marker', async () => {
    const directory = await createTemporaryDirectory({ 'index.ts': '', 'app.ts': '' });
    expect(await isReplaceableDirectory(directory)).toBe(false);
  });

  it('is false for a directory holding only an empty subdirectory', async () => {
    const directory = await createTemporaryDirectory();
    await fsPromises.mkdir(path.join(directory, 'empty'));
    expect(await isReplaceableDirectory(directory)).toBe(false);
  });

  it('is false for a marker only nested deeper, or named with another case', async () => {
    expect(
      await isReplaceableDirectory(
        await createTemporaryDirectory({ [`inner/${GENERATED_MARKER_FILE_NAME}`]: '' }),
      ),
    ).toBe(false);
    expect(
      await isReplaceableDirectory(
        await createTemporaryDirectory({ [`${GENERATED_MARKER_FILE_NAME}-x`]: '' }),
      ),
    ).toBe(false);
  });

  it('is true for a marker that is a directory, as only its name is read', async () => {
    const directory = await createTemporaryDirectory();
    await fsPromises.mkdir(path.join(directory, GENERATED_MARKER_FILE_NAME));
    expect(await isReplaceableDirectory(directory)).toBe(true);
  });

  it('is false for a directory holding only `__proto__`, `constructor` and `0`', async () => {
    // Computed, as a literal `__proto__:` would set the prototype rather than a key.
    const directory = await createTemporaryDirectory({ ['__proto__']: '', constructor: '', 0: '' });
    expect(await isReplaceableDirectory(directory)).toBe(false);
  });

  it('rejects for a path that is no directory', async () => {
    const directory = await createTemporaryDirectory({ 'notes.md': '' });
    await expect(isReplaceableDirectory(path.join(directory, 'notes.md'))).rejects.toThrow(
      /ENOTDIR/,
    );
    await expect(isReplaceableDirectory(path.join(directory, 'absent'))).rejects.toThrow(/ENOENT/);
  });

  // N/A: wrong types, `undefined` and `null`, because `directoryPath` is typed `string` and is always a directory `stat` just found.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because it takes a path string.
  // N/A: non-ASCII and very long strings, because only the marker's fixed ASCII name is looked for.
});
