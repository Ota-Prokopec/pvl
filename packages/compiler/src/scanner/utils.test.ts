import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Destination } from '../destination/destination.js';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import {
  createDestinationInsideIncludeDiagnostic,
  createNoInputFilesDiagnostic,
  createSymlinkSkippedDiagnostic,
  findLinkedDirectory,
  findPatternsMatchingPath,
} from './utils.js';

describe('findPatternsMatchingPath', () => {
  it('keeps a pattern that could match something inside the path', () => {
    expect(findPatternsMatchingPath(['src/**/*.ts', 'lib/*.ts'], 'src/compiled')).toStrictEqual([
      'src/**/*.ts',
    ]);
  });

  it('keeps a pattern that matches the path itself', () => {
    expect(findPatternsMatchingPath(['gen'], 'gen')).toStrictEqual(['gen']);
    expect(findPatternsMatchingPath(['*'], 'gen')).toStrictEqual(['*']);
  });

  it('keeps a pattern reaching up out of the base', () => {
    expect(findPatternsMatchingPath(['../shared/**'], '../shared/out')).toStrictEqual([
      '../shared/**',
    ]);
  });

  it('drops a pattern that reaches elsewhere', () => {
    expect(findPatternsMatchingPath(['src/schemas/**/*.ts'], '.pvl')).toStrictEqual([]);
  });

  it('normalizes `./` off a pattern, so `./src/**` matches as `src/**`', () => {
    expect(findPatternsMatchingPath(['./src/**'], 'src/compiled')).toStrictEqual(['./src/**']);
  });

  it('normalizes `..` inside a pattern', () => {
    expect(findPatternsMatchingPath(['lib/../src/**'], 'src/out')).toStrictEqual(['lib/../src/**']);
  });

  it('keeps every matching pattern, in the given order, duplicates included', () => {
    expect(findPatternsMatchingPath(['**', 'src/**', '**'], 'src/out')).toStrictEqual([
      '**',
      'src/**',
      '**',
    ]);
  });

  it('matches a dot directory only through a pattern that names it', () => {
    expect(findPatternsMatchingPath(['**/*.ts', '*'], '.pvl')).toStrictEqual([]);
    expect(findPatternsMatchingPath(['.pvl/**'], '.pvl')).toStrictEqual(['.pvl/**']);
  });

  it('returns nothing for no patterns', () => {
    expect(findPatternsMatchingPath([], 'src/out')).toStrictEqual([]);
  });

  it('reads an empty pattern as `.`, which matches nothing below the base', () => {
    expect(findPatternsMatchingPath([''], 'src/out')).toStrictEqual([]);
  });

  it('matches against an empty path, the base itself', () => {
    expect(findPatternsMatchingPath(['src/**'], '')).toStrictEqual([]);
  });

  it('matches `__proto__`, `constructor` and numeric names', () => {
    expect(
      findPatternsMatchingPath(['__proto__/**', 'constructor/**', '0/**'], 'constructor/out'),
    ).toStrictEqual(['constructor/**']);
  });

  it('matches non-ASCII and very long names', () => {
    const long = 'a'.repeat(10_000);
    expect(findPatternsMatchingPath(['složka/📁/**'], 'složka/📁/out')).toStrictEqual([
      'složka/📁/**',
    ]);
    expect(findPatternsMatchingPath([`${long}/**`], `${long}/out`)).toStrictEqual([`${long}/**`]);
  });

  it('reads from a frozen list', () => {
    expect(findPatternsMatchingPath(Object.freeze(['src/**']), 'src/out')).toStrictEqual([
      'src/**',
    ]);
  });

  // N/A: wrong types, `undefined` and `null`, because `include` was validated by the config's schema and the path is a Destination's.
  // N/A: numbers, cyclic and class-instance values, because it takes strings.
});

describe('findLinkedDirectory', () => {
  it('finds the symlinked directory on the way down', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'lib/deep/a.ts': '' });
    await fsPromises.mkdir(path.join(baseDirectory, 'src'));
    await fsPromises.symlink(
      path.join(baseDirectory, 'lib'),
      path.join(baseDirectory, 'src/linked'),
    );

    expect(
      await findLinkedDirectory(baseDirectory, path.join(baseDirectory, 'src/linked/deep')),
    ).toBe(path.join(baseDirectory, 'src/linked'));
  });

  it('finds the first of two symlinks on the way', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'lib/inner/a.ts': '' });
    await fsPromises.symlink(path.join(baseDirectory, 'lib'), path.join(baseDirectory, 'outer'));
    await fsPromises.symlink(
      path.join(baseDirectory, 'lib/inner'),
      path.join(baseDirectory, 'lib/linkedInner'),
    );

    expect(
      await findLinkedDirectory(baseDirectory, path.join(baseDirectory, 'outer/linkedInner')),
    ).toBe(path.join(baseDirectory, 'outer'));
  });

  it('is undefined when no directory on the way is a symlink', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'src/schemas/a.ts': '' });
    expect(
      await findLinkedDirectory(baseDirectory, path.join(baseDirectory, 'src/schemas')),
    ).toBeUndefined();
  });

  it('is undefined for the base directory itself', async () => {
    const baseDirectory = await createTemporaryDirectory();
    expect(await findLinkedDirectory(baseDirectory, baseDirectory)).toBeUndefined();
  });

  it('never reads the base directory itself as a symlink on the way', async () => {
    const realDirectory = await createTemporaryDirectory({ 'src/a.ts': '' });
    const holder = await createTemporaryDirectory();
    const linkedBase = path.join(holder, 'linkedBase');
    await fsPromises.symlink(realDirectory, linkedBase);

    expect(await findLinkedDirectory(linkedBase, path.join(linkedBase, 'src'))).toBeUndefined();
  });

  it('follows no symlink on a `..` step up out of the base', async () => {
    const holder = await createTemporaryDirectory({ 'base/a.ts': '', 'lib/b.ts': '' });
    const baseDirectory = path.join(holder, 'base');

    expect(await findLinkedDirectory(baseDirectory, path.join(holder, 'lib'))).toBeUndefined();
  });

  it('finds a symlink below a `..` step', async () => {
    const holder = await createTemporaryDirectory({ 'base/a.ts': '', 'lib/b.ts': '' });
    await fsPromises.symlink(path.join(holder, 'lib'), path.join(holder, 'linkedLib'));

    expect(
      await findLinkedDirectory(path.join(holder, 'base'), path.join(holder, 'linkedLib')),
    ).toBe(path.join(holder, 'linkedLib'));
  });

  it('finds a dangling symlink, reading the link rather than its target', async () => {
    const baseDirectory = await createTemporaryDirectory();
    await fsPromises.symlink(
      path.join(baseDirectory, 'missing'),
      path.join(baseDirectory, 'dangling'),
    );

    expect(await findLinkedDirectory(baseDirectory, path.join(baseDirectory, 'dangling/x'))).toBe(
      path.join(baseDirectory, 'dangling'),
    );
  });

  it('rejects when a directory on the way does not exist', async () => {
    const baseDirectory = await createTemporaryDirectory();
    await expect(
      findLinkedDirectory(baseDirectory, path.join(baseDirectory, 'absent/x')),
    ).rejects.toThrow(/ENOENT/);
  });

  it('reads non-ASCII and `__proto__`, `constructor` and numeric names', async () => {
    const baseDirectory = await createTemporaryDirectory({ 'lib/a.ts': '' });
    await fsPromises.mkdir(path.join(baseDirectory, 'složka/__proto__/constructor'), {
      recursive: true,
    });
    await fsPromises.symlink(
      path.join(baseDirectory, 'lib'),
      path.join(baseDirectory, 'složka/__proto__/constructor/0'),
    );

    expect(
      await findLinkedDirectory(
        baseDirectory,
        path.join(baseDirectory, 'složka/__proto__/constructor/0'),
      ),
    ).toBe(path.join(baseDirectory, 'složka/__proto__/constructor/0'));
  });

  // N/A: wrong types, `undefined` and `null`, because both are typed `string`: the base directory and a path `fs.glob` matched under it.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because it takes path strings.
  // N/A: an empty or very long path, because both come from `fs.glob` matching a file that exists.
});

describe('createDestinationInsideIncludeDiagnostic', () => {
  const destination = Destination.resolveDestination('/repo', { destination: 'src/compiled' });

  it('is a DESTINATION_INSIDE_INCLUDE error on the destination, naming the pattern', () => {
    expect({
      ...createDestinationInsideIncludeDiagnostic(destination, 'src/**/*.ts'),
    }).toStrictEqual({
      code: DIAGNOSTIC_CODE.DESTINATION_INSIDE_INCLUDE,
      severity: SEVERITY.ERROR,
      message:
        'The destination src/compiled matches the include pattern `src/**/*.ts`, so the compiler would read its own output. Move the destination out of it, or narrow include.',
      file: '/repo/src/compiled',
    });
  });

  it('writes an empty, non-ASCII or very long pattern as given', () => {
    expect(createDestinationInsideIncludeDiagnostic(destination, '').message).toContain(
      'pattern ``,',
    );
    const long = `složka/📁/${'a'.repeat(10_000)}/**`;
    expect(createDestinationInsideIncludeDiagnostic(destination, long).message).toContain(
      `pattern \`${long}\``,
    );
  });

  // N/A: wrong types, `undefined` and `null`, because both are typed: a resolved Destination and an `include` pattern.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because only two strings are written.
});

describe('createNoInputFilesDiagnostic', () => {
  it('is a NO_INPUT_FILES error naming every pattern, on no file', () => {
    expect({ ...createNoInputFilesDiagnostic(['src/*.ts', 'lib/*.ts']) }).toStrictEqual({
      code: DIAGNOSTIC_CODE.NO_INPUT_FILES,
      severity: SEVERITY.ERROR,
      message: 'include matched no file: `src/*.ts`, `lib/*.ts`.',
    });
  });

  it('names one pattern alone', () => {
    expect(createNoInputFilesDiagnostic(['src/*.ts']).message).toBe(
      'include matched no file: `src/*.ts`.',
    );
  });

  it('names nothing for an empty include', () => {
    expect(createNoInputFilesDiagnostic([]).message).toBe('include matched no file: .');
  });

  it('writes empty, non-ASCII and very long patterns as given', () => {
    const long = 'a'.repeat(10_000);
    expect(createNoInputFilesDiagnostic(['', 'složka/📁/*.ts', long]).message).toBe(
      `include matched no file: \`\`, \`složka/📁/*.ts\`, \`${long}\`.`,
    );
  });

  it('reads a frozen include', () => {
    expect(createNoInputFilesDiagnostic(Object.freeze(['a'])).message).toBe(
      'include matched no file: `a`.',
    );
  });

  // N/A: wrong types, `undefined` and `null`, because `include` was validated by the config's schema.
  // N/A: numbers, object keys, cyclic and class-instance values, because it takes a list of strings.
});

describe('createSymlinkSkippedDiagnostic', () => {
  it('is a SYMLINK_SKIPPED warning on the symlink', () => {
    expect({ ...createSymlinkSkippedDiagnostic('/repo/src/schemas/linked.ts') }).toStrictEqual({
      code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED,
      severity: SEVERITY.WARNING,
      message:
        "This path is a symlink, which the compiler doesn't follow, so nothing reached through it is mirrored or compiled. A Schema exported from a file it leads to can still be imported into a scanned file and nested in a Schema there.",
      file: '/repo/src/schemas/linked.ts',
    });
  });

  it('names a non-ASCII or very long path as given', () => {
    const long = `/repo/složka/📁/${'a'.repeat(10_000)}`;
    expect(createSymlinkSkippedDiagnostic(long).file).toBe(long);
  });

  // N/A: wrong types, `undefined` and `null`, because `symlinkPath` is typed `string`, a path the scan found.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because it takes a path string.
  // N/A: an empty path, because every symlink the scan reports has one.
});
