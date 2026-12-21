import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import { expectIssuesAsInterpreted, interpret } from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import type { EnumSchema } from '../schemas/enumSchema.js';
import { readSchema } from '../testing/schema.js';
import { EnumSchemaEmitter } from './enumSchemaEmitter.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });
/** The Schema of `expression`, an enum. */
const read = (expression: string): EnumSchema => readSchema(expression) as EnumSchema;

const SPECIAL_MEMBERS = '["__proto__", "constructor", "0", 0, -1.5, "", "é😀", "שלום"]' as const;

describe('EnumSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects.

  it('compiles the Shared Modifiers alone, no .coerce()', () => {
    expect(EnumSchemaEmitter.compilesMethod({ name: 'optional' })).toBe(true);
    expect(EnumSchemaEmitter.compilesMethod({ name: 'coerce' })).toBe(false);
  });
});

describe('EnumSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as members, because the reader reads only string and number members; the checklist's values are what the check is handed.
  // N/A: no member, because the reader rejects an empty enum.

  it('compares the value with each member, reporting INVALID_VALUE', () => {
    expect(
      EnumSchemaEmitter._emitBaseCheck({
        schema: read('pvl.enum(["A", 1])'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (field0 !== "A" && field0 !== 1) {\n  issues.push({ code: "INVALID_VALUE", message: "Value matches no enum option", path: [...path1, "name"] });\n}',
    );
  });

  it('reads the members of an object enum, each once', () => {
    expect(
      EnumSchemaEmitter._emitBaseCheck({
        schema: read('pvl.enum({ A: "a", B: "b", C: "a" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('if (field0 !== "a" && field0 !== "b") {');
  });

  it('reports the factory’s static message', () => {
    expect(
      EnumSchemaEmitter._emitBaseCheck({
        schema: read('pvl.enum(["A"], { message: "Vyber jednu" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Vyber jednu"');
  });

  it('runs as the interpreted check does on every checklist value, with special, empty and non-ASCII members', () => {
    expectIssuesAsInterpreted({
      statements: [
        EnumSchemaEmitter._emitBaseCheck({
          schema: read(`pvl.enum(${SPECIAL_MEMBERS})`),
          target: Frame.rootCheckingTarget,
          scope: new Scope(),
        }),
      ],
      interpreted: interpret(`pvl.enum(${SPECIAL_MEMBERS})`),
      inputs: [...SAMPLES.map(([, value]) => value), '__proto__', 'constructor', '0', -1.5, 'é😀'],
    });
  });
});

describe('EnumSchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong types, `undefined` and `null`, collections and objects, because the members are read as strings and numbers.

  it('types the Input and Output as the union of the members’ types', () => {
    const type = { text: '"A" | 1', undefinedness: UNDEFINEDNESS.NEVER };

    expect(
      EnumSchemaEmitter._spellFactoryTypes({ schema: read('pvl.enum(["A", 1])') }),
    ).toStrictEqual({ input: type, output: type });
  });

  it('spells special, numeric and non-ASCII members as their literal types', () => {
    expect(
      EnumSchemaEmitter._spellFactoryTypes({ schema: read(`pvl.enum(${SPECIAL_MEMBERS})`) }).input
        .text,
    ).toBe('"__proto__" | "constructor" | "0" | 0 | -1.5 | "" | "é😀" | "שלום"');
  });
});
