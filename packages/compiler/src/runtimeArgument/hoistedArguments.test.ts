import type { SourceFile } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import type { TextEdit } from '../module/types.js';
import type { Schema } from '../schemas/schema.js';
import { findNode } from '../testing/module.js';
import { readSchemas } from '../testing/schema.js';
import { HoistedArguments } from './hoistedArguments.js';

const PVL_IMPORT = "import { pvl } from '@pcvl/schema';\n" as const;

/** `source`'s Schemas, read as a compilation run reads them, and the file they are written in. */
const readModule = (source: string): { schemas: Schema[]; sourceFile: SourceFile } => {
  const schemas = readSchemas(source);
  const [first] = schemas;
  if (first === undefined) {
    throw new Error('No Schema was read.');
  }
  return { schemas, sourceFile: first.expression.getSourceFile() };
};

/** `text` with `edits`, which never overlap, applied. */
const applyEdits = (text: string, edits: ReadonlyArray<TextEdit>): string =>
  [...edits]
    .sort((left, right) => right.start - left.start)
    .reduce(
      (edited, { start, end, text: replacement }) =>
        edited.slice(0, start) + replacement + edited.slice(end),
      text,
    );

/** What `source`'s module reads once its Runtime Arguments are hoisted, its Schemas left as written, without the `pvl` import. */
const hoist = (source: string): string => {
  const { schemas, sourceFile } = readModule(source);
  const { edits } = new HoistedArguments({ schemas, sourceFile });
  return applyEdits(sourceFile.getFullText(), edits).slice(PVL_IMPORT.length).trimEnd();
};

/** Each hoisted argument's text, by its hoisted name. */
const namesOf = (
  nameByExpression: ReadonlyMap<{ getText: () => string }, string>,
): Array<[string, string]> =>
  [...nameByExpression].map(([expression, name]) => [expression.getText(), name]);

describe('HoistedArguments', () => {
  // N/A: wrong types, `undefined` and `null`, because the Schemas and file are typed and read by the compiler.
  // N/A: numbers, special keys and objects, because it reads where arguments are written, never their values.

  it('hoists an argument written in a `const` the call follows', () => {
    const source =
      'const base = pvl.string().max(getMax());\nexport const user = pvl.compile(base);';
    expect(hoist(`declare const getMax: () => number;\n${source}`)).toBe(
      'declare const getMax: () => number;\nconst pvlArg0 = getMax();\nconst base = pvl.string().max(pvlArg0);\nexport const user = pvl.compile(base);',
    );
  });

  it('names each argument hoisted by the argument as written', () => {
    const { schemas, sourceFile } = readModule(
      'declare const getMax: () => number;\nconst base = pvl.string().max(getMax());\nexport const user = pvl.compile(base);',
    );
    expect(namesOf(new HoistedArguments({ schemas, sourceFile }).nameByExpression)).toStrictEqual([
      ['getMax()', 'pvlArg0'],
    ]);
  });

  it('hoists nothing for an argument written inside the call', () => {
    const { schemas, sourceFile } = readModule(
      'export const user = (max: number) => pvl.compile(pvl.string().max(max));',
    );
    const hoisted = new HoistedArguments({ schemas, sourceFile });
    expect(hoisted.nameByExpression.size).toBe(0);
    expect(hoisted.edits).toStrictEqual([]);
  });

  it('hoists an argument several calls reach once', () => {
    const { schemas, sourceFile } = readModule(
      'declare const getMax: () => number;\nconst base = pvl.string().max(getMax());\nexport const a = pvl.compile(base);\nexport const b = pvl.compile(base.min(1));',
    );
    expect(namesOf(new HoistedArguments({ schemas, sourceFile }).nameByExpression)).toStrictEqual([
      ['getMax()', 'pvlArg0'],
    ]);
  });

  it('leaves an argument inside a compiled Schema to that Schema’s own replacement', () => {
    const { schemas, sourceFile } = readModule(
      'declare const getMax: () => number;\nexport const base = pvl.compile(pvl.string().max(getMax()));\nexport const user = pvl.compile(pvl.object({ name: base }));',
    );
    const hoisted = new HoistedArguments({ schemas: schemas.slice(0, 1), sourceFile });
    expect(hoisted.nameByExpression.size).toBe(0);
  });

  it('splits a declarator after the first off its statement, keeping its keywords', () => {
    expect(
      hoist(
        'export const a = 1, base = pvl.string().max(a + 1);\nexport const user = pvl.compile(base);',
      ),
    ).toBe(
      'export const a = 1;\nconst pvlArg0 = a + 1;\nexport const base = pvl.string().max(pvlArg0);\nexport const user = pvl.compile(base);',
    );
  });

  it('hoists several arguments of one `const` in order, at its indentation', () => {
    expect(
      hoist(
        'declare const f: () => number;\ndeclare const g: () => number;\n  const base = pvl.string().min(f()).max(g());\nexport const user = pvl.compile(base);',
      ),
    ).toBe(
      'declare const f: () => number;\ndeclare const g: () => number;\n  const pvlArg0 = f();\n  const pvlArg1 = g();\n  const base = pvl.string().min(pvlArg0).max(pvlArg1);\nexport const user = pvl.compile(base);',
    );
  });

  it('hoists after a `const`’s leading line comment and before its JSDoc', () => {
    expect(
      hoist(
        'declare const f: () => number;\n// The base.\nconst base = pvl.string().max(f());\nexport const user = pvl.compile(base);',
      ),
    ).toBe(
      'declare const f: () => number;\n// The base.\nconst pvlArg0 = f();\nconst base = pvl.string().max(pvlArg0);\nexport const user = pvl.compile(base);',
    );
    expect(
      hoist(
        'declare const f: () => number;\n/** The base. */\nconst base = pvl.string().max(f());\nexport const user = pvl.compile(base);',
      ),
    ).toBe(
      'declare const f: () => number;\nconst pvlArg0 = f();\n/** The base. */\nconst base = pvl.string().max(pvlArg0);\nexport const user = pvl.compile(base);',
    );
  });

  it('keeps a non-ASCII argument as written', () => {
    expect(
      hoist(
        "declare const f: (text: string) => number;\nconst base = pvl.string().max(f('příliš 😀'));\nexport const user = pvl.compile(base);",
      ),
    ).toContain("const pvlArg0 = f('příliš 😀');");
  });
});

describe('HoistedArguments.nameArguments', () => {
  // N/A: wrong types, `undefined` and `null`, because the Schemas and file are typed and read by the compiler.
  // N/A: numbers, strings, special keys and objects, because it reads where arguments are written, never their values.

  it('numbers arguments in source order, skipping names the file uses', () => {
    const { schemas, sourceFile } = readModule(
      'declare const f: () => number;\nconst pvlArg0 = 1;\nconst base = pvl.string().min(f()).max(pvlArg0 + 1);\nexport const user = pvl.compile(base);',
    );
    expect(namesOf(HoistedArguments['nameArguments'](schemas, sourceFile))).toStrictEqual([
      ['f()', 'pvlArg1'],
      ['pvlArg0 + 1', 'pvlArg2'],
    ]);
  });

  it('is empty for no Schemas', () => {
    const { sourceFile } = readModule('export const user = pvl.compile(pvl.string());');
    expect(HoistedArguments['nameArguments']([], sourceFile).size).toBe(0);
  });
});

describe('HoistedArguments.findUnusedNames', () => {
  // N/A: wrong types, `undefined` and `null`, because both arguments are typed and computed by the compiler.
  // N/A: collections beyond the used names, special keys and objects, because it reads only a count and names.

  it.each<[number, string[], string[]]>([
    [2, ['pvlArg0'], ['pvlArg1', 'pvlArg2']],
    [1, [], ['pvlArg0']],
    [3, ['pvlArg1'], ['pvlArg0', 'pvlArg2', 'pvlArg3']],
    [1, ['pvlarg0', 'pvlArg00', '__proto__', 'constructor'], ['pvlArg0']],
  ])('finds %d names not among %j', (count, used, expected) => {
    expect(HoistedArguments['findUnusedNames'](count, new Set(used))).toStrictEqual(expected);
  });

  it.each([0, -1, -0])('finds no name for a count of %d', (count) => {
    expect(HoistedArguments['findUnusedNames'](count, new Set())).toStrictEqual([]);
  });

  it('finds no name for NaN', () => {
    expect(HoistedArguments['findUnusedNames'](Number.NaN, new Set())).toStrictEqual([]);
  });

  // N/A: Infinity, because a count is the number of hoisted arguments, always finite; it would never return.
});

describe('HoistedArguments.createConstEdits', () => {
  // N/A: wrong types, `undefined` and `null`, because the text and map are typed and built by the compiler.
  // N/A: numbers, special keys and objects, because it reads where arguments are written, never their values.

  it('inserts each `const` before the statement of the first declarator', () => {
    const { sourceFile } = readModule(
      'const base = pvl.string().max(f());\nexport const user = pvl.compile(base);',
    );
    const text = sourceFile.getFullText();
    const argument = findNode(sourceFile, 'f()');
    expect(
      HoistedArguments['createConstEdits'](text, new Map([[argument, 'pvlArg0']])),
    ).toStrictEqual([
      { start: PVL_IMPORT.length, end: PVL_IMPORT.length, text: 'const pvlArg0 = f();\n' },
    ]);
  });

  it('is empty for no hoisted argument', () => {
    expect(HoistedArguments['createConstEdits']('', new Map())).toStrictEqual([]);
  });

  it('throws a plain Error for an argument in no top-level `const`, a bug in the compiler', () => {
    const { sourceFile } = readModule(
      'let limit = f();\nexport const user = pvl.compile(pvl.string());',
    );
    const argument = findNode(sourceFile, 'f()');
    expect(() =>
      HoistedArguments['createConstEdits'](
        sourceFile.getFullText(),
        new Map([[argument, 'pvlArg0']]),
      ),
    ).toThrow(new Error("`f()` is in no top-level const, so it can't be hoisted."));
  });
});
