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
import { BigintSchemaEmitter } from './bigintSchemaEmitter.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import type { EmittedPostModifierStep } from './types/schemaParts.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });
const ROOT = Frame.rootCheckingTarget;
// A Constraint reads no Schema, so its input types the Schema `never`.
const INPUT = {
  schema: readSchema('pvl.bigint()') as never,
  target: FIELD,
  schemaTarget: FIELD,
  compositeLocals: undefined,
};
const ROOT_INPUT = { ...INPUT, target: ROOT, schemaTarget: ROOT };
const BIGINTS = [-(2n ** 64n), -1n, 0n, 2n, 3n, 4n, 2n ** 64n];

/** The check a post-modifier's step holds, or its transform. */
const textOf = (step: EmittedPostModifierStep): string =>
  'check' in step ? step.check : step.transform;

describe('BigintSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects; each method is tested below.

  it('adds .coerce() to the pre-modifiers and its Constraints to the post-modifiers', () => {
    expect(Object.keys(BigintSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
      'coerce',
    ]);
    expect(Object.keys(BigintSchemaEmitter.postModifierSteps)).toStrictEqual([
      'refine',
      'transform',
      'min',
      'max',
    ]);
  });

  it('types each bound as a bigint, then its options', () => {
    expect(BigintSchemaEmitter.parameterTypes).toStrictEqual({
      min: ['bigint', CHECK_OPTIONS_TYPE_STRING],
      max: ['bigint', CHECK_OPTIONS_TYPE_STRING],
    });
  });
});

describe.each([
  {
    name: 'min',
    check:
      'if (field0 < 3n) {\n  issues.push({ code: "TOO_SMALL", message: "Bigint is too small", path: [...path1, "name"] });\n}',
    failing: 2n,
  },
  {
    name: 'max',
    check:
      'if (field0 > 3n) {\n  issues.push({ code: "TOO_BIG", message: "Bigint is too big", path: [...path1, "name"] });\n}',
    failing: 4n,
  },
] as const)('BigintSchemaEmitter.postModifierSteps.$name', ({ name, check, failing }) => {
  // N/A: wrong types, `undefined` and `null` as the value, strings, collections, special keys and objects, because the base check has passed, so the value is a bigint.
  // N/A: NaN, the infinities and -0, because a bigint has none.
  const method = BigintSchemaEmitter.postModifierSteps[name];

  it('compares the value with its bound at the target, reporting its default message', () => {
    expect(method({ ...INPUT, args: [3n] })).toStrictEqual({ check });
  });

  it.each([3n, 0n, -1n, 2n ** 64n])(
    'runs as the interpreted Constraint does around the bound %s',
    (bound) => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [bound] }))],
        interpreted: pvl.bigint()[name](bound),
        inputs: BIGINTS,
      });
    },
  );

  it.each(['', 'Příliš 😀', 'שגיאה'])(
    'reports the static message %j, or the fallback for an empty one',
    (message) => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [3n, { message }] }))],
        interpreted: pvl.bigint()[name](3n, { message }),
        inputs: [failing],
      });
    },
  );

  it.each([undefined, { message: 'custom' }, { message: '' }])(
    'reads a Runtime Argument bound and options %j off the instance',
    (options) => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: readRuntimeArguments() }))],
        interpreted: pvl.bigint()[name](3n, options),
        inputs: [failing, 3n],
        runtimeArguments: [3n, options],
      });
    },
  );
});

describe('BigintSchemaEmitter.preModifierSteps.coerce', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects as arguments, because `.coerce()` takes none; the values its conversion is handed are walked below.

  it('converts a string or a number it accepts at the target with BigInt()', () => {
    expect(BigintSchemaEmitter.preModifierSteps.coerce({ ...INPUT, args: [] })).toStrictEqual({
      coercion: expect.stringContaining('field0 = BigInt(field0);'),
    });
  });

  it('coerces every checklist value as the interpreted Schema does', () => {
    expectResultsAsInterpreted({
      schema: readSchema('pvl.bigint().coerce()'),
      interpreted: interpret('pvl.bigint().coerce()'),
      inputs: [...SAMPLES.map(([, value]) => value), '12', ' 1 ', '1.5', '0x1f', 2 ** 53, 1e21],
    });
  });
});

describe('BigintSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema and target are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('checks typeof at the target, reporting INVALID_TYPE', () => {
    expect(
      BigintSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.bigint()'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (typeof field0 !== "bigint") {\n  issues.push({ code: "INVALID_TYPE", message: "Expected bigint", path: [...path1, "name"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      BigintSchemaEmitter._emitBaseCheck({
        schema: readSchema('pvl.bigint({ message: "Velké číslo" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Velké číslo"');
  });

  it('runs as the interpreted type check does on every checklist value', () => {
    expectIssuesAsInterpreted({
      statements: [
        BigintSchemaEmitter._emitBaseCheck({
          schema: readSchema('pvl.bigint()'),
          target: ROOT,
          scope: new Scope(),
        }),
      ],
      interpreted: pvl.bigint(),
      inputs: SAMPLES.map(([, value]) => value),
    });
  });
});
