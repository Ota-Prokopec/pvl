// How each factory's argument is read, through `runCompilation()`: one
// `describe` per Schema subclass, on what a read argument compiles to and
// what can't be read, one on a Schema followed into another file, then one
// on an argument that can't be read being the one diagnostic of its call.
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODE, type DiagnosticCode } from '@pcvl/compiler';
import {
  compileProject,
  configJson,
  createFixture,
  expectFailure,
  readFixtureFile,
  schemaFile,
  type FixtureFiles,
} from '../testing/fixture.js';

const PATH = 'src/schemas/compiled.ts' as const;

/** `count` TYPE_CHECK_FAILED codes, which a source written not to type-check expects first. */
const typeCheckFailureCodes = (count: number): DiagnosticCode[] =>
  Array.from({ length: count }, () => DIAGNOSTIC_CODE.TYPE_CHECK_FAILED);

/**
 * The `class … implements PvlSchema<Input, Output> {` head of every Compiled
 * Schema the run wrote for `source`, beside the other `files`, which spells
 * the types it read.
 *
 * ```ts
 * await compileClassHeads("export const a = pvl.compile(pvl.array(pvl.literal('a')));")
 * // ['class PvlCompiledSchema0 implements PvlSchema<("a")[], ("a")[]> {']
 * ```
 */
const compileClassHeads = async (source: string, files: FixtureFiles = {}): Promise<string[]> => {
  const root = await createFixture({
    ...files,
    'pvlconfig.json': configJson({}),
    [PATH]: schemaFile(source),
  });
  const payload = await compileProject({ cwd: root });
  expect(payload.diagnostics).toEqual([]);
  const mirrored = await readFixtureFile(root, '.pvl/schemas/compiled.ts');
  return [
    ...(mirrored ?? '').matchAll(/class PvlCompiledSchema\d+ implements PvlSchema<.*> \{$/gm),
  ].map(([classHead]) => classHead);
};

/** Asserts that compiling `source`, beside the other `files`, fails with one `code` per entry, each on the compiled file. */
const expectCompileFailure = async (
  source: string,
  codes: ReadonlyArray<DiagnosticCode>,
  files: FixtureFiles = {},
): Promise<void> => {
  const root = await createFixture({
    ...files,
    'pvlconfig.json': configJson({}),
    [PATH]: schemaFile(source),
  });
  expectFailure(
    await compileProject({ cwd: root }),
    codes.map((code) => ({ code, file: path.join(root, PATH) })),
  );
};

describe('StringSchema, NumberSchema, BooleanSchema and BigintSchema', () => {
  it('read a primitive factory, its { message } included', async () => {
    expect(
      await compileClassHeads(
        "export const a = pvl.compile(pvl.object({ s: pvl.string(), n: pvl.number(), b: pvl.boolean(), g: pvl.bigint() }));\nexport const b = pvl.compile(pvl.array(pvl.string({ message: 'no' })));",
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<{ s: string; n: number; b: boolean; g: bigint }, { s: string; n: number; b: boolean; g: bigint }> {',
      'class PvlCompiledSchema1 implements PvlSchema<(string)[], (string)[]> {',
    ]);
  });

  it('read a primitive factory pvl.compile() wraps itself', async () => {
    expect(
      await compileClassHeads(
        'export const a = pvl.compile(pvl.number());\nexport const b = pvl.compile(pvl.bigint().optional());',
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<number, number> {',
      'class PvlCompiledSchema1 implements PvlSchema<bigint | undefined, bigint | undefined> {',
    ]);
  });
});

describe('AnySchema', () => {
  it('reads no argument, so one passed to pvl.any() is no Runtime Argument', async () => {
    expect(
      await compileClassHeads(
        '// @ts-expect-error: pvl.any() takes no argument\nexport const a = (options: { message: string }) => pvl.compile(pvl.any(options).refine((value) => value !== null));',
      ),
    ).toEqual(['class PvlCompiledSchema0 implements PvlSchema<unknown, TArg0Refined> {']);
  });
});

describe('LiteralSchema', () => {
  it('reads its value, through any number of consts, from a function that shadows none of them too', async () => {
    expect(
      await compileClassHeads(
        [
          "const KIND = 'user';",
          'const ALIAS = (KIND);',
          'export const a = pvl.compile(pvl.array(pvl.literal(KIND)));',
          'export const b = pvl.compile(pvl.array(pvl.literal(-1)));',
          'export const makeKinds = (kind: string) => pvl.compile(pvl.array(pvl.literal(ALIAS)));',
        ].join('\n'),
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<("user")[], ("user")[]> {',
      'class PvlCompiledSchema1 implements PvlSchema<(-1)[], (-1)[]> {',
      'class PvlCompiledSchema2 implements PvlSchema<("user")[], ("user")[]> {',
    ]);
  });

  it('reads its value statically when a { message } Runtime Argument follows it', async () => {
    expect(
      await compileClassHeads(
        "const KIND = 'user';\nexport const makeKinds = (message: string) => pvl.compile(pvl.array(pvl.literal(KIND, { message })));",
      ),
    ).toEqual(['class PvlCompiledSchema0 implements PvlSchema<("user")[], ("user")[]> {']);
  });

  it('rejects an object or array argument, and a missing one', async () => {
    await expectCompileFailure(
      [
        'export const a = pvl.compile(pvl.array(pvl.literal({ a: 1 })));',
        'export const b = pvl.compile(pvl.array(pvl.literal([1])));',
        'export const c = pvl.compile(pvl.array(pvl.literal()));',
      ].join('\n'),
      [
        // No such argument type-checks either.
        ...typeCheckFailureCodes(3),
        ...Array.from({ length: 3 }, () => DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE),
      ],
    );
  });
});

describe('EnumSchema', () => {
  it('reads an array or an object of members, each once', async () => {
    expect(
      await compileClassHeads(
        "export const a = pvl.compile(pvl.array(pvl.enum(['A', 'B', 'A'])));\nexport const b = pvl.compile(pvl.array(pvl.enum({ A: 'a', B: 1, C: 'a' })));",
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<("A" | "B")[], ("A" | "B")[]> {',
      'class PvlCompiledSchema1 implements PvlSchema<("a" | 1)[], ("a" | 1)[]> {',
    ]);
  });

  it('reads its members statically when a { message } Runtime Argument follows them', async () => {
    expect(
      await compileClassHeads(
        "const ROLES = ['A', 'B'] as const;\nexport const makeRoles = (options: { message: string }) => pvl.compile(pvl.enum(ROLES, options));",
      ),
    ).toEqual(['class PvlCompiledSchema0 implements PvlSchema<"A" | "B", "A" | "B"> {']);
  });

  it('rejects no members, a member that is no string or number, and a non-object argument', async () => {
    await expectCompileFailure(
      [
        'export const a = pvl.compile(pvl.array(pvl.enum([])));',
        'export const b = pvl.compile(pvl.array(pvl.enum([true])));',
        "export const c = pvl.compile(pvl.array(pvl.enum('A')));",
      ].join('\n'),
      [
        // An empty array type-checks, the other two don't.
        ...typeCheckFailureCodes(2),
        ...Array.from({ length: 3 }, () => DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE),
      ],
    );
  });
});

describe('ObjectSchema', () => {
  it('reads its fields in shape order, each through a const', async () => {
    expect(
      await compileClassHeads(
        'const name = pvl.string();\nconst shape = { name, tags: pvl.array(pvl.number()) };\nexport const a = pvl.compile(pvl.object(shape));',
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<{ name: string; tags: (number)[] }, { name: string; tags: (number)[] }> {',
    ]);
  });

  it('rejects a field that is no Schema, and a missing shape', async () => {
    await expectCompileFailure(
      'export const a = pvl.compile(pvl.object({ name: 1 }));\nexport const b = pvl.compile(pvl.object());',
      [
        // Neither argument type-checks either.
        ...typeCheckFailureCodes(2),
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
      ],
    );
  });
});

describe('an ObjectSchema with Shape Methods', () => {
  it('reads a shape and a mask held in a const, imported from another file too', async () => {
    expect(
      await compileClassHeads(
        [
          "import { extra, secrets } from '../shared/parts.js';",
          'const kept = { id: true, age: true } as const;',
          'export const a = pvl.compile(pvl.object({ id: pvl.string(), password: pvl.string() }).extend(extra).omit(secrets).pick(kept));',
        ].join('\n'),
        {
          'src/shared/parts.ts': schemaFile(
            'export const extra = { age: pvl.number() };\nexport const secrets = { password: true } as const;',
          ),
        },
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<{ id: string; age: number }, { id: string; age: number }> {',
    ]);
  });

  it('rejects a const that reaches itself through an .extend() field', async () => {
    await expectCompileFailure(
      'const user = pvl.object({}).extend({ friend: user });\nexport const a = pvl.compile(user);',
      // TypeScript's TS2448 and TS7022 for the same const.
      [...typeCheckFailureCodes(2), DIAGNOSTIC_CODE.COMPILE_ARGUMENT_CYCLE],
    );
  });
});

describe('ArraySchema', () => {
  it('reads its element, through a const', async () => {
    expect(
      await compileClassHeads(
        'const element = pvl.array(pvl.boolean());\nexport const a = pvl.compile(pvl.array(element));',
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<((boolean)[])[], ((boolean)[])[]> {',
    ]);
  });

  it('rejects an element that is no Schema, and a missing one', async () => {
    await expectCompileFailure(
      "export const a = pvl.compile(pvl.array('a'));\nexport const b = pvl.compile(pvl.array());",
      [
        // Neither argument type-checks either.
        ...typeCheckFailureCodes(2),
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
      ],
    );
  });
});

describe('SetSchema', () => {
  it('reads its element, through a const', async () => {
    expect(
      await compileClassHeads(
        'const element = pvl.set(pvl.boolean());\nexport const a = pvl.compile(pvl.set(element));',
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<Set<Set<boolean>>, Set<Set<boolean>>> {',
    ]);
  });

  it('rejects an element that is no Schema, and a missing one', async () => {
    await expectCompileFailure(
      "export const a = pvl.compile(pvl.set('a'));\nexport const b = pvl.compile(pvl.set());",
      [
        // Neither argument type-checks either.
        ...typeCheckFailureCodes(2),
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
      ],
    );
  });
});

describe('InstanceSchema', () => {
  it('reads its class, any expression, as a Runtime Argument numbered before the methods chained onto it', async () => {
    expect(
      await compileClassHeads(
        "export const a = pvl.compile(pvl.instance(globalThis.Error).refine((value) => value.message !== ''));",
      ),
    ).toEqual(['class PvlCompiledSchema0 implements PvlSchema<TArg0Instance, TArg1Refined> {']);
  });

  it('rejects a missing class, and a spread one', async () => {
    await expectCompileFailure(
      'export const a = pvl.compile(pvl.instance());\nexport const b = (...classes: [ErrorConstructor]) => pvl.compile(pvl.instance(...classes));',
      [
        // A missing class doesn't type-check either; a spread one does.
        ...typeCheckFailureCodes(1),
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
      ],
    );
  });
});

describe('MapSchema', () => {
  it('reads its key and its value, through a const', async () => {
    expect(
      await compileClassHeads(
        'const value = pvl.set(pvl.boolean());\nexport const a = pvl.compile(pvl.map(pvl.string(), value));',
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<Map<string, Set<boolean>>, Map<string, Set<boolean>>> {',
    ]);
  });

  it('rejects a key or value that is no Schema, and a missing one', async () => {
    await expectCompileFailure(
      [
        "export const a = pvl.compile(pvl.map('a', pvl.number()));",
        "export const b = pvl.compile(pvl.map(pvl.string(), 'b'));",
        'export const c = pvl.compile(pvl.map(pvl.string()));',
      ].join('\n'),
      [
        // No such argument type-checks either.
        ...typeCheckFailureCodes(3),
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
      ],
    );
  });
});

describe('UnionSchema', () => {
  it('reads its members and { message }, yet reports UNSUPPORTED_SCHEMA wrapped and nested alike', async () => {
    await expectCompileFailure(
      [
        "export const a = pvl.compile(pvl.union([pvl.string(), pvl.number()], { message: 'no' }));",
        'export const b = (message: string) => pvl.compile(pvl.object({ id: pvl.union([pvl.string()], { message }) }));',
      ].join('\n'),
      [DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA, DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA],
    );
  });

  it('rejects a member that is no Schema', async () => {
    await expectCompileFailure(
      'export const a = pvl.compile(pvl.object({ id: pvl.union([pvl.string(), 1]) }));',
      // A member that is no Schema doesn't type-check either.
      [...typeCheckFailureCodes(1), DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE],
    );
  });
});

describe('an Imported Schema', () => {
  it('is followed through a named, aliased or default import, and a barrel, into a file include doesn’t match', async () => {
    expect(
      await compileClassHeads(
        [
          "import { user } from '../shared/user.js';",
          "import { user as aliased, renamed } from '../shared/index.js';",
          "import tag from '../shared/tag.js';",
          'export const a = pvl.compile(user);',
          'export const b = pvl.compile(pvl.object({ aliased, renamed, tag }));',
        ].join('\n'),
        {
          'src/shared/user.ts': schemaFile(
            'export const user = pvl.object({ name: pvl.string() });',
          ),
          'src/shared/index.ts':
            "export * from './user.js';\nexport { user as renamed } from './user.js';\n",
          'src/shared/tag.ts': schemaFile("const tag = pvl.literal('a');\nexport default tag;"),
        },
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<{ name: string }, { name: string }> {',
      'class PvlCompiledSchema1 implements PvlSchema<{ aliased: { name: string }; renamed: { name: string }; tag: "a" }, { aliased: { name: string }; renamed: { name: string }; tag: "a" }> {',
    ]);
  });

  it('is read with the Local Name its own file imports `pvl` under, through a tsconfig `paths` alias and a symlink', async () => {
    expect(
      await compileClassHeads(
        [
          "import { name } from '@/shared/name';",
          "import { linked } from '../shared/linked.js';",
          'export const a = pvl.compile(pvl.object({ name, linked }));',
        ].join('\n'),
        {
          'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
          'src/shared/name.ts':
            "import { pvl as p } from '@pcvl/schema';\n\nexport const name = p.string();\n",
          'src/shared/linked.ts': { symlinkTo: '../../outside/linked.ts' },
          'outside/linked.ts': schemaFile('export const linked = pvl.number();'),
        },
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<{ name: string; linked: number }, { name: string; linked: number }> {',
    ]);
  });

  it('recognises `pvl` by what each name is bound to, so a parameter shadowing it marks nothing', async () => {
    expect(
      await compileClassHeads(
        [
          "import { name } from '../shared/name.js';",
          'export const a = pvl.compile(pvl.object({ name }));',
          'export const make = (pvl: { compile: (value: number) => number }) => pvl.compile(1);',
        ].join('\n'),
        {
          'src/shared/name.ts':
            "import { pvl as p } from '@pcvl/schema';\n\nconst pvl = { string: () => 1 };\nexport const name = p.string().optional();\nexport const notPvl = pvl.string();\n",
        },
      ),
    ).toEqual([
      'class PvlCompiledSchema0 implements PvlSchema<{ name?: string | undefined }, { name?: string | undefined }> {',
    ]);
  });

  it('recognises `pvl` only from `@pcvl/schema`, so one imported from the old `@pvl/schema` marks nothing', async () => {
    const root = await createFixture({
      'pvlconfig.json': configJson({}),
      [PATH]:
        "// @ts-expect-error: no such package\nimport { pvl } from '@pvl/schema';\n\nexport const a = pvl.compile(pvl.string());\n",
    });
    expect((await compileProject({ cwd: root })).diagnostics).toEqual([]);
    expect(await readFixtureFile(root, '.pvl/schemas/compiled.ts')).not.toContain(
      'PvlCompiledSchema',
    );
  });

  it('takes a Runtime Argument chained onto it in the compiling file', async () => {
    expect(
      await compileClassHeads(
        "import { name } from '../shared/name.js';\nconst LIMIT = 3;\nexport const a = pvl.compile(name.max(LIMIT));",
        { 'src/shared/name.ts': schemaFile('export const name = pvl.string();') },
      ),
    ).toEqual(['class PvlCompiledSchema0 implements PvlSchema<string, string> {']);
  });

  it('rejects a cycle across files, and a Runtime Argument written in the imported file', async () => {
    await expectCompileFailure(
      [
        "import { a } from '../shared/a.js';",
        "import { limited } from '../shared/limited.js';",
        "import { labelled } from '../shared/labelled.js';",
        'export const cyclic = pvl.compile(a);',
        'export const runtime = pvl.compile(pvl.object({ limited }));',
        'export const message = pvl.compile(pvl.array(labelled));',
      ].join('\n'),
      [
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_CYCLE,
        DIAGNOSTIC_CODE.RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA,
        DIAGNOSTIC_CODE.RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA,
      ],
      {
        'src/shared/a.ts': schemaFile(
          "import { b } from './b.js';\nexport const a = pvl.object({ b });",
        ),
        'src/shared/b.ts': schemaFile(
          "import { a } from './a.js';\nexport const b = pvl.object({ a });",
        ),
        'src/shared/limited.ts': schemaFile(
          'const LIMIT = 3;\nexport const limited = pvl.string().max(LIMIT);',
        ),
        'src/shared/labelled.ts': schemaFile(
          "const OPTIONS = { message: 'no' };\nexport const labelled = pvl.boolean(OPTIONS);",
        ),
      },
    );
  });
});

describe('a factory argument that can’t be read', () => {
  it('is the one diagnostic of its call, though a method chained onto it, or onto a Schema around it, can’t be compiled either', async () => {
    await expectCompileFailure(
      [
        'const limits = [3] as const;',
        'const isOk = (value: unknown): boolean => value !== undefined;',
        "export const a = pvl.compile(pvl.array('a').max(...limits));",
        'const options = [{ message: "no" }] as const;',
        'export const d = pvl.compile(pvl.string(...options).refine(isOk));',
        'export const b = pvl.compile(pvl.literal({ a: 1 }).refine(isOk));',
        'export const c = pvl.compile(pvl.object({ tags: pvl.array(1).max(...limits) }).refine(isOk));',
      ].join('\n'),
      [
        // A spread argument type-checks, a value that is no Schema doesn't.
        ...typeCheckFailureCodes(3),
        ...Array.from({ length: 4 }, () => DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE),
      ],
    );
  });
});
