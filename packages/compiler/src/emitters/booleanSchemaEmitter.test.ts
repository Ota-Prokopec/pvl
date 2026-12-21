import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import {
  expectIssuesAsInterpreted,
  interpret,
  expectResultsAsInterpreted,
} from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readSchema } from '../testing/schema.js';
import { BooleanSchemaEmitter } from './booleanSchemaEmitter.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });
const COERCED = readSchema('pvl.boolean().coerce()');

describe('BooleanSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects; each method is tested below.

  it('adds .coerce() to the pre-modifiers, and no Constraint', () => {
    expect(Object.keys(BooleanSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
      'coerce',
    ]);
    expect(Object.keys(BooleanSchemaEmitter.postModifierSteps)).toStrictEqual([
      'refine',
      'transform',
    ]);
  });
});

describe('BooleanSchemaEmitter.preModifierSteps.coerce', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects as arguments, because `.coerce()` takes none; the values its conversion is handed are walked below.

  it('converts a string, a number or a bigint at the target with Boolean()', () => {
    expect(
      BooleanSchemaEmitter.preModifierSteps.coerce({
        schema: COERCED as never,
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: undefined,
        args: [],
      }),
    ).toStrictEqual({
      coercion:
        'if (typeof field0 === "string" || typeof field0 === "number" || typeof field0 === "bigint") {\n  field0 = Boolean(field0);\n}',
    });
  });

  it('coerces every checklist value as the interpreted Schema does', () => {
    expectResultsAsInterpreted({
      schema: COERCED,
      interpreted: interpret('pvl.boolean().coerce()'),
      inputs: SAMPLES.map(([, value]) => value),
    });
  });
});

describe('BooleanSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema and target are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('checks typeof at the target, reporting INVALID_TYPE', () => {
    expect(
      BooleanSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.boolean()'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (typeof field0 !== "boolean") {\n  issues.push({ code: "INVALID_TYPE", message: "Expected boolean", path: [...path1, "name"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      BooleanSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.boolean({ message: "Ano či ne" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Ano či ne"');
  });

  it('runs as the interpreted type check does on every checklist value', () => {
    expectIssuesAsInterpreted({
      statements: [
        BooleanSchemaEmitter._emitBaseCheck({
          schema: readSchema('pvl.boolean()'),
          target: Frame.rootCheckingTarget,
          scope: new Scope(),
        }),
      ],
      interpreted: interpret('pvl.boolean()'),
      inputs: SAMPLES.map(([, value]) => value),
    });
  });
});
