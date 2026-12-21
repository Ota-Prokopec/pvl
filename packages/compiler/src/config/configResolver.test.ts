import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import { resolveConfig } from './configResolver.js';

/** Each diagnostic as a plain object, so `toStrictEqual` compares its fields alone. */
const plain = (diagnostics: ReadonlyArray<Diagnostic>): object[] =>
  diagnostics.map((diagnostic) => ({ ...diagnostic }));

/** What `resolveConfig` resolved, failing the test when it didn't. */
const resolved = async (
  args: Parameters<typeof resolveConfig>[0],
): Promise<Extract<Awaited<ReturnType<typeof resolveConfig>>, { isResolved: true }>> => {
  const config = await resolveConfig(args);
  if (!config.isResolved) {
    throw new Error(`Expected the config to resolve: ${JSON.stringify(plain(config.diagnostics))}`);
  }
  return config;
};

/** The diagnostics `resolveConfig` returned, failing the test when it resolved. */
const unresolved = async (args: Parameters<typeof resolveConfig>[0]): Promise<object[]> => {
  const config = await resolveConfig(args);
  if (config.isResolved) {
    throw new Error('Expected the config not to resolve');
  }
  return plain(config.diagnostics);
};

describe('resolveConfig', () => {
  it('takes every setting from pvlconfig.json in cwd, relative to its directory', async () => {
    const cwd = await createTemporaryDirectory({
      'pvlconfig.json': JSON.stringify({
        include: ['lib/**/*.ts'],
        rootDir: 'lib',
        destination: 'out',
        tsconfig: 'tsconfig.app.json',
        emit: false,
        tty: false,
        strict: true,
        json: true,
      }),
    });

    const config = await resolved({ cwd });

    expect(config.settings).toStrictEqual({
      include: ['lib/**/*.ts'],
      rootDir: 'lib',
      destination: 'out',
      tsconfig: 'tsconfig.app.json',
      emit: false,
      tty: false,
      strict: true,
      json: true,
    });
    expect(config.baseDirectory).toBe(cwd);
    expect(config.destination.absolutePath).toBe(path.join(cwd, 'out'));
    expect(config.destination.isDefault).toBe(false);
  });

  it('falls back on the defaults for every setting the file leaves out', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });

    const config = await resolved({ cwd });

    expect(config.settings).toStrictEqual({
      include: ['src/schemas/**/*.ts'],
      rootDir: 'src',
      destination: undefined,
      tsconfig: 'tsconfig.json',
      emit: true,
      tty: true,
      strict: false,
      json: false,
    });
    expect(config.destination.absolutePath).toBe(path.join(cwd, '.pvl'));
    expect(config.destination.isDefault).toBe(true);
  });

  it('lets each override win over the file', async () => {
    const cwd = await createTemporaryDirectory({
      'pvlconfig.json': JSON.stringify({ rootDir: 'lib', strict: true, emit: true }),
    });

    const config = await resolved({
      cwd,
      overrides: { rootDir: 'app', strict: false, emit: false, include: ['app/**/*.ts'] },
    });

    expect(config.settings).toMatchObject({
      rootDir: 'app',
      strict: false,
      emit: false,
      include: ['app/**/*.ts'],
    });
  });

  it('leaves a setting an override sets to undefined to the file', async () => {
    const cwd = await createTemporaryDirectory({
      'pvlconfig.json': JSON.stringify({ rootDir: 'lib' }),
    });

    const config = await resolved({ cwd, overrides: { rootDir: undefined } });

    expect(config.settings.rootDir).toBe('lib');
  });

  it('resolves paths from the directory of the file --config names', async () => {
    const cwd = await createTemporaryDirectory({
      'apps/web/pvlconfig.json': JSON.stringify({ destination: 'generated' }),
    });

    const config = await resolved({ cwd, configPath: 'apps/web/pvlconfig.json' });

    expect(config.baseDirectory).toBe(path.join(cwd, 'apps/web'));
    expect(config.destination.absolutePath).toBe(path.join(cwd, 'apps/web/generated'));
  });

  it('resolves a relative cwd against the process working directory', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });

    const config = await resolved({ cwd: path.relative(process.cwd(), cwd) });

    expect(config.baseDirectory).toBe(cwd);
  });

  it.each([
    ['include', { include: ['src/**/*.ts'] }],
    ['rootDir', { rootDir: 'src' }],
    ['destination', { destination: 'out' }],
  ])('runs without a file when the %s override says what to compile', async (_key, overrides) => {
    const cwd = await createTemporaryDirectory();

    const config = await resolved({ cwd, overrides });

    expect(config.baseDirectory).toBe(cwd);
    expect(config.settings).toMatchObject(overrides);
  });

  it('keeps an empty string an override sets', async () => {
    const cwd = await createTemporaryDirectory();

    const config = await resolved({ cwd, overrides: { destination: '' } });

    expect(config.settings.destination).toBe('');
    expect(config.destination.absolutePath).toBe(cwd);
  });

  it('keeps non-ASCII and very long paths', async () => {
    const long = 'a'.repeat(200);
    const cwd = await createTemporaryDirectory({
      'pvlconfig.json': JSON.stringify({ destination: 'výstup📁', rootDir: long }),
    });

    const config = await resolved({ cwd });

    expect(config.destination.absolutePath).toBe(path.join(cwd, 'výstup📁'));
    expect(config.settings.rootDir).toBe(long);
  });

  it('reports NO_CONFIG without a file and without an override saying what to compile', async () => {
    const cwd = await createTemporaryDirectory();

    expect(
      await unresolved({
        cwd,
        overrides: { emit: false, tty: false, strict: true, json: true, tsconfig: 'x.json' },
      }),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.NO_CONFIG,
        severity: SEVERITY.ERROR,
        message: `No pvlconfig.json in ${cwd}, and no setting passed as a flag. Add a pvlconfig.json, point --config at one, or pass --include/--destination.`,
      },
    ]);
  });

  it('reports NO_CONFIG for no override at all', async () => {
    const cwd = await createTemporaryDirectory();

    expect((await unresolved({ cwd })).map(({ code }: { code?: string }) => code)).toEqual([
      DIAGNOSTIC_CODE.NO_CONFIG,
    ]);
  });

  it('reports CONFIG_UNREADABLE for a --config file that does not exist', async () => {
    const cwd = await createTemporaryDirectory();

    expect(await unresolved({ cwd, configPath: 'missing.json' })).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.CONFIG_UNREADABLE,
        severity: SEVERITY.ERROR,
        message: expect.stringMatching(/^Can't read the config file: ENOENT.+\.$/),
        file: path.join(cwd, 'missing.json'),
      },
    ]);
  });

  it('reports CONFIG_UNREADABLE when pvlconfig.json is a directory', async () => {
    const cwd = await createTemporaryDirectory();
    await fsPromises.mkdir(path.join(cwd, 'pvlconfig.json'));

    expect(await unresolved({ cwd })).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.CONFIG_UNREADABLE,
        severity: SEVERITY.ERROR,
        message: expect.stringMatching(/^Can't read the config file: EISDIR.+\.$/),
        file: path.join(cwd, 'pvlconfig.json'),
      },
    ]);
  });

  it('reports CONFIG_UNREADABLE for a file that is not JSON', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{ "rootDir": ' });

    expect((await unresolved({ cwd })).map(({ code }: { code?: string }) => code)).toEqual([
      DIAGNOSTIC_CODE.CONFIG_UNREADABLE,
    ]);
  });

  it('reports INVALID_CONFIG for a wrong setting in the file, with the file', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{ "rootDir": 1 }' });

    expect(await unresolved({ cwd })).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.INVALID_CONFIG,
        severity: SEVERITY.ERROR,
        message: expect.stringMatching(/^Invalid setting `rootDir`: /),
        file: path.join(cwd, 'pvlconfig.json'),
      },
    ]);
  });

  it('reports INVALID_CONFIG for a wrongly typed override, before reading any file', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{' });

    expect(
      await unresolved({
        cwd,
        // An override crosses an untyped boundary when a caller builds it from argv or JSON.
        overrides: JSON.parse('{ "strict": "yes", "include": [1] }') as never,
      }),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.INVALID_CONFIG,
        severity: SEVERITY.ERROR,
        message: expect.stringMatching(/^Invalid override `include\.0`: /),
      },
      {
        code: DIAGNOSTIC_CODE.INVALID_CONFIG,
        severity: SEVERITY.ERROR,
        message: expect.stringMatching(/^Invalid override `strict`: /),
      },
    ]);
  });

  it('reports INVALID_CONFIG for a null override, which is not "not set"', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });

    expect(
      (await unresolved({ cwd, overrides: JSON.parse('{ "rootDir": null }') as never })).map(
        ({ code }: { code?: string }) => code,
      ),
    ).toEqual([DIAGNOSTIC_CODE.INVALID_CONFIG]);
  });

  it('strips an override key it does not know', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });

    const config = await resolved({
      cwd,
      overrides: JSON.parse('{ "watch": true, "__proto__": { "rootDir": "x" }, "0": 1 }') as never,
    });

    expect(config.settings.rootDir).toBe('src');
  });

  it('reads a frozen overrides object', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });

    const config = await resolved({ cwd, overrides: Object.freeze({ rootDir: 'lib' }) });

    expect(config.settings.rootDir).toBe('lib');
  });

  // N/A: numbers, because no setting is a number; the wrongly typed overrides cover a number where a string or boolean belongs.
  // N/A: a cyclic overrides object, because the overrides are a flat record of settings and the resolver reads no nested value.
});
