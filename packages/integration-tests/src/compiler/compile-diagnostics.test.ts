// Every diagnostic `runCompilation()` reports, by code, a case per way it
// is raised, and how one run reports several together.
import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODE, SEVERITY } from '@pcvl/compiler';
import { DEFAULT_FIXTURE_TSCONFIG, SCHEMA_FILE } from '../testing/consts.js';
import {
  compileProject,
  configJson,
  createFixture,
  diagnosticCodes,
  expectFailure,
  listFixtureFiles,
  schemaFile,
  readFixtureFile,
  typeCheckFailures,
} from '../testing/fixture.js';

describe('runCompilation(): diagnostics', () => {
  it('NO_CONFIG: no config file and no overrides', async () => {
    const root = await createFixture({ 'src/schemas/user.ts': SCHEMA_FILE });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [{ code: DIAGNOSTIC_CODE.NO_CONFIG }]);
  });

  it('CONFIG_UNREADABLE: an explicit config path that does not exist', async () => {
    const root = await createFixture({ 'src/schemas/user.ts': SCHEMA_FILE });

    const payload = await compileProject({ cwd: root, configPath: 'missing.json' });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.CONFIG_UNREADABLE, file: path.join(root, 'missing.json') },
    ]);
  });

  it('CONFIG_UNREADABLE: a config file that is not valid JSON', async () => {
    const root = await createFixture({
      'pvlconfig.json': '{ "destination": ',
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.CONFIG_UNREADABLE, file: path.join(root, 'pvlconfig.json') },
    ]);
  });

  it('INVALID_CONFIG: one diagnostic per failing setting, naming its path', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ include: 'src/**/*.ts', rootDir: 1, destination: true }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    const file = path.join(root, 'pvlconfig.json');
    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.INVALID_CONFIG, file },
      { code: DIAGNOSTIC_CODE.INVALID_CONFIG, file },
      { code: DIAGNOSTIC_CODE.INVALID_CONFIG, file },
    ]);
    expect(payload.diagnostics[0]?.message).toContain('include');
    expect(payload.diagnostics[1]?.message).toContain('rootDir');
    expect(payload.diagnostics[2]?.message).toContain('destination');
  });

  it.each([
    { key: 'destinaton', reason: 'a typo' },
    { key: 'withTypes', reason: 'a removed setting' },
    { key: 'watch', reason: 'a removed setting' },
  ])('INVALID_CONFIG: an unknown key, so $reason is reported', async ({ key }) => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ destination: 'out', [key]: true }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.INVALID_CONFIG, file: path.join(root, 'pvlconfig.json') },
    ]);
    expect(payload.diagnostics[0]?.message).toContain(key);
    expect(await listFixtureFiles(root, 'out')).toBe(undefined);
  });

  it('INVALID_CONFIG: a config file that is not an object', async () => {
    const root = await createFixture({
      'pvlconfig.json': '[]',
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.INVALID_CONFIG, file: path.join(root, 'pvlconfig.json') },
    ]);
  });

  it('INVALID_CONFIG: an override of the wrong type, with no file', async () => {
    const root = await createFixture({ 'src/schemas/user.ts': SCHEMA_FILE });

    const payload = await compileProject({
      cwd: root,
      overrides: { destination: 42 as unknown as string },
    });

    expectFailure(payload, [{ code: DIAGNOSTIC_CODE.INVALID_CONFIG }]);
  });

  it('NO_INPUT_FILES: include matches no file', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ include: ['schemas/*.ts'] }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [{ code: DIAGNOSTIC_CODE.NO_INPUT_FILES }]);
    expect(await listFixtureFiles(root, '.pvl')).toBe(undefined);
  });

  it('NO_INPUT_FILES: include matches only directories', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ include: ['src/*'] }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [{ code: DIAGNOSTIC_CODE.NO_INPUT_FILES }]);
  });

  it('DESTINATION_INSIDE_INCLUDE: include would match a file written into the destination', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ include: ['src/**/*.ts'], destination: 'src/compiled' }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.DESTINATION_INSIDE_INCLUDE, file: path.join(root, 'src/compiled') },
    ]);
    expect(await listFixtureFiles(root, 'src/compiled')).toBe(undefined);
  });

  it('DESTINATION_INSIDE_INCLUDE: also outside the base directory', async () => {
    const root = await createFixture({
      'app/pvlconfig.json': configJson({
        include: ['../shared/**/*.ts'],
        rootDir: '../shared',
        destination: '../shared/out',
      }),
      'app/tsconfig.json': DEFAULT_FIXTURE_TSCONFIG,
      'shared/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: path.join(root, 'app') });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.DESTINATION_INSIDE_INCLUDE, file: path.join(root, 'shared/out') },
    ]);
  });

  it('DESTINATION_UNWRITABLE: the destination is an existing file', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ destination: 'out' }),
      'src/schemas/user.ts': SCHEMA_FILE,
      out: 'notes',
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.DESTINATION_UNWRITABLE, file: path.join(root, 'out') },
    ]);
    expect(await readFixtureFile(root, 'out')).toBe('notes');
  });

  it('DESTINATION_UNWRITABLE: a parent of the destination is a file', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ destination: 'notes.txt/out' }),
      'src/schemas/user.ts': SCHEMA_FILE,
      'notes.txt': '',
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.DESTINATION_UNWRITABLE, file: path.join(root, 'notes.txt/out') },
    ]);
    expect(await readFixtureFile(root, 'notes.txt')).toBe('');
  });

  it('DESTINATION_UNWRITABLE: the directory the destination would be created in is read-only', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ destination: 'locked/nested/out' }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });
    await fsPromises.mkdir(path.join(root, 'locked'));
    await fsPromises.chmod(path.join(root, 'locked'), 0o555);

    try {
      const payload = await compileProject({ cwd: root });

      expectFailure(payload, [
        {
          code: DIAGNOSTIC_CODE.DESTINATION_UNWRITABLE,
          file: path.join(root, 'locked/nested/out'),
        },
      ]);
      expect(await listFixtureFiles(root, 'locked')).toEqual([]);
    } finally {
      await fsPromises.chmod(path.join(root, 'locked'), 0o755);
    }
  });

  it('DESTINATION_NOT_EMPTY: the destination holds files the compiler did not write', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ destination: 'src/app' }),
      'src/schemas/user.ts': SCHEMA_FILE,
      'src/app/main.ts': 'start();\n',
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.DESTINATION_NOT_EMPTY, file: path.join(root, 'src/app') },
    ]);
    expect(await listFixtureFiles(root, 'src/app')).toEqual(['main.ts']);
  });

  it('TSCONFIG_UNREADABLE: the tsconfig is not valid JSON', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'tsconfig.json': '{ "compilerOptions": ',
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE, file: path.join(root, 'tsconfig.json') },
    ]);
    expect(await listFixtureFiles(root, '.pvl')).toBe(undefined);
  });

  it('TSCONFIG_UNREADABLE: the tsconfig extends a file that does not exist', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'tsconfig.json': JSON.stringify({ extends: './missing.json' }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE, file: path.join(root, 'tsconfig.json') },
    ]);
  });

  it('TSCONFIG_UNREADABLE: the tsconfig exists but may not be read', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'tsconfig.json': '{}',
      'src/schemas/user.ts': SCHEMA_FILE,
    });
    await fsPromises.chmod(path.join(root, 'tsconfig.json'), 0o000);

    try {
      const payload = await compileProject({ cwd: root });

      expectFailure(payload, [
        { code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE, file: path.join(root, 'tsconfig.json') },
      ]);
    } finally {
      await fsPromises.chmod(path.join(root, 'tsconfig.json'), 0o644);
    }
  });

  it('TSCONFIG_UNREADABLE: not raised for a tsconfig whose include matches no file', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'tsconfig.json': JSON.stringify({ include: ['app/**/*.ts'] }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expect(payload.diagnostics).toEqual([]);
  });

  it('TSCONFIG_UNREADABLE: reported after the destination checks, and before any scanned file', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ include: ['src/**/*.ts'], destination: 'src/compiled' }),
      'tsconfig.json': '{ "compilerOptions": ',
      'src/schemas/user.ts': SCHEMA_FILE,
      'src/schemas/broken.ts': 'export const = pvl.object({;\n',
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.DESTINATION_INSIDE_INCLUDE, file: path.join(root, 'src/compiled') },
      { code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE, file: path.join(root, 'tsconfig.json') },
    ]);
  });

  it('PARSE_FAILED: a scanned file is not valid syntax', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': SCHEMA_FILE,
      'src/schemas/broken.ts': 'export const = pvl.object({;\n',
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.PARSE_FAILED, file: path.join(root, 'src/schemas/broken.ts') },
    ]);
    expect(await listFixtureFiles(root, '.pvl')).toBe(undefined);
  });

  it('FILE_OUTSIDE_ROOT_DIR: a scanned file is not under rootDir', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ include: ['src/schemas/*.ts', 'lib/*.ts'] }),
      'src/schemas/user.ts': SCHEMA_FILE,
      'lib/helpers.ts': 'export const label = 1;\n',
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.FILE_OUTSIDE_ROOT_DIR, file: path.join(root, 'lib/helpers.ts') },
    ]);
  });

  it('SYMLINK_SKIPPED: one warning per symlink include matches, a dangling one included, which is not mirrored', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ include: ['src/schemas/**/*.ts', 'src/schemas/linked.ts'] }),
      'src/schemas/user.ts': SCHEMA_FILE,
      'src/schemas/linked.ts': { symlinkTo: '../../shared/team.ts' },
      'src/schemas/dangling.ts': { symlinkTo: 'missing.ts' },
      'shared/team.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expect(payload.diagnostics.map((diagnostic) => ({ ...diagnostic }))).toStrictEqual(
      ['src/schemas/dangling.ts', 'src/schemas/linked.ts'].map((symlinkPath) => ({
        code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED,
        severity: SEVERITY.WARNING,
        message: expect.any(String),
        file: path.join(root, symlinkPath),
      })),
    );
    expect(payload.written).toBe(true);
    expect(await listFixtureFiles(root, '.pvl/schemas')).toEqual(['user.ts']);
  });

  it('SYMLINK_SKIPPED: a pattern going through a symlinked directory scans nothing under it, with one warning on the symlink', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({
        include: ['src/schemas/**/*.ts', 'src/schemas/linked/*.ts', 'src/schemas/linked/deep/*.ts'],
      }),
      'src/schemas/user.ts': SCHEMA_FILE,
      'src/schemas/linked': { symlinkTo: '../../shared' },
      'shared/team.ts': SCHEMA_FILE,
      'shared/deep/admin.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expect(payload.diagnostics.map((diagnostic) => ({ ...diagnostic }))).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED,
        severity: SEVERITY.WARNING,
        message: expect.any(String),
        file: path.join(root, 'src/schemas/linked'),
      },
    ]);
    expect(await listFixtureFiles(root, '.pvl/schemas')).toEqual(['user.ts']);
  });

  it('SYMLINK_SKIPPED: strict turns it into an error that writes nothing', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': SCHEMA_FILE,
      'src/schemas/linked.ts': { symlinkTo: 'user.ts' },
    });

    const payload = await compileProject({ cwd: root, overrides: { strict: true } });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED, file: path.join(root, 'src/schemas/linked.ts') },
    ]);
    expect(await listFixtureFiles(root, '.pvl')).toBe(undefined);
  });

  it('FILE_EXPORTS_NOTHING: a warning that still writes', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': SCHEMA_FILE,
      'src/schemas/setup.ts': 'const internal = 1;\n',
    });

    const payload = await compileProject({ cwd: root });

    expect(payload.diagnostics.map((diagnostic) => ({ ...diagnostic }))).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING,
        severity: SEVERITY.WARNING,
        message: expect.any(String),
        file: path.join(root, 'src/schemas/setup.ts'),
      },
    ]);
    expect(payload.written).toBe(true);
    expect(await readFixtureFile(root, '.pvl/schemas/setup.ts')).toContain('const internal = 1;');
  });

  it('DEFAULT_EXPORT: a warning per statement for every form of default export, that still writes', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      // `export =` type-checks only under a module format that keeps it.
      'tsconfig.json': JSON.stringify({ compilerOptions: { module: 'Preserve', strict: true } }),
      'src/lib/legacy.ts': 'export default 1;\n',
      'src/schemas/a.ts': "import { pvl } from '@pcvl/schema';\nexport default pvl.string();\n",
      'src/schemas/b.ts': 'export default function format(): void {}\n',
      'src/schemas/c.ts': 'const c = 1;\nexport { c as default };\n',
      'src/schemas/d.ts': "export { default } from '../lib/legacy.js';\n",
      'src/schemas/e.ts': 'const e = 1;\nexport = e;\n',
    });

    const payload = await compileProject({ cwd: root });

    expect(payload.diagnostics.map((diagnostic) => ({ ...diagnostic }))).toStrictEqual(
      ['a', 'b', 'c', 'd', 'e'].map((name) => ({
        code: DIAGNOSTIC_CODE.DEFAULT_EXPORT,
        severity: SEVERITY.WARNING,
        message: expect.any(String),
        file: path.join(root, `src/schemas/${name}.ts`),
      })),
    );
    expect(payload.written).toBe(true);
    expect(await readFixtureFile(root, '.pvl/schemas/c.ts')).toContain('export { c as default };');
  });

  it('DEFAULT_EXPORT: not raised for a default re-exported under a name', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/lib/legacy.ts': 'export default 1;\n',
      'src/schemas/a.ts': "export { default as legacy } from '../lib/legacy.js';\n",
    });

    const payload = await compileProject({ cwd: root });

    expect(payload.diagnostics).toEqual([]);
  });

  it('DEFAULT_EXPORT: strict turns it into an error that writes nothing', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': `${SCHEMA_FILE}export default user;\n`,
    });

    const payload = await compileProject({ cwd: root, overrides: { strict: true } });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.DEFAULT_EXPORT, file: path.join(root, 'src/schemas/user.ts') },
    ]);
    expect(await listFixtureFiles(root, '.pvl')).toBe(undefined);
  });

  it('SIDE_EFFECT_COPIED: a warning that still copies the statement and writes', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': `${SCHEMA_FILE}\nif (Math.random() > 0.5) {\n  console.log(user);\n}\n`,
    });

    const payload = await compileProject({ cwd: root });

    expect(payload.diagnostics.map((diagnostic) => ({ ...diagnostic }))).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
        severity: SEVERITY.WARNING,
        message: expect.any(String),
        file: path.join(root, 'src/schemas/user.ts'),
      },
    ]);
    expect(payload.written).toBe(true);
    expect(await readFixtureFile(root, '.pvl/schemas/user.ts')).toContain('console.log(user);');
  });

  it('SIDE_EFFECT_COPIED: strict turns it into an error that writes nothing', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': `${SCHEMA_FILE}console.log(user);\n`,
    });

    const payload = await compileProject({ cwd: root, overrides: { strict: true } });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED, file: path.join(root, 'src/schemas/user.ts') },
    ]);
    expect(await listFixtureFiles(root, '.pvl')).toBe(undefined);
  });

  it('SIDE_EFFECT_COPIED: not raised for a directive, which runs no code', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': `'use strict';\n${SCHEMA_FILE}`,
    });

    const payload = await compileProject({ cwd: root, overrides: { strict: true } });

    expect(payload.diagnostics).toStrictEqual([]);
    expect(payload.written).toBe(true);
  });

  it('strict: promotes a warning to an error, so the previous output is kept', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/setup.ts': 'const internal = 1;\n',
      '.pvl/.pvl-generated': '',
      '.pvl/index.ts': 'previous output',
    });

    const payload = await compileProject({ cwd: root, overrides: { strict: true } });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING, file: path.join(root, 'src/schemas/setup.ts') },
    ]);
    expect(await readFixtureFile(root, '.pvl/index.ts')).toBe('previous output');
  });

  it('COMPILE_ARGUMENT_UNRESOLVABLE: an argument no const holds, imported or not, or a spread method argument, with how to write an import that is followed', async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': SCHEMA_FILE,
      'src/shared/fallback.ts':
        "import { pvl } from '@pcvl/schema';\n\nexport default pvl.string();\n",
      'src/shared/named.ts':
        "import { pvl } from '@pcvl/schema';\n\nconst named = pvl.string();\nexport default named;\n",
      'lib/external.d.ts': 'export declare const external: unknown;\n',
      [schemaFilePath]: [
        "import { pvl } from '@pcvl/schema';",
        "import { user } from './user.js';",
        "import * as schemas from './user.js';",
        "import * as defaults from '../shared/named.js';",
        "import fallback from '../shared/fallback.js';",
        "import { external } from '../../lib/external.js';",
        '',
        'const makeSchema = () => pvl.object({});',
        'const limits = [3] as const;',
        "const options = { message: 'too long' };",
        'export const defaultExpression = pvl.compile(fallback);',
        'export const namespaced = pvl.compile(schemas.user);',
        'export const namespacedDefault = pvl.compile(defaults.default);',
        'export const declared = pvl.compile(external);',
        'export const built = pvl.compile(makeSchema());',
        'export const spread = pvl.compile(pvl.object({ ...user.shape }));',
        'export const spreadArgument = pvl.compile(pvl.array(pvl.string()).max(...limits));',
        "export const spreadOptions = pvl.compile(pvl.string().max(3, { ...options, message: 'long' }));",
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      // `external` is `unknown`, which no Schema parameter takes.
      ...typeCheckFailures(1, path.join(root, schemaFilePath)),
      ...Array.from({ length: 8 }, () => ({
        code: DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        file: path.join(root, schemaFilePath),
      })),
    ]);
    expect(payload.diagnostics.slice(1, 4).map(({ message }) => message)).toEqual([
      expect.stringContaining(
        "`fallback` is a default-exported expression on line 3 of ../shared/fallback.ts, which the compiler doesn't follow. A default export is followed when it names a `const`: `const fallback = pvl.object(…); export default fallback;`.",
      ),
      expect.stringContaining(
        "Import the Schema by its name instead: `import { user } from './user.js'`.",
      ),
      expect.stringContaining(
        "Import the default export instead: `import schema from '../shared/named.js'`.",
      ),
    ]);
  });

  it('RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA: an Imported Schema passes a Runtime Argument written in its own file, reported on the compiling one', async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/shared/user.ts': [
        "import { pvl } from '@pcvl/schema';",
        '',
        'const isNice = (name: string): boolean => name.length > 0;',
        'export const user = pvl.object({ name: pvl.string().refine(isNice) });',
        '',
      ].join('\n'),
      [schemaFilePath]: schemaFile(
        "import { user } from '../shared/user.js';\nexport const team = pvl.compile(pvl.object({ user }));",
      ),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      {
        code: DIAGNOSTIC_CODE.RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA,
        file: path.join(root, schemaFilePath),
      },
    ]);
  });

  it("RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA: an Imported Schema's .default() value, a Runtime Argument even written as a literal", async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/shared/user.ts': [
        "import { pvl } from '@pcvl/schema';",
        '',
        "export const user = pvl.object({ role: pvl.string().default('guest') });",
        '',
      ].join('\n'),
      [schemaFilePath]: schemaFile(
        "import { user } from '../shared/user.js';\nexport const team = pvl.compile(pvl.object({ user }));",
      ),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      {
        code: DIAGNOSTIC_CODE.RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA,
        file: path.join(root, schemaFilePath),
      },
    ]);
  });

  it("RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA: an Imported Schema's date bound, a Runtime Argument as a Date is never a literal", async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/shared/event.ts': [
        "import { pvl } from '@pcvl/schema';",
        '',
        'export const event = pvl.object({ at: pvl.date().min(new Date(0)) });',
        '',
      ].join('\n'),
      [schemaFilePath]: schemaFile(
        "import { event } from '../shared/event.js';\nexport const calendar = pvl.compile(pvl.object({ event }));",
      ),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      {
        code: DIAGNOSTIC_CODE.RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA,
        file: path.join(root, schemaFilePath),
      },
    ]);
  });

  it("RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA: an Imported Schema's pvl.instance() class, a Runtime Argument passed to a factory", async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/shared/failure.ts': [
        "import { pvl } from '@pcvl/schema';",
        '',
        'export const failure = pvl.object({ error: pvl.instance(Error) });',
        '',
      ].join('\n'),
      [schemaFilePath]: schemaFile(
        "import { failure } from '../shared/failure.js';\nexport const report = pvl.compile(pvl.object({ failure }));",
      ),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      {
        code: DIAGNOSTIC_CODE.RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA,
        file: path.join(root, schemaFilePath),
      },
    ]);
  });

  it('COMPILE_ARGUMENT_UNRESOLVABLE: a factory argument naming what shadows a top-level const', async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      [schemaFilePath]: [
        "import { pvl } from '@pcvl/schema';",
        '',
        "const kind = 'user';",
        'const name = pvl.string();',
        "export const makeKind = (kind: 'admin') => pvl.compile(pvl.literal(kind));",
        'export const makeUser = (name: unknown) => pvl.compile(pvl.object({ name }));',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      // The parameter `name` is `unknown`, which no field takes.
      ...typeCheckFailures(1, path.join(root, schemaFilePath)),
      ...Array.from({ length: 2 }, () => ({
        code: DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        file: path.join(root, schemaFilePath),
      })),
    ]);
  });

  it('COMPILE_ARGUMENT_CYCLE: an argument or a factory argument that reaches its own const', async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      [schemaFilePath]: [
        "import { pvl } from '@pcvl/schema';",
        '',
        'const user = pvl.object({ friend: user });',
        'const first = second;',
        'const second = first;',
        'export const selfReferencing = pvl.compile(user);',
        'export const mutual = pvl.compile(pvl.object({ name: first }));',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      // TypeScript's TS2448 and TS7022 for the same consts.
      ...typeCheckFailures(5, path.join(root, schemaFilePath)),
      ...Array.from({ length: 2 }, () => ({
        code: DIAGNOSTIC_CODE.COMPILE_ARGUMENT_CYCLE,
        file: path.join(root, schemaFilePath),
      })),
    ]);
  });

  it('UNSUPPORTED_SCHEMA: not raised for a primitive, a literal or an enum pvl.compile() wraps, nor for .optional()/.nullable() on the wrapped Schema', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/compiled.ts': [
        "import { pvl } from '@pcvl/schema';",
        '',
        'export const name = pvl.compile(pvl.string().min(1));',
        "export const kind = pvl.compile(pvl.literal('user'));",
        "export const role = pvl.compile(pvl.enum(['A', 'B']));",
        'export const optionalRoot = pvl.compile(pvl.object({}).optional());',
        'export const nullableRoot = pvl.compile(pvl.array(pvl.number()).nullable().optional());',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expect(payload.diagnostics).toEqual([]);
    expect(payload.written).toBe(true);
    const mirrored = await readFixtureFile(root, '.pvl/schemas/compiled.ts');
    for (const [index, exportName] of [
      'name',
      'kind',
      'role',
      'optionalRoot',
      'nullableRoot',
    ].entries()) {
      // An array's is built by a generic arrow function, typing its element.
      expect(mirrored).toMatch(
        new RegExp(
          `export const ${exportName} = \\(.*class PvlCompiledSchema${String(index)} implements PvlSchema<`,
        ),
      );
    }
  });

  it('COMPILE_RESULT_MODIFIED: a Modifier or a Shape Method chained onto the result, but not validate(), standalone(), shape, element, key or value', async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      [schemaFilePath]: [
        "import { pvl } from '@pcvl/schema';",
        '',
        'export const user = pvl.compile(pvl.object({})).optional();',
        'export const tags = pvl.compile(pvl.array(pvl.string())).min(1);',
        'export const checked = pvl.compile(pvl.object({})).validate({});',
        'export const marked = pvl.compile(pvl.string()).standalone();',
        'export const shape = pvl.compile(pvl.object({ name: pvl.string().standalone() })).shape;',
        'export const element = pvl.compile(pvl.array(pvl.string().standalone())).element;',
        'export const key = pvl.compile(pvl.map(pvl.string().standalone(), pvl.number())).key;',
        'export const value = pvl.compile(pvl.map(pvl.string(), pvl.number().standalone())).value;',
        'export const extended = pvl.compile(pvl.object({})).extend({ name: pvl.string() });',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      // A Compiled Schema has none of the chained methods.
      ...typeCheckFailures(3, path.join(root, schemaFilePath)),
      ...Array.from({ length: 3 }, () => ({
        code: DIAGNOSTIC_CODE.COMPILE_RESULT_MODIFIED,
        file: path.join(root, schemaFilePath),
      })),
    ]);
  });

  it("SHAPE_METHOD_UNKNOWN_KEY: an .omit() or .pick() mask naming a key the shape doesn't declare", async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      [schemaFilePath]: [
        "import { pvl } from '@pcvl/schema';",
        '',
        'const user = pvl.object({ id: pvl.string(), password: pvl.string() });',
        'export const omitted = pvl.compile(user.omit({ pasword: true }));',
        'export const picked = pvl.compile(user.extend({ name: pvl.string() }).pick({ id: true, email: true }));',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      // A mask's type takes only the shape's keys.
      ...typeCheckFailures(2, path.join(root, schemaFilePath)),
      { code: DIAGNOSTIC_CODE.SHAPE_METHOD_UNKNOWN_KEY, file: path.join(root, schemaFilePath) },
      { code: DIAGNOSTIC_CODE.SHAPE_METHOD_UNKNOWN_KEY, file: path.join(root, schemaFilePath) },
    ]);
  });

  it('UNSUPPORTED_SCHEMA: a Shape Method chained after another call, .standalone() included', async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      [schemaFilePath]: [
        "import { pvl } from '@pcvl/schema';",
        '',
        'const base = pvl.object({ id: pvl.string() });',
        'export const strict = pvl.compile(base.strict().extend({ name: pvl.string() }));',
        'export const marked = pvl.compile(base.standalone().omit({ id: true }));',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      // The Schema's type has no Shape Method there either.
      ...typeCheckFailures(2, path.join(root, schemaFilePath)),
      { code: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA, file: path.join(root, schemaFilePath) },
      { code: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA, file: path.join(root, schemaFilePath) },
    ]);
  });

  it("COMPILE_ARGUMENT_UNRESOLVABLE: a Shape Method's argument that can't be read statically", async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      [schemaFilePath]: [
        "import { pvl } from '@pcvl/schema';",
        '',
        'const makeShape = () => ({ name: pvl.string() });',
        'const base = pvl.object({ id: pvl.string() });',
        'export const extended = pvl.compile(base.extend(makeShape()));',
        'export const omitted = pvl.compile(base.omit({ ...{ id: true } }));',
        'export const missing = pvl.compile(base.pick());',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      // `.pick()` takes a mask.
      ...typeCheckFailures(1, path.join(root, schemaFilePath)),
      ...Array.from({ length: 3 }, () => ({
        code: DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        file: path.join(root, schemaFilePath),
      })),
    ]);
  });

  it('UNSUPPORTED_SCHEMA: what is not compiled yet, one diagnostic per problem', async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      [schemaFilePath]: [
        "import { pvl } from '@pcvl/schema';",
        '',
        'export const deepUnion = pvl.compile(pvl.object({ tags: pvl.array(pvl.object({ id: pvl.union([pvl.string()]), age: pvl.number().coerce() })) }));',
        'export const union = pvl.compile(pvl.union([pvl.string(), pvl.number()]));',
        'export const twice = pvl.compile(pvl.object({ id: pvl.union([pvl.string()]), name: pvl.union([pvl.number()]).optional() }));',
        'export const refined = pvl.compile(pvl.array(pvl.union([pvl.string()])).refine((v) => v.length > 0).transform((v) => v.length));',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(
      payload,
      Array.from({ length: 5 }, () => ({
        code: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
        file: path.join(root, schemaFilePath),
      })),
    );
  });

  it('UNSUPPORTED_SCHEMA: a method @pcvl/schema does not have, on pvl or chained, only the first in a Schema', async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      [schemaFilePath]: [
        "import { pvl } from '@pcvl/schema';",
        '',
        'export const chained = pvl.compile(pvl.string().foo());',
        'export const factory = pvl.compile(pvl.foo());',
        'export const first = pvl.compile(pvl.object({ name: pvl.string().foo(), id: pvl.union([pvl.string()]) }));',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      // `.foo()` exists on no Schema.
      ...typeCheckFailures(3, path.join(root, schemaFilePath)),
      ...Array.from({ length: 3 }, () => ({
        code: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
        file: path.join(root, schemaFilePath),
      })),
    ]);
  });

  it('COMPILE_ARGUMENT_UNRESOLVABLE: a receiver that cannot be read, before a method @pcvl/schema does not have chained onto it', async () => {
    const schemaFilePath = 'src/schemas/compiled.ts';
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      [schemaFilePath]: [
        "import { pvl } from '@pcvl/schema';",
        '',
        'export const makeName = (z: unknown) => pvl.compile(z.string().foo());',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      // `z` is `unknown`, so it has no `.string()`.
      ...typeCheckFailures(1, path.join(root, schemaFilePath)),
      {
        code: DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        file: path.join(root, schemaFilePath),
      },
    ]);
  });

  it('reports every error from one run together', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ include: ['src/**/*.ts'], destination: 'src/out' }),
    });

    const payload = await compileProject({ cwd: root });

    expect(diagnosticCodes(payload)).toEqual([
      DIAGNOSTIC_CODE.DESTINATION_INSIDE_INCLUDE,
      DIAGNOSTIC_CODE.NO_INPUT_FILES,
    ]);
  });

  it('reports every mirror error and warning from one run together', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ include: ['src/schemas/*.ts', 'lib/*.ts'] }),
      'src/schemas/user.ts': SCHEMA_FILE,
      'src/schemas/broken.ts': 'export default = ;\n',
      'src/schemas/setup.ts': 'const internal = 1;\n',
      'lib/helpers.ts': 'export const label = 1;\n',
    });

    const payload = await compileProject({ cwd: root });

    expect(
      payload.diagnostics.map(({ code, severity, file }) => ({ code, severity, file })),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.FILE_OUTSIDE_ROOT_DIR,
        severity: SEVERITY.ERROR,
        file: path.join(root, 'lib/helpers.ts'),
      },
      {
        code: DIAGNOSTIC_CODE.PARSE_FAILED,
        severity: SEVERITY.ERROR,
        file: path.join(root, 'src/schemas/broken.ts'),
      },
      {
        code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING,
        severity: SEVERITY.WARNING,
        file: path.join(root, 'src/schemas/setup.ts'),
      },
    ]);
    expect(payload.written).toBe(false);
  });

  it("reports one file's diagnostics in a fixed order, only FILE_OUTSIDE_ROOT_DIR beside PARSE_FAILED, and no pvl.compile(...) error after a precheck error", async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ include: ['lib/*.ts'] }),
      'lib/broken.ts': 'export default = ;\n',
      'lib/legacy.ts': [
        "import { pvl } from '@pcvl/schema';",
        "import { address } from './address.js';",
        '',
        "console.log('loaded');",
        'export const home = pvl.compile(address);',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expect(
      payload.diagnostics.map(({ code, severity, file }) => ({ code, severity, file })),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.PARSE_FAILED,
        severity: SEVERITY.ERROR,
        file: path.join(root, 'lib/broken.ts'),
      },
      {
        code: DIAGNOSTIC_CODE.FILE_OUTSIDE_ROOT_DIR,
        severity: SEVERITY.ERROR,
        file: path.join(root, 'lib/broken.ts'),
      },
      {
        code: DIAGNOSTIC_CODE.FILE_OUTSIDE_ROOT_DIR,
        severity: SEVERITY.ERROR,
        file: path.join(root, 'lib/legacy.ts'),
      },
      // `./address.js` doesn't exist.
      {
        code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED,
        severity: SEVERITY.ERROR,
        file: path.join(root, 'lib/legacy.ts'),
      },
      {
        code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
        severity: SEVERITY.WARNING,
        file: path.join(root, 'lib/legacy.ts'),
      },
    ]);
    expect(payload.written).toBe(false);
  });

  it('reads the pvl.compile(...) calls after a precheck that raised only warnings', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/lib/address.ts': [
        "import { pvl } from '@pcvl/schema';",
        '',
        'export const address = (() => pvl.object({}))();',
        '',
      ].join('\n'),
      'src/schemas/legacy.ts': [
        "import { pvl } from '@pcvl/schema';",
        "import { address } from '../lib/address.js';",
        '',
        "console.log('loaded');",
        'export const home = pvl.compile(address);',
        '',
      ].join('\n'),
    });

    const payload = await compileProject({ cwd: root });

    expect(diagnosticCodes(payload)).toEqual([
      DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
      DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
    ]);
    expect(payload.written).toBe(false);
  });
});
