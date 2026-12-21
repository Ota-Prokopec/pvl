import { Node, ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { PvlAst } from '../ast/pvlAst.js';
import type { CallChain, SchemaCall } from '../ast/types.js';
import type { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import {
  ConstCycleException,
  RuntimeArgumentInImportedSchemaException,
  ShapeMethodAfterCallException,
  ShapeMethodUnknownKeyException,
  UnknownPvlMethodException,
  UnresolvedNodeException,
} from '../exceptions/index.js';
import type { Module } from '../module/module.js';
import { RuntimeArgument } from '../runtimeArgument/runtimeArgument.js';
import { createModule, createModules } from '../testing/module.js';
import { createSchemaModule, readCallChainOf } from '../testing/schema.js';
import type { ArraySchema } from './arraySchema.js';
import type { InstanceSchema } from './instanceSchema.js';
import type { ObjectSchema } from './objectSchema.js';
import {
  addRuntimeArgument,
  assertRuntimeArgumentInModule,
  findImportHint,
  findMarkedToCompileSchemas,
  isCheckOptionsShaped,
  isSchemaFactory,
  isShapeMethod,
  readArgument,
  readExpression,
  readFactoryOptions,
  readFactoryRuntimeArgument,
  readMethodArguments,
  readMethodCall,
  readSchema,
  splitShapeMethods,
} from './readSchema.js';
import type { Schema } from './schema.js';
import type { SchemaModifierCall } from './types/modifierCall.js';
import type { FactoryOptionsPosition } from './types/schemaClass.js';

const PVL_IMPORT = "import { pvl } from '@pcvl/schema';" as const;
const USER_PATH = '/repo/src/schemas/user.ts' as const;
const BUNDLER = { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler };

const DECLARATIONS = [
  'declare const isOk: (value: unknown) => boolean;',
  'declare const max: number;',
  'declare const limits: [number];',
  'declare const options: { message: string };',
  'class User {}',
].join('\n');

/** What `expression` is read with, as `export const schema` of a module whose free names are declared, its `pvl.compile(...)` call and its Runtime Arguments so far. */
const argsOf = (
  expression: string,
  declarations = DECLARATIONS,
): { module: Module; expression: Node; runtimeArguments: RuntimeArgument[] } => ({
  ...createSchemaModule(expression, declarations),
  runtimeArguments: [],
});

/** The Schema `expression` is read into by `readExpression`. */
const readWith = (expression: string, declarations = DECLARATIONS): Schema => {
  const args = argsOf(expression, declarations);
  return readExpression(args, args.expression);
};

/** Each diagnostic as a plain object, so `toStrictEqual` compares its fields alone. */
const plain = (diagnostics: ReadonlyArray<Diagnostic>): object[] =>
  diagnostics.map((diagnostic) => ({ ...diagnostic }));

/** The diagnostic `readSchema` reports at `expression`, as a plain object. */
const diagnosticOf = (expression: string, declarations = DECLARATIONS): object => {
  const payload = readSchema(createSchemaModule(expression, declarations));
  if (!('diagnostic' in payload)) {
    throw new Error(`${expression} was read.`);
  }
  return { ...payload.diagnostic };
};

/** Each call's name and arguments, a Runtime Argument as its text and number. */
const describeCalls = (calls: ReadonlyArray<SchemaModifierCall>): unknown[] =>
  calls.map(({ name, args }) => [name, args?.map(describeArgument)]);

/** An argument as read, a Runtime Argument as its text and number. */
const describeArgument = (argument: unknown): unknown =>
  argument instanceof RuntimeArgument
    ? `<${argument.expression.getText()} #${String(argument.index)}>`
    : argument;

/** The node of `text` in `module`, the last and innermost written, so past an import naming it. */
const nodeOf = (module: Module, text: string): Node => {
  const found = module.moduleFile
    .getDescendants()
    .reverse()
    .find((node) => node.getText() === text);
  if (found === undefined) {
    throw new Error(`No ${text} in ${module.path.absolutePath}.`);
  }
  return found;
};

/** The modules `files` hold, the first being the one whose Schemas are read, resolved as a bundler does. */
const createLinkedModules = (files: Readonly<Record<string, string>>): Module[] =>
  createModules(files, BUNDLER);

/** The `pvl.compile(...)` call `module` writes first. */
const compileCallOf = (module: Module): Node => {
  const [call] = PvlAst.findCompileCalls(module.moduleFile);
  if (call === undefined) {
    throw new Error('No pvl.compile(...) call.');
  }
  return call;
};

/** The call chain `export const name` holds in `module`. */
const chainOf = (module: Module): CallChain =>
  PvlAst.readCallChain(
    module.moduleFile.getVariableDeclarationOrThrow('name').getInitializerOrThrow(),
  );

/** The methods chained in `expression`, read as a call chain. */
const methodsOf = (expression: string): ReadonlyArray<SchemaCall> =>
  readCallChainOf(expression, DECLARATIONS).chain.methods;

describe('findMarkedToCompileSchemas', () => {
  // N/A: wrong types, numbers, special keys and odd strings, because the Module is one the compiler read; what each call holds is walked by `readSchema`.

  it('reads every Marked-to-Compile Schema that compiles, in source order', () => {
    const module = createModule(
      `${PVL_IMPORT}\nexport const name = pvl.compile(pvl.string().min(3));\nexport const user = pvl.compile(pvl.object({ name: pvl.string() }));\n`,
    );
    const { module: read, schemas, diagnostics } = findMarkedToCompileSchemas(module);

    expect(read).toBe(module);
    expect(schemas.map(({ factory }) => factory)).toStrictEqual(['string', 'object']);
    expect(diagnostics).toStrictEqual([]);
  });

  it('reads nothing from an empty module, or one importing no `pvl` from `@pcvl/schema`', () => {
    for (const text of [
      '',
      "import { pvl } from './my-pvl.js';\nexport const name = pvl.compile(pvl.string());\n",
    ]) {
      const { schemas, diagnostics } = findMarkedToCompileSchemas(createModule(text));
      expect({ schemas, diagnostics }).toStrictEqual({ schemas: [], diagnostics: [] });
    }
  });

  it('reads `pvl.compile(...)` nested in another as a Schema of its own', () => {
    const { schemas } = findMarkedToCompileSchemas(
      createModule(`${PVL_IMPORT}\nexport const name = pvl.compile(pvl.compile(pvl.string()));\n`),
    );

    expect(schemas.map(({ factory }) => factory)).toStrictEqual(['string', 'string']);
  });

  it('reads a Schema whose result only `validate`, `standalone` or `shape` is read off', () => {
    const { schemas, diagnostics } = findMarkedToCompileSchemas(
      createModule(
        `${PVL_IMPORT}\ndeclare const input: unknown;\nexport const a = pvl.compile(pvl.string()).validate(input);\nexport const b = pvl.compile(pvl.string()).standalone();\nexport const c = pvl.compile(pvl.object({})).shape;\n`,
      ),
    );

    expect(diagnostics).toStrictEqual([]);
    // Each is read from its `pvl.compile(...)` call alone: a `.standalone()` on the result is the Compiled Schema's own method.
    expect(schemas.map(({ isStandalone }) => isStandalone)).toStrictEqual([false, false, false]);
  });

  it('reports COMPILE_RESULT_MODIFIED for a member chained onto the result, and reads nothing of it', () => {
    const { schemas, diagnostics } = findMarkedToCompileSchemas(
      createModule(`${PVL_IMPORT}\nexport const name = pvl.compile(pvl.string()).optional();\n`),
    );

    expect(schemas).toStrictEqual([]);
    expect(plain(diagnostics)).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.COMPILE_RESULT_MODIFIED,
        severity: SEVERITY.ERROR,
        message:
          '`.optional` is chained onto the result of pvl.compile() on line 2, which is a plain Schema. Chain it inside: pvl.compile(schema.optional(…)).',
        file: USER_PATH,
      },
    ]);
  });

  it('reports the diagnostic a Schema’s reading stopped at', () => {
    const { diagnostics } = findMarkedToCompileSchemas(
      createModule(
        `${PVL_IMPORT}\ndeclare const makeAddress: () => never;\nexport const home = pvl.compile(makeAddress());\n`,
      ),
    );

    expect(diagnostics.map(({ code }) => code)).toStrictEqual([
      DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
    ]);
  });

  it('reports every uncompilable problem of a read Schema, one per problem', () => {
    const { schemas, diagnostics } = findMarkedToCompileSchemas(
      createModule(
        `${PVL_IMPORT}\ndeclare const limits: [number];\nexport const a = pvl.compile(pvl.object({ ids: pvl.array(pvl.union([])), name: pvl.string().max(...limits) }));\n`,
      ),
    );

    expect(schemas).toStrictEqual([]);
    expect(diagnostics.map(({ code }) => code)).toStrictEqual([
      DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
      DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
    ]);
  });

  it('keeps the Schemas that compile and reports the others, in source order', () => {
    const { schemas, diagnostics } = findMarkedToCompileSchemas(
      createModule(
        `${PVL_IMPORT}\nexport const a = pvl.compile(pvl.string()).min(1);\nexport const b = pvl.compile(pvl.number());\nexport const c = pvl.compile(pvl.union([]));\nexport const d = pvl.compile(pvl.boolean());\n`,
      ),
    );

    expect(schemas.map(({ factory }) => factory)).toStrictEqual(['number', 'boolean']);
    expect(diagnostics.map(({ code }) => code)).toStrictEqual([
      DIAGNOSTIC_CODE.COMPILE_RESULT_MODIFIED,
      DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
    ]);
  });
});

describe('readSchema', () => {
  // N/A: wrong types, numbers, special keys and odd strings, because the expression is an AST node; what it holds is walked by `readExpression` and the subclasses.

  it('reads a `pvl.compile(...)` call through to its Schema, keeping the call as its expression', () => {
    const args = createSchemaModule('pvl.compile(pvl.string().min(3))');
    const payload = readSchema(args);

    expect('schema' in payload && payload.schema.factory).toBe('string');
    expect('schema' in payload && payload.schema.expression).toBe(args.expression);
    expect('schema' in payload && describeCalls(payload.schema.calls)).toStrictEqual([
      ['min', [3]],
    ]);
  });

  it('reads a Schema that isn’t marked to compile', () => {
    const payload = readSchema(createSchemaModule('pvl.object({ name: pvl.string() })'));

    expect('schema' in payload && payload.schema.factory).toBe('object');
  });

  it('numbers its Runtime Arguments afresh on every call', () => {
    const args = createSchemaModule('pvl.string().max(max)', DECLARATIONS);
    readSchema(args);
    const payload = readSchema(args);

    expect('schema' in payload && describeCalls(payload.schema.calls)).toStrictEqual([
      ['max', ['<max #0>']],
    ]);
  });

  it('reports COMPILE_ARGUMENT_UNRESOLVABLE where a node can’t be read, naming it', () => {
    expect(
      diagnosticOf('pvl.compile(makeAddress())', 'declare const makeAddress: () => never;'),
    ).toStrictEqual({
      code: DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
      severity: SEVERITY.ERROR,
      message:
        "The Schema on line 3 can't be compiled: on line 3, `makeAddress()` isn't a pvl Schema, a literal or a const holding one, so it can't be read statically.",
      file: USER_PATH,
    });
  });

  it('reports COMPILE_ARGUMENT_UNRESOLVABLE for `pvl.compile()` with no argument (`undefined`)', () => {
    expect(diagnosticOf('pvl.compile()')).toMatchObject({
      code: DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
    });
  });

  it('reports COMPILE_ARGUMENT_CYCLE at a `const` that reaches itself', () => {
    expect(
      diagnosticOf('pvl.compile(user)', 'const user = pvl.object({ friend: user });'),
    ).toMatchObject({
      code: DIAGNOSTIC_CODE.COMPILE_ARGUMENT_CYCLE,
      message: expect.stringContaining('names a const that refers back to itself'),
    });
  });

  it.each([
    ['pvl.compile(pvl.string().foo())', "`.foo()` isn't a method `@pcvl/schema` has."],
    [
      'pvl.compile(pvl.object({}).strict().extend({}))',
      '`.extend()` is not available after `.strict()`: chain the Shape Methods first.',
    ],
  ])('reports UNSUPPORTED_SCHEMA at %s', (expression, message) => {
    expect(diagnosticOf(expression)).toMatchObject({
      code: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
      message: expect.stringContaining(message),
    });
  });

  it('reports SHAPE_METHOD_UNKNOWN_KEY at a mask naming an undeclared key', () => {
    expect(
      diagnosticOf('pvl.compile(pvl.object({ id: pvl.string() }).pick({ ID: true }))'),
    ).toMatchObject({
      code: DIAGNOSTIC_CODE.SHAPE_METHOD_UNKNOWN_KEY,
    });
  });

  it('reports RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA at a Runtime Argument written in the imported file, naming its line there', () => {
    const [user] = createLinkedModules({
      [USER_PATH]: `${PVL_IMPORT}\nimport { name } from './name.js';\nexport const user = pvl.compile(name);\n`,
      '/repo/src/schemas/name.ts': `${PVL_IMPORT}\nconst MAX = 3;\nexport const name = pvl.string().max(MAX);\n`,
    });
    const payload = readSchema({ module: user!, expression: compileCallOf(user!) });

    expect('diagnostic' in payload && { ...payload.diagnostic }).toStrictEqual({
      code: DIAGNOSTIC_CODE.RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA,
      severity: SEVERITY.ERROR,
      message:
        "The Schema on line 3 can't be compiled: on line 3 of name.ts, `MAX`, passed to `.max()`, is a Runtime Argument of a Schema imported from that file. A Runtime Argument is evaluated in the file it is written in, so it can't be inlined into this one. Move the Schema into this file, or compile it in its own file and nest it here in a Schema that isn't compiled.",
      file: USER_PATH,
    });
  });

  it('reads an imported Schema whose arguments are all literals', () => {
    const [user] = createLinkedModules({
      [USER_PATH]: `${PVL_IMPORT}\nimport { name } from './name.js';\nexport const user = pvl.compile(pvl.object({ name }));\n`,
      '/repo/src/schemas/name.ts': `${PVL_IMPORT}\nexport const name = pvl.string().max(3);\n`,
    });
    const payload = readSchema({ module: user!, expression: compileCallOf(user!) });
    const [field] = 'schema' in payload ? (payload.schema as ObjectSchema).shape : [];

    expect(field?.key).toBe('name');
    expect(field?.schema.location).toBe('line 2 of name.ts');
    expect(describeCalls(field?.schema.calls ?? [])).toStrictEqual([['max', [3]]]);
  });

  it('adds how to import a default-exported expression so it is followed', () => {
    const [user] = createLinkedModules({
      [USER_PATH]: `${PVL_IMPORT}\nimport name from './name.js';\nexport const user = pvl.compile(name);\n`,
      '/repo/src/schemas/name.ts': `${PVL_IMPORT}\nexport default pvl.string();\n`,
    });
    const payload = readSchema({ module: user!, expression: compileCallOf(user!) });

    expect('diagnostic' in payload && payload.diagnostic.message).toBe(
      "The Schema on line 3 can't be compiled: on line 3, `name` isn't a pvl Schema, a literal or a const holding one, so it can't be read statically. `name` is a default-exported expression on line 2 of name.ts, which the compiler doesn't follow. A default export is followed when it names a `const`: `const name = pvl.object(…); export default name;`.",
    );
  });

  it('rethrows an error that is no BaseException, a bug in the compiler', () => {
    const args = createSchemaModule('pvl.string()');
    args.module.moduleFile.forget();

    expect(() => readSchema(args)).toThrow(/forgotten/u);
  });
});

describe('findImportHint', () => {
  // N/A: wrong types, numbers, collections, special keys and odd strings, because the node is one reading stopped at.

  const [user] = createLinkedModules({
    [USER_PATH]: [
      PVL_IMPORT,
      "import name from './name.js';",
      "import * as schemas from './name.js';",
      'declare const makeSchema: () => never;',
      'export const a = pvl.compile(name);',
      'export const b = pvl.compile(schemas.named);',
      'export const c = pvl.compile(schemas.default);',
      'export const d = pvl.compile(makeSchema());',
      '',
    ].join('\n'),
    '/repo/src/schemas/name.ts': `${PVL_IMPORT}\nexport const named = pvl.string();\nexport default pvl.string();\n`,
  });

  it('names where a default-exported expression is written, and how to make it followed', () => {
    expect(findImportHint(nodeOf(user!, 'name'), user!)).toBe(
      "`name` is a default-exported expression on line 3 of name.ts, which the compiler doesn't follow. A default export is followed when it names a `const`: `const name = pvl.object(…); export default name;`.",
    );
  });

  it('names how to import a namespace import’s property by its name', () => {
    expect(findImportHint(nodeOf(user!, 'schemas.named'), user!)).toBe(
      "Import the Schema by its name instead: `import { named } from './name.js'`.",
    );
  });

  it('names how to import a namespace import’s `default`, a reserved word', () => {
    expect(findImportHint(nodeOf(user!, 'schemas.default'), user!)).toBe(
      "Import the default export instead: `import schema from './name.js'`.",
    );
  });

  it('gives no hint for any other node', () => {
    expect(findImportHint(nodeOf(user!, 'makeSchema()'), user!)).toBeUndefined();
    expect(findImportHint(nodeOf(user!, 'pvl'), user!)).toBeUndefined();
  });
});

describe('readExpression', () => {
  // N/A: wrong types, because the expression is an AST node; numbers, collections, special keys and odd strings, because the arguments it reads are walked by `readMethodArguments`, `readFactoryOptions` and the subclasses.

  it('reads a factory call and the methods chained onto it, in chain order', () => {
    const schema = readWith("pvl.string().min(3).max(5, { message: 'long' })");

    expect(schema.factory).toBe('string');
    expect(schema.location).toBe('line 7');
    expect(schema.isStandalone).toBe(false);
    expect(schema.factoryOptions).toBeUndefined();
    expect(describeCalls(schema.calls)).toStrictEqual([
      ['min', [3]],
      ['max', [5, { message: 'long' }]],
    ]);
  });

  it('reads through `pvl.compile(...)`, keeping the outer expression and chaining its methods after the inner ones', () => {
    const args = argsOf('pvl.compile(pvl.string().min(1)).standalone()');
    const schema = readExpression(args, args.expression);

    expect(schema.expression).toBe(args.expression);
    expect(schema.isStandalone).toBe(true);
    expect(describeCalls(schema.calls)).toStrictEqual([['min', [1]]]);
  });

  it('reads `.standalone()` as a marker wherever it is written, never as a call', () => {
    const schema = readWith('pvl.string().standalone().min(1)');

    expect(schema.isStandalone).toBe(true);
    expect(describeCalls(schema.calls)).toStrictEqual([['min', [1]]]);
  });

  it('follows a `const` to its call chain', () => {
    expect(readWith('NAME', `${DECLARATIONS}\nconst NAME = pvl.string().max(3);`).factory).toBe(
      'string',
    );
  });

  it('reads its `{ message }` as written, or as a Runtime Argument', () => {
    expect(readWith("pvl.literal('a', { message: 'no' })").factoryOptions).toStrictEqual({
      message: 'no',
    });
    expect(describeArgument(readWith('pvl.literal(1, options)').factoryOptions)).toBe(
      '<options #0>',
    );
  });

  it('numbers its Runtime Arguments in the order they are written: the factory’s argument, its `{ message }`, its Shape Methods, then its other methods', () => {
    const schema = readWith(
      'pvl.object({ a: pvl.string().max(max) }, options).extend({ b: pvl.number().refine(isOk) }).refine(isOk)',
    ) as ObjectSchema;

    expect(describeArgument(schema.factoryOptions)).toBe('<options #1>');
    expect(
      schema.shape.map(({ key, schema: field }) => [key, describeCalls(field.calls)]),
    ).toStrictEqual([
      ['a', [['max', ['<max #0>']]]],
      ['b', [['refine', ['<isOk #2>']]]],
    ]);
    expect(describeCalls(schema.calls)).toStrictEqual([['refine', ['<isOk #3>']]]);
  });

  it('numbers a class passed to `pvl.instance()` first', () => {
    const schema = readWith('pvl.instance(User, options).refine(isOk)') as InstanceSchema;

    expect(describeArgument(schema.classArgument)).toBe('<User #0>');
    expect(describeArgument(schema.factoryOptions)).toBe('<options #1>');
    expect(describeCalls(schema.calls)).toStrictEqual([['refine', ['<isOk #2>']]]);
  });

  it('reads every nested Schema against the same Module and root expression', () => {
    const args = argsOf('pvl.array(pvl.string().max(max))');
    const schema = readExpression(args, args.expression) as ArraySchema;

    expect(schema.element.module).toBe(args.module);
    expect(schema.element.expression.getText()).toBe('pvl.string().max(max)');
    expect(describeCalls(schema.element.calls)).toStrictEqual([['max', ['<max #0>']]]);
  });

  it('keeps a Shape Method chained onto any Schema but an object as a call, which its Emitter rejects', () => {
    expect(describeCalls(readWith('pvl.string().extend({})').calls)).toStrictEqual([
      ['extend', [{}]],
    ]);
  });

  it('throws an UnresolvedNodeException at `pvl.compile()` with no argument (`undefined`)', () => {
    expect(() => readWith('pvl.compile()')).toThrow(UnresolvedNodeException);
  });

  it.each([
    ['makeSchema()', UnresolvedNodeException],
    ['null', UnresolvedNodeException],
    ['pvl.foo()', UnknownPvlMethodException],
    ['pvl.string().foo()', UnknownPvlMethodException],
    ['pvl.object({}).strict().omit({})', ShapeMethodAfterCallException],
    ['pvl.object({ a: pvl.string() }).omit({ b: true })', ShapeMethodUnknownKeyException],
    ['a', ConstCycleException],
  ])('throws at %s', (expression, exception) => {
    expect(() =>
      readWith(
        expression,
        `${DECLARATIONS}\ndeclare const makeSchema: () => never;\nconst a = pvl.array(a);`,
      ),
    ).toThrow(exception);
  });
});

describe('isShapeMethod', () => {
  // N/A: wrong types, numbers, collections, special keys and odd strings, because a method's name is one `@pcvl/schema` has, read by `PvlAst.readCallChain`.

  it.each([
    ['extend', true],
    ['omit', true],
    ['pick', true],
    ['strict', false],
    ['optional', false],
  ])('is `.%s()` a Shape Method: %s', (name, isShape) => {
    const [method] = methodsOf(`pvl.object({}).${name}({})`);
    expect(isShapeMethod(method!)).toBe(isShape);
  });
});

/** The names of each half `splitShapeMethods` splits the methods chained onto `pvl.object({})` in `chain` into. */
const split = (chain: string): [string[], string[]] => {
  const { shapeMethods, otherMethods } = splitShapeMethods(methodsOf(`pvl.object({})${chain}`));
  return [
    shapeMethods.map(({ methodName }) => methodName),
    otherMethods.map(({ methodName }) => methodName),
  ];
};

describe('splitShapeMethods', () => {
  // N/A: wrong types, numbers, special keys and odd strings, because the methods are read by `PvlAst.readCallChain`.

  it('splits the Shape Methods chained first from the rest', () => {
    expect(split('.extend({}).omit({}).strict().optional()')).toStrictEqual([
      ['extend', 'omit'],
      ['strict', 'optional'],
    ]);
  });

  it('splits none, all Shape Methods, or none of them', () => {
    expect(split('')).toStrictEqual([[], []]);
    expect(split('.pick({}).extend({})')).toStrictEqual([['pick', 'extend'], []]);
    expect(split('.strict()')).toStrictEqual([[], ['strict']]);
  });

  it('throws a ShapeMethodAfterCallException at the first Shape Method chained after another call, naming that call', () => {
    expect(() => split('.extend({}).strict().omit({}).pick({})')).toThrow(
      '`.omit()` is not available after `.strict()`: chain the Shape Methods first.',
    );
    expect(() => split('.optional().extend({})')).toThrow(ShapeMethodAfterCallException);
  });
});

describe('isSchemaFactory', () => {
  // N/A: numbers, collections, and objects, because a method name is a string.

  it.each(['string', 'object', 'union', 'instance', 'any'])('is %s a factory: true', (name) => {
    expect(isSchemaFactory(name)).toBe(true);
  });

  it.each([
    'compile',
    'toString',
    'hasOwnProperty',
    '__proto__',
    'constructor',
    '0',
    '',
    'String',
    'štring',
    'string'.repeat(1_000),
  ])('is %s a factory: false', (name) => {
    expect(isSchemaFactory(name)).toBe(false);
  });
});

describe('assertRuntimeArgumentInModule', () => {
  // N/A: wrong types, numbers, collections, special keys and odd strings, because the argument is an AST node or `undefined`.

  const [user, name] = createLinkedModules({
    [USER_PATH]: `${PVL_IMPORT}\nconst MIN = 1;\nexport const user = pvl.compile(pvl.string().min(MIN));\n`,
    '/repo/src/schemas/name.ts': 'export const MAX = 3;\n',
  });

  it('passes for no Runtime Argument (`undefined`)', () => {
    expect(() =>
      assertRuntimeArgumentInModule(user!, undefined, { kind: 'method', name: 'max' }),
    ).not.toThrow();
  });

  it('passes for a Runtime Argument written in the Module', () => {
    expect(() =>
      assertRuntimeArgumentInModule(user!, nodeOf(user!, 'MIN'), { kind: 'method', name: 'min' }),
    ).not.toThrow();
  });

  it.each([
    [{ kind: 'method', name: 'max' } as const, '`MAX`, passed to `.max()`'],
    [{ kind: 'factory', name: 'instance' } as const, '`MAX`, passed to `pvl.instance()`'],
  ])(
    'throws a RuntimeArgumentInImportedSchemaException at one written in another file (%o)',
    (call, message) => {
      const argument = nodeOf(name!, 'MAX');

      expect(() => assertRuntimeArgumentInModule(user!, argument, call)).toThrow(
        RuntimeArgumentInImportedSchemaException,
      );
      expect(() => assertRuntimeArgumentInModule(user!, argument, call)).toThrow(message);
    },
  );
});

describe('readMethodCall', () => {
  // N/A: wrong types, because a method is an AST node; collections, special keys and odd strings, because its arguments are walked by `readMethodArguments`.

  it('reads its name, its arguments and where it is written', () => {
    const args = argsOf('pvl.string().min(3)');
    const [method] = PvlAst.readCallChain(args.expression).methods;

    expect(readMethodCall(method!, args)).toStrictEqual({
      name: 'min',
      args: [3],
      location: 'line 7',
    });
  });

  it('adds each Runtime Argument to those read so far', () => {
    const args = argsOf('pvl.string().max(max, options)');
    const [method] = PvlAst.readCallChain(args.expression).methods;
    args.runtimeArguments.push(new RuntimeArgument(args.expression, 0));

    expect(describeCalls([readMethodCall(method!, args)])).toStrictEqual([
      ['max', ['<max #1>', '<options #2>']],
    ]);
    expect(args.runtimeArguments).toHaveLength(3);
  });

  it('reads a spread argument as `undefined` arguments', () => {
    const args = argsOf('pvl.string().max(...limits)');
    const [method] = PvlAst.readCallChain(args.expression).methods;

    expect(readMethodCall(method!, args).args).toBeUndefined();
    expect(args.runtimeArguments).toStrictEqual([]);
  });

  it('reads a method written in another file whose arguments are all literals', () => {
    const [user, name] = createLinkedModules({
      [USER_PATH]: `${PVL_IMPORT}\n`,
      '/repo/src/schemas/name.ts': `${PVL_IMPORT}\nexport const name = pvl.string().max(3);\n`,
    });
    const [method] = chainOf(name!).methods;

    expect(
      readMethodCall(method!, { module: user!, expression: method!.call, runtimeArguments: [] }),
    ).toStrictEqual({ name: 'max', args: [3], location: 'line 2 of name.ts' });
  });

  it('throws a RuntimeArgumentInImportedSchemaException at its first Runtime Argument written in another file', () => {
    const [user, name] = createLinkedModules({
      [USER_PATH]: `${PVL_IMPORT}\n`,
      '/repo/src/schemas/name.ts': `${PVL_IMPORT}\nconst MAX = 3;\nexport const name = pvl.string().max(3, { message: MESSAGE }).min(MAX);\nconst MESSAGE = 'x';\n`,
    });
    const [maxCall, minCall] = chainOf(name!).methods;
    const args = { module: user!, expression: maxCall!.call, runtimeArguments: [] };

    expect(() => readMethodCall(maxCall!, args)).toThrow(
      '`{ message: MESSAGE }`, passed to `.max()`',
    );
    expect(() => readMethodCall(minCall!, args)).toThrow(RuntimeArgumentInImportedSchemaException);
  });
});

/** What `readFactoryOptions` reads from `expression`'s factory call at `position`. */
const readOptionsAt = (expression: string, position: FactoryOptionsPosition): unknown => {
  const args = argsOf(expression);
  const { factory } = PvlAst.readCallChain(args.expression);
  return describeArgument(readFactoryOptions({ ...factory, methodName: 'string' }, position, args));
};

describe('readFactoryOptions', () => {
  // N/A: numbers, special keys and odd strings, because only its shape is checked: its `message`'s type is the type check's (ADR-0061).

  it.each<[string, FactoryOptionsPosition, unknown]>([
    ["pvl.string({ message: 'no' })", 0, { message: 'no' }],
    ["pvl.string({ message: 'ne 🙅 שלום' })", 0, { message: 'ne 🙅 שלום' }],
    ['pvl.string({})', 0, {}],
    ['pvl.literal(1, options)', 1, '<options #0>'],
    ["pvl.map(pvl.string(), pvl.number(), { message: 'no' })", 2, { message: 'no' }],
  ])('reads %s at %s', (expression, position, options) => {
    expect(readOptionsAt(expression, position)).toStrictEqual(options);
  });

  it.each<[string, FactoryOptionsPosition]>([
    ['pvl.string()', 0],
    ["pvl.literal('a')", 1],
    ['pvl.any(options)', undefined],
    ["pvl.string('no')", 0],
    ["pvl.string(['no'])", 0],
    ['pvl.string(0)', 0],
    ['pvl.string(true)', 0],
  ])('reads none from %s at %s, which passes none or no object', (expression, position) => {
    expect(readOptionsAt(expression, position)).toBeUndefined();
  });

  it('reads `null` and `undefined`, no literal it reads, as Runtime Arguments, which the type check rejects', () => {
    expect(readOptionsAt('pvl.string(null)', 0)).toBe('<null #0>');
    expect(readOptionsAt('pvl.string(undefined)', 0)).toBe('<undefined #0>');
  });

  it('throws an UnresolvedNodeException at a spread one, which has no fixed position', () => {
    expect(() => readOptionsAt('pvl.string(...limits)', 0)).toThrow(UnresolvedNodeException);
  });

  it('throws a RuntimeArgumentInImportedSchemaException at a Runtime Argument written in another file', () => {
    const [user, name] = createLinkedModules({
      [USER_PATH]: `${PVL_IMPORT}\n`,
      '/repo/src/schemas/name.ts': `${PVL_IMPORT}\nconst OPTIONS = { message: 'no' };\nexport const name = pvl.string(OPTIONS);\n`,
    });
    const { factory } = chainOf(name!);

    expect(() =>
      readFactoryOptions({ ...factory, methodName: 'string' }, 0, {
        module: user!,
        expression: factory.call,
        runtimeArguments: [],
      }),
    ).toThrow('`OPTIONS`, passed to `pvl.string()`');
  });
});

describe('isCheckOptionsShaped', () => {
  // N/A: special keys, non-ASCII and long strings, because only the value's shape is checked.

  const cyclic: Record<string, unknown> = {};
  cyclic['self'] = cyclic;

  it.each([
    ['{ message }', { message: 'no' }],
    ['{}', {}],
    ['a frozen object', Object.freeze({ message: 'no' })],
    ['a cyclic object', cyclic],
    ['a class instance', new (class Options {})()],
    ['a Set', new Set()],
  ])('is %s Check Options shaped: true', (_label, options) => {
    expect(isCheckOptionsShaped(options)).toBe(true);
  });

  it('is a Runtime Argument Check Options shaped: true', () => {
    const args = argsOf('pvl.string()');
    expect(isCheckOptionsShaped(new RuntimeArgument(args.expression, 0))).toBe(true);
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a string', 'no'],
    ['an empty string', ''],
    ['NaN', Number.NaN],
    ['-0', -0],
    ['Infinity', Infinity],
    ['an array', ['no']],
    ['an empty array', []],
    ['a function', (): string => 'no'],
  ])('is %s Check Options shaped: false', (_label, options) => {
    expect(isCheckOptionsShaped(options)).toBe(false);
  });
});

/** What `readArgument` reads the first argument of the first method in `expression` as, with `runtimeArguments` read so far. */
const readArgumentOf = (expression: string, runtimeArguments: RuntimeArgument[] = []): unknown => {
  const [method] = methodsOf(expression);
  return describeArgument(readArgument(method!.call.getArguments()[0]!, runtimeArguments));
};

/** What `readMethodArguments` reads `expression`'s first method's arguments as. */
const readArgumentsOf = (
  expression: string,
  runtimeArguments: RuntimeArgument[] = [],
): unknown[] | undefined => {
  const [method] = methodsOf(expression);
  return readMethodArguments(
    method!.call.getArguments(),
    runtimeArguments,
    method!.methodName,
  )?.map(describeArgument);
};

describe('readArgument', () => {
  // N/A: wrong types, because the argument is an AST node; what each literal reads as is `GenericAst.readLiteral`'s.

  it.each([
    ['pvl.string().max(3)', 3],
    ['pvl.string().max(-0)', -0],
    ["pvl.string().max(3, { message: '' })", 3],
    ["pvl.literal('a').max({ message: 'é😀', __proto__: null })", { message: 'é😀' }],
    ['pvl.string().max([])', []],
  ])('reads %s’s argument as the literal it is written as', (expression, value) => {
    expect(readArgumentOf(expression)).toStrictEqual(value);
  });

  it('reads a name, a `const` included, as a Runtime Argument numbered on from those read', () => {
    const runtimeArguments = [new RuntimeArgument(argsOf('pvl.string()').expression, 0)];

    expect(readArgumentOf('pvl.string().max(max)', runtimeArguments)).toBe('<max #1>');
    expect(runtimeArguments).toHaveLength(2);
    expect(readArgumentOf('pvl.string().max(MAX)', [])).toBe('<MAX #0>');
  });

  it('rethrows an error that is no UnresolvedNodeException', () => {
    const [method] = methodsOf('pvl.string().max(3)');
    const argument = method!.call.getArguments()[0]!;
    argument.getSourceFile().forget();

    expect(() => readArgument(argument, [])).toThrow(/forgotten/u);
  });
});

describe('readFactoryRuntimeArgument', () => {
  // N/A: numbers, collections, special keys and odd strings, because any argument is read as a Runtime Argument.

  it('reads the class as a Runtime Argument numbered on from those read', () => {
    const args = argsOf('pvl.instance(User)');
    args.runtimeArguments.push(new RuntimeArgument(args.expression, 0));
    const { factory } = PvlAst.readCallChain(args.expression);
    const [argument] = factory.call.getArguments();

    expect(describeArgument(readFactoryRuntimeArgument(argument!, 'instance', args))).toBe(
      '<User #1>',
    );
    expect(args.runtimeArguments).toHaveLength(2);
  });

  it('throws an UnresolvedNodeException at a spread one, adding nothing', () => {
    const args = argsOf('pvl.instance(...limits)');
    const { factory } = PvlAst.readCallChain(args.expression);

    expect(() =>
      readFactoryRuntimeArgument(factory.call.getArguments()[0]!, 'instance', args),
    ).toThrow(UnresolvedNodeException);
    expect(args.runtimeArguments).toStrictEqual([]);
  });

  it('throws a RuntimeArgumentInImportedSchemaException at one written in another file', () => {
    const [user, name] = createLinkedModules({
      [USER_PATH]: `${PVL_IMPORT}\n`,
      '/repo/src/schemas/name.ts': `${PVL_IMPORT}\nclass User {}\nexport const name = pvl.instance(User);\n`,
    });
    const { factory } = chainOf(name!);

    expect(() =>
      readFactoryRuntimeArgument(factory.call.getArguments()[0]!, 'instance', {
        module: user!,
        expression: factory.call,
        runtimeArguments: [],
      }),
    ).toThrow('`User`, passed to `pvl.instance()`');
  });
});

describe('addRuntimeArgument', () => {
  // N/A: wrong types, numbers, collections, special keys and odd strings, because any node is read as a Runtime Argument.

  it('numbers each on from those read, and adds it to them', () => {
    const args = argsOf('pvl.string()');
    const runtimeArguments: RuntimeArgument[] = [];
    const first = addRuntimeArgument(args.expression, runtimeArguments);
    const second = addRuntimeArgument(args.expression, runtimeArguments);

    expect([first.index, second.index]).toStrictEqual([0, 1]);
    expect(runtimeArguments).toStrictEqual([first, second]);
    expect(first.expression).toBe(args.expression);
  });
});

describe('readMethodArguments', () => {
  // N/A: wrong types, because each argument is an AST node; what each literal reads as is `GenericAst.readLiteral`'s.

  it.each([
    ["pvl.string().min(3, { message: 'short' })", [3, { message: 'short' }]],
    ['pvl.string().optional()', []],
    ['pvl.string().min(MIN)', ['<MIN #0>']],
    ['pvl.string().min(max, options)', ['<max #0>', '<options #1>']],
    ['pvl.string().min(3, options)', [3, '<options #0>']],
    ["pvl.string().default('guest')", ["<'guest' #0>"]],
    ['pvl.number().default(-0)', ['<-0 #0>']],
    ['pvl.array(pvl.string()).default([])', ['<[] #0>']],
  ])('reads %s’s arguments', (expression, args) => {
    expect(readArgumentsOf(expression)).toStrictEqual(args);
  });

  it.each([
    'pvl.string().min(...limits)',
    'pvl.string().min(3, ...limits)',
    "pvl.string().min(3, { ...options, message: 'x' })",
  ])('reads %s’s arguments as `undefined`, adding no Runtime Argument', (expression) => {
    const runtimeArguments: RuntimeArgument[] = [];

    expect(readArgumentsOf(expression, runtimeArguments)).toBeUndefined();
    expect(runtimeArguments).toStrictEqual([]);
  });
});
