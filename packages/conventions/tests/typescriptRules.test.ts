import * as path from 'node:path';
import { argsTypeAboveFunction } from '../src/eslint/rules/argsTypeAboveFunction.ts';
import { barrelExportsOnly } from '../src/eslint/rules/barrelExportsOnly.ts';
import { classFileName } from '../src/eslint/rules/classFileName.ts';
import { compoundConstantFile } from '../src/eslint/rules/compoundConstantFile.ts';
import { constantShape } from '../src/eslint/rules/constantShape.ts';
import { declarationsFileOrFolder } from '../src/eslint/rules/declarationsFileOrFolder.ts';
import { enumShape } from '../src/eslint/rules/enumShape.ts';
import { noImportAlias } from '../src/eslint/rules/noImportAlias.ts';
import { noInlineEnumValue } from '../src/eslint/rules/noInlineEnumValue.ts';
import { noInterface } from '../src/eslint/rules/noInterface.ts';
import { noJavascriptFiles } from '../src/eslint/rules/noJavascriptFiles.ts';
import { noLocalFunctions } from '../src/eslint/rules/noLocalFunctions.ts';
import { nodeBuiltinNamespaceImport } from '../src/eslint/rules/nodeBuiltinNamespaceImport.ts';
import { noRegex } from '../src/eslint/rules/noRegex.ts';
import { sourceHasTest } from '../src/eslint/rules/sourceHasTest.ts';
import { tsMorphThroughAst } from '../src/eslint/rules/tsMorphThroughAst.ts';
import { createFixture, typescriptTester } from './helpers.ts';

typescriptTester.run('class-file-name', classFileName, {
  valid: [
    { code: 'export class DestinationWriter {}', filename: '/repo/src/destinationWriter.ts' },
    { code: 'export default class Precheck {}', filename: '/repo/src/precheck.ts' },
    { code: 'class SchemaReader {}\nexport const read = 1;', filename: '/repo/src/readSchema.ts' },
    { code: 'export default class {}', filename: '/repo/src/anything.ts' },
  ],
  invalid: [
    {
      code: 'export class DestinationWriter {}',
      filename: '/repo/src/destination.ts',
      errors: [
        {
          messageId: 'fileName',
          data: { name: 'DestinationWriter', expected: 'destinationWriter' },
        },
      ],
    },
    {
      code: 'export default class Precheck {}',
      filename: '/repo/src/Precheck.ts',
      errors: [{ messageId: 'fileName', data: { name: 'Precheck', expected: 'precheck' } }],
    },
  ],
});

typescriptTester.run('no-interface', noInterface, {
  valid: [
    'type User = { id: string };',
    'interface Kind { readonly type: Kind & this }',
    'interface Shape { area(): number }\nclass Square implements Shape { area(): number { return 1; } }',
  ],
  invalid: [
    { code: 'interface User { id: string }', errors: [{ messageId: 'useType' }] },
    {
      code: 'interface Shape { area(): number }\nclass Square implements Other { area(): number { return 1; } }',
      errors: [{ messageId: 'useType' }],
    },
  ],
});

typescriptTester.run('args-type-above-function', argsTypeAboveFunction, {
  valid: [
    'type CountArgs = { n: number };\nconst count = ({ n }: CountArgs): number => n;',
    'export type CountArgs = { n: number };\n/** Counts. */\nexport const count = ({ n }: CountArgs): number => n;',
    'type OtherArgs = { n: number };\nconst x = 1;\nconst count = ({ n }: OtherArgs): number => n;',
    'const run = (): void => {\n  type StepArgs = { n: number };\n  const step = ({ n }: StepArgs): number => n;\n};',
  ],
  invalid: [
    {
      code: 'type CountArgs = { n: number };\nconst x = 1;\nconst count = ({ n }: CountArgs): number => n;',
      errors: [{ messageId: 'placement', data: { type: 'CountArgs', name: 'count' } }],
    },
    {
      code: 'const count = ({ n }: CountArgs): number => n;\ntype CountArgs = { n: number };',
      errors: [{ messageId: 'placement' }],
    },
    {
      code: 'const run = (): void => {\n  type StepArgs = { n: number };\n  const x = 1;\n  const step = ({ n }: StepArgs): number => n + x;\n};',
      errors: [{ messageId: 'placement' }],
    },
  ],
});

typescriptTester.run('no-import-alias', noImportAlias, {
  valid: [
    "import { readFile } from 'node:fs';",
    "import * as path from 'node:path';",
    "import { join as joinPath } from 'node:path';\nconst join = (): string => '';",
    "import { Issue } from './issue.js';\nimport { Issue as StandardIssue } from '@standard-schema/spec';",
  ],
  invalid: [
    { code: "import { join as joinPath } from 'node:path';", errors: [{ messageId: 'noAlias' }] },
  ],
});

typescriptTester.run('node-builtin-namespace-import', nodeBuiltinNamespaceImport, {
  valid: [
    "import * as path from 'node:path';",
    "import 'node:process';",
    "import { readFile } from 'fs-extra';",
    "import * as childProcess from 'node:child_process';",
    "import * as nodePath from 'node:path';\nconst path = '';",
    "import * as path from 'path';",
  ],
  invalid: [
    {
      code: "import { join } from 'path';",
      errors: [
        { messageId: 'namespace', data: { moduleSpecifier: 'path', namespaceName: 'path' } },
      ],
    },
    {
      code: "import * as nodePath from 'node:path';",
      errors: [
        {
          messageId: 'namespaceName',
          data: { moduleSpecifier: 'node:path', namespaceName: 'path', localName: 'nodePath' },
        },
      ],
    },
    {
      code: "import { join } from 'node:path';",
      errors: [
        { messageId: 'namespace', data: { moduleSpecifier: 'node:path', namespaceName: 'path' } },
      ],
    },
    {
      code: "import fs from 'node:fs/promises';",
      errors: [
        {
          messageId: 'namespace',
          data: { moduleSpecifier: 'node:fs/promises', namespaceName: 'fsPromises' },
        },
      ],
    },
    {
      code: "import type { Stats } from 'node:fs';",
      errors: [
        { messageId: 'namespace', data: { moduleSpecifier: 'node:fs', namespaceName: 'fs' } },
      ],
    },
  ],
});

const barrelRoot = createFixture({
  'packages/lib/src/index.ts': '',
  'packages/lib/src/issue.ts': '',
  'packages/lib/src/internal.ts': '',
  'packages/lib/src/schemas/index.ts': '',
  'packages/lib/src/types.d.ts': '',
  'packages/lib/src/issue.test.ts': '',
  'packages/lib/src/testing/project.ts': '',
});
const barrel = path.join(barrelRoot, 'packages/lib/src/index.ts');

typescriptTester.run('barrel-exports-only', barrelExportsOnly, {
  valid: [
    {
      code: "export * from './issue.js';\n// internal.ts is deliberately omitted: internal-only.\nexport * from './schemas/index.js';",
      filename: barrel,
    },
    {
      code: "export * from './issue.js';\nexport * from './internal.js';\n// schemas/ is deliberately omitted.",
      filename: barrel,
    },
    {
      code: 'export const VALUE = 1 as const;',
      filename: path.join(barrelRoot, 'apps/web/src/index.ts'),
    },
  ],
  invalid: [
    {
      code: "export * from './issue.js';\nexport * from './internal.js';\nexport * from './schemas/index.js';\nexport type Kind = string;",
      filename: barrel,
      errors: [{ messageId: 'onlyExportAll' }],
    },
    {
      code: "export { Issue } from './issue.js';\nexport * from './internal.js';\nexport * from './schemas/index.js';",
      filename: barrel,
      errors: [
        { messageId: 'onlyExportAll' },
        { messageId: 'missingSibling', data: { name: 'issue', entry: 'issue.ts' } },
      ],
    },
    {
      code: "export * from './issue.js';",
      filename: barrel,
      errors: [
        { messageId: 'missingSibling', data: { name: 'internal', entry: 'internal.ts' } },
        { messageId: 'missingSibling', data: { name: 'schemas', entry: 'schemas/' } },
      ],
    },
  ],
});

const typesRoot = createFixture({
  'packages/types/package.json': '{ "name": "@repo/types" }',
  'packages/other/package.json': '{ "name": "@repo/other" }',
});

typescriptTester.run('no-inline-enum-value', noInlineEnumValue, {
  valid: [
    "import type { ValueOfEnum } from '@repo/types';\ntype Role = ValueOfEnum<typeof ROLE>;",
    {
      code: 'export type ValueOfEnum<T> = T[keyof T];',
      filename: path.join(typesRoot, 'packages/types/src/types.ts'),
    },
  ],
  invalid: [
    { code: 'type Role = (typeof ROLE)[keyof typeof ROLE];', errors: [{ messageId: 'inline' }] },
    {
      code: 'type ValueOfEnum<T> = T[keyof T];',
      filename: path.join(typesRoot, 'packages/other/src/enums.ts'),
      errors: [{ messageId: 'redeclared' }],
    },
  ],
});

typescriptTester.run('enum-shape', enumShape, {
  valid: [
    "const SYSTEM_ROLE = { OWNER: 'OWNER', MEMBER: 'MEMBER' } as const;",
    "const NODE_ENV = { DEVELOPMENT: 'development', TEST: 'test' } as const;",
    'const HTTP_STATUS = { OK_200: 200, BELOW: -1 } as const;',
    'const options = { depth: null, breakLength: Infinity } as const;',
    "const config = { name: 'x' };",
    {
      code: "export const SYSTEM_ROLE = { OWNER: 'OWNER' } as const;",
      filename: path.join(typesRoot, 'packages/other/src/enums.ts'),
    },
    {
      code: "export const SYSTEM_ROLE = { OWNER: 'OWNER' } as const;",
      filename: path.join(typesRoot, 'packages/other/src/enums/roles.ts'),
    },
    {
      code: 'export const OPTIONS = { depth: 1, name: foo() } as const;',
      filename: path.join(typesRoot, 'packages/other/src/options.ts'),
    },
  ],
  invalid: [
    { code: "const systemRole = { OWNER: 'OWNER' } as const;", errors: [{ messageId: 'name' }] },
    {
      code: "export const SYSTEM_ROLE = { OWNER: 'OWNER' } as const;",
      filename: path.join(typesRoot, 'packages/other/src/consts.ts'),
      errors: [{ messageId: 'file' }],
    },
    {
      code: "const SYSTEM_ROLE = { OWNER: 'OWNER' } as const;\nexport { SYSTEM_ROLE };",
      filename: path.join(typesRoot, 'packages/other/src/roles.ts'),
      errors: [{ messageId: 'file' }],
    },
    {
      code: "export const SYSTEM_ROLE = { OWNER: 'OWNER' } as const;",
      filename: path.join(typesRoot, 'packages/other/src/enums/users/roles.ts'),
      errors: [{ messageId: 'file' }],
    },
    {
      code: "const SYSTEM_ROLE = { owner: 'OWNER', 'member-role': 'MEMBER' } as const;",
      errors: [{ messageId: 'key' }, { messageId: 'key' }],
    },
  ],
});

typescriptTester.run('constant-shape', constantShape, {
  valid: [
    "const VENDOR = '@pcvl/schema' as const;",
    'const MAX_SIZE = -1 as const;',
    'const ENABLED = true as const;',
    'const LIMIT = 10n as const;',
    'const GREETING = `hello` as const;',
    "const run = (): void => { const local = 'x'; };",
    'const pattern = /x/;',
    'const greeting = `hello ${name}`;',
    {
      code: "export const VENDOR = '@pcvl/schema' as const;",
      filename: path.join(typesRoot, 'packages/other/src/consts.ts'),
    },
    {
      code: "export const VENDOR = '@pcvl/schema' as const;",
      filename: path.join(typesRoot, 'packages/other/src/consts/vendor.ts'),
    },
  ],
  invalid: [
    { code: "const vendor = '@pcvl/schema' as const;", errors: [{ messageId: 'name' }] },
    { code: 'const RULE_WIDTH = 68;', errors: [{ messageId: 'asConst' }] },
    {
      code: "export const VENDOR = '@pcvl/schema' as const;",
      filename: path.join(typesRoot, 'packages/other/src/schema.ts'),
      errors: [{ messageId: 'file' }],
    },
    {
      code: "const VENDOR = '@pcvl/schema' as const;\nexport { VENDOR };",
      filename: path.join(typesRoot, 'packages/other/src/schema.ts'),
      errors: [{ messageId: 'file' }],
    },
    {
      code: "export const VENDOR = '@pcvl/schema' as const;",
      filename: path.join(typesRoot, 'packages/other/src/consts/schema/vendor.ts'),
      errors: [{ messageId: 'file' }],
    },
  ],
});

typescriptTester.run('compound-constant-file', compoundConstantFile, {
  valid: [
    {
      code: "const DECLARATION_FILE_SUFFIXES = ['.d.ts', '.d.mts'] as const;",
      filename: '/repo/src/path/consts.ts',
    },
    {
      code: "export const SEPARATORS = new Set(['&&', '||']);",
      filename: '/repo/src/hooks/consts/bash.ts',
    },
    { code: "const SYSTEM_ROLE = { OWNER: 'OWNER' } as const;", filename: '/repo/src/user.ts' },
    {
      code: 'export const MODIFIER_ENUM = { ...PRE_ENUM, ...POST_ENUM } satisfies Names;',
      filename: '/repo/src/enums.ts',
    },
    { code: 'const VARIANTS = Object.values(VARIANT);', filename: '/repo/src/run.ts' },
    { code: 'const MAX_SIZE = 5 as const;', filename: '/repo/src/run.ts' },
    { code: 'const lookup = { a: 1 };', filename: '/repo/src/run.ts' },
    { code: 'let LIST = [1];', filename: '/repo/src/run.ts' },
    { code: 'const run = (): void => { const LIST = [1]; };', filename: '/repo/src/run.ts' },
    {
      code: "export const STRING_SCHEMA_ISSUE_MESSAGE = { TOO_SHORT: 'Too short' };",
      filename: '/repo/src/schemas/stringSchema.ts',
      options: [{ allowedNameSuffixes: ['_SCHEMA_ISSUE_MESSAGE'] }],
    },
  ],
  invalid: [
    {
      code: "const DECLARATION_FILE_SUFFIXES = ['.d.ts', '.d.mts'] as const;",
      filename: '/repo/src/path/utils.ts',
      errors: [{ messageId: 'file', data: { name: 'DECLARATION_FILE_SUFFIXES' } }],
    },
    {
      code: "export const SEPARATORS = new Set(['&&', '||']);",
      filename: '/repo/src/hooks/checkBashCommand.ts',
      errors: [{ messageId: 'file', data: { name: 'SEPARATORS' } }],
    },
    {
      code: 'const CACHE = new Map<string, number>();',
      filename: '/repo/src/run.ts',
      errors: [{ messageId: 'file', data: { name: 'CACHE' } }],
    },
    {
      code: 'const SCHEMA_CLASS_BY_FACTORY = { [KIND.A]: A } satisfies Table;',
      filename: '/repo/src/schemas/readSchema.ts',
      errors: [{ messageId: 'file', data: { name: 'SCHEMA_CLASS_BY_FACTORY' } }],
    },
    {
      code: "export const STRING_SCHEMA_ISSUE_MESSAGE = { TOO_SHORT: 'Too short' };",
      filename: '/repo/src/schemas/stringSchema.ts',
      errors: [{ messageId: 'file', data: { name: 'STRING_SCHEMA_ISSUE_MESSAGE' } }],
    },
    {
      code: "export const SEPARATORS = new Set(['&&', '||']);",
      filename: '/repo/src/hooks/consts/bash/separators.ts',
      errors: [{ messageId: 'file', data: { name: 'SEPARATORS' } }],
    },
  ],
});

const declarationsRoot = createFixture({
  'src/consts.ts': '',
  'src/consts/vendor.ts': '',
  'src/enums/roles.ts': '',
  'src/types.ts': '',
  'src/emitters/consts.ts': '',
});
const bothError = (kind: string): { messageId: 'both'; data: Record<string, string> } => {
  return { messageId: 'both', data: { kind, directory: path.join(declarationsRoot, 'src') } };
};

typescriptTester.run('declarations-file-or-folder', declarationsFileOrFolder, {
  valid: [
    { code: '', filename: path.join(declarationsRoot, 'src/enums/roles.ts') },
    { code: '', filename: path.join(declarationsRoot, 'src/types.ts') },
    { code: '', filename: path.join(declarationsRoot, 'src/emitters/consts.ts') },
    { code: '', filename: path.join(declarationsRoot, 'src/schema.ts') },
  ],
  invalid: [
    {
      code: '',
      filename: path.join(declarationsRoot, 'src/consts.ts'),
      errors: [bothError('consts')],
    },
    {
      code: '',
      filename: path.join(declarationsRoot, 'src/consts/vendor.ts'),
      errors: [bothError('consts')],
    },
  ],
});

typescriptTester.run('no-local-functions', noLocalFunctions, {
  valid: [
    'const double = (n: number): number => n * 2;\nconst run = (): number => double(2);',
    'function run(): number[] {\n  return [1, 2].map((n) => n * 2);\n}',
    'const run = (): { fn: () => number } => ({ fn: () => 1 });',
    'class Box {\n  get(): number {\n    return 1;\n  }\n}',
  ],
  invalid: [
    {
      code: 'const run = (): number => {\n  const double = (n: number): number => n * 2;\n  return double(2);\n};',
      errors: [{ messageId: 'moveToModuleScope', data: { name: 'double' } }],
    },
    {
      code: 'function run(): number {\n  function double(n: number): number {\n    return n * 2;\n  }\n  return double(2);\n}',
      errors: [{ messageId: 'moveToModuleScope', data: { name: 'double' } }],
    },
    {
      code: 'class Box {\n  get(): number {\n    const one = function (): number {\n      return 1;\n    };\n    return one();\n  }\n}',
      errors: [{ messageId: 'moveToModuleScope', data: { name: 'one' } }],
    },
  ],
});

typescriptTester.run('no-regex', noRegex, {
  valid: ["const isEmpty = (value: string): boolean => value === '';"],
  invalid: [
    { code: 'const pattern = /^a+$/;', errors: [{ messageId: 'noRegex' }] },
    { code: "const pattern = new RegExp('a+');", errors: [{ messageId: 'noRegex' }] },
    { code: "const pattern = RegExp('a+');", errors: [{ messageId: 'noRegex' }] },
  ],
});

typescriptTester.run('ts-morph-through-ast', tsMorphThroughAst, {
  valid: [
    "import { GenericAst } from './ast/genericAst.js';\nconst call = GenericAst.asPropertyAccessCall(node);",
    "import { Node } from 'ts-morph';\nconst parent: Node = node.getParentOrThrow();",
    "import type { Node } from 'ts-morph';\nconst isNode = (value: unknown): value is Node => value !== null;",
    'const isElement = Node.isElement(value);',
  ],
  invalid: [
    {
      code: "import { Node } from 'ts-morph';\nconst isCall = Node.isCallExpression(node);",
      errors: [{ messageId: 'throughAst', data: { name: 'isCallExpression' } }],
    },
  ],
});

typescriptTester.run('no-javascript-files', noJavascriptFiles, {
  valid: [],
  invalid: [
    {
      code: 'export const value = 1;',
      filename: 'config.mjs',
      errors: [{ messageId: 'noJavascript' }],
    },
  ],
});

const testedRoot = createFixture({ 'src/tested.test.ts': '', 'src/form.test.tsx': '' });
const inTested = (file: string): string => path.join(testedRoot, 'src', file);

typescriptTester.run('source-has-test', sourceHasTest, {
  valid: [
    { code: "export const pluralize = (): string => '';", filename: inTested('tested.ts') },
    { code: 'export const Form = (): null => null;', filename: inTested('form.tsx') },
    { code: 'export type Row = { input: unknown };', filename: inTested('types.ts') },
    {
      code: "export const LIMIT = 3;\nexport const NAMES = ['a'] as const;\nexport const SEEN = new Set(['a']);",
      filename: inTested('consts.ts'),
    },
    { code: "export const KIND = { A: 'A' } as const;", filename: inTested('enums.ts') },
    {
      code: "export * from './tested.js';\nexport { build } from './build.js';",
      filename: inTested('index.ts'),
    },
    { code: 'export const build = (): number => 1;', filename: inTested('testing/build.ts') },
    { code: 'export const row = (): number => 1;', filename: inTested('untested.test.ts') },
    { code: 'export const row = (): number => 1;', filename: inTested('untested.test-d.ts') },
    { code: 'export declare const read: () => number;', filename: inTested('ambient.d.ts') },
    { code: 'const run = (): number => 1;\nrun();', filename: inTested('bin.ts') },
  ],
  invalid: [
    {
      code: "export const pluralize = (): string => '';",
      filename: inTested('untested.ts'),
      errors: [{ messageId: 'missingTest', data: { test: 'untested.test.ts' } }],
    },
    {
      code: 'export const Form = (): null => null;',
      filename: inTested('untested.tsx'),
      errors: [{ messageId: 'missingTest', data: { test: 'untested.test.tsx' } }],
    },
    {
      code: 'export class Writer {}',
      filename: inTested('writer.ts'),
      errors: [{ messageId: 'missingTest', data: { test: 'writer.test.ts' } }],
    },
    {
      code: 'export const KEYS = Object.keys({ a: 1 });',
      filename: inTested('consts.ts'),
      errors: [{ messageId: 'missingTest', data: { test: 'consts.test.ts' } }],
    },
    {
      code: 'export const WRITER = new Writer();',
      filename: inTested('consts.ts'),
      errors: [{ messageId: 'missingTest', data: { test: 'consts.test.ts' } }],
    },
    {
      code: 'export const TABLE = { min: (n: number): boolean => n > 0 } as const;',
      filename: inTested('table.ts'),
      errors: [{ messageId: 'missingTest', data: { test: 'table.test.ts' } }],
    },
    {
      code: 'export default (): number => 1;',
      filename: inTested('entry.ts'),
      errors: [{ messageId: 'missingTest', data: { test: 'entry.test.ts' } }],
    },
  ],
});
