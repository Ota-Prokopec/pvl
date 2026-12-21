import { ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import type { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { createModule, createModules } from '../testing/module.js';
import { Precheck } from './precheck.js';

/** Each diagnostic's code, and the file it names when it names one. */
const codes = (diagnostics: ReadonlyArray<Diagnostic>): string[] =>
  diagnostics.map(({ code, file }) => (file === undefined ? code : `${code} ${file}`));

describe('Precheck.precheckModules', () => {
  it('reports the program-wide errors first, then each module’s, in scan order', () => {
    const modules = createModules(
      {
        '/repo/src/b.ts': 'const internal = 1;\n',
        '/repo/src/a.ts': 'export const a = pvl.object({ ;\n',
      },
      { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.NodeNext },
    );

    expect(
      codes(
        Precheck.precheckModules({ modules, tsMorphProject: modules[0]!.moduleFile.getProject() }),
      ),
    ).toStrictEqual([
      DIAGNOSTIC_CODE.TYPE_CHECK_FAILED,
      `${DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING} /repo/src/b.ts`,
      `${DIAGNOSTIC_CODE.PARSE_FAILED} /repo/src/a.ts`,
    ]);
  });

  it('reports the program-wide errors once, with no module', () => {
    const [module] = createModules({ '/repo/src/a.ts': 'export {};\n' }, { noLib: true });
    const diagnostics = Precheck.precheckModules({
      modules: [],
      tsMorphProject: module!.moduleFile.getProject(),
    });
    expect(diagnostics.length).toBeGreaterThan(0);
    expect(diagnostics.every(({ file }) => file === undefined)).toBe(true);
  });

  it('reports nothing for modules that raise nothing, or for none', () => {
    const modules = createModules({ '/repo/src/a.ts': 'export const a = 1;\n' });
    const tsMorphProject = modules[0]!.moduleFile.getProject();
    expect(Precheck.precheckModules({ modules, tsMorphProject })).toStrictEqual([]);
    expect(Precheck.precheckModules({ modules: [], tsMorphProject })).toStrictEqual([]);
  });

  it('reads a frozen list of modules', () => {
    const modules = createModules({ '/repo/src/a.ts': 'const a = 1;\n' });
    expect(
      codes(
        Precheck.precheckModules({
          modules: Object.freeze(modules),
          tsMorphProject: modules[0]!.moduleFile.getProject(),
        }),
      ),
    ).toStrictEqual([`${DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING} /repo/src/a.ts`]);
  });

  // N/A: wrong types, `undefined` and `null`, because the modules and project are built by the run.
  // N/A: numbers, strings, cyclic and class-instance values, because it reads Modules and a project only.
});

describe('Precheck.precheckModule', () => {
  it('reports nothing for a module that parses, type-checks, exports and runs nothing', () => {
    expect(Precheck['precheckModule'](createModule('export const user = 1;\n'))).toStrictEqual([]);
  });

  it('reports only PARSE_FAILED for a module that does not parse', () => {
    expect(
      codes(
        Precheck['precheckModule'](
          createModule("export default 1;\nconsole.log('x');\nconst = ;\n"),
        ),
      ),
    ).toStrictEqual([`${DIAGNOSTIC_CODE.PARSE_FAILED} /repo/src/schemas/user.ts`]);
  });

  it('adds FILE_OUTSIDE_ROOT_DIR after PARSE_FAILED for a broken module outside the Root Directory', () => {
    expect(
      codes(Precheck['precheckModule'](createModule('const = ;\n', '/repo/lib/a.ts'))),
    ).toStrictEqual([
      `${DIAGNOSTIC_CODE.PARSE_FAILED} /repo/lib/a.ts`,
      `${DIAGNOSTIC_CODE.FILE_OUTSIDE_ROOT_DIR} /repo/lib/a.ts`,
    ]);
  });

  it('reports every other check in order: outside root, type check, default export, exports nothing, side effect', () => {
    expect(
      codes(
        Precheck['precheckModule'](
          createModule(
            "declare const log: (value: unknown) => void;\nconst count: number = 'one';\nlog(count);\nexport default count;\n",
            '/repo/lib/a.ts',
          ),
        ),
      ),
    ).toStrictEqual([
      `${DIAGNOSTIC_CODE.FILE_OUTSIDE_ROOT_DIR} /repo/lib/a.ts`,
      `${DIAGNOSTIC_CODE.TYPE_CHECK_FAILED} /repo/lib/a.ts`,
      `${DIAGNOSTIC_CODE.DEFAULT_EXPORT} /repo/lib/a.ts`,
      `${DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED} /repo/lib/a.ts`,
    ]);
  });

  it('reports FILE_EXPORTS_NOTHING for an empty module', () => {
    expect(codes(Precheck['precheckModule'](createModule('')))).toStrictEqual([
      `${DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING} /repo/src/schemas/user.ts`,
    ]);
  });

  // N/A: wrong types, `undefined` and `null`, because a Module is always built by the run from a scanned file.
  // N/A: numbers, strings, collections, cyclic, frozen and class-instance values, because each check's own cases walk the module's text.
});
