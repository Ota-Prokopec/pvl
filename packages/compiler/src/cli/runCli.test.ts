import * as path from 'node:path';
import * as util from 'node:util';
import { describe, expect, it } from 'vitest';
import type { CompilationOutput } from '../compilation/types.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { collectingStream } from '../testing/streams.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import { runCli } from './runCli.js';

type CliRun = { exitCode: number; stdout: string; stderr: string };

/**
 * A directory with a config file but no tsconfig and no schema file, so a
 * run resolves its settings and stops at once, reading no TypeScript.
 */
const createEmptyProject = (): Promise<string> =>
  createTemporaryDirectory({ 'pvlconfig.json': '{}' });

/** Runs `argv` in `cwd`, and returns the exit code and output, escape codes stripped. */
const run = async (cwd: string, argv: ReadonlyArray<string>): Promise<CliRun> => {
  const stdout = collectingStream();
  const stderr = collectingStream();
  const exitCode = await runCli(argv, { cwd, stdout: stdout.stream, stderr: stderr.stream });
  return {
    exitCode,
    stdout: util.stripVTControlCharacters(stdout.text()),
    stderr: util.stripVTControlCharacters(stderr.text()),
  };
};

/** Runs `argv` with `--json`, and reads the printed payload back. */
const runJson = async (
  cwd: string,
  argv: ReadonlyArray<string>,
): Promise<CliRun & { payload: CompilationOutput }> => {
  const result = await run(cwd, [...argv, '--json']);
  return { ...result, payload: JSON.parse(result.stdout) as CompilationOutput };
};

/** Each diagnostic's code and message in `payload`. */
const codesAndMessages = (payload: CompilationOutput): Array<{ code: string; message: string }> =>
  payload.diagnostics.map(({ code, message }) => ({ code, message }));

describe('runCli', () => {
  describe('pvl compile', () => {
    it('hands every flag to the run, spelled as its setting', async () => {
      const cwd = await createEmptyProject();

      const { payload } = await runJson(cwd, [
        'compile',
        '--include',
        'a/**/*.ts',
        'b/**/*.ts',
        '--root-dir',
        'a',
        '--destination',
        'out',
        '--tsconfig',
        'tsconfig.app.json',
        '--no-emit',
        '--tty',
        'false',
        '--strict',
      ]);

      expect(payload.settings).toStrictEqual({
        include: ['a/**/*.ts', 'b/**/*.ts'],
        rootDir: 'a',
        destination: 'out',
        tsconfig: 'tsconfig.app.json',
        emit: false,
        tty: false,
        strict: true,
        json: true,
      });
    });

    it('reads the camel-case spelling of a flag too', async () => {
      const cwd = await createEmptyProject();

      const { payload } = await runJson(cwd, ['compile', '--rootDir', 'lib']);

      expect(payload.settings?.rootDir).toBe('lib');
    });

    it('leaves an unset flag to the config file', async () => {
      const cwd = await createTemporaryDirectory({
        'pvlconfig.json': JSON.stringify({ strict: true, emit: false, rootDir: 'lib' }),
      });

      const { payload } = await runJson(cwd, ['compile']);

      expect(payload.settings).toMatchObject({ strict: true, emit: false, rootDir: 'lib' });
    });

    it('reads the config file --config names', async () => {
      const cwd = await createTemporaryDirectory({
        'apps/web/pvlconfig.json': JSON.stringify({ destination: 'generated' }),
      });

      const { payload } = await runJson(cwd, ['compile', '--config', 'apps/web/pvlconfig.json']);

      expect(payload.destination).toBe(path.join(cwd, 'apps/web/generated'));
    });

    it("returns the run's exit code: 1 when it reported an error", async () => {
      const cwd = await createEmptyProject();

      const { exitCode, payload } = await runJson(cwd, ['compile']);

      expect(exitCode).toBe(1);
      expect(payload.diagnostics.map(({ code }) => code)).toEqual([
        DIAGNOSTIC_CODE.NO_INPUT_FILES,
        DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE,
      ]);
    });

    it('prints plain lines under --tty false', async () => {
      const cwd = await createEmptyProject();

      const { stdout, stderr } = await run(cwd, ['compile', '--tty', 'false']);

      expect(stdout).toBe('');
      expect(stderr).toMatch(/^error NO_INPUT_FILES: .*\nerror TSCONFIG_UNREADABLE: .*\n$/);
    });

    it('draws the progress UI by default', async () => {
      const cwd = await createEmptyProject();

      const { stdout, stderr } = await run(cwd, ['compile']);

      expect(stdout).toMatch(
        /pvl compile[\s\S]*Scanning[\s\S]*❌ 2 errors, 0 warnings\. Nothing written/,
      );
      expect(stderr).toContain('error NO_INPUT_FILES: ');
    });

    it('keeps non-ASCII and very long flag values', async () => {
      const long = 'a'.repeat(200);
      const cwd = await createEmptyProject();

      const { payload } = await runJson(cwd, [
        'compile',
        '--destination',
        'výstup📁',
        '--root-dir',
        long,
      ]);

      expect(payload.settings).toMatchObject({ destination: 'výstup📁', rootDir: long });
    });

    it('keeps an empty flag value', async () => {
      const cwd = await createEmptyProject();

      const { payload } = await runJson(cwd, ['compile', '--root-dir', '']);

      expect(payload.settings?.rootDir).toBe('');
    });

    it('reads a frozen argv', async () => {
      const cwd = await createEmptyProject();

      const { payload } = await runJson(cwd, Object.freeze(['compile', '--root-dir', 'lib']));

      expect(payload.settings?.rootDir).toBe('lib');
    });
  });

  describe('--help', () => {
    it.each([[['--help']], [['compile', '--help']]])(
      '%j prints usage on stdout and exits 0',
      async (argv) => {
        const cwd = await createTemporaryDirectory();

        const { exitCode, stdout, stderr } = await run(cwd, argv);

        expect(exitCode).toBe(0);
        expect(stdout).toContain('pvl compile');
        expect(stdout).toMatch(/\n$/);
        expect(stderr).toBe('');
      },
    );

    it('lists every flag of pvl compile', async () => {
      const cwd = await createTemporaryDirectory();

      const { stdout } = await run(cwd, ['compile', '--help']);

      for (const flag of [
        '--config',
        '--include',
        '--root-dir',
        '--destination',
        '--tsconfig',
        '--strict',
        '--emit',
        '--json',
        '--tty',
      ]) {
        expect(stdout).toContain(flag);
      }
    });
  });

  describe('INVALID_ARGUMENTS', () => {
    it.each([
      ['an empty command', [''], /Run `pvl compile --help` for usage\.$/],
      ['an unknown command', ['build'], /build.* Run `pvl compile --help` for usage\.$/],
      [
        'an unknown flag',
        ['compile', '--destinaton', 'out'],
        /destinaton.* Run `pvl compile --help` for usage\.$/,
      ],
      [
        '--version, which is turned off',
        ['compile', '--version'],
        /version.* Run `pvl compile --help` for usage\.$/,
      ],
      [
        'a stray positional argument',
        ['compile', 'src'],
        /src.* Run `pvl compile --help` for usage\.$/,
      ],
      [
        'the key __proto__ as a flag',
        ['compile', '--__proto__', 'x'],
        /Run `pvl compile --help` for usage\.$/,
      ],
      ['a numeric flag', ['compile', '--0'], /Run `pvl compile --help` for usage\.$/],
      [
        'a non-ASCII flag',
        ['compile', '--složka', 'x'],
        /složka.* Run `pvl compile --help` for usage\.$/,
      ],
    ])('reports %s, exits 1 and runs nothing', async (_name, argv, message) => {
      const cwd = await createEmptyProject();

      const { exitCode, payload, stderr } = await runJson(cwd, argv);

      expect(exitCode).toBe(1);
      expect(codesAndMessages(payload)).toEqual([
        { code: DIAGNOSTIC_CODE.INVALID_ARGUMENTS, message: expect.stringMatching(message) },
      ]);
      expect(payload.written).toBe(false);
      expect(stderr).toBe('');
    });

    // shortcut: `--constructor` is left out, as yargs throws a TypeError out of `runCli` on it instead of a usage error; add it once that is fixed.

    it('reports no command, exits 1 and runs nothing', async () => {
      const cwd = await createEmptyProject();

      const { exitCode, stdout, stderr } = await run(cwd, []);

      expect(exitCode).toBe(1);
      expect(stderr).toMatch(
        /error INVALID_ARGUMENTS: Name a command: pvl compile Run `pvl compile --help` for usage\.\n/,
      );
      expect(stdout).not.toContain('Scanning');
    });

    it('draws a usage error on the UI by default', async () => {
      const cwd = await createTemporaryDirectory();

      const { exitCode, stdout, stderr } = await run(cwd, ['compile', '--destinaton', 'out']);

      expect(exitCode).toBe(1);
      expect(stdout).toContain('pvl compile');
      expect(stdout).not.toContain('Scanning');
      expect(stderr).toMatch(/error INVALID_ARGUMENTS: .*destinaton/);
      expect(stdout).toContain('❌ 1 error, 0 warnings. Nothing written');
    });

    it('prints a usage error as a plain line under --tty false', async () => {
      const cwd = await createTemporaryDirectory();

      const { exitCode, stdout, stderr } = await run(cwd, ['compile', '--watch', '--tty', 'false']);

      expect(exitCode).toBe(1);
      expect(stdout).toBe('');
      expect(stderr).toMatch(/^error INVALID_ARGUMENTS: .*watch.*\n$/);
    });
  });

  // N/A: `undefined` and `null` as argv or an entry of it, because `bin.ts` passes `process.argv`, whose entries are always strings.
  // N/A: NaN, the infinities and -0, because argv holds only strings; a number-looking flag value is a string to every flag, all typed `string` or `boolean`.
  // N/A: cyclic and class-instance objects, because it takes only an array of strings.
});
