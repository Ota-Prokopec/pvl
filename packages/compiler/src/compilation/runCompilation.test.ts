// `isRunStoppedBy` and `runCompilationWithoutPromoting` stay module-local and
// are tested through `runCompilation`: the barrel re-exports this module
// whole, so exporting them would publish them.
import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveConfig } from '../config/configResolver.js';
import type { PvlConfigOverrides, ResolvedConfig } from '../config/types.js';
import type { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import { createTemporaryDirectory, existsIn } from '../testing/temporaryDirectory.js';
import type { CompilationProgress } from '../ui/types.js';
import { runCompilation } from './runCompilation.js';

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    strict: true,
  },
});

/** A file that exports something and type-checks, so it raises no diagnostic. */
const CLEAN_FILE = 'export const user = 1;\n' as const;

/** Each diagnostic's code and severity, in the order the run reported them. */
const codesAndSeverities = (
  diagnostics: ReadonlyArray<Diagnostic>,
): Array<{ code: string; severity: string }> =>
  diagnostics.map(({ code, severity }) => ({ code, severity }));

/** The settings `resolveConfig` resolves for a project holding `files`, next to a `tsconfig.json` unless `withTsconfig` is false. */
const resolveProject = async (
  files: Readonly<Record<string, string>>,
  overrides: PvlConfigOverrides = {},
  { withTsconfig = true } = {},
): Promise<ResolvedConfig> => {
  const cwd = await createTemporaryDirectory({
    'pvlconfig.json': '{}',
    ...(withTsconfig ? { 'tsconfig.json': TSCONFIG } : {}),
    ...files,
  });
  const config = await resolveConfig({ cwd, overrides });
  if (!config.isResolved) {
    throw new Error('Expected the project config to resolve');
  }
  return config;
};

/** Runs `runCompilation` on `config` and returns what it reported, with every phase its UI saw. */
const compile = async (
  config: ResolvedConfig,
): Promise<Awaited<ReturnType<typeof runCompilation>> & { phases: CompilationProgress[] }> => {
  const phases: CompilationProgress[] = [];
  const output = await runCompilation({
    ...config,
    ui: { onProgress: (phase) => phases.push(phase) },
  });
  return { ...output, phases };
};

describe('runCompilation', () => {
  it('writes the mirror of every scanned file and reports no diagnostic', async () => {
    const config = await resolveProject({
      'src/schemas/user.ts': CLEAN_FILE,
      'src/schemas/nested/order.ts': 'export const order = 2;\n',
    });

    const { diagnostics, written, destination, settings, phases } = await compile(config);

    expect(diagnostics).toEqual([]);
    expect(written).toBe(true);
    expect(destination).toBe(path.join(config.baseDirectory, '.pvl'));
    expect(settings).toBe(config.settings);
    expect(phases).toEqual(['scanning', 'compiling', 'writing']);
    expect(
      await fsPromises.readFile(path.join(config.baseDirectory, '.pvl/schemas/user.ts'), 'utf8'),
    ).toContain(CLEAN_FILE);
    expect(await existsIn(config.baseDirectory, '.pvl/schemas/nested/order.ts')).toBe(true);
  });

  it('runs without a UI', async () => {
    const config = await resolveProject({ 'src/schemas/user.ts': CLEAN_FILE });

    expect((await runCompilation(config)).written).toBe(true);
  });

  it('writes nothing under emit: false, and has no writing phase', async () => {
    const config = await resolveProject({ 'src/schemas/user.ts': CLEAN_FILE }, { emit: false });

    const { diagnostics, written, destination, phases } = await compile(config);

    expect(diagnostics).toEqual([]);
    expect(written).toBe(false);
    expect(destination).toBe(path.join(config.baseDirectory, '.pvl'));
    expect(phases).toEqual(['scanning', 'compiling']);
    expect(await existsIn(config.baseDirectory, '.pvl')).toBe(false);
  });

  it('reports NO_INPUT_FILES and TSCONFIG_UNREADABLE alone, before reading any file', async () => {
    const config = await resolveProject({}, {}, { withTsconfig: false });

    const { diagnostics, written, phases } = await compile(config);

    expect(codesAndSeverities(diagnostics)).toEqual([
      { code: DIAGNOSTIC_CODE.NO_INPUT_FILES, severity: SEVERITY.ERROR },
      { code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE, severity: SEVERITY.ERROR },
    ]);
    expect(written).toBe(false);
    expect(phases).toEqual(['scanning']);
  });

  it('reports TSCONFIG_UNREADABLE without reading a scanned file that would fail', async () => {
    const config = await resolveProject(
      { 'src/schemas/user.ts': 'export const = ;\n' },
      {},
      { withTsconfig: false },
    );

    expect(codesAndSeverities((await compile(config)).diagnostics)).toEqual([
      { code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE, severity: SEVERITY.ERROR },
    ]);
  });

  it('reports NO_INPUT_FILES with a readable tsconfig, and writes nothing', async () => {
    const config = await resolveProject({});

    const { diagnostics, written } = await compile(config);

    expect(codesAndSeverities(diagnostics)).toEqual([
      { code: DIAGNOSTIC_CODE.NO_INPUT_FILES, severity: SEVERITY.ERROR },
    ]);
    expect(written).toBe(false);
  });

  it('reports a destination it may not replace before the scanned files', async () => {
    const config = await resolveProject({
      'src/schemas/user.ts': 'export const = ;\n',
      '.pvl/notes.txt': 'not written by pvl',
    });

    const { diagnostics, written } = await compile(config);

    expect(diagnostics.map(({ code }) => code)).toEqual([
      DIAGNOSTIC_CODE.DESTINATION_NOT_EMPTY,
      DIAGNOSTIC_CODE.PARSE_FAILED,
    ]);
    expect(written).toBe(false);
  });

  it('stops after the precheck on a parse error, with no compiling phase', async () => {
    const config = await resolveProject({ 'src/schemas/user.ts': 'export const = ;\n' });

    const { diagnostics, written, phases } = await compile(config);

    expect(diagnostics.map(({ code }) => code)).toContain(DIAGNOSTIC_CODE.PARSE_FAILED);
    expect(written).toBe(false);
    expect(phases).toEqual(['scanning']);
    expect(await existsIn(config.baseDirectory, '.pvl')).toBe(false);
  });

  it('reads the Schemas of a file with a type error, then writes nothing', async () => {
    const config = await resolveProject({
      'src/schemas/user.ts': 'export const user: string = 1;\n',
    });

    const { diagnostics, written, phases } = await compile(config);

    expect(codesAndSeverities(diagnostics)).toEqual([
      { code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED, severity: SEVERITY.ERROR },
    ]);
    expect(written).toBe(false);
    expect(phases).toEqual(['scanning', 'compiling']);
  });

  it("reports a file's type errors and its Marked-to-Compile Schemas' errors in one run", async () => {
    // `@pcvl/schema` isn't installed here, so the import is a type error too.
    const config = await resolveProject({
      'src/schemas/user.ts':
        "import { pvl } from '@pcvl/schema';\nconst make = () => pvl.string();\nexport const user = pvl.compile(make());\n",
    });

    const { diagnostics, written } = await compile(config);

    expect(new Set(diagnostics.map(({ code }) => code))).toStrictEqual(
      new Set([DIAGNOSTIC_CODE.TYPE_CHECK_FAILED, DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE]),
    );
    expect(written).toBe(false);
  });

  it('writes despite a warning, and keeps it a warning', async () => {
    const config = await resolveProject({
      'src/schemas/user.ts': CLEAN_FILE,
      'src/schemas/setup.ts': 'const internal = 1;\n',
    });

    const { diagnostics, written, phases } = await compile(config);

    expect(codesAndSeverities(diagnostics)).toEqual([
      { code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING, severity: SEVERITY.WARNING },
    ]);
    expect(written).toBe(true);
    expect(phases).toEqual(['scanning', 'compiling', 'writing']);
  });

  it('under strict, stops on a warning after the precheck and returns it as an error', async () => {
    const config = await resolveProject(
      { 'src/schemas/user.ts': CLEAN_FILE, 'src/schemas/setup.ts': 'const internal = 1;\n' },
      { strict: true },
    );

    const { diagnostics, written, phases } = await compile(config);

    expect(codesAndSeverities(diagnostics)).toEqual([
      { code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING, severity: SEVERITY.ERROR },
    ]);
    expect(written).toBe(false);
    expect(phases).toEqual(['scanning']);
    expect(await existsIn(config.baseDirectory, '.pvl')).toBe(false);
  });

  it('under strict, promotes a warning returned before the precheck too', async () => {
    const config = await resolveProject({}, { strict: true }, { withTsconfig: false });
    await fsPromises.mkdir(path.join(config.baseDirectory, 'src/schemas'), { recursive: true });
    await fsPromises.symlink(
      path.join(config.baseDirectory, 'pvlconfig.json'),
      path.join(config.baseDirectory, 'src/schemas/link.ts'),
    );

    const { diagnostics } = await compile(config);

    expect(codesAndSeverities(diagnostics)).toEqual([
      { code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED, severity: SEVERITY.ERROR },
      { code: DIAGNOSTIC_CODE.NO_INPUT_FILES, severity: SEVERITY.ERROR },
      { code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE, severity: SEVERITY.ERROR },
    ]);
  });

  it('writes nothing under strict with emit: false either, and reports no diagnostic for a clean run', async () => {
    const config = await resolveProject(
      { 'src/schemas/user.ts': CLEAN_FILE },
      { strict: true, emit: false },
    );

    expect(await compile(config)).toMatchObject({ diagnostics: [], written: false });
  });

  it('mirrors non-ASCII file names', async () => {
    const config = await resolveProject({ 'src/schemas/uživatel📁.ts': CLEAN_FILE });

    const { written } = await compile(config);

    expect(written).toBe(true);
    expect(await existsIn(config.baseDirectory, '.pvl/schemas/uživatel📁.ts')).toBe(true);
  });

  // N/A: wrong types, `undefined` and `null`, because the settings are typed and resolved and validated by `resolveConfig` first.
  // N/A: numbers, empty strings, collections, special keys, cyclic, frozen and class-instance objects, because each setting is validated by `resolveConfig`, whose tests cover them; an empty `include` is covered by NO_INPUT_FILES.
});
