// The type check `runCompilation()` runs over every scanned file under the
// application's tsconfig: TYPE_CHECK_FAILED, and the TSCONFIG_UNREADABLE
// cases the tsconfig being required adds.
import * as path from 'node:path';
import { escapeRegExp } from 'lodash-es';
import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODE } from '@pcvl/compiler';
import { SCHEMA_FILE } from '../testing/consts.js';
import {
  compileProject,
  configJson,
  createFixture,
  diagnosticCodes,
  expectFailure,
  listFixtureFiles,
  schemaFile,
} from '../testing/fixture.js';

describe('runCompilation(): the type check', () => {
  it('TYPE_CHECK_FAILED: one per type error of a scanned file, naming its line, column and TS code', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': SCHEMA_FILE,
      'src/schemas/broken.ts':
        "export const count: number = 'one';\nexport const name: string = 2;\n",
    });

    const payload = await compileProject({ cwd: root });

    const file = path.join(root, 'src/schemas/broken.ts');
    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED, file },
      { code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED, file },
    ]);
    expect(payload.diagnostics.map(({ message }) => message)).toEqual([
      expect.stringMatching(new RegExp(`^${escapeRegExp(file)}:1:14 TS2322: `, 'u')),
      expect.stringMatching(new RegExp(`^${escapeRegExp(file)}:2:14 TS2322: `, 'u')),
    ]);
    expect(await listFixtureFiles(root, '.pvl')).toBe(undefined);
  });

  it('TYPE_CHECK_FAILED: an error only inside an imported file is not reported, its effect on the scanned file is', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': [
        "import { pvl } from '@pcvl/schema';",
        "import { label, missing } from '../lib/helpers.js';",
        '',
        'export const user = pvl.object({ name: pvl.string() });',
        'export const tag = label + missing;',
        '',
      ].join('\n'),
      'src/lib/helpers.ts': "export const label: string = 1;\nexport const other: number = 'x';\n",
    });

    const payload = await compileProject({ cwd: root });

    const file = path.join(root, 'src/schemas/user.ts');
    expectFailure(payload, [{ code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED, file }]);
    expect(payload.diagnostics[0]?.message).toMatch(/:2:17 TS2305: /u);
  });

  it('TYPE_CHECK_FAILED: a grammar error only the checker reports', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': `${SCHEMA_FILE}return;\n`,
    });

    const payload = await compileProject({ cwd: root });

    expect(diagnosticCodes(payload)).toEqual([
      DIAGNOSTIC_CODE.TYPE_CHECK_FAILED,
      DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
    ]);
    expect(payload.diagnostics[0]?.message).toMatch(/:4:1 TS1108: /u);
    expect(payload.written).toBe(false);
  });

  it('TYPE_CHECK_FAILED: a file with type errors still reports its other diagnostics', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': schemaFile(
        [
          "export const count: number = 'one';",
          'export const user = pvl.compile(pvl.union([pvl.string()]));',
        ].join('\n'),
      ),
    });

    const payload = await compileProject({ cwd: root });

    const file = path.join(root, 'src/schemas/user.ts');
    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED, file },
      { code: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA, file },
    ]);
  });

  it('TYPE_CHECK_FAILED: checked under the application tsconfig options, `strict` included', async () => {
    const source = schemaFile('export const twice = (value) => value * 2;');
    const strictRoot = await createFixture({
      'pvlconfig.json': configJson({}),
      'src/schemas/user.ts': source,
    });
    const looseRoot = await createFixture({
      'pvlconfig.json': configJson({}),
      'tsconfig.json': JSON.stringify({ compilerOptions: { strict: false } }),
      'src/schemas/user.ts': source,
    });

    const [strictPayload, loosePayload] = await Promise.all([
      compileProject({ cwd: strictRoot }),
      compileProject({ cwd: looseRoot }),
    ]);

    expectFailure(strictPayload, [
      {
        code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED,
        file: path.join(strictRoot, 'src/schemas/user.ts'),
      },
    ]);
    expect(strictPayload.diagnostics[0]?.message).toContain('TS7006');
    expect(loosePayload.diagnostics).toEqual([]);
  });

  it('TYPE_CHECK_FAILED: an invalid combination of compiler options, naming no file', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'tsconfig.json': JSON.stringify({
        compilerOptions: { module: 'ESNext', moduleResolution: 'NodeNext' },
      }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expect(payload.diagnostics).toContainEqual(
      expect.objectContaining({
        code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED,
        message: expect.stringMatching(/^TS5110: /u),
      }),
    );
    expect(
      payload.diagnostics.find(({ message }) => message.startsWith('TS5110'))?.file,
    ).toBeUndefined();
    expect(payload.written).toBe(false);
  });

  it('TSCONFIG_UNREADABLE: the tsconfig does not exist', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({ tsconfig: 'tsconfig.app.json' }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE, file: path.join(root, 'tsconfig.app.json') },
    ]);
  });

  it('TSCONFIG_UNREADABLE: the tsconfig is solution-style, naming no file but other tsconfigs', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      'tsconfig.json': JSON.stringify({ files: [], references: [{ path: './tsconfig.app.json' }] }),
      'tsconfig.app.json': JSON.stringify({ compilerOptions: { strict: true } }),
      'src/schemas/user.ts': SCHEMA_FILE,
    });

    const payload = await compileProject({ cwd: root });

    expectFailure(payload, [
      { code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE, file: path.join(root, 'tsconfig.json') },
    ]);
    expect(payload.diagnostics[0]?.message).toContain('`tsconfig`');
  });
});
