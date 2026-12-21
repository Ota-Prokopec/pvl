import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import {
  expectIssuesAsInterpreted,
  expectResultsAsInterpreted,
  interpret,
} from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readRuntimeArguments, readSchema } from '../testing/schema.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import { NumberSchemaEmitter } from './numberSchemaEmitter.js';
import type { EmittedPostModifierStep } from './types/schemaParts.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });
const ROOT = Frame.rootCheckingTarget;
// A Constraint reads no Schema, so its input types the Schema `never`.
const INPUT = {
  schema: readSchema('pvl.number()') as never,
  target: FIELD,
  schemaTarget: FIELD,
  compositeLocals: undefined,
};
const ROOT_INPUT = { ...INPUT, target: ROOT, schemaTarget: ROOT };
const NUMBERS = [
  -0,
  0,
  1,
  2,
  3,
  4,
  1.5,
  -1,
  Number.MAX_SAFE_INTEGER,
  Number.MAX_VALUE,
  Number.MIN_VALUE,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
];

/** The check a post-modifier's step holds, or its transform. */
const textOf = (step: EmittedPostModifierStep): string =>
  'check' in step ? step.check : step.transform;

describe('NumberSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects; each method is tested below.

  it('adds .coerce() to the pre-modifiers and its Constraints to the post-modifiers', () => {
    expect(Object.keys(NumberSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
      'coerce',
    ]);
    expect(Object.keys(NumberSchemaEmitter.postModifierSteps)).toStrictEqual([
      'refine',
      'transform',
      'min',
      'max',
      'int',
    ]);
  });

  it('types each bound as a number, then each Constraint’s options', () => {
    expect(NumberSchemaEmitter.parameterTypes).toStrictEqual({
      min: ['number', CHECK_OPTIONS_TYPE_STRING],
      max: ['number', CHECK_OPTIONS_TYPE_STRING],
      int: [CHECK_OPTIONS_TYPE_STRING],
    });
  });
});

describe.each([
  {
    name: 'min',
    check:
      'if (field0 < 3) {\n  issues.push({ code: "TOO_SMALL", message: "Number is too small", path: [...path1, "name"] });\n}',
    failing: 2,
  },
  {
    name: 'max',
    check:
      'if (field0 > 3) {\n  issues.push({ code: "TOO_BIG", message: "Number is too big", path: [...path1, "name"] });\n}',
    failing: 4,
  },
] as const)('NumberSchemaEmitter.postModifierSteps.$name', ({ name, check, failing }) => {
  // N/A: wrong types, `undefined` and `null` as the value, strings, collections, special keys and objects, because the base check has passed, so the value is a number other than NaN.
  const method = NumberSchemaEmitter.postModifierSteps[name];

  it('compares the value with its bound at the target, reporting its default message', () => {
    expect(method({ ...INPUT, args: [3] })).toStrictEqual({ check });
  });

  it.each([3, 0, -0, 1.5, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'runs as the interpreted Constraint does around the bound %s',
    (bound) => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [bound] }))],
        interpreted: pvl.number()[name](bound),
        inputs: NUMBERS,
      });
    },
  );

  // A known divergence, reported, not fixed here: the emitted `field0 < NaN` never fails, while the interpreted `value >= NaN` never passes.
  it.fails('runs as the interpreted Constraint does with the bound NaN', () => {
    expectIssuesAsInterpreted({
      statements: [textOf(method({ ...ROOT_INPUT, args: [Number.NaN] }))],
      interpreted: pvl.number()[name](Number.NaN),
      inputs: NUMBERS,
    });
  });

  it.each(['', 'Příliš 😀', 'שגיאה'])(
    'reports the static message %j, or the fallback for an empty one',
    (message) => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [3, { message }] }))],
        interpreted: pvl.number()[name](3, { message }),
        inputs: [failing],
      });
    },
  );

  it.each([undefined, { message: 'custom' }, { message: '' }])(
    'reads a Runtime Argument bound and options %j off the instance',
    (options) => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: readRuntimeArguments() }))],
        interpreted: pvl.number()[name](3, options),
        inputs: [failing, 3],
        runtimeArguments: [3, options],
      });
    },
  );
});

describe('NumberSchemaEmitter.postModifierSteps.int', () => {
  // N/A: wrong types, `undefined` and `null` as the value, strings, collections, special keys and objects, because the base check has passed, so the value is a number other than NaN.

  it('checks Number.isInteger at the target, reporting NOT_INTEGER', () => {
    expect(NumberSchemaEmitter.postModifierSteps.int({ ...INPUT, args: [] })).toStrictEqual({
      check:
        'if (!Number.isInteger(field0)) {\n  issues.push({ code: "NOT_INTEGER", message: "Number must be an integer", path: [...path1, "name"] });\n}',
    });
  });

  it('runs as the interpreted Constraint does on integers, fractions, -0 and the infinities', () => {
    expectIssuesAsInterpreted({
      statements: [textOf(NumberSchemaEmitter.postModifierSteps.int({ ...ROOT_INPUT, args: [] }))],
      interpreted: pvl.number().int(),
      inputs: NUMBERS,
    });
  });

  it.each([undefined, { message: 'Celé číslo' }, { message: '' }])(
    'reports the options %j, static or a Runtime Argument',
    (options) => {
      const [runtimeOptions] = readRuntimeArguments();

      expectIssuesAsInterpreted({
        statements: [
          textOf(NumberSchemaEmitter.postModifierSteps.int({ ...ROOT_INPUT, args: [options] })),
        ],
        interpreted: pvl.number().int(options),
        inputs: [1.5],
      });
      expectIssuesAsInterpreted({
        statements: [
          textOf(
            NumberSchemaEmitter.postModifierSteps.int({ ...ROOT_INPUT, args: [runtimeOptions] }),
          ),
        ],
        interpreted: pvl.number().int(options),
        inputs: [1.5],
        runtimeArguments: [options],
      });
    },
  );
});

describe('NumberSchemaEmitter.preModifierSteps.coerce', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects as arguments, because `.coerce()` takes none; the values its conversion is handed are walked below.

  it('converts a string or a boolean at the target with Number()', () => {
    expect(NumberSchemaEmitter.preModifierSteps.coerce({ ...INPUT, args: [] })).toStrictEqual({
      coercion:
        'if (typeof field0 === "string" || typeof field0 === "boolean") {\n  field0 = Number(field0);\n}',
    });
  });

  it('coerces every checklist value as the interpreted Schema does', () => {
    expectResultsAsInterpreted({
      schema: readSchema('pvl.number().coerce()'),
      interpreted: interpret('pvl.number().coerce()'),
      inputs: [...SAMPLES.map(([, value]) => value), '12', ' 1 ', '0x1f', '1e3', 'Infinity'],
    });
  });
});

describe('NumberSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema and target are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('checks typeof and NaN at the target, reporting INVALID_TYPE', () => {
    expect(
      NumberSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.number()'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (typeof field0 !== "number" || Number.isNaN(field0)) {\n  issues.push({ code: "INVALID_TYPE", message: "Expected number", path: [...path1, "name"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      NumberSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.number({ message: "Číslo, prosím" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Číslo, prosím"');
  });

  it('runs as the interpreted type check does on every checklist value', () => {
    expectIssuesAsInterpreted({
      statements: [
        NumberSchemaEmitter._emitBaseCheck({
          schema: readSchema('pvl.number()'),
          target: ROOT,
          scope: new Scope(),
        }),
      ],
      interpreted: pvl.number(),
      inputs: SAMPLES.map(([, value]) => value),
    });
  });
});
