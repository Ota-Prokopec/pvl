import * as util from 'node:util';
import { describe, expect, it, vi } from 'vitest';
import { runCompilation } from '../compilation/runCompilation.js';
import type { CompilationOutput } from '../compilation/types.js';
import { resolveConfig } from '../config/configResolver.js';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import { collectingStream } from '../testing/streams.js';
import { createTemporaryDirectory, existsIn } from '../testing/temporaryDirectory.js';
import { createCrashPayload, runCompile } from './runCompile.js';
import type { CompileFlags } from './types.js';

// Both call through to the real code; a test makes one return or throw once.
vi.mock(import('../compilation/runCompilation.js'), { spy: true });
vi.mock(import('../config/configResolver.js'), { spy: true });

const NO_FLAGS: CompileFlags = { config: undefined };

type CompileRun = { exitCode: number; stdout: string; stderr: string };

/** Runs `runCompile` in `cwd` with `flags`, and returns its exit code and output, escape codes stripped. */
const run = async (cwd: string, flags: CompileFlags): Promise<CompileRun> => {
  const stdout = collectingStream();
  const stderr = collectingStream();
  const exitCode = await runCompile(flags, { cwd, stdout: stdout.stream, stderr: stderr.stream });
  return {
    exitCode,
    stdout: util.stripVTControlCharacters(stdout.text()),
    stderr: util.stripVTControlCharacters(stderr.text()),
  };
};

/** Runs it under `json: true` and reads the printed payload back. */
const runJson = async (
  cwd: string,
  flags: CompileFlags,
): Promise<CompileRun & { payload: CompilationOutput }> => {
  const result = await run(cwd, { ...flags, json: true });
  return { ...result, payload: JSON.parse(result.stdout) as CompilationOutput };
};

/** Makes the next run throw `error` once it has entered the compiling phase. */
const crashNextRun = (error: unknown): void => {
  vi.mocked(runCompilation).mockImplementationOnce(async ({ ui }) => {
    ui?.onProgress('scanning');
    ui?.onProgress('compiling');
    throw error;
  });
};

/** Makes the next run report `diagnostics` and `written`, without reading any file. */
const nextRunReports = (diagnostics: Diagnostic[], written: boolean): void => {
  vi.mocked(runCompilation).mockImplementationOnce(async ({ settings, destination }) => ({
    diagnostics,
    settings,
    destination: destination.absolutePath,
    written,
  }));
};

const warning = new Diagnostic({ code: DIAGNOSTIC_CODE.DEFAULT_EXPORT, message: 'named' });

describe('createCrashPayload', () => {
  it('reports one INTERNAL_ERROR carrying the stack, with nothing resolved or written', () => {
    const error = new Error('bug inside runCompilation');

    const payload = createCrashPayload(error);

    expect({ ...payload, diagnostics: payload.diagnostics.map((d) => ({ ...d })) }).toStrictEqual({
      diagnostics: [
        {
          code: DIAGNOSTIC_CODE.INTERNAL_ERROR,
          severity: SEVERITY.ERROR,
          message: `pvl compile crashed. This is a bug in pvl; please report it.\n${String(error.stack)}`,
        },
      ],
      settings: undefined,
      destination: undefined,
      written: false,
    });
    expect(payload.diagnostics[0]?.message).toMatch(/Error: bug inside runCompilation\n\s+at /);
  });

  it("carries an Error subclass's stack", () => {
    expect(
      createCrashPayload(new TypeError('x is not a function')).diagnostics[0]?.message,
    ).toMatch(/\nTypeError: x is not a function\n\s+at /);
  });

  it('carries a thrown non-Error as its string', () => {
    expect(
      ['plain text', 42, Number.NaN, Number.POSITIVE_INFINITY, -0, undefined, null, '', {}, []].map(
        (error) => createCrashPayload(error).diagnostics[0]?.message.split('\n')[1],
      ),
    ).toEqual([
      'plain text',
      '42',
      'NaN',
      'Infinity',
      '0',
      'undefined',
      'null',
      '',
      '[object Object]',
      '',
    ]);
  });

  it('spells `undefined` for an Error without a stack', () => {
    const error = new Error('no stack');
    error.stack = undefined;

    expect(createCrashPayload(error).diagnostics[0]?.message).toBe(
      'pvl compile crashed. This is a bug in pvl; please report it.\nundefined',
    );
  });

  it('keeps a non-ASCII and a very long message in the stack', () => {
    const long = 'x'.repeat(10_000);
    expect(createCrashPayload(new Error(`pád 💥 ${long}`)).diagnostics[0]?.message).toContain(
      `pád 💥 ${long}`,
    );
  });

  it('reads a frozen Error', () => {
    expect(
      createCrashPayload(Object.freeze(new Error('frozen'))).diagnostics[0]?.message,
    ).toContain('Error: frozen');
  });

  // N/A: `__proto__`, `constructor` and numeric-string keys, and cyclic objects, because a non-Error is only passed to String.
});

describe('runCompile', () => {
  it('maps every setting flag over the config file into the settings it runs with', async () => {
    const cwd = await createTemporaryDirectory({
      'pvlconfig.json': JSON.stringify({ rootDir: 'lib', strict: true, include: ['lib/**/*.ts'] }),
    });
    nextRunReports([], false);

    const { payload } = await runJson(cwd, {
      config: undefined,
      include: ['app/**/*.ts'],
      rootDir: 'app',
      destination: 'out',
      tsconfig: 'tsconfig.app.json',
      emit: false,
      tty: false,
      strict: false,
    });

    expect(payload.settings).toStrictEqual({
      include: ['app/**/*.ts'],
      rootDir: 'app',
      destination: 'out',
      tsconfig: 'tsconfig.app.json',
      emit: false,
      tty: false,
      strict: false,
      json: true,
    });
    expect(payload.destination).toBe(`${cwd}/out`);
  });

  it('reads the config file --config names', async () => {
    const cwd = await createTemporaryDirectory({
      'apps/web/pvlconfig.json': JSON.stringify({ destination: 'generated' }),
    });
    nextRunReports([], true);

    const { payload } = await runJson(cwd, { config: 'apps/web/pvlconfig.json' });

    expect(payload.destination).toBe(`${cwd}/apps/web/generated`);
  });

  it('exits 0 for a run with only warnings, and draws it on the UI', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });
    nextRunReports([warning], true);

    const { exitCode, stdout, stderr } = await run(cwd, NO_FLAGS);

    expect(exitCode).toBe(0);
    expect(stdout).toContain('📁 Written to .pvl  (⚠️ 1 warning)');
    expect(stderr).toContain('warning DEFAULT_EXPORT: named');
  });

  it('exits 1 for a run that reported an error', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });
    nextRunReports([new Diagnostic({ code: DIAGNOSTIC_CODE.PARSE_FAILED, message: 'x' })], false);

    expect((await run(cwd, NO_FLAGS)).exitCode).toBe(1);
  });

  it('prints plain lines when the config file sets tty: false', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{ "tty": false }' });
    nextRunReports([warning], true);

    const { stdout, stderr } = await run(cwd, NO_FLAGS);

    expect(stdout).toBe(`Wrote ${cwd}/.pvl\n`);
    expect(stderr).toBe('warning DEFAULT_EXPORT: named\n');
  });

  it("reports the resolver's diagnostics with no settings, in the mode the flags pick", async () => {
    const cwd = await createTemporaryDirectory();

    const { exitCode, payload, stderr } = await runJson(cwd, NO_FLAGS);

    expect(exitCode).toBe(1);
    expect(payload.diagnostics.map(({ code }) => code)).toEqual([DIAGNOSTIC_CODE.NO_CONFIG]);
    // JSON drops the `undefined` settings and destination.
    expect(Object.keys(payload)).toEqual(['diagnostics', 'written']);
    expect(payload.written).toBe(false);
    expect(stderr).toBe('');
  });

  it("draws the resolver's diagnostics on the UI by default", async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{ "rootDir": 1 }' });

    const { exitCode, stdout, stderr } = await run(cwd, NO_FLAGS);

    expect(exitCode).toBe(1);
    expect(stderr).toContain('error INVALID_CONFIG: ');
    expect(stdout).not.toContain('Scanning');
    expect(stdout).toContain('❌ 1 error, 0 warnings. Nothing written');
  });

  it('reports a wrongly typed flag as INVALID_CONFIG', async () => {
    const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });

    const { exitCode, payload } = await runJson(cwd, {
      config: undefined,
      // yargs hands over whatever argv held, so a flag crosses an untyped boundary.
      rootDir: 1 as unknown as string,
    });

    expect(exitCode).toBe(1);
    expect(payload.diagnostics.map(({ code }) => code)).toEqual([DIAGNOSTIC_CODE.INVALID_CONFIG]);
  });

  describe('INTERNAL_ERROR', () => {
    it('reports a crash inside the run with the stack, exits 1 and writes nothing', async () => {
      const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });
      crashNextRun(new Error('bug inside runCompilation'));

      const { exitCode, payload, stderr } = await runJson(cwd, NO_FLAGS);

      expect(exitCode).toBe(1);
      expect(payload.diagnostics.map(({ code }) => code)).toEqual([DIAGNOSTIC_CODE.INTERNAL_ERROR]);
      expect(payload.diagnostics[0]?.message).toMatch(
        /^pvl compile crashed\. This is a bug in pvl; please report it\.\nError: bug inside runCompilation\n\s+at /,
      );
      expect(Object.keys(payload)).toEqual(['diagnostics', 'written']);
      expect(payload.written).toBe(false);
      expect(stderr).toBe('');
      expect(await existsIn(cwd, '.pvl')).toBe(false);
    });

    it('draws INTERNAL_ERROR on the UI after the phases the run reached', async () => {
      const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });
      crashNextRun(new Error('bug inside runCompilation'));

      const { exitCode, stdout, stderr } = await run(cwd, NO_FLAGS);

      expect(exitCode).toBe(1);
      expect(stdout).toMatch(/Scanning[\s\S]*Compiling/);
      expect(stdout).not.toContain('Writing');
      expect(stderr).toMatch(/error INTERNAL_ERROR: pvl compile crashed/);
      expect(stdout).toContain('❌ 1 error, 0 warnings. Nothing written');
      expect(await existsIn(cwd, '.pvl')).toBe(false);
    });

    it('reports a thrown non-Error as its string', async () => {
      const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });
      crashNextRun('a thrown string');

      const { payload } = await runJson(cwd, NO_FLAGS);

      expect(payload.diagnostics[0]?.message).toBe(
        'pvl compile crashed. This is a bug in pvl; please report it.\na thrown string',
      );
    });

    it('reports a crash inside the config resolver, before any phase', async () => {
      const cwd = await createTemporaryDirectory({ 'pvlconfig.json': '{}' });
      vi.mocked(resolveConfig).mockRejectedValueOnce(new Error('bug inside resolveConfig'));

      const { exitCode, stdout, stderr } = await run(cwd, NO_FLAGS);

      expect(exitCode).toBe(1);
      expect(stdout).not.toContain('Scanning');
      expect(stderr).toMatch(
        /error INTERNAL_ERROR: pvl compile crashed[\s\S]*bug inside resolveConfig/,
      );
    });
  });

  // N/A: `undefined` and `null` options, because `runCli` always passes its own.
  // N/A: numbers, collections, special keys and objects as flags beyond the wrongly typed flag above, because the resolver validates every flag, which its own tests cover.
});
