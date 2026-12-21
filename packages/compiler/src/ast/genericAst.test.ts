import { SyntaxKind, type Identifier, type SourceFile, type Statement } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { thrownException } from '../testing/exception.js';
import { createModule, createModules, findNode } from '../testing/module.js';
import { GenericAst, type StaticValue } from './genericAst.js';

const USER_PATH = '/repo/src/schemas/user.ts' as const;

/** The file of `text`, alone in its in-memory project. */
const parse = (text: string): SourceFile => createModule(text).moduleFile;

/** The files of `files`, keyed by absolute path, read into one in-memory project. */
const parseAll = (files: Readonly<Record<string, string>>): SourceFile[] =>
  createModules(files).map(({ moduleFile }) => moduleFile);

/** The `occurrence`th node of `text`'s file reading `nodeText`. */
const nodeOf = (text: string, nodeText: string, occurrence = 0): ReturnType<typeof findNode> =>
  findNode(parse(text), nodeText, occurrence);

/** The `occurrence`th identifier of `sourceFile` named `name`. */
const identifierOf = (sourceFile: SourceFile, name: string, occurrence = 0): Identifier => {
  const identifier = sourceFile
    .getDescendantsOfKind(SyntaxKind.Identifier)
    .filter((candidate) => candidate.getText() === name)[occurrence];
  if (identifier === undefined) {
    throw new Error(`No identifier #${String(occurrence)} is named \`${name}\`.`);
  }
  return identifier;
};

/** `text`'s only statement. */
const statementOf = (text: string): Statement => {
  const [statement] = parse(text).getStatements();
  if (statement === undefined) {
    throw new Error(`\`${text}\` has no statement.`);
  }
  return statement;
};

/** The value the initializer of `const value = …;`, the last statement of `text`, reads as. */
const readValueOf = (text: string): StaticValue => {
  const sourceFile = parse(text);
  const declaration = sourceFile.getVariableDeclarationOrThrow('value');
  return GenericAst.readStaticValue(declaration.getInitializerOrThrow());
};

/** What reading the initializer of `const value = …;` in `text` throws. */
const readValueThrown = (text: string): ReturnType<typeof thrownException> =>
  thrownException(() =>
    GenericAst.readStaticValue(
      parse(text).getVariableDeclarationOrThrow('value').getInitializerOrThrow(),
    ),
  );

describe('GenericAst.unwrap', () => {
  // N/A: wrong types, `undefined` and `null`, because the node is typed and read from the AST.
  // N/A: numbers, strings, collections, special keys and objects, because it reads only the node's kind.

  it.each([
    ['parentheses', '(user)', 'user'],
    ['nested parentheses and `as`', '((user as Schema))', 'user'],
    ['an `as const`', "['A'] as const", "['A']"],
  ])('sees through %s', (_label, written, unwrapped) => {
    const node = nodeOf(
      `declare const user: unknown; type Schema = unknown;\nf(${written});`,
      written,
    );
    expect(GenericAst.unwrap(node).getText()).toBe(unwrapped);
  });

  it.each([
    ['a plain name', 'user'],
    ['a non-null assertion', 'user!'],
    ['a `satisfies`', 'user satisfies Schema'],
  ])('keeps %s as it is', (_label, written) => {
    const node = nodeOf(
      `declare const user: unknown; type Schema = unknown;\nf(${written});`,
      written,
    );
    expect(GenericAst.unwrap(node)).toBe(node);
  });
});

describe('GenericAst.isSpread', () => {
  // N/A: wrong types, `undefined` and `null`, because the node is typed and read from the AST.
  // N/A: numbers, strings, special keys and objects, because it reads only the node's kind.

  it.each([
    ['a spread element', '...limits', true],
    ['an object literal with a spread property', "{ ...options, message: 'x' }", true],
    ['a parenthesized spread object', '({ ...options })', true],
    ['a name, whatever it holds', 'options', false],
    ['an object literal without a spread', "{ message: 'x' }", false],
    ['an empty object literal', '{}', false],
  ])('answers for %s', (_label, written, expected) => {
    const node = nodeOf(`f(${written});`, written);
    expect(GenericAst.isSpread(node)).toBe(expected);
  });
});

describe('GenericAst.hasExport', () => {
  // N/A: wrong types, `undefined` and `null`, because the file is typed and read by ts-morph.
  // N/A: numbers, special keys and objects, because it reads only the statements' kinds.

  it.each([
    ['an exported const', 'export const user = 1;'],
    ['an export declaration', 'const user = 1;\nexport { user };'],
    ['an `export *`', "export * from './user.js';"],
    ['an exported type', 'export type User = string;'],
    ['a default export', 'export default 1;'],
    ['an exported function', 'export function f() {}'],
  ])('is true for %s', (_label, text) => {
    expect(GenericAst.hasExport(parse(text))).toBe(true);
  });

  it.each([
    ['a file of an unexported const', 'const internal = 1;'],
    ['an empty file', ''],
    ['an export nested in a namespace', 'namespace inner { export const a = 1; }'],
  ])('is false for %s', (_label, text) => {
    expect(GenericAst.hasExport(parse(text))).toBe(false);
  });
});

describe('GenericAst.isDefaultExport', () => {
  // N/A: wrong types, `undefined` and `null`, because the statement is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it reads only the statement's kind and names.

  it.each([
    ['`export default`', 'export default user;'],
    ['`export =`', 'export = user;'],
    ['a default-exported class', 'export default class Registry {}'],
    ['a default-exported function', 'export default function make() {}'],
    ['a name exported as default', 'export { user as default };'],
    ['a default re-exported', "export { default } from './legacy.js';"],
  ])('is true for %s', (_label, text) => {
    expect(GenericAst.isDefaultExport(statementOf(text))).toBe(true);
  });

  it.each([
    [
      'a default re-exported under another name',
      "export { default as legacy } from './legacy.js';",
    ],
    ['an `export *`', "export * from './user.js';"],
    ['a named export', 'export const user = 1;'],
    ['a plain statement', 'const user = 1;'],
    ['an empty export list', 'export {};'],
    ['a name `constructor`', 'const constructor = 1;\nexport { constructor };'],
  ])('is false for %s', (_label, text) => {
    const statements = parse(text).getStatements();
    expect(statements.some((statement) => GenericAst.isDefaultExport(statement))).toBe(false);
  });
});

describe('GenericAst.findFirstParseError', () => {
  // N/A: wrong types, `undefined` and `null`, because the file is typed and read by ts-morph.
  // N/A: numbers, special keys and objects, because it reads only TypeScript's syntactic diagnostics.

  it('reports the first parse error with its line', () => {
    expect(
      GenericAst.findFirstParseError(
        parse('const ok = 1;\nexport const user = pvl.object({ name: pvl.string() ;\nconst = ;'),
      ),
    ).toStrictEqual({ message: "',' expected.", line: 2 });
  });

  it.each([
    ['a file that parses', 'export const user = 1;'],
    ['an empty file', ''],
    ['a top-level `return`, a checker error', 'return;'],
    ['a type error', "const age: number = 'x';"],
    ['non-ASCII and right-to-left text', "export const greeting = 'příliš žluťoučký 😀 שלום';"],
    ['a very long file', `export const long = '${'a'.repeat(10_000)}';`],
  ])('is undefined for %s', (_label, text) => {
    expect(GenericAst.findFirstParseError(parse(text))).toBeUndefined();
  });
});

describe('GenericAst.isSideEffectStatement', () => {
  // N/A: wrong types, `undefined` and `null`, because the statement is typed and read from the AST.
  // N/A: numbers, collections, special keys and objects, because it reads only the statement's kind.

  it.each([
    ['a call', "console.log('loaded');"],
    ['an `if`', 'if (debug) { run(); }'],
    ['an assignment', 'count = 1;'],
    ['a template literal expression', '`use strict`;'],
    ['a loop', 'for (;;) {}'],
  ])('is true for %s', (_label, text) => {
    expect(GenericAst.isSideEffectStatement(statementOf(text))).toBe(true);
  });

  it.each([
    ['a const', 'export const user = pvl.object({});'],
    ['a function', 'function f() {}'],
    ['a class', 'class A {}'],
    ['an interface', 'interface A {}'],
    ['a type alias', 'type A = string;'],
    ['an enum', 'enum E { A }'],
    ['a namespace', 'namespace N {}'],
    ['an import-equals', "import fs = require('fs');"],
    ['an import', "import { pvl } from '@pcvl/schema';"],
    ['an export declaration', 'export { user as account };'],
    ['an export assignment', 'export default user;'],
    ['an empty statement', ';'],
    ['a directive', "'use strict';"],
    ['an empty-string directive', "'';"],
  ])('is false for %s', (_label, text) => {
    expect(GenericAst.isSideEffectStatement(statementOf(text))).toBe(false);
  });
});

describe('GenericAst.isPropertyAccessCall', () => {
  // N/A: wrong types, `undefined` and `null`, because the node is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it reads only the node's kind.

  it.each([
    ['pvl.string()', true],
    ['pvl.string().min(3)', true],
    ['schemas.constructor()', true],
    ['schemas.__proto__()', true],
    ['pvl.string', false],
    ['makeUser()', false],
    ["schemas['user']()", false],
    ['(pvl.string)()', false],
  ])('answers for %s', (written, expected) => {
    expect(GenericAst.isPropertyAccessCall(nodeOf(`f(${written});`, written))).toBe(expected);
  });
});

describe('GenericAst.asPropertyAccessCall', () => {
  // N/A: wrong types, `undefined` and `null`, because the node is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it reads only the node's shape.

  it('splits a call into the call, its receiver and its method name', () => {
    const node = nodeOf('f(pvl.string().min(3));', 'pvl.string().min(3)');
    const split = GenericAst.asPropertyAccessCall(node);
    expect(split?.call).toBe(node);
    expect(split?.receiver.getText()).toBe('pvl.string()');
    expect(split?.methodName).toBe('min');
  });

  it('keeps the special method name `__proto__` as written', () => {
    expect(
      GenericAst.asPropertyAccessCall(nodeOf('f(a.__proto__());', 'a.__proto__()'))?.methodName,
    ).toBe('__proto__');
  });

  it.each(['pvl.string', 'makeUser()', "schemas['user']()"])('is undefined for %s', (written) => {
    expect(GenericAst.asPropertyAccessCall(nodeOf(`f(${written});`, written))).toBeUndefined();
  });
});

describe('GenericAst.followConst', () => {
  // N/A: wrong types, because the node is typed and read from the AST.
  // N/A: numbers, strings, collections, special keys and objects, because it follows names, never reads a value.

  it('follows `const`s through parentheses, collecting each one followed', () => {
    const sourceFile = parse('const MIN = 3;\nconst LIMIT = (MIN);\nf(LIMIT);');
    const { node, followed } = GenericAst.followConst(identifierOf(sourceFile, 'LIMIT', 1));
    expect(node.getText()).toBe('3');
    expect([...followed].map((declaration) => declaration.getName())).toStrictEqual([
      'LIMIT',
      'MIN',
    ]);
  });

  it.each(["'a'", 'pvl.string()'])('returns %s itself, following nothing', (written) => {
    const node = nodeOf(`f(${written});`, written);
    const { node: followedNode, followed } = GenericAst.followConst(node);
    expect(followedNode).toBe(node);
    expect(followed.size).toBe(0);
  });

  it('follows a `const` imported from another file', () => {
    const [user, main] = parseAll({
      [USER_PATH]: 'export const user = pvl.string();',
      '/repo/src/main.ts': "import { user } from './schemas/user.js';\nf(user);",
    });
    if (main === undefined || user === undefined) {
      throw new Error('Both files were not read.');
    }
    expect(GenericAst.followConst(identifierOf(main, 'user', 1)).node.getText()).toBe(
      'pvl.string()',
    );
  });

  it.each([
    ['a `let`', 'let value = 3;\nf(value);'],
    ['an undeclared name', 'f(value);'],
    ['a declared `const` with no initializer', 'declare const value: number;\nf(value);'],
    ['a parameter shadowing a `const`', 'const value = 3;\n(value: number) => f(value);'],
    ['`undefined`', 'f(undefined);'],
    ['`NaN`', 'f(NaN);'],
    ['`Infinity`', 'f(Infinity);'],
  ])('throws UnresolvedNodeException at %s', (_label, text) => {
    const sourceFile = parse(text);
    const call = findNode(sourceFile, text.slice(text.lastIndexOf('f(')).replace(/;$/u, ''));
    const argument = call.asKindOrThrow(SyntaxKind.CallExpression).getArguments()[0];
    if (argument === undefined) {
      throw new Error('No argument.');
    }
    expect(thrownException(() => GenericAst.followConst(argument))).toStrictEqual({
      name: 'UnresolvedNodeException',
      at: argument.getText(),
    });
  });

  it('throws UnresolvedNodeException at a name imported from a default-exported expression', () => {
    const [, main] = parseAll({
      [USER_PATH]: 'export default pvl.string();',
      '/repo/src/main.ts': "import user from './schemas/user.js';\nf(user);",
    });
    if (main === undefined) {
      throw new Error('No main file.');
    }
    expect(
      thrownException(() => GenericAst.followConst(identifierOf(main, 'user', 1))),
    ).toStrictEqual({ name: 'UnresolvedNodeException', at: 'user' });
  });

  it('throws ConstCycleException at a `const` reached again', () => {
    const sourceFile = parse('const a = b;\nconst b = a;\nf(a);');
    expect(
      thrownException(() => GenericAst.followConst(identifierOf(sourceFile, 'a', 2))),
    ).toStrictEqual({ name: 'ConstCycleException', at: 'a' });
  });

  it('throws ConstCycleException at a `const` already being read', () => {
    const sourceFile = parse('const user = { friend: user };');
    const declaration = sourceFile.getVariableDeclarationOrThrow('user');
    expect(
      thrownException(() =>
        GenericAst.followConst(identifierOf(sourceFile, 'user', 1), new Set([declaration])),
      ),
    ).toStrictEqual({ name: 'ConstCycleException', at: 'user' });
  });
});

describe('GenericAst.findTopLevelConst', () => {
  // N/A: wrong types, `undefined` and `null`, because the identifier is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it binds names, never reads a value.

  it('finds a top-level `const`', () => {
    const sourceFile = parse('const MIN = 3;\nf(MIN);');
    expect(GenericAst['findTopLevelConst'](identifierOf(sourceFile, 'MIN', 1))?.getText()).toBe(
      'MIN = 3',
    );
  });

  it('finds the `const` a shorthand property reads', () => {
    const sourceFile = parse('const age = 3;\nf({ age });');
    expect(GenericAst['findTopLevelConst'](identifierOf(sourceFile, 'age', 1))?.getText()).toBe(
      'age = 3',
    );
  });

  it('finds an imported `const` in its own file', () => {
    const [, main] = parseAll({
      [USER_PATH]: 'export const user = 1;',
      '/repo/src/main.ts': "import { user } from './schemas/user.js';\nf(user);",
    });
    if (main === undefined) {
      throw new Error('No main file.');
    }
    const found = GenericAst['findTopLevelConst'](identifierOf(main, 'user', 1));
    expect(found?.getSourceFile().getFilePath()).toBe(USER_PATH);
  });

  it('finds a `const` named `constructor` or `__proto__`', () => {
    const sourceFile = parse(
      'const constructor = 1;\nconst __proto__ = 2;\nf(constructor, __proto__);',
    );
    expect(
      GenericAst['findTopLevelConst'](identifierOf(sourceFile, 'constructor', 1))?.getText(),
    ).toBe('constructor = 1');
    expect(
      GenericAst['findTopLevelConst'](identifierOf(sourceFile, '__proto__', 1))?.getText(),
    ).toBe('__proto__ = 2');
  });

  it.each([
    ['a parameter', 'const MIN = 3;\n(MIN: number) => f(MIN);', 2],
    ['a block-scoped `const`', '{ const MIN = 5; f(MIN); }', 1],
    ['a `let`', 'let MIN = 3;\nf(MIN);', 1],
    ['an undeclared name', 'f(MIN);', 0],
    ['a function', 'function MIN() {}\nf(MIN);', 1],
  ])('is undefined for %s', (_label, text, occurrence) => {
    const sourceFile = parse(text);
    expect(
      GenericAst['findTopLevelConst'](identifierOf(sourceFile, 'MIN', occurrence)),
    ).toBeUndefined();
  });
});

describe('GenericAst.findBoundDeclaration', () => {
  // N/A: wrong types, `undefined` and `null`, because the identifier is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it binds names, never reads a value.

  it('finds a declaration of its own file', () => {
    const sourceFile = parse('const MIN = 3;\nf(MIN);');
    expect(GenericAst['findBoundDeclaration'](identifierOf(sourceFile, 'MIN', 1))?.getText()).toBe(
      'MIN = 3',
    );
  });

  it('follows an aliased import through an `export *` barrel', () => {
    const [, , main] = parseAll({
      [USER_PATH]: 'export const user = 1;',
      '/repo/src/schemas/index.ts': "export * from './user.js';",
      '/repo/src/main.ts': "import { user as u } from './schemas/index.js';\nf(u);",
    });
    if (main === undefined) {
      throw new Error('No main file.');
    }
    const found = GenericAst['findBoundDeclaration'](identifierOf(main, 'u', 1));
    expect(found?.getText()).toBe('user = 1');
    expect(found?.getSourceFile().getFilePath()).toBe(USER_PATH);
  });

  it('follows a default import to its `export default`', () => {
    const [, main] = parseAll({
      [USER_PATH]: 'export default pvl.string();',
      '/repo/src/main.ts': "import user from './schemas/user.js';\nf(user);",
    });
    if (main === undefined) {
      throw new Error('No main file.');
    }
    expect(GenericAst['findBoundDeclaration'](identifierOf(main, 'user', 1))?.getText()).toBe(
      'export default pvl.string();',
    );
  });

  it('is undefined for an undeclared name and an import of a missing module', () => {
    const sourceFile = parse("import { user } from './missing.js';\nf(user, other);");
    expect(GenericAst['findBoundDeclaration'](identifierOf(sourceFile, 'other'))).toBeUndefined();
    expect(GenericAst['findBoundDeclaration'](identifierOf(sourceFile, 'user', 1))).toBeUndefined();
  });
});

describe('GenericAst.findLocalDeclaration', () => {
  // N/A: wrong types, `undefined` and `null`, because the node is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it binds names, never reads a value.

  it.each([
    ["import { pvl as p } from '@pcvl/schema';\np.string();", 'p', 1, 'pvl as p'],
    ["import * as schemas from './schemas.js';\nschemas.user;", 'schemas', 1, '* as schemas'],
    ['(pvl: number) => pvl;', 'pvl', 1, 'pvl: number'],
    ['const MIN = 3;\nf(MIN);', 'MIN', 1, 'MIN = 3'],
  ])('finds the declaration in its own file of `%s`', (text, name, occurrence, declaration) => {
    expect(
      GenericAst.findLocalDeclaration(identifierOf(parse(text), name, occurrence))?.getText(),
    ).toBe(declaration);
  });

  it('is undefined for a name nothing declares, or a literal', () => {
    const sourceFile = parse("f(user, 'a');");
    expect(GenericAst.findLocalDeclaration(findNode(sourceFile, 'user'))).toBeUndefined();
    expect(GenericAst.findLocalDeclaration(findNode(sourceFile, "'a'"))).toBeUndefined();
  });
});

describe('GenericAst.findBoundDefaultExport', () => {
  // N/A: wrong types, `undefined` and `null`, because the node is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it binds names, never reads a value.

  it('finds the `export default <expression>` a default import is bound to', () => {
    const [, main] = parseAll({
      [USER_PATH]: 'export default pvl.string();',
      '/repo/src/main.ts': "import user from './schemas/user.js';\nf(user);",
    });
    if (main === undefined) {
      throw new Error('No main file.');
    }
    expect(GenericAst.findBoundDefaultExport(identifierOf(main, 'user', 1))?.getText()).toBe(
      'export default pvl.string();',
    );
  });

  it('is undefined for a default export naming a declaration of its own', () => {
    const [, main] = parseAll({
      [USER_PATH]: 'const tag = 1;\nexport default tag;',
      '/repo/src/main.ts': "import tag from './schemas/user.js';\nf(tag);",
    });
    if (main === undefined) {
      throw new Error('No main file.');
    }
    expect(GenericAst.findBoundDefaultExport(identifierOf(main, 'tag', 1))).toBeUndefined();
  });

  it('is undefined for a node that is no identifier, and a plain `const`', () => {
    const sourceFile = parse("const MIN = 3;\nf(MIN, 'a');");
    expect(GenericAst.findBoundDefaultExport(findNode(sourceFile, "'a'"))).toBeUndefined();
    expect(GenericAst.findBoundDefaultExport(identifierOf(sourceFile, 'MIN', 1))).toBeUndefined();
  });
});

describe('GenericAst.asNamespaceImportRead', () => {
  // N/A: wrong types, `undefined` and `null`, because the node is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it reads only the node's shape and binding.

  it('reads a property off a namespace import, with its Module Specifier', () => {
    expect(
      GenericAst.asNamespaceImportRead(
        nodeOf("import * as schemas from './schemas.js';\nf(schemas.user);", 'schemas.user'),
      ),
    ).toStrictEqual({ moduleSpecifierAsString: './schemas.js', propertyName: 'user' });
  });

  it('keeps a special property name as written', () => {
    expect(
      GenericAst.asNamespaceImportRead(
        nodeOf(
          "import * as schemas from './schemas.js';\nf(schemas.constructor);",
          'schemas.constructor',
        ),
      ),
    ).toStrictEqual({ moduleSpecifierAsString: './schemas.js', propertyName: 'constructor' });
  });

  it.each([
    ['a property of a plain name', 'const user = { shape: 1 };\nf(user.shape);', 'user.shape', 0],
    [
      'a property of a named import',
      "import { user } from './user.js';\nf(user.shape);",
      'user.shape',
      0,
    ],
    [
      'an element access',
      "import * as schemas from './schemas.js';\nf(schemas['user']);",
      "schemas['user']",
      0,
    ],
    ['a bare namespace', "import * as schemas from './schemas.js';\nf(schemas);", 'schemas', 1],
  ])('is undefined for %s', (_label, text, written, occurrence) => {
    expect(
      GenericAst.asNamespaceImportRead(findNode(parse(text), written, occurrence)),
    ).toBeUndefined();
  });
});

describe('GenericAst.findEnclosingTopLevelConst', () => {
  // N/A: wrong types, `undefined` and `null`, because the node is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it reads only the node's ancestors.

  it('finds the top-level `const` a node is written in, at any depth', () => {
    expect(
      GenericAst.findEnclosingTopLevelConst(
        nodeOf('const base = pvl.string().max(getMax());', 'getMax()'),
      )?.getName(),
    ).toBe('base');
  });

  it('skips a block-scoped `const` for the top-level one around it', () => {
    expect(
      GenericAst.findEnclosingTopLevelConst(
        nodeOf('const getUser = () => { const limit = getMax(); return limit; };', 'getMax()'),
      )?.getName(),
    ).toBe('getUser');
  });

  it.each([
    ['a `let`', 'let limit = getMax();'],
    ['a statement', 'f(getMax());'],
  ])('is undefined in %s', (_label, text) => {
    expect(GenericAst.findEnclosingTopLevelConst(nodeOf(text, 'getMax()'))).toBeUndefined();
  });
});

describe('GenericAst.isTopLevelConst', () => {
  // N/A: wrong types, `undefined` and `null`, because the declaration is typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it reads only the declaration's place.

  it.each([
    ['a top-level `const`', 'const value = 1;', true],
    ['an exported `const`', 'export const value = 1;', true],
    ['a top-level `let`', 'let value = 1;', false],
    ['a `var`', 'var value = 1;', false],
    ['a block-scoped `const`', '{ const value = 1; }', false],
    ['a `const` in a function', 'function f() { const value = 1; }', false],
  ])('answers for %s', (_label, text, expected) => {
    const declaration = parse(text)
      .getDescendantsOfKind(SyntaxKind.VariableDeclaration)
      .find((candidate) => candidate.getName() === 'value');
    if (declaration === undefined) {
      throw new Error('No declaration.');
    }
    expect(GenericAst['isTopLevelConst'](declaration)).toBe(expected);
  });

  it('is false for a `for`-loop `const`', () => {
    const declaration = parse('for (const value of []) {}').getFirstDescendantByKindOrThrow(
      SyntaxKind.VariableDeclaration,
    );
    expect(GenericAst['isTopLevelConst'](declaration)).toBe(false);
  });
});

describe('GenericAst.isWithin', () => {
  // N/A: wrong types, `undefined` and `null`, because the nodes are typed and read from the AST.
  // N/A: numbers, strings, collections and objects, because it compares only text positions.

  const sourceFile = parse('const a = f(g(1));\nconst b = 2;');

  it('is true for a node inside its container, and the container itself', () => {
    const container = findNode(sourceFile, 'f(g(1))');
    expect(GenericAst.isWithin(findNode(sourceFile, '1'), container)).toBe(true);
    expect(GenericAst.isWithin(container, container)).toBe(true);
  });

  it('is false for a node outside, or around, its container', () => {
    const container = findNode(sourceFile, 'g(1)');
    expect(GenericAst.isWithin(findNode(sourceFile, '2'), container)).toBe(false);
    expect(GenericAst.isWithin(findNode(sourceFile, 'f(g(1))'), container)).toBe(false);
  });
});

describe('GenericAst.findModuleSpecifierLiterals', () => {
  // N/A: wrong types, `undefined` and `null`, because the file is typed and read by ts-morph.
  // N/A: numbers, special keys and objects, because it reads only string literals naming modules.

  it('finds every module specifier, in each form, as written', () => {
    const sourceFile = parse(
      [
        "import { user } from './user.js';",
        "import './setup.js';",
        "export { trim } from '../lib/helpers.js';",
        "const heavy = () => import('./heavy.js');",
        "import fs = require('../lib/fs.js');",
        "type Options = import('../lib/types.js').Options;",
        'import(`./locales/${lang}.js`);',
        "import(name, { with: { type: 'json' } });",
        'export { user };',
        "import('./příliš.js');",
      ].join('\n'),
    );
    expect(
      GenericAst.findModuleSpecifierLiterals(sourceFile).map((literal) =>
        literal.getLiteralValue(),
      ),
    ).toStrictEqual([
      './user.js',
      './setup.js',
      '../lib/helpers.js',
      './heavy.js',
      './příliš.js',
      '../lib/fs.js',
      '../lib/types.js',
    ]);
  });

  it('is empty for a file naming no module', () => {
    expect(GenericAst.findModuleSpecifierLiterals(parse('const user = 1;'))).toStrictEqual([]);
    expect(GenericAst.findModuleSpecifierLiterals(parse(''))).toStrictEqual([]);
  });
});

describe('GenericAst.readStaticValue', () => {
  // N/A: wrong types, because the node is typed and read from the AST; every kind it can't read is a case below.

  it.each<[string, StaticValue]>([
    ["'a'", 'a'],
    ['`a`', 'a'],
    ["''", ''],
    ["'příliš 😀 שלום'", 'příliš 😀 שלום'],
    ['10n', 10n],
    ['3', 3],
    ['0x10', 16],
    ['1.5', 1.5],
    ['true', true],
    ['false', false],
    ['-1', -1],
    ['!!0', false],
    ["+'2'", 2],
    ["['A', MIN]", ['A', 3]],
    ['[]', []],
  ])('reads %s', (written, expected) => {
    expect(readValueOf(`const MIN = 3;\nconst value = ${written};`)).toStrictEqual(expected);
  });

  it('reads a very long string', () => {
    const long = 'a'.repeat(10_000);
    expect(readValueOf(`const value = '${long}';`)).toBe(long);
  });

  it('reads `-0` as `-0`', () => {
    expect(Object.is(readValueOf('const value = -0;'), -0)).toBe(true);
  });

  it('reads an object literal onto a plain object, its keys in JavaScript order', () => {
    const value = readValueOf("const value = { message: 'x', 1: 'one', '0': 'zero' };");
    expect(value).toStrictEqual({ 0: 'zero', 1: 'one', message: 'x' });
    expect(Object.keys(value as object)).toStrictEqual(['0', '1', 'message']);
    expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
  });

  it('keeps a computed `__proto__` as an own key, and reads `constructor` as one', () => {
    const value = readValueOf("const value = { ['__proto__']: 1, constructor: 2 };") as object;
    expect(Object.getOwnPropertyNames(value)).toStrictEqual(['__proto__', 'constructor']);
    expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
  });

  it('reads an empty object literal', () => {
    expect(readValueOf('const value = {};')).toStrictEqual({});
  });

  it('reads `1e400` as NaN', () => {
    // shortcut: ts-morph's getLiteralValue() parses `1e400` as NaN, while JavaScript reads it as Infinity, so pvl.literal(1e400) compiles as NaN; fix by reading the literal with Number(text) when exact Infinity literals matter.
    expect(readValueOf('const value = 1e400;')).toBeNaN();
  });

  it.each([
    ['a call', 'Math.max(1, 2)', 'Math.max(1, 2)'],
    ['a template with `${…}`', '`${prefix}a`', '`${prefix}a`'],
    ['`++`', '++count', '++count'],
    ['a binary expression', '1 + 2', '1 + 2'],
    ['`undefined`', 'undefined', 'undefined'],
    ['`null`', 'null', 'null'],
    ['`NaN`', 'NaN', 'NaN'],
    ['`Infinity`', 'Infinity', 'Infinity'],
    ['`-Infinity`', '-Infinity', 'Infinity'],
    ['a `let`', 'count', 'count'],
    ['a spread in an array', '[...base]', '...base'],
    ['a spread in an object', '{ ...base }', '...base'],
    ['a regular expression', '/a/u', '/a/u'],
    ['an arrow function', '() => 1', '() => 1'],
  ])('throws UnresolvedNodeException at %s', (_label, written, at) => {
    expect(
      readValueThrown(
        `let count = 1;\nconst base = [1];\nconst prefix = 'p';\nconst value = ${written};`,
      ),
    ).toStrictEqual({ name: 'UnresolvedNodeException', at });
  });

  it('throws ConstCycleException at a `const` read inside its own value', () => {
    expect(readValueThrown('const value = { message: value };')).toStrictEqual({
      name: 'ConstCycleException',
      at: 'value',
    });
  });
});

describe('GenericAst.readLiteral', () => {
  // N/A: wrong types, because the node is typed and read from the AST; what it can't read is readStaticValue's, tested there.

  it.each<[string, StaticValue]>([
    ['-1', -1],
    ["{ message: 'x' }", { message: 'x' }],
    ["['a'] as const", ['a']],
    ['3 as typeof MAX', 3],
    ['{ MAX: 1 }', { MAX: 1 }],
    ["''", ''],
  ])('reads %s', (written, expected) => {
    const node = nodeOf(`const MAX = 3;\nf(${written});`, written);
    expect(GenericAst.readLiteral(node)).toStrictEqual(expected);
  });

  it.each([
    ['MAX', 'MAX'],
    ['-MAX', 'MAX'],
    ['{ message: MESSAGE }', 'MESSAGE'],
    ['[1, MAX]', 'MAX'],
  ])('throws UnresolvedNodeException at the `const` name in %s', (written, at) => {
    const node = nodeOf(`const MAX = 3;\nconst MESSAGE = 'x';\nf(${written});`, written);
    expect(thrownException(() => GenericAst.readLiteral(node))).toStrictEqual({
      name: 'UnresolvedNodeException',
      at,
    });
  });

  it('throws UnresolvedNodeException at a name that is no `const`', () => {
    const node = nodeOf('let limit = 3;\nf(limit);', 'limit', 1);
    expect(thrownException(() => GenericAst.readLiteral(node))).toStrictEqual({
      name: 'UnresolvedNodeException',
      at: 'limit',
    });
  });
});

/** What `written`, a prefix unary expression, reads as. */
const readUnary = (written: string): StaticValue =>
  GenericAst['readPrefixUnary'](
    nodeOf(`let count = 1;\nf(${written});`, written).asKindOrThrow(
      SyntaxKind.PrefixUnaryExpression,
    ),
    new Set(),
  );

describe('GenericAst.readPrefixUnary', () => {
  // N/A: wrong types, because the expression is typed and read from the AST.

  it.each<[string, StaticValue]>([
    ['!0', true],
    ["!!!'a'", false],
    ["!''", true],
    ['![]', false],
    ['!{}', false],
    ['-10n', -10n],
    ['-+1', -1],
    ["+'2'", 2],
    ['+true', 1],
    ['+false', 0],
    ["+''", 0],
  ])('reads %s', (written, expected) => {
    expect(readUnary(written)).toStrictEqual(expected);
  });

  it("reads +'abc' as NaN", () => {
    expect(readUnary("+'abc'")).toBeNaN();
  });

  it('reads -0 as -0 and --0 as 0, a minus of a minus', () => {
    expect(Object.is(readUnary('-0'), -0)).toBe(true);
    expect(Object.is(readUnary('-(-0)'), 0)).toBe(true);
  });

  it.each([
    ["-'2'", "-'2'"],
    ['+10n', '+10n'],
    ['-true', '-true'],
    ['-[]', '-[]'],
    ['+{}', '+{}'],
    ['++count', '++count'],
    ['--count', '--count'],
    ['~1', '~1'],
  ])('throws UnresolvedNodeException at %s', (written, at) => {
    expect(thrownException(() => readUnary(written))).toStrictEqual({
      name: 'UnresolvedNodeException',
      at,
    });
  });
});

describe('GenericAst.readArray', () => {
  // N/A: wrong types, because the node is typed and read from the AST; a node of another kind is a case below.
  // N/A: numbers, strings, special keys and objects, because each element is `readElement`'s to read.

  it('reads each element in order with the `const`s followed so far', () => {
    const sourceFile = parse("const MEMBERS = ['A', 'B'];\nf(MEMBERS);");
    const followedSizes: number[] = [];
    const elements = GenericAst.readArray(
      identifierOf(sourceFile, 'MEMBERS', 1),
      (element, followed) => {
        followedSizes.push(followed.size);
        return element.getText();
      },
    );
    expect(elements).toStrictEqual(["'A'", "'B'"]);
    expect(followedSizes).toStrictEqual([1, 1]);
  });

  it('reads an empty array', () => {
    expect(GenericAst.readArray(nodeOf('f([]);', '[]'), GenericAst.readStaticValue)).toStrictEqual(
      [],
    );
  });

  it('passes a spread on to `readElement`, which rejects it', () => {
    expect(
      thrownException(() =>
        GenericAst.readArray(
          nodeOf('const base = [1];\nf([...base]);', '[...base]'),
          GenericAst.readStaticValue,
        ),
      ),
    ).toStrictEqual({ name: 'UnresolvedNodeException', at: '...base' });
  });

  it.each([
    ["'a'", "'a'"],
    ['{}', '{}'],
    ['undefined', 'undefined'],
  ])('throws UnresolvedNodeException at %s, not an array', (written, at) => {
    expect(
      thrownException(() =>
        GenericAst.readArray(nodeOf(`f(${written});`, written), GenericAst.readStaticValue),
      ),
    ).toStrictEqual({ name: 'UnresolvedNodeException', at });
  });
});

/** The record `written`, an object literal in a module declaring `const age = 3`, reads as. */
const readRecord = (written: string): Record<string, StaticValue> =>
  GenericAst.readObject(
    nodeOf(`const age = 3;\nlet count = 1;\nf(${written});`, written),
    GenericAst.readStaticValue,
  );

describe('GenericAst.readObject', () => {
  // N/A: wrong types, because the node is typed and read from the AST; a node of another kind is a case below.

  it('reads each property, with no prototype', () => {
    const record = readRecord("{ name: 'a', 'e-mail': 'b' }");
    expect({ ...record }).toStrictEqual({ name: 'a', 'e-mail': 'b' });
    expect(Object.getPrototypeOf(record)).toBeNull();
  });

  it('reads a shorthand property as the expression it names', () => {
    expect({ ...readRecord('{ age }') }).toStrictEqual({ age: 3 });
  });

  it('orders integer-like keys first, ascending', () => {
    expect(Object.keys(readRecord('{ b: 1, 1: 2, 0: 3 }'))).toStrictEqual(['0', '1', 'b']);
  });

  it('keeps the first place and the last value of a key written twice', () => {
    const record = readRecord('{ a: 1, b: 2, a: 3 }');
    expect(Object.keys(record)).toStrictEqual(['a', 'b']);
    expect(record.a).toBe(3);
  });

  it('leaves a plain `__proto__` out and keeps a computed one', () => {
    expect(Object.keys(readRecord('{ __proto__: 1 }'))).toStrictEqual([]);
    expect(Object.keys(readRecord("{ ['__proto__']: 1 }"))).toStrictEqual(['__proto__']);
    expect(Object.keys(readRecord("{ '__proto__': 1 }"))).toStrictEqual([]);
  });

  it('reads a `constructor` key as an own key', () => {
    expect(Object.keys(readRecord('{ constructor: 1 }'))).toStrictEqual(['constructor']);
  });

  it('reads an empty object literal', () => {
    expect(Object.keys(readRecord('{}'))).toStrictEqual([]);
  });

  it('passes the `const`s followed on to `readValue`', () => {
    const sourceFile = parse('const options = { a: 1 };\nf(options);');
    const followedSizes: number[] = [];
    GenericAst.readObject(identifierOf(sourceFile, 'options', 1), (_value, followed) => {
      followedSizes.push(followed.size);
      return 0;
    });
    expect(followedSizes).toStrictEqual([1]);
  });

  it.each([
    ['a spread', '{ ...base }', '...base'],
    ['a getter', '{ get a() { return 1; } }', 'get a() { return 1; }'],
    ['a method', '{ a() { return 1; } }', 'a() { return 1; }'],
  ])('throws UnresolvedNodeException at %s', (_label, written, at) => {
    expect(thrownException(() => readRecord(written))).toStrictEqual({
      name: 'UnresolvedNodeException',
      at,
    });
  });

  it.each([
    ["['a']", "['a']"],
    ['undefined', 'undefined'],
    ['count', 'count'],
  ])('throws UnresolvedNodeException at %s, not an object', (written, at) => {
    expect(thrownException(() => readRecord(written))).toStrictEqual({
      name: 'UnresolvedNodeException',
      at,
    });
  });
});

/** The key of the only property of `{ <written>: 1 }`. */
const keyOf = (written: string): string => {
  const property = nodeOf(
    `const KEY = 'id';\nconst NUMBER = 2;\nlet key = 'x';\nf({ ${written}: 1 });`,
    `{ ${written}: 1 }`,
  )
    .asKindOrThrow(SyntaxKind.ObjectLiteralExpression)
    .getProperties()[0]
    ?.asKindOrThrow(SyntaxKind.PropertyAssignment);
  if (property === undefined) {
    throw new Error('No property.');
  }
  return GenericAst['readPropertyKey'](property.getNameNode());
};

describe('GenericAst.readPropertyKey', () => {
  // N/A: wrong types, because the name node is typed and read from the AST; a name of another kind is a case below.
  // N/A: collections and objects, because a property name is never one.

  it.each([
    ['name', 'name'],
    ["'e-mail'", 'e-mail'],
    ["''", ''],
    ["'příliš 😀'", 'příliš 😀'],
    ['1', '1'],
    ['0', '0'],
    ['0x10', '16'],
    ['1.50', '1.5'],
    ["['e-mail']", 'e-mail'],
    ['[KEY]', 'id'],
    ['[NUMBER]', '2'],
    ['[-1]', '-1'],
    ['[-0]', '0'],
    ['__proto__', '__proto__'],
    ['constructor', 'constructor'],
  ])('reads %s as %j', (written, expected) => {
    expect(keyOf(written)).toBe(expected);
  });

  it.each([
    ['[true]', '[true]'],
    ['[10n]', '[10n]'],
    ['[key]', 'key'],
    ['#private', '#private'],
  ])('throws UnresolvedNodeException for %s', (written, at) => {
    expect(thrownException(() => keyOf(written))).toStrictEqual({
      name: 'UnresolvedNodeException',
      at,
    });
  });
});
