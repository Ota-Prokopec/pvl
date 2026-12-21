import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import type { MirroredFile } from '../module/types.js';
import { createTemporaryDirectory, existsIn } from '../testing/temporaryDirectory.js';
import {
  DEFAULT_DESTINATION_GITIGNORE_TEXT,
  GENERATED_MARKER_FILE_NAME,
  GENERATED_MARKER_TEXT,
  GITIGNORE_FILE_NAME,
} from './consts.js';
import { Destination } from './destination.js';
import { writeDestination } from './writeDestination.js';

// Calls through to the real file system; a test makes one call fail once.
vi.mock(import('node:fs/promises'), { spy: true });

const { rename: realRename } = await vi.importActual<typeof fsPromises>('node:fs/promises');

const USER: MirroredFile = { relativePath: 'schemas/user.ts', text: 'export const user = 1;\n' };

/** Every file under `directory`, relative to it with `/` separators, sorted, mapped to its text. */
const readTree = async (directory: string): Promise<Record<string, string>> => {
  const entries = await fsPromises.readdir(directory, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile());
  const texts = await Promise.all(
    files.map(async (entry) => {
      const absolutePath = path.join(entry.parentPath, entry.name);
      return [
        path.relative(directory, absolutePath).split(path.sep).join('/'),
        await fsPromises.readFile(absolutePath, 'utf8'),
      ] as const;
    }),
  );
  return Object.fromEntries(texts.sort(([left], [right]) => (left < right ? -1 : 1)));
};

/** The Destination `destination` names in `baseDirectory`, the default `.pvl` when unset. */
const resolve = (baseDirectory: string, destination?: string): Destination =>
  Destination.resolveDestination(baseDirectory, { destination });

describe('writeDestination', () => {
  it('writes the mirrored files, the marker and, for the default destination, a `.gitignore`', async () => {
    const baseDirectory = await createTemporaryDirectory();
    const destination = resolve(baseDirectory);

    expect(await writeDestination({ destination, mirroredFiles: [USER] })).toStrictEqual({
      isWritten: true,
      diagnostics: [],
    });
    expect(await readTree(destination.absolutePath)).toStrictEqual({
      [GENERATED_MARKER_FILE_NAME]: GENERATED_MARKER_TEXT,
      [GITIGNORE_FILE_NAME]: DEFAULT_DESTINATION_GITIGNORE_TEXT,
      'schemas/user.ts': USER.text,
    });
  });

  it('writes no `.gitignore` into a destination that was set', async () => {
    const baseDirectory = await createTemporaryDirectory();
    const destination = resolve(baseDirectory, 'generated');

    await writeDestination({ destination, mirroredFiles: [USER] });

    expect(await readTree(destination.absolutePath)).toStrictEqual({
      [GENERATED_MARKER_FILE_NAME]: GENERATED_MARKER_TEXT,
      'schemas/user.ts': USER.text,
    });
  });

  it('writes only the marker and `.gitignore` when no file is mirrored', async () => {
    const baseDirectory = await createTemporaryDirectory();
    const destination = resolve(baseDirectory);

    expect((await writeDestination({ destination, mirroredFiles: [] })).isWritten).toBe(true);
    expect(Object.keys(await readTree(destination.absolutePath))).toStrictEqual([
      GITIGNORE_FILE_NAME,
      GENERATED_MARKER_FILE_NAME,
    ]);
  });

  it('replaces the previous destination whole, so a file no longer mirrored is gone', async () => {
    const baseDirectory = await createTemporaryDirectory({
      [`.pvl/${GENERATED_MARKER_FILE_NAME}`]: GENERATED_MARKER_TEXT,
      '.pvl/schemas/old.ts': 'export const old = 1;\n',
    });
    const destination = resolve(baseDirectory);

    await writeDestination({ destination, mirroredFiles: [USER] });

    expect(Object.keys(await readTree(destination.absolutePath))).toStrictEqual([
      GITIGNORE_FILE_NAME,
      GENERATED_MARKER_FILE_NAME,
      'schemas/user.ts',
    ]);
  });

  it('leaves neither sibling directory behind once written', async () => {
    const baseDirectory = await createTemporaryDirectory({ '.pvl/a.ts': '' });
    const destination = resolve(baseDirectory);

    await writeDestination({ destination, mirroredFiles: [USER] });

    expect(await fsPromises.readdir(baseDirectory)).toStrictEqual(['.pvl']);
  });

  it('replaces sibling directories a crashed run left behind', async () => {
    const baseDirectory = await createTemporaryDirectory({
      '.pvl.pvl-tmp/stale.ts': '',
      '.pvl.pvl-old/stale.ts': '',
    });
    const destination = resolve(baseDirectory);

    expect((await writeDestination({ destination, mirroredFiles: [USER] })).isWritten).toBe(true);
    expect(await fsPromises.readdir(baseDirectory)).toStrictEqual(['.pvl']);
    expect(await existsIn(destination.absolutePath, 'stale.ts')).toBe(false);
  });

  it('creates every parent directory a destination needs', async () => {
    const baseDirectory = await createTemporaryDirectory();
    const destination = resolve(baseDirectory, 'a/b/generated');

    expect((await writeDestination({ destination, mirroredFiles: [USER] })).isWritten).toBe(true);
    expect(await existsIn(baseDirectory, 'a/b/generated/schemas/user.ts')).toBe(true);
  });

  it('writes many files sharing directories, and files at many depths', async () => {
    const baseDirectory = await createTemporaryDirectory();
    const destination = resolve(baseDirectory, 'out');
    const mirroredFiles = [
      { relativePath: 'a.ts', text: 'a' },
      { relativePath: 'x/b.ts', text: 'b' },
      { relativePath: 'x/c.ts', text: 'c' },
      { relativePath: 'x/y/z/d.ts', text: 'd' },
    ];

    await writeDestination({ destination, mirroredFiles });

    expect(await readTree(destination.absolutePath)).toStrictEqual({
      [GENERATED_MARKER_FILE_NAME]: GENERATED_MARKER_TEXT,
      'a.ts': 'a',
      'x/b.ts': 'b',
      'x/c.ts': 'c',
      'x/y/z/d.ts': 'd',
    });
  });

  it('writes an empty file, non-ASCII names and text, and a very long text as given', async () => {
    const baseDirectory = await createTemporaryDirectory();
    const destination = resolve(baseDirectory, 'out');
    const long = `// ${'é📁'.repeat(50_000)}\n`;

    await writeDestination({
      destination,
      mirroredFiles: [
        { relativePath: 'empty.ts', text: '' },
        { relativePath: 'složka/📁/שלום.ts', text: "export const s = 'žluť 📁 שלום';\n" },
        { relativePath: 'long.ts', text: long },
      ],
    });

    expect(await readTree(destination.absolutePath)).toMatchObject({
      'empty.ts': '',
      'složka/📁/שלום.ts': "export const s = 'žluť 📁 שלום';\n",
      'long.ts': long,
    });
  });

  it('writes files named `__proto__`, `constructor` and `0` as any other', async () => {
    const baseDirectory = await createTemporaryDirectory();
    const destination = resolve(baseDirectory, 'out');

    await writeDestination({
      destination,
      mirroredFiles: [
        { relativePath: '__proto__.ts', text: 'p' },
        { relativePath: 'constructor/0.ts', text: 'c' },
      ],
    });

    expect(await existsIn(destination.absolutePath, '__proto__.ts')).toBe(true);
    expect(await existsIn(destination.absolutePath, 'constructor/0.ts')).toBe(true);
  });

  it('writes from a frozen list of mirrored files', async () => {
    const baseDirectory = await createTemporaryDirectory();
    const destination = resolve(baseDirectory, 'out');

    expect(
      (await writeDestination({ destination, mirroredFiles: Object.freeze([Object.freeze(USER)]) }))
        .isWritten,
    ).toBe(true);
  });

  it('reports DESTINATION_UNWRITABLE, writing nothing, when a parent is a file', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'notes.md': 'notes' });
    const destination = resolve(baseDirectory, 'notes.md/out');

    const { isWritten, diagnostics } = await writeDestination({
      destination,
      mirroredFiles: [USER],
    });

    expect(isWritten).toBe(false);
    expect(diagnostics.map((diagnostic) => ({ ...diagnostic, message: undefined }))).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.DESTINATION_UNWRITABLE,
        severity: SEVERITY.ERROR,
        message: undefined,
        file: destination.absolutePath,
      },
    ]);
    expect(diagnostics[0]?.message).toMatch(
      new RegExp(`^Can't write the Destination Directory to ${destination.absolutePath}: ENOTDIR`),
    );
    expect(await fsPromises.readFile(path.join(baseDirectory, 'notes.md'), 'utf8')).toBe('notes');
  });

  it('reports DESTINATION_UNWRITABLE and keeps the previous destination when a mirrored file collides with a directory', async () => {
    const baseDirectory = await createTemporaryDirectory({
      [`.pvl/${GENERATED_MARKER_FILE_NAME}`]: GENERATED_MARKER_TEXT,
      '.pvl/previous.ts': 'previous',
    });
    const destination = resolve(baseDirectory);

    const { isWritten, diagnostics } = await writeDestination({
      destination,
      mirroredFiles: [
        { relativePath: 'x', text: 'a file' },
        { relativePath: 'x/y.ts', text: 'under x' },
      ],
    });

    expect(isWritten).toBe(false);
    expect(diagnostics.map(({ code }) => code)).toStrictEqual([
      DIAGNOSTIC_CODE.DESTINATION_UNWRITABLE,
    ]);
    expect(await readTree(destination.absolutePath)).toStrictEqual({
      [GENERATED_MARKER_FILE_NAME]: GENERATED_MARKER_TEXT,
      'previous.ts': 'previous',
    });
    expect((await fsPromises.readdir(baseDirectory)).sort()).toStrictEqual(['.pvl']);
  });

  it('puts the previous destination back when the new one fails to move into place', async () => {
    const baseDirectory = await createTemporaryDirectory({
      [`.pvl/${GENERATED_MARKER_FILE_NAME}`]: GENERATED_MARKER_TEXT,
      '.pvl/previous.ts': 'previous',
    });
    const destination = resolve(baseDirectory);
    // The previous destination moves aside; the new one then fails to move in.
    vi.mocked(fsPromises.rename)
      .mockImplementationOnce(realRename)
      .mockRejectedValueOnce(new Error('EBUSY: resource busy'));

    expect(await writeDestination({ destination, mirroredFiles: [USER] })).toMatchObject({
      isWritten: false,
      diagnostics: [
        {
          code: DIAGNOSTIC_CODE.DESTINATION_UNWRITABLE,
          message: `Can't write the Destination Directory to ${destination.absolutePath}: EBUSY: resource busy.`,
        },
      ],
    });
    expect(await readTree(destination.absolutePath)).toStrictEqual({
      [GENERATED_MARKER_FILE_NAME]: GENERATED_MARKER_TEXT,
      'previous.ts': 'previous',
    });
    expect(await fsPromises.readdir(baseDirectory)).toStrictEqual(['.pvl']);
  });

  it('leaves no destination when there was none and the new one fails to move into place', async () => {
    const baseDirectory = await createTemporaryDirectory();
    const destination = resolve(baseDirectory);
    vi.mocked(fsPromises.rename).mockRejectedValueOnce(new Error('EBUSY: resource busy'));

    expect((await writeDestination({ destination, mirroredFiles: [USER] })).isWritten).toBe(false);
    expect(await fsPromises.readdir(baseDirectory)).toStrictEqual([]);
  });

  it('rejects when putting the previous destination back fails too', async () => {
    // Reported, not fixed: the doc says it never throws, but this second failure escapes.
    const baseDirectory = await createTemporaryDirectory({ '.pvl/previous.ts': '' });
    const destination = resolve(baseDirectory);
    vi.mocked(fsPromises.rename)
      .mockImplementationOnce(realRename)
      .mockRejectedValueOnce(new Error('EBUSY: resource busy'))
      .mockRejectedValueOnce(new Error('EPERM: operation not permitted'));

    await expect(writeDestination({ destination, mirroredFiles: [USER] })).rejects.toThrow(
      'EPERM: operation not permitted',
    );
  });

  // N/A: wrong types, `undefined` and `null`, because both arguments are built by the run: a resolved Destination and the compiled modules.
  // N/A: numbers, because nothing numeric is read.
  // N/A: cyclic objects and class instances as files, because a MirroredFile is plain data `Module.compile` returns.
});
