import { ts, type Statement } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import type { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import { createModule, createModules } from '../testing/module.js';
import {
  findDefaultExportDiagnostics,
  findExportsNothingDiagnostics,
  findOutsideRootDirectoryDiagnostics,
  findParseFailureDiagnostics,
  findProgramTypeCheckDiagnostics,
  findSideEffectDiagnostics,
  findStatementDiagnostics,
  findTypeCheckDiagnostics,
  spellTsDiagnostic,
} from './utils.js';

const USER_PATH = '/repo/src/schemas/user.ts' as const;

/** Each diagnostic as a plain object, so `toStrictEqual` compares its fields alone. */
const plain = (diagnostics: ReadonlyArray<Diagnostic>): object[] =>
  diagnostics.map((diagnostic) => ({ ...diagnostic }));

/** Each diagnostic's message. */
const messages = (diagnostics: ReadonlyArray<Diagnostic>): string[] =>
  diagnostics.map(({ message }) => message);

/** A TypeScript error diagnostic of `code` reading `messageText`, about no file. */
const tsDiagnostic = (
  code: number,
  messageText: string | ts.DiagnosticMessageChain,
): ts.Diagnostic => ({
  category: ts.DiagnosticCategory.Error,
  code,
  messageText,
  file: undefined,
  start: undefined,
  length: undefined,
});

/** Whether `statement` is a variable statement. */
const isVariableStatement = (statement: Statement): boolean =>
  statement.getKindName() === 'VariableStatement';

describe('findParseFailureDiagnostics', () => {
  it('reports PARSE_FAILED on a module that does not parse, naming its first error and line', () => {
    expect(
      plain(
        findParseFailureDiagnostics(
          createModule(
            'import { pvl } from "@pcvl/schema";\nexport const user = pvl.object({ name: pvl.string() ;\n',
          ),
        ),
      ),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.PARSE_FAILED,
        severity: SEVERITY.ERROR,
        message: "This file doesn't parse, so it can't be mirrored: ',' expected. (line 2).",
        file: USER_PATH,
      },
    ]);
  });

  it('reports one PARSE_FAILED however many parse errors there are', () => {
    expect(findParseFailureDiagnostics(createModule('const = ;\nlet = ;\n'))).toHaveLength(1);
  });

  it('reports nothing on a module that parses, a type error included', () => {
    expect(
      findParseFailureDiagnostics(createModule("export const count: number = 'one';\n")),
    ).toStrictEqual([]);
  });

  it('leaves a grammar error only the checker reports to the type check', () => {
    expect(findParseFailureDiagnostics(createModule('return;\n'))).toStrictEqual([]);
  });

  it('reports nothing on an empty module', () => {
    expect(findParseFailureDiagnostics(createModule(''))).toStrictEqual([]);
  });

  it('parses non-ASCII text, `__proto__`, `constructor` and numeric keys, and a very long line', () => {
    expect(
      findParseFailureDiagnostics(
        createModule(
          `export const s = { ['__proto__']: 'žluť 📁 שלום', constructor: 1, '0': '${'a'.repeat(10_000)}' };\n`,
        ),
      ),
    ).toStrictEqual([]);
  });

  // N/A: wrong types, `undefined` and `null`, because a Module is always built by the run from a scanned file.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because only the module's source text is read.
});

describe('spellTsDiagnostic', () => {
  it('spells the code and message as TypeScript prints them', () => {
    expect(
      spellTsDiagnostic(tsDiagnostic(2322, "Type 'string' is not assignable to type 'number'.")),
    ).toBe("TS2322: Type 'string' is not assignable to type 'number'.");
  });

  it("flattens a chained message onto one line, keeping TypeScript's indent of the next one", () => {
    const chain: ts.DiagnosticMessageChain = {
      messageText: 'Outer.',
      category: ts.DiagnosticCategory.Error,
      code: 2322,
      next: [{ messageText: 'Inner.', category: ts.DiagnosticCategory.Error, code: 2326 }],
    };
    expect(spellTsDiagnostic(tsDiagnostic(2322, chain))).toBe('TS2322: Outer.   Inner.');
  });

  it('spells an empty message and the code 0 as they are', () => {
    expect(spellTsDiagnostic(tsDiagnostic(0, ''))).toBe('TS0: ');
  });

  it('spells a non-ASCII or very long message as it is', () => {
    const message = `Typ 'žluť 📁 שלום' ${'x'.repeat(10_000)}`;
    expect(spellTsDiagnostic(tsDiagnostic(1, message))).toBe(`TS1: ${message}`);
  });

  // N/A: wrong types, `undefined` and `null`, because the diagnostic always comes from TypeScript's own program.
  // N/A: NaN, ±Infinity and -0, because TypeScript's codes are positive integers.
  // N/A: object keys, collections, cyclic and class-instance values, because only `code` and `messageText` are read.
});

describe('findTypeCheckDiagnostics', () => {
  it('reports TYPE_CHECK_FAILED per type error, with its place', () => {
    expect(
      plain(findTypeCheckDiagnostics(createModule("export const count: number = 'one';\n"))),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED,
        severity: SEVERITY.ERROR,
        message: `${USER_PATH}:1:14 TS2322: Type 'string' is not assignable to type 'number'.`,
        file: USER_PATH,
      },
    ]);
  });

  it('reports a grammar error only the checker reports', () => {
    expect(messages(findTypeCheckDiagnostics(createModule('export {};\nreturn;\n')))).toStrictEqual(
      [`${USER_PATH}:2:1 TS1108: A 'return' statement can only be used within a function body.`],
    );
  });

  it('reports every error, in order', () => {
    expect(
      findTypeCheckDiagnostics(
        createModule("export const a: number = 'a';\nexport const b: string = 1;\n"),
      ).map(({ message }) => message.slice(USER_PATH.length, USER_PATH.length + 4)),
    ).toStrictEqual([':1:1', ':2:1']);
  });

  it('reports nothing for a module that type-checks, or an empty one', () => {
    expect(
      findTypeCheckDiagnostics(createModule('export const count: number = 1;\n')),
    ).toStrictEqual([]);
    expect(findTypeCheckDiagnostics(createModule(''))).toStrictEqual([]);
  });

  it('leaves out an error inside a file the module imports', () => {
    const [user] = createModules({
      [USER_PATH]: "import { tag } from './tag';\nexport const user = tag;\n",
      '/repo/src/schemas/tag.ts': "export const tag: number = 'one';\n",
    });
    expect(findTypeCheckDiagnostics(user!)).toStrictEqual([]);
  });

  it('reports its effect on the module of an import that resolves to nothing', () => {
    expect(
      messages(
        findTypeCheckDiagnostics(
          createModule("import { tag } from './missing';\nexport const t = tag;\n"),
        ),
      ),
    ).toStrictEqual([
      `${USER_PATH}:1:21 TS2307: Cannot find module './missing' or its corresponding type declarations.`,
    ]);
  });

  it('places an error on a non-ASCII line by UTF-16 code unit, an emoji counting two', () => {
    expect(
      messages(
        findTypeCheckDiagnostics(createModule("const š = '📁'; export const n: number = š;\n")),
      ),
    ).toStrictEqual([
      `${USER_PATH}:1:30 TS2322: Type 'string' is not assignable to type 'number'.`,
    ]);
  });

  // N/A: a TypeScript diagnostic without a start, because every semantic diagnostic of a file has one, so no source builds one.
  // N/A: warnings and suggestions, because `getSemanticDiagnostics` reports none for a module that parses.
  // N/A: wrong types, `undefined` and `null`, because a Module is always built by the run from a scanned file.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because only the module's source text is read.
});

describe('findProgramTypeCheckDiagnostics', () => {
  it('reports TYPE_CHECK_FAILED, on no file, for an invalid combination of options', () => {
    const [module] = createModules(
      { [USER_PATH]: 'export const a = 1;\n' },
      { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.NodeNext },
    );
    expect(plain(findProgramTypeCheckDiagnostics(module!.moduleFile.getProject()))).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED,
        severity: SEVERITY.ERROR,
        message:
          "TS5110: Option 'module' must be set to 'NodeNext' when option 'moduleResolution' is set to 'NodeNext'.",
      },
    ]);
  });

  it('reports a global type a missing lib leaves out', () => {
    const [module] = createModules({ [USER_PATH]: 'export const a = 1;\n' }, { noLib: true });
    expect(messages(findProgramTypeCheckDiagnostics(module!.moduleFile.getProject()))).toContain(
      "TS2318: Cannot find global type 'Array'.",
    );
  });

  it('reports nothing for valid options', () => {
    const [module] = createModules({ [USER_PATH]: 'export const a = 1;\n' }, { strict: true });
    expect(findProgramTypeCheckDiagnostics(module!.moduleFile.getProject())).toStrictEqual([]);
  });

  it("reports nothing for a module's own type error", () => {
    const module = createModule("export const count: number = 'one';\n");
    expect(findProgramTypeCheckDiagnostics(module.moduleFile.getProject())).toStrictEqual([]);
  });

  // N/A: wrong types, `undefined` and `null`, because the project is always the one `TsMorphProject.create` built.
  // N/A: numbers, strings, collections, cyclic, frozen and class-instance values, because only TypeScript's program is read.
});

describe('findOutsideRootDirectoryDiagnostics', () => {
  it('reports nothing for a module under the Root Directory', () => {
    expect(
      findOutsideRootDirectoryDiagnostics(createModule('export const a = 1;\n')),
    ).toStrictEqual([]);
  });

  it('reports FILE_OUTSIDE_ROOT_DIR for a module outside it', () => {
    expect(
      plain(
        findOutsideRootDirectoryDiagnostics(
          createModule('export const a = 1;\n', '/repo/lib/helpers.ts'),
        ),
      ),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.FILE_OUTSIDE_ROOT_DIR,
        severity: SEVERITY.ERROR,
        message:
          "This file isn't under rootDir (/repo/src), so it has no place in the mirror. Move it under rootDir, or point rootDir at a directory holding every included file.",
        file: '/repo/lib/helpers.ts',
      },
    ]);
  });

  it('reports nothing for a module whose name only starts with two dots', () => {
    expect(
      findOutsideRootDirectoryDiagnostics(
        createModule('export const a = 1;\n', '/repo/src/..a.ts'),
      ),
    ).toStrictEqual([]);
  });

  it('reports a non-ASCII path as it is', () => {
    expect(
      findOutsideRootDirectoryDiagnostics(
        createModule('export const a = 1;\n', '/repo/složka/📁.ts'),
      ).map(({ file }) => file),
    ).toStrictEqual(['/repo/složka/📁.ts']);
  });

  // N/A: wrong types, `undefined` and `null`, because a Module is always built by the run from a scanned file.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because only the module's path is read.
});

describe('findStatementDiagnostics', () => {
  it('reports one diagnostic per top-level statement it matches, with its line', () => {
    const module = createModule('const a = 1;\nfoo();\n\nconst b = 2;\n');
    expect(
      plain(
        findStatementDiagnostics({
          module,
          isRaisedBy: isVariableStatement,
          code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
          createMessage: (line) => `line ${String(line)}`,
        }),
      ),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
        severity: SEVERITY.WARNING,
        message: 'line 1',
        file: USER_PATH,
      },
      {
        code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
        severity: SEVERITY.WARNING,
        message: 'line 4',
        file: USER_PATH,
      },
    ]);
  });

  it('reads a statement’s line where its code starts, after leading comments', () => {
    const module = createModule('// header\n\n/** doc */\nconst a = 1;\n');
    expect(
      messages(
        findStatementDiagnostics({
          module,
          isRaisedBy: () => true,
          code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
          createMessage: String,
        }),
      ),
    ).toStrictEqual(['4']);
  });

  it('never reads a nested statement', () => {
    const module = createModule('function f() {\n  const a = 1;\n}\n');
    expect(
      findStatementDiagnostics({
        module,
        isRaisedBy: isVariableStatement,
        code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
        createMessage: String,
      }),
    ).toStrictEqual([]);
  });

  it('reports nothing for an empty module, or when nothing matches', () => {
    const args = { code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED, createMessage: String };
    expect(
      findStatementDiagnostics({ ...args, module: createModule(''), isRaisedBy: () => true }),
    ).toStrictEqual([]);
    expect(
      findStatementDiagnostics({
        ...args,
        module: createModule('foo();\n'),
        isRaisedBy: () => false,
      }),
    ).toStrictEqual([]);
  });

  it('takes the severity of the code it is given', () => {
    expect(
      findStatementDiagnostics({
        module: createModule('foo();\n'),
        isRaisedBy: () => true,
        code: DIAGNOSTIC_CODE.PARSE_FAILED,
        createMessage: String,
      }).map(({ severity }) => severity),
    ).toStrictEqual([SEVERITY.ERROR]);
  });

  // N/A: wrong types, `undefined` and `null`, because every argument is built by the checks below.
  // N/A: numbers, strings, collections, cyclic, frozen and class-instance values, because it reads only the module's statements.
});

describe('findDefaultExportDiagnostics', () => {
  it.each([
    ['export default 1;'],
    ['const user = 1;\nexport { user as default };'],
    ['export default function f() {}'],
    ['export default class A {}'],
  ])('reports DEFAULT_EXPORT on `%s`', (text) => {
    const [diagnostic] = findDefaultExportDiagnostics(createModule(`${text}\n`));
    expect(diagnostic?.code).toBe(DIAGNOSTIC_CODE.DEFAULT_EXPORT);
    expect(diagnostic?.severity).toBe(SEVERITY.WARNING);
  });

  it('reports DEFAULT_EXPORT on `export =`, naming its line', () => {
    expect(
      plain(findDefaultExportDiagnostics(createModule('const user = 1;\nexport = user;\n'))),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.DEFAULT_EXPORT,
        severity: SEVERITY.WARNING,
        message: 'The statement on line 2 exports a default. Export it under a name instead.',
        file: USER_PATH,
      },
    ]);
  });

  it('reports a default re-exported under a name as fine', () => {
    expect(
      findDefaultExportDiagnostics(
        createModule("export { default as legacy } from './legacy.js';\n"),
      ),
    ).toStrictEqual([]);
  });

  it('reports nothing for named exports, or an empty module', () => {
    expect(findDefaultExportDiagnostics(createModule('export const user = 1;\n'))).toStrictEqual(
      [],
    );
    expect(findDefaultExportDiagnostics(createModule(''))).toStrictEqual([]);
  });

  // N/A: wrong types, `undefined` and `null`, because a Module is always built by the run from a scanned file.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because only the module's statements are read.
});

describe('findExportsNothingDiagnostics', () => {
  it('reports FILE_EXPORTS_NOTHING on a module with no export', () => {
    expect(
      plain(findExportsNothingDiagnostics(createModule('const internal = 1;\n'))),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING,
        severity: SEVERITY.WARNING,
        message: 'This file exports nothing, so nothing can be imported from its mirrored module.',
        file: USER_PATH,
      },
    ]);
  });

  it('reports an empty module', () => {
    expect(findExportsNothingDiagnostics(createModule('')).map(({ code }) => code)).toStrictEqual([
      DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING,
    ]);
  });

  it.each([
    ['export const user = 1;'],
    ['export {};'],
    ["export * from './a.js';"],
    ['export default 1;'],
    ['const a = 1;\nexport { a };'],
  ])('reports nothing on `%s`', (text) => {
    expect(findExportsNothingDiagnostics(createModule(`${text}\n`))).toStrictEqual([]);
  });

  // N/A: wrong types, `undefined` and `null`, because a Module is always built by the run from a scanned file.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because only the module's statements are read.
});

describe('findSideEffectDiagnostics', () => {
  it('reports SIDE_EFFECT_COPIED per top-level statement that runs code, naming its line', () => {
    expect(
      plain(
        findSideEffectDiagnostics(createModule("export const a = 1;\nconsole.log('loaded');\n")),
      ),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
        severity: SEVERITY.WARNING,
        message:
          'The top-level statement on line 2 is copied into the mirror, so it runs again wherever the mirrored module is loaded.',
        file: USER_PATH,
      },
    ]);
  });

  it('reports a statement wrapping code, such as an `if`', () => {
    expect(
      findSideEffectDiagnostics(
        createModule('declare const debug: boolean;\nif (debug) { void 0; }\n'),
      ).map(({ message }) => message.slice(0, 33)),
    ).toStrictEqual(['The top-level statement on line 2']);
  });

  it('reports nothing for declarations alone, or an empty module', () => {
    expect(
      findSideEffectDiagnostics(
        createModule("import { a } from './a.js';\nexport const b = a;\nexport type C = string;\n"),
      ),
    ).toStrictEqual([]);
    expect(findSideEffectDiagnostics(createModule(''))).toStrictEqual([]);
  });

  // N/A: wrong types, `undefined` and `null`, because a Module is always built by the run from a scanned file.
  // N/A: numbers, collections, cyclic, frozen and class-instance values, because only the module's statements are read.
});
