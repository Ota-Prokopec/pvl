// The compiling suite's type check: the whole `pvl compile` mirror of the case
// corpus compiles under strict TypeScript, with no error at all.
import * as fs from 'node:fs';
import * as url from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const PACKAGE_ROOT = url.fileURLToPath(new URL('../../', import.meta.url));
const MIRROR = `${PACKAGE_ROOT}.pvl/corpus/`;

describe('the emitted mirror of the case corpus', () => {
  it('type-checks under strict TypeScript', () => {
    const configPath = `${PACKAGE_ROOT}tsconfig.json`;
    const { config } = ts.readConfigFile(configPath, (path) => ts.sys.readFile(path));
    const { options } = ts.parseJsonConfigFileContent(config, ts.sys, PACKAGE_ROOT);
    const program = ts.createProgram(
      fs.readdirSync(MIRROR).map((file) => `${MIRROR}${file}`),
      { ...options, strict: true, noEmit: true },
    );

    const host: ts.FormatDiagnosticsHost = {
      getCanonicalFileName: (path) => path,
      getCurrentDirectory: () => PACKAGE_ROOT,
      getNewLine: () => '\n',
    };
    const errors = ts
      .getPreEmitDiagnostics(program)
      .map((diagnostic) => ts.formatDiagnostic(diagnostic, host));

    expect(errors).toEqual([]);
  }, 120_000);
});
