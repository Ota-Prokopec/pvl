import { SyntaxKind, type CallExpression, type SourceFile } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { thrownException } from '../testing/exception.js';
import { createModule, createModules, findNode } from '../testing/module.js';
import { PvlAst } from './pvlAst.js';
import type { CallChain } from './types.js';

const PVL_IMPORT = "import { pvl } from '@pcvl/schema';" as const;

/** The file of `text`, alone in its in-memory project. */
const parse = (text: string): SourceFile => createModule(text).moduleFile;

/** The `occurrence`th node reading `nodeText` in a file importing `pvl` before `text`. */
const nodeOf = (text: string, nodeText: string, occurrence = 0): ReturnType<typeof findNode> =>
  findNode(parse(`${PVL_IMPORT}\n${text}`), nodeText, occurrence);

/** The call reading `callText` in a file importing `pvl` before `text`. */
const callOf = (text: string, callText: string): CallExpression =>
  nodeOf(text, callText).asKindOrThrow(SyntaxKind.CallExpression);

/** A call chain's links as text: the factory's method name and each chained method's. */
const linksOf = ({ factory, methods }: CallChain): string[] => [
  factory.methodName,
  ...methods.map(({ methodName }) => methodName),
];

describe('PvlAst.isDirectPvlCall', () => {
  // N/A: wrong types, `undefined` and `null`, because the node is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it reads only the node's shape and binding.

  it.each([
    ['pvl.string()', true],
    ['pvl.compile(x)', true],
    ['pvl.foo()', true],
    ['pvl.constructor()', true],
    ['pvl.string().min(3)', false],
    ['schemas.compile(x)', false],
    ['pvl.string', false],
    ["pvl['string']()", false],
    ['string()', false],
  ])('answers for %s', (written, expected) => {
    expect(PvlAst.isDirectPvlCall(nodeOf(`f(${written});`, written))).toBe(expected);
  });

  it('is true for `pvl` under another Local Name', () => {
    const node = findNode(
      parse("import { pvl as p } from '@pcvl/schema';\nf(p.string());"),
      'p.string()',
    );
    expect(PvlAst.isDirectPvlCall(node)).toBe(true);
  });
});

/** Whether the `occurrence`th identifier `name` of `text` is bound to `pvl`. */
const isPvlImport = (text: string, name: string, occurrence: number): boolean => {
  const identifier = parse(text)
    .getDescendantsOfKind(SyntaxKind.Identifier)
    .filter((candidate) => candidate.getText() === name)[occurrence];
  if (identifier === undefined) {
    throw new Error(`No identifier #${String(occurrence)} is named \`${name}\`.`);
  }
  return PvlAst['isPvlImport'](identifier);
};

describe('PvlAst.isPvlImport', () => {
  // N/A: wrong types, `undefined` and `null`, because the identifier is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it reads only the identifier's binding.

  it.each([
    ['`pvl`', `${PVL_IMPORT}\nf(pvl);`, 'pvl', 1],
    ['`pvl` under another Local Name', "import { pvl as p } from '@pcvl/schema';\nf(p);", 'p', 0],
  ])('is true for %s imported from `@pcvl/schema`', (_label, text, name, occurrence) => {
    expect(isPvlImport(text, name, occurrence)).toBe(true);
  });

  it.each([
    ['another Module Specifier', "import { pvl } from './my-pvl.js';\nf(pvl);", 'pvl', 1],
    ['another Import Name', "import { z } from '@pcvl/schema';\nf(z);", 'z', 1],
    ['a namespace import', "import * as schema from '@pcvl/schema';\nf(schema);", 'schema', 1],
    ['a default import', "import pvl from '@pcvl/schema';\nf(pvl);", 'pvl', 1],
    ['a parameter shadowing it', `${PVL_IMPORT}\n(pvl: unknown) => f(pvl);`, 'pvl', 2],
    ['a local `const` named `pvl`', 'const pvl = { string: () => 1 };\nf(pvl);', 'pvl', 1],
    ['an undeclared name', 'f(pvl);', 'pvl', 0],
    ['a `pvl` key of an object', `${PVL_IMPORT}\nf({ pvl: 1 });`, 'pvl', 1],
  ])('is false for %s', (_label, text, name, occurrence) => {
    expect(isPvlImport(text, name, occurrence)).toBe(false);
  });
});

describe('PvlAst.asDirectPvlCall', () => {
  // N/A: wrong types, `undefined` and `null`, because the node is typed and read from the AST.
  // N/A: numbers, collections and objects, because it reads only the node's shape and method name.

  it.each([
    ['pvl.string()', 'string'],
    ['pvl.compile(user)', 'compile'],
  ])('splits %s into the call and its method name', (written, methodName) => {
    const node = nodeOf(`f(${written});`, written);
    expect(PvlAst.asDirectPvlCall(node)).toStrictEqual({ call: node, methodName });
  });

  it.each([
    'pvl.string().min(3)',
    'pvl.foo()',
    'pvl.toString()',
    'pvl.constructor()',
    'pvl.__proto__()',
  ])('is undefined for %s', (written) => {
    expect(PvlAst.asDirectPvlCall(nodeOf(`f(${written});`, written))).toBeUndefined();
  });
});

/** The text of each `pvl.compile(...)` call found in a file of `text`. */
const compileCallsOf = (text: string): string[] =>
  PvlAst.findCompileCalls(parse(text)).map((call) => call.getText());

describe('PvlAst.findCompileCalls', () => {
  // N/A: wrong types, `undefined` and `null`, because the file is typed and read by ts-morph.
  // N/A: numbers, special keys and objects, because it reads only calls of `compile` on `pvl`.

  it('finds every `pvl.compile(...)` call at any depth, in source order', () => {
    expect(
      compileCallsOf(
        `${PVL_IMPORT}\nexport const user = pvl.compile(pvl.string());\nconst make = () => ({ a: pvl.compile(x) });`,
      ),
    ).toStrictEqual(['pvl.compile(pvl.string())', 'pvl.compile(x)']);
  });

  it('finds a nested call after the call around it', () => {
    expect(compileCallsOf(`${PVL_IMPORT}\npvl.compile(pvl.compile(x));`)).toStrictEqual([
      'pvl.compile(pvl.compile(x))',
      'pvl.compile(x)',
    ]);
  });

  it('finds a call of `pvl` under another Local Name', () => {
    expect(
      compileCallsOf("import { pvl as p } from '@pcvl/schema';\np.compile(p.string());"),
    ).toStrictEqual(['p.compile(p.string())']);
  });

  it.each([
    ['a factory call alone', `${PVL_IMPORT}\npvl.string();`],
    ['`compile` on another name', `${PVL_IMPORT}\nschemas.compile(pvl.string());`],
    ['`compile` read, not called', `${PVL_IMPORT}\nconst c = pvl.compile;`],
    ['no import from `@pcvl/schema`', 'pvl.compile(pvl.string());'],
    ['an empty file', ''],
    ['an import of only a type', "import type { Schema } from '@pcvl/schema';\nconst a = 1;"],
  ])('is empty for %s', (_label, text) => {
    expect(compileCallsOf(text)).toStrictEqual([]);
  });
});

/** What is read off the `pvl.compile(user)` call in `text`. */
const modifierOf = (text: string): string | undefined =>
  PvlAst.findModifierOnCompileMarker(callOf(text, 'pvl.compile(user)'));

describe('PvlAst.findModifierOnCompileMarker', () => {
  // N/A: wrong types, `undefined` and `null`, because the call is typed and read from the AST.
  // N/A: numbers, collections and objects, because it reads only the name read off the call.

  it.each([
    ['pvl.compile(user).optional();', 'optional'],
    ['pvl.compile(user).min(1);', 'min'],
    ['pvl.compile(user).strict;', 'strict'],
    ['pvl.compile(user).constructor;', 'constructor'],
    ['pvl.compile(user).__proto__;', '__proto__'],
  ])('names what %s reads', (text, expected) => {
    expect(modifierOf(text)).toBe(expected);
  });

  it.each([
    'pvl.compile(user).validate(input);',
    'pvl.compile(user).standalone();',
    'pvl.compile(user).shape;',
    'pvl.compile(user).element;',
    'pvl.compile(user).key;',
    'pvl.compile(user).value;',
    'pvl.compile(user);',
    "pvl.compile(user)['optional']();",
    'f(pvl.compile(user));',
  ])('is undefined for %s', (text) => {
    expect(modifierOf(text)).toBeUndefined();
  });
});

describe('PvlAst.readCallChain', () => {
  // N/A: wrong types, because the expression is typed and read from the AST; every shape it can't read is a case below.
  // N/A: numbers, strings, collections and objects, because a Modifier's arguments are read elsewhere.

  it('reads a factory and its chained methods, in chain order', () => {
    const chain = PvlAst.readCallChain(
      nodeOf('f(pvl.string().min(3).max(5));', 'pvl.string().min(3).max(5)'),
    );
    expect(linksOf(chain)).toStrictEqual(['string', 'min', 'max']);
    expect(chain.factory.call.getText()).toBe('pvl.string()');
    expect(chain.methods.map(({ call }) => call.getText())).toStrictEqual([
      'pvl.string().min(3)',
      'pvl.string().min(3).max(5)',
    ]);
  });

  it('reads a factory alone, following nothing', () => {
    const chain = PvlAst.readCallChain(nodeOf('f(pvl.number());', 'pvl.number()'));
    expect(linksOf(chain)).toStrictEqual(['number']);
    expect(chain.factory.followed.size).toBe(0);
  });

  it('follows a `const` onto the chain it holds, carrying it on', () => {
    const sourceFile = parse(`${PVL_IMPORT}\nconst base = pvl.string().min(1);\nf(base.max(3));`);
    const chain = PvlAst.readCallChain(findNode(sourceFile, 'base.max(3)'));
    expect(linksOf(chain)).toStrictEqual(['string', 'min', 'max']);
    expect([...chain.factory.followed].map((declaration) => declaration.getName())).toStrictEqual([
      'base',
    ]);
    expect(chain.methods.map(({ followed }) => followed.size)).toStrictEqual([1, 0]);
  });

  it('follows a `const` imported from another file', () => {
    const [, main] = createModules({
      '/repo/src/schemas/user.ts': `${PVL_IMPORT}\nexport const user = pvl.string().min(1);`,
      '/repo/src/main.ts': "import { user } from './schemas/user.js';\nf(user);",
    }).map(({ moduleFile }) => moduleFile);
    if (main === undefined) {
      throw new Error('No main file.');
    }
    expect(linksOf(PvlAst.readCallChain(findNode(main, 'user', 2)))).toStrictEqual([
      'string',
      'min',
    ]);
  });

  it.each([
    ['a plain call', 'makeSchema()', 'makeSchema()'],
    ['a property read', 'schemas.user', 'schemas.user'],
    ['a factory on another name', 'z.string()', 'z'],
    ['an unknown method on another name, its receiver first', 'z.string().foo()', 'z'],
    ['a literal', "'a'", "'a'"],
    ['`undefined`', 'undefined', 'undefined'],
    ['a `let`', 'schema', 'schema'],
  ])('throws UnresolvedNodeException at %s', (_label, written, at) => {
    const node = nodeOf(
      `let schema = pvl.string();\nconst schemas = { user: 1 };\nf(${written});`,
      written,
      written === 'schema' ? 1 : 0,
    );
    expect(thrownException(() => PvlAst.readCallChain(node))).toStrictEqual({
      name: 'UnresolvedNodeException',
      at,
    });
  });

  it.each([
    ['an unknown factory', 'pvl.foo()', 'pvl.foo()'],
    ['an unknown chained method', 'pvl.string().foo()', 'pvl.string().foo()'],
    ['`compile` chained onto a Schema', 'pvl.string().compile()', 'pvl.string().compile()'],
    ['a chained `constructor`', 'pvl.string().constructor()', 'pvl.string().constructor()'],
    ['a factory named `__proto__`', 'pvl.__proto__()', 'pvl.__proto__()'],
  ])('throws UnknownPvlMethodException at %s', (_label, written, at) => {
    expect(
      thrownException(() => PvlAst.readCallChain(nodeOf(`f(${written});`, written))),
    ).toStrictEqual({
      name: 'UnknownPvlMethodException',
      at,
    });
  });

  it('throws ConstCycleException at a `const` reaching itself', () => {
    const node = nodeOf('const a = b.min(1);\nconst b = a.max(2);\nf(a);', 'a', 2);
    expect(thrownException(() => PvlAst.readCallChain(node))).toStrictEqual({
      name: 'ConstCycleException',
      at: 'a',
    });
  });
});

/** The factory call of the chain `written` holds. */
const factoryOf = (written: string): CallChain['factory'] =>
  PvlAst.readCallChain(nodeOf(`f(${written});`, written)).factory;

describe('PvlAst.readArgument', () => {
  // N/A: wrong types, `undefined` and `null`, because the call is typed and read by readCallChain.
  // N/A: strings, collections, special keys and objects, because it reads only an argument's position.

  it('reads the first argument by default', () => {
    expect(PvlAst.readArgument(factoryOf('pvl.array(pvl.string())')).getText()).toBe(
      'pvl.string()',
    );
  });

  it('reads the argument at a position', () => {
    expect(PvlAst.readArgument(factoryOf('pvl.map(pvl.string(), pvl.number())'), 1).getText()).toBe(
      'pvl.number()',
    );
  });

  it('reads a spread argument as written', () => {
    expect(PvlAst.readArgument(factoryOf('pvl.map(...pair)')).getText()).toBe('...pair');
  });

  it.each<[string, number]>([
    ['pvl.array()', 0],
    ['pvl.map(pvl.string())', 1],
    ['pvl.array(pvl.string())', -1],
    ['pvl.array(pvl.string())', Number.NaN],
    ['pvl.array(pvl.string())', Number.POSITIVE_INFINITY],
    ['pvl.array(pvl.string())', 0.5],
  ])(
    'throws UnresolvedNodeException at %s for position %d, which it lacks',
    (written, position) => {
      expect(
        thrownException(() => PvlAst.readArgument(factoryOf(written), position)),
      ).toStrictEqual({
        name: 'UnresolvedNodeException',
        at: written,
      });
    },
  );

  it('reads position -0 as the first', () => {
    expect(PvlAst.readArgument(factoryOf('pvl.array(pvl.string())'), -0).getText()).toBe(
      'pvl.string()',
    );
  });
});
