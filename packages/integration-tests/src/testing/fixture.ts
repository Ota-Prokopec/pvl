// What every `runCompilation()` test shares: fixture projects in a temporary
// directory, reading their files back, and asserting a run's diagnostics and
// a Compiled Schema's Results.
import * as fsPromises from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import * as url from 'node:url';
import type { Issue, Result, Schema } from '@pcvl/schema';
import { afterEach, expect } from 'vitest';
import {
  DIAGNOSTIC_CODE,
  resolveConfig,
  runCompilation,
  SEVERITY,
  type CompilationOutput,
  type DiagnosticCode,
} from '@pcvl/compiler';
import { DEFAULT_FIXTURE_TSCONFIG } from './consts.js';

/** A fixture project's files, keyed by path relative to its root: each one's text, or where a symlink there points. */
export type FixtureFiles = Readonly<Record<string, string | { symlinkTo: string }>>;

const fixtures: string[] = [];

afterEach(async () => {
  await Promise.all(
    fixtures.splice(0).map((root) => fsPromises.rm(root, { recursive: true, force: true })),
  );
});

/**
 * Writes `files` into a fresh temporary directory, next to
 * {@link DEFAULT_FIXTURE_TSCONFIG} unless `files` holds a `tsconfig.json`,
 * links the workspace's `@pcvl/schema` into it, and returns its real path;
 * every fixture is removed after the test that created it.
 */
export const createFixture = async (files: FixtureFiles): Promise<string> => {
  // `realpath`, so paths the compiler reports compare equal on macOS, where
  // the temporary directory sits behind a `/var` → `/private/var` symlink.
  const root = await fsPromises.realpath(
    await fsPromises.mkdtemp(path.join(os.tmpdir(), 'pvl-compiler-')),
  );
  fixtures.push(root);
  await linkSchemaPackage(root);
  const filesWithTsConfig: FixtureFiles = { 'tsconfig.json': DEFAULT_FIXTURE_TSCONFIG, ...files };
  for (const [filePath, content] of Object.entries(filesWithTsConfig)) {
    const absolutePath = path.join(root, filePath);
    await fsPromises.mkdir(path.dirname(absolutePath), { recursive: true });
    await (typeof content === 'string'
      ? fsPromises.writeFile(absolutePath, content)
      : fsPromises.symlink(content.symlinkTo, absolutePath));
  }
  return root;
};

/**
 * Symlinks the workspace's built `@pcvl/schema` into the fixture at `root`
 * as `node_modules/@pcvl/schema`, so the type check resolves `pvl`, and both
 * a mirrored module and the source it mirrors can be imported and run.
 *
 * Needs `@pcvl/schema` built first; `pnpm test` builds it through Turborepo.
 */
const linkSchemaPackage = async (root: string): Promise<void> => {
  await fsPromises.mkdir(path.join(root, 'node_modules/@pcvl'), { recursive: true });
  await fsPromises.symlink(
    url.fileURLToPath(new URL('../../node_modules/@pcvl/schema', import.meta.url)),
    path.join(root, 'node_modules/@pcvl/schema'),
    'dir',
  );
};

/** The contents of `filePath` under `root`, or `undefined` when it doesn't exist. */
export const readFixtureFile = async (
  root: string,
  filePath: string,
): Promise<string | undefined> => {
  try {
    return await fsPromises.readFile(path.join(root, filePath), 'utf8');
  } catch {
    return undefined;
  }
};

/**
 * Every file under `directoryPath` in the fixture at `root`, relative to
 * `directoryPath` with `/` separators, sorted; `undefined` when
 * `directoryPath` doesn't exist.
 *
 * ```ts
 * await listFixtureFiles(root, '.pvl'); // ['.gitignore', '.pvl-generated', 'schemas/user.ts']
 * ```
 */
export const listFixtureFiles = async (
  root: string,
  directoryPath: string,
): Promise<string[] | undefined> => {
  const directory = path.join(root, directoryPath);
  try {
    const filesAndDirectories = await fsPromises.readdir(directory, {
      recursive: true,
      withFileTypes: true,
    });
    return filesAndDirectories
      .filter((fileOrDirectory) => fileOrDirectory.isFile())
      .map((file) =>
        path
          .relative(directory, path.join(file.parentPath, file.name))
          .split(path.sep)
          .join(path.posix.sep),
      )
      .sort();
  } catch {
    return undefined;
  }
};

/** Each diagnostic's code, in the order the compiler reported them. */
export const diagnosticCodes = (
  payload: Pick<CompilationOutput, 'diagnostics'>,
): DiagnosticCode[] => payload.diagnostics.map((diagnostic) => diagnostic.code);

/**
 * A scanned file holding `source` under the `pvl` import every Schema needs.
 *
 * ```ts
 * schemaFile('export const user = pvl.object({});')
 * // "import { pvl } from '@pcvl/schema';\n\nexport const user = pvl.object({});\n"
 * ```
 */
export const schemaFile = (source: string): string =>
  ["import { pvl } from '@pcvl/schema';", '', source, ''].join('\n');

/** A module's Schemas by export name, as a test imports a source module or its mirror. */
export type SchemasModule = Readonly<Record<string, Pick<Schema<unknown>, 'validate'>>>;

/** A fixture project a test has compiled: its root, and what the run returned. */
export type CompiledFixture = {
  root: string;
  payload: CompilationOutput;
};

/**
 * A Result as plain data, to compare a Compiled Schema's with the
 * interpreted one's. An Issue is compared by its code, message and path,
 * its class left out; an accepted object, by its keys in order too, which
 * comparing the values alone would miss.
 *
 * ```ts
 * describeResult({ value: { b: 1, a: 2 } }) // { value: { b: 1, a: 2 }, keys: ['b', 'a'] }
 * describeResult({ issues: [<Issue TOO_SMALL at ['name']>] })
 * // { issues: [{ code: 'TOO_SMALL', message: '…', path: ['name'] }] }
 * ```
 */
export const describeResult = (result: Result<unknown>): unknown => {
  if (result.issues) {
    return {
      issues: result.issues.map(({ code, message, path }: Issue) => ({ code, message, path })),
    };
  }
  const { value } = result;
  return {
    value,
    keys: typeof value === 'object' && value !== null ? Reflect.ownKeys(value) : undefined,
  };
};

/** A `pvlconfig.json` body. */
export const configJson = (config: Readonly<Record<string, unknown>>): string =>
  JSON.stringify(config);

/** A diagnostic a failed run is expected to report. */
export type ExpectedError = {
  code: DiagnosticCode;
  /** The absolute path it is about; omitted means it names no file. */
  file?: string;
};

/**
 * `count` TYPE_CHECK_FAILED errors on `file`, which a fixture written not to
 * type-check expects before its other diagnostics.
 */
export const typeCheckFailures = (count: number, file: string): ExpectedError[] =>
  Array.from({ length: count }, () => ({ code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED, file }));

/**
 * Asserts a run reported exactly `expected`, each as an error with its
 * `file`, and wrote nothing.
 */
export const expectFailure = (
  payload: CompilationOutput,
  expected: ReadonlyArray<ExpectedError>,
): void => {
  // Each Diagnostic's fields, as a plain object: `toStrictEqual` also compares prototypes.
  expect(payload.diagnostics.map((diagnostic) => ({ ...diagnostic }))).toStrictEqual(
    expected.map(({ code, file }) => ({
      code,
      severity: SEVERITY.ERROR,
      message: expect.any(String),
      ...(file === undefined ? {} : { file }),
    })),
  );
  expect(payload.written).toBe(false);
};

/**
 * Resolves the settings as `pvl compile` does and runs `runCompilation()`
 * with them, or returns the resolver's diagnostics when they don't resolve.
 *
 * ```ts
 * await compileProject({ cwd: root, overrides: { strict: true } });
 * ```
 */
export const compileProject = async (
  args: Parameters<typeof resolveConfig>[0],
): Promise<CompilationOutput> => {
  const config = await resolveConfig(args);
  return config.isResolved
    ? runCompilation(config)
    : {
        diagnostics: config.diagnostics,
        settings: undefined,
        destination: undefined,
        written: false,
      };
};
