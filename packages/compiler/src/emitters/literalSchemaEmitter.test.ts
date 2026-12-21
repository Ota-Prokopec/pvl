import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import {
  expectIssuesAsInterpreted,
  interpret,
  expectResultsAsInterpreted,
} from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import type { LiteralSchema } from '../schemas/literalSchema.js';
import { readSchema } from '../testing/schema.js';
import { LiteralSchemaEmitter } from './literalSchemaEmitter.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });
/** The Schema of `expression`, a literal. */
const read = (expression: string): LiteralSchema => readSchema(expression) as LiteralSchema;

const INPUTS = [...SAMPLES.map(([, value]) => value), 'a', 'A', 1, 1n, 0n, '1', '0'];

describe('LiteralSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects; each method is tested below.

  it('adds .coerce() to the pre-modifiers, and no Constraint', () => {
    expect(Object.keys(LiteralSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
      'coerce',
    ]);
    expect(Object.keys(LiteralSchemaEmitter.postModifierSteps)).toStrictEqual([
      'refine',
      'transform',
    ]);
  });
});

describe('LiteralSchemaEmitter.preModifierSteps.coerce', () => {
  // N/A: wrong types, `undefined` and `null` as the literal, because the reader reads only a string, number, boolean or bigint literal; the values its conversion is handed are walked below.

  it.each([
    ['a string', '"a"', 'field0 = String(field0);'],
    [
      'a number',
      '1',
      'if (typeof field0 === "string" || typeof field0 === "boolean") {\n  field0 = Number(field0);\n}',
    ],
    [
      'a boolean',
      'true',
      'if (typeof field0 === "string" || typeof field0 === "number" || typeof field0 === "bigint") {\n  field0 = Boolean(field0);\n}',
    ],
  ])('converts as the primitive of %s does', (_label, literal, coercion) => {
    const schema = read(`pvl.literal(${literal}).coerce()`);

    expect(
      LiteralSchemaEmitter.preModifierSteps.coerce({
        schema: schema as never,
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: undefined,
        args: [],
      }),
    ).toStrictEqual({ coercion });
  });

  it('converts as a bigint does for a bigint literal', () => {
    const schema = read('pvl.literal(1n).coerce()');

    expect(
      LiteralSchemaEmitter.preModifierSteps.coerce({
        schema: schema as never,
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: undefined,
        args: [],
      }),
    ).toStrictEqual({ coercion: expect.stringContaining('field0 = BigInt(field0);') });
  });

  it.each(['"a"', '"1"', '""', '1', '0', '-0', 'true', 'false', '1n', '0n'])(
    'coerces every checklist value as the interpreted pvl.literal(%s).coerce() does',
    (literal) => {
      expectResultsAsInterpreted({
        schema: read(`pvl.literal(${literal}).coerce()`),
        interpreted: interpret(`pvl.literal(${literal}).coerce()`),
        inputs: INPUTS,
      });
    },
  );
});

describe('LiteralSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as the literal, because the reader reads only a string, number, boolean or bigint literal; the checklist's values are what the check is handed.

  it('compares the value with Object.is, reporting INVALID_VALUE', () => {
    expect(
      LiteralSchemaEmitter._emitBaseCheck({
        schema: read('pvl.literal("a")'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (!Object.is(field0, "a")) {\n  issues.push({ code: "INVALID_VALUE", message: "Value does not match the literal", path: [...path1, "name"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      LiteralSchemaEmitter._emitBaseCheck({
        schema: read('pvl.literal("a", { message: "Jen á" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Jen á"');
  });

  it.each(['"a"', '""', '"__proto__"', '"é😀שלום"', '1', '0', '-0', '-1.5', 'true', 'false', '1n'])(
    'runs as the interpreted pvl.literal(%s) does on every checklist value',
    (literal) => {
      expectIssuesAsInterpreted({
        statements: [
          LiteralSchemaEmitter._emitBaseCheck({
            schema: read(`pvl.literal(${literal})`),
            target: Frame.rootCheckingTarget,
            scope: new Scope(),
          }),
        ],
        interpreted: interpret(`pvl.literal(${literal})`),
        inputs: INPUTS,
      });
    },
  );
});

describe('LiteralSchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong types, `undefined` and `null`, collections and objects, because the literal is read as a primitive.

  it.each([
    ['"a"', '"a"'],
    ['-1.5', '-1.5'],
    ['true', 'true'],
    ['10n', '10n'],
  ])('types pvl.literal(%s)’s Input and Output as %s', (literal, text) => {
    const type = { text, undefinedness: UNDEFINEDNESS.NEVER };

    expect(
      LiteralSchemaEmitter._spellFactoryTypes({ schema: read(`pvl.literal(${literal})`) }),
    ).toStrictEqual({ input: type, output: type });
  });
});
