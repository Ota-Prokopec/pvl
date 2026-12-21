import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import { expectIssuesAsInterpreted } from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readRuntimeArguments, readSchema } from '../testing/schema.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import { emitCountCheck, FunctionSchemaEmitter } from './functionSchemaEmitter.js';
import type { EmittedPostModifierStep } from './types/schemaParts.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });
const ROOT = Frame.rootCheckingTarget;
// A Constraint reads no Schema, so its input types the Schema `never`.
const INPUT = {
  schema: readSchema('pvl.function()') as never,
  target: FIELD,
  schemaTarget: FIELD,
  compositeLocals: undefined,
};
const ROOT_INPUT = { ...INPUT, target: ROOT, schemaTarget: ROOT };

class Empty {}

/** Functions declaring 0 to 4 parameters, a rest one and a defaulted one, which `fn.length` leaves out, and a class. */
const FUNCTIONS: ReadonlyArray<unknown> = [
  (): void => undefined,
  (first: unknown): unknown => first,
  (first: unknown, second: unknown): unknown => [first, second],
  (first: unknown, second: unknown, third: unknown): unknown => [first, second, third],
  (first: unknown, second: unknown, third: unknown, fourth: unknown): unknown => [
    first,
    second,
    third,
    fourth,
  ],
  (...rest: unknown[]): unknown => rest,
  (first: unknown, second = 1): unknown => [first, second],
  Math.max,
  Empty,
];

/** The check a post-modifier's step holds, or its transform. */
const textOf = (step: EmittedPostModifierStep): string =>
  'check' in step ? step.check : step.transform;

describe('FunctionSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects; each method is tested below.

  it('adds its Constraints to the post-modifiers, and no .coerce()', () => {
    expect(Object.keys(FunctionSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
    ]);
    expect(Object.keys(FunctionSchemaEmitter.postModifierSteps)).toStrictEqual([
      'refine',
      'transform',
      'min',
      'max',
      'length',
    ]);
  });

  it('types each parameter count as a number, then its options', () => {
    expect(FunctionSchemaEmitter.parameterTypes).toStrictEqual({
      min: ['number', CHECK_OPTIONS_TYPE_STRING],
      max: ['number', CHECK_OPTIONS_TYPE_STRING],
      length: ['number', CHECK_OPTIONS_TYPE_STRING],
    });
  });
});

describe('emitCountCheck', () => {
  // N/A: wrong types, `undefined` and `null`, collections, special keys and objects, because every argument is typed and handed by a Constraint of this file; its counts are walked below.

  it('compares fn.length with the count under the operator, reporting the code and message', () => {
    expect(
      emitCountCheck({
        target: FIELD,
        args: [2, { message: 'Dva parametry' }],
        failsWhenOperator: '!==',
        code: 'INVALID_LENGTH',
        defaultMessage: 'Function declares the wrong number of parameters',
      }),
    ).toStrictEqual({
      check:
        'if (field0.length !== 2) {\n  issues.push({ code: "INVALID_LENGTH", message: "Dva parametry", path: [...path1, "name"] });\n}',
    });
  });

  it('reads a Runtime Argument count off the instance', () => {
    const [count] = readRuntimeArguments();

    expect(
      emitCountCheck({
        target: FIELD,
        args: [count],
        failsWhenOperator: '<',
        code: 'TOO_SMALL',
        defaultMessage: 'Function declares too few parameters',
      }),
    ).toStrictEqual({
      check:
        'if (field0.length < this.arg0) {\n  issues.push({ code: "TOO_SMALL", message: "Function declares too few parameters", path: [...path1, "name"] });\n}',
    });
  });
});

describe.each([
  {
    name: 'min',
    check:
      'if (field0.length < 2) {\n  issues.push({ code: "TOO_SMALL", message: "Function declares too few parameters", path: [...path1, "name"] });\n}',
    nanDiverges: true,
  },
  {
    name: 'max',
    check:
      'if (field0.length > 2) {\n  issues.push({ code: "TOO_BIG", message: "Function declares too many parameters", path: [...path1, "name"] });\n}',
    nanDiverges: true,
  },
  {
    name: 'length',
    check:
      'if (field0.length !== 2) {\n  issues.push({ code: "INVALID_LENGTH", message: "Function declares the wrong number of parameters", path: [...path1, "name"] });\n}',
    nanDiverges: false,
  },
] as const)('FunctionSchemaEmitter.postModifierSteps.$name', ({ name, check, nanDiverges }) => {
  // N/A: wrong types, `undefined` and `null` as the value, strings, collections, special keys and objects, because the base check has passed, so the value is a function.
  const method = FunctionSchemaEmitter.postModifierSteps[name];

  it('checks the parameter count at the target, reporting its default message', () => {
    expect(method({ ...INPUT, args: [2] })).toStrictEqual({ check });
  });

  it.each([2, 0, -0, -1, 1.5, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'runs as the interpreted Constraint does around the count %s',
    (count) => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [count] }))],
        interpreted: pvl.function()[name](count),
        inputs: FUNCTIONS,
      });
    },
  );

  // A known divergence, reported, not fixed here: the emitted `field0.length < NaN` never fails, while the interpreted `fn.length >= NaN` never passes.
  (nanDiverges ? it.fails : it)(
    'runs as the interpreted Constraint does with the count NaN',
    () => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [Number.NaN] }))],
        interpreted: pvl.function()[name](Number.NaN),
        inputs: FUNCTIONS,
      });
    },
  );

  it.each([undefined, { message: 'Špatně 😀' }, { message: '' }])(
    'reads a Runtime Argument count and options %j off the instance',
    (options) => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: readRuntimeArguments() }))],
        interpreted: pvl.function()[name](2, options),
        inputs: FUNCTIONS,
        runtimeArguments: [2, options],
      });
    },
  );
});

describe('FunctionSchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong values, because it reads nothing.

  it('types the Input and Output as any function, parenthesised', () => {
    const type = { text: '((...args: unknown[]) => unknown)', undefinedness: UNDEFINEDNESS.NEVER };

    expect(FunctionSchemaEmitter._spellFactoryTypes()).toStrictEqual({
      input: type,
      output: type,
    });
  });
});

describe('FunctionSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema and target are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('checks typeof at the target, reporting INVALID_TYPE', () => {
    expect(
      FunctionSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.function()'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (typeof field0 !== "function") {\n  issues.push({ code: "INVALID_TYPE", message: "Expected function", path: [...path1, "name"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      FunctionSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.function({ message: "Funkce" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Funkce"');
  });

  it('runs as the interpreted type check does on every checklist value and every kind of function', () => {
    expectIssuesAsInterpreted({
      statements: [
        FunctionSchemaEmitter._emitBaseCheck({
          schema: readSchema('pvl.function()'),
          target: ROOT,
          scope: new Scope(),
        }),
      ],
      interpreted: pvl.function(),
      inputs: [...SAMPLES.map(([, value]) => value), ...FUNCTIONS],
    });
  });
});
