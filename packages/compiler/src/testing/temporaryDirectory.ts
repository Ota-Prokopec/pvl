// Temporary directories on disk for the unit tests whose code reads the file
// system itself (the config resolver, a compilation run), each removed after
// the test that created it.
import * as fsPromises from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach } from 'vitest';

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => fsPromises.rm(directory, { recursive: true, force: true })),
  );
});

/**
 * Writes `files`, keyed by path relative to it, into a fresh temporary
 * directory and returns its real path, so paths the compiler reports compare
 * equal on macOS, where the temporary directory sits behind a symlink.
 *
 * ```ts
 * await createTemporaryDirectory({ 'pvlconfig.json': '{}' }) // '/private/var/folders/…/pvl-unit-ab12'
 * ```
 */
export const createTemporaryDirectory = async (
  files: Readonly<Record<string, string>> = {},
): Promise<string> => {
  const directory = await fsPromises.realpath(
    await fsPromises.mkdtemp(path.join(os.tmpdir(), 'pvl-unit-')),
  );
  directories.push(directory);
  for (const [filePath, text] of Object.entries(files)) {
    const absolutePath = path.join(directory, filePath);
    await fsPromises.mkdir(path.dirname(absolutePath), { recursive: true });
    await fsPromises.writeFile(absolutePath, text);
  }
  return directory;
};

/** Whether `filePath` exists under `directory`. */
export const existsIn = async (directory: string, filePath: string): Promise<boolean> => {
  return fsPromises.access(path.join(directory, filePath)).then(
    () => true,
    () => false,
  );
};
