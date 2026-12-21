import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import { expectIssuesAsInterpreted, interpret } from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readRuntimeArguments, readSchema } from '../testing/schema.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import { StringSchemaEmitter } from './stringSchemaEmitter.js';
import type { EmittedPostModifierStep } from './types/schemaParts.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });
const ROOT = Frame.rootCheckingTarget;
// A Constraint reads no Schema, so its input types the Schema `never`.
const SCHEMA = readSchema('pvl.string()') as never;
const INPUT = { schema: SCHEMA, target: FIELD, schemaTarget: FIELD, compositeLocals: undefined };
const ROOT_INPUT = { ...INPUT, target: ROOT, schemaTarget: ROOT };
const LONG_STRING = 'a'.repeat(10_000);

/** The check a post-modifier's step holds, or its transform. */
const textOf = (step: EmittedPostModifierStep): string =>
  'check' in step ? step.check : step.transform;

describe('StringSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects; each method is tested below.

  it('adds .coerce() to the pre-modifiers and its Constraints to the post-modifiers', () => {
    expect(Object.keys(StringSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
      'coerce',
    ]);
    expect(Object.keys(StringSchemaEmitter.postModifierSteps)).toStrictEqual([
      'refine',
      'transform',
      'min',
      'max',
      'length',
    ]);
  });

  it('types each Constraint’s length as a number, then its options', () => {
    expect(StringSchemaEmitter.parameterTypes).toStrictEqual({
      min: ['number', CHECK_OPTIONS_TYPE_STRING],
      max: ['number', CHECK_OPTIONS_TYPE_STRING],
      length: ['number', CHECK_OPTIONS_TYPE_STRING],
    });
  });
});

describe.each([
  {
    name: 'min',
    check:
      'if (field0.length < 3) {\n  issues.push({ code: "TOO_SMALL", message: "String is too short", path: [...path1, "name"] });\n}',
    failing: 'a',
    nanDiverges: true,
  },
  {
    name: 'max',
    check:
      'if (field0.length > 3) {\n  issues.push({ code: "TOO_BIG", message: "String is too long", path: [...path1, "name"] });\n}',
    failing: 'abcd',
    nanDiverges: true,
  },
  {
    name: 'length',
    check:
      'if (field0.length !== 3) {\n  issues.push({ code: "INVALID_LENGTH", message: "String has the wrong length", path: [...path1, "name"] });\n}',
    failing: 'a',
    nanDiverges: false,
  },
] as const)(
  'StringSchemaEmitter.postModifierSteps.$name',
  ({ name, check, failing, nanDiverges }) => {
    // N/A: wrong types, `undefined` and `null` as the value, collections, special keys and objects, because the base check has passed, so the value is a string.
    const method = StringSchemaEmitter.postModifierSteps[name];

    it('checks the length at the target, reporting its default message', () => {
      expect(method({ ...INPUT, args: [3] })).toStrictEqual({ check });
    });

    it('runs as the interpreted Constraint does around its bound, on non-ASCII and very long strings', () => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [3] }))],
        interpreted: interpret(`pvl.string().${name}(3)`),
        inputs: ['', 'ab', 'abc', 'abcd', 'éé', 'ééé', '😀', '😀😀', 'שלום', LONG_STRING],
      });
    });

    it.each([0, -0, -1, 1.5, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
      'runs as the interpreted Constraint does with the bound %s',
      (bound) => {
        expectIssuesAsInterpreted({
          statements: [textOf(method({ ...ROOT_INPUT, args: [bound] }))],
          interpreted: interpret(`pvl.string().${name}(${String(bound)})`),
          inputs: ['', 'a', 'ab', LONG_STRING],
        });
      },
    );

    // A known divergence, reported, not fixed here: the emitted `length < NaN` never fails, while the interpreted `length >= NaN` never passes.
    (nanDiverges ? it.fails : it)(
      'runs as the interpreted Constraint does with the bound NaN',
      () => {
        expectIssuesAsInterpreted({
          statements: [textOf(method({ ...ROOT_INPUT, args: [Number.NaN] }))],
          interpreted: interpret(`pvl.string().${name}(NaN)`),
          inputs: ['', 'a'],
        });
      },
    );

    it.each(['', 'příliš krátké 😀', 'שגיאה'])(
      'reports the static message %j, or the fallback for an empty one',
      (message) => {
        expectIssuesAsInterpreted({
          statements: [textOf(method({ ...ROOT_INPUT, args: [3, { message }] }))],
          interpreted: interpret(
            `pvl.string().${name}(3, { message: ${JSON.stringify(message)} })`,
          ),
          inputs: [failing],
        });
      },
    );

    it.each([undefined, { message: 'custom' }, { message: '' }])(
      'reads a Runtime Argument bound and options %j off the instance',
      (options) => {
        expectIssuesAsInterpreted({
          statements: [textOf(method({ ...ROOT_INPUT, args: readRuntimeArguments() }))],
          interpreted: interpret(`pvl.string().${name}(3, ${JSON.stringify(options)})`),
          inputs: [failing, 'abc'],
          runtimeArguments: [3, options],
        });
      },
    );
  },
);

describe('StringSchemaEmitter.preModifierSteps.coerce', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects as arguments, because `.coerce()` takes none; what its conversion makes of each value is tested in utils/coercions.test.ts.

  it('converts the value at the target with String()', () => {
    expect(StringSchemaEmitter.preModifierSteps.coerce({ ...INPUT, args: [] })).toStrictEqual({
      coercion: 'field0 = String(field0);',
    });
  });
});

describe('StringSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema and target are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('checks typeof at the target, reporting INVALID_TYPE', () => {
    expect(
      StringSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.string()'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (typeof field0 !== "string") {\n  issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path1, "name"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      StringSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.string({ message: "Napiš text" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Napiš text"');
  });

  it('runs as the interpreted type check does on every checklist value', () => {
    expectIssuesAsInterpreted({
      statements: [
        StringSchemaEmitter._emitBaseCheck({
          schema: readSchema('pvl.string()'),
          target: ROOT,
          scope: new Scope(),
        }),
      ],
      interpreted: interpret('pvl.string()'),
      inputs: SAMPLES.map(([, value]) => value),
    });
  });
});
