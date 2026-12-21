import * as vm from 'node:vm';
import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import {
  expectIssuesAsInterpreted,
  expectResultsAsInterpreted,
  interpret,
} from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readRuntimeArguments, readSchema } from '../testing/schema.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import { DateSchemaEmitter, emitBoundCheck } from './dateSchemaEmitter.js';
import type { EmittedPostModifierStep } from './types/schemaParts.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });
const ROOT = Frame.rootCheckingTarget;
// A Constraint reads no Schema, so its input types the Schema `never`.
const INPUT = {
  schema: readSchema('pvl.date()') as never,
  target: FIELD,
  schemaTarget: FIELD,
  compositeLocals: undefined,
};
const ROOT_INPUT = { ...INPUT, target: ROOT, schemaTarget: ROOT };
const EPOCH = new Date(0);
const DATES = [
  new Date(-1),
  new Date(0),
  new Date(1),
  new Date(-8.64e15),
  new Date(8.64e15),
  vm.runInNewContext('new Date(0)') as Date,
];

/** The check a post-modifier's step holds, or its transform. */
const textOf = (step: EmittedPostModifierStep): string =>
  'check' in step ? step.check : step.transform;

describe('DateSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects; each method is tested below.

  it('adds .coerce() to the pre-modifiers and its Constraints to the post-modifiers', () => {
    expect(Object.keys(DateSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
      'coerce',
    ]);
    expect(Object.keys(DateSchemaEmitter.postModifierSteps)).toStrictEqual([
      'refine',
      'transform',
      'min',
      'max',
      'exact',
    ]);
  });

  it('types each bound as a Date, then its options', () => {
    expect(DateSchemaEmitter.parameterTypes).toStrictEqual({
      min: ['Date', CHECK_OPTIONS_TYPE_STRING],
      max: ['Date', CHECK_OPTIONS_TYPE_STRING],
      exact: ['Date', CHECK_OPTIONS_TYPE_STRING],
    });
  });
});

describe('emitBoundCheck', () => {
  // N/A: wrong types, collections, special keys and objects as the bound, because the reader always holds a Date bound as a Runtime Argument; anything else is covered below.

  it('compares the time values under the operator, negated, reporting the code and message', () => {
    const [bound] = readRuntimeArguments();

    expect(
      emitBoundCheck({
        target: FIELD,
        args: [bound, { message: 'Moc brzy' }],
        passesWhenOperator: '>=',
        code: 'TOO_SMALL',
        defaultMessage: 'Date is too early',
      }),
    ).toStrictEqual({
      check:
        'if (!((field0 as Date).getTime() >= this.arg0.getTime())) {\n  issues.push({ code: "TOO_SMALL", message: "Moc brzy", path: [...path1, "name"] });\n}',
    });
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a Date', EPOCH],
  ])('throws for %s, which is no Runtime Argument, a bug in the compiler', (_label, bound) => {
    expect(() =>
      emitBoundCheck({
        target: FIELD,
        args: [bound as never],
        passesWhenOperator: '>=',
        code: 'TOO_SMALL',
        defaultMessage: 'Date is too early',
      }),
    ).toThrow('Expected a Runtime Argument, not');
  });
});

describe.each([
  {
    name: 'min',
    check:
      'if (!((field0 as Date).getTime() >= this.arg0.getTime())) {\n  issues.push({ code: "TOO_SMALL", message: "Date is too early", path: [...path1, "name"] });\n}',
  },
  {
    name: 'max',
    check:
      'if (!((field0 as Date).getTime() <= this.arg0.getTime())) {\n  issues.push({ code: "TOO_BIG", message: "Date is too late", path: [...path1, "name"] });\n}',
  },
  {
    name: 'exact',
    check:
      'if (!((field0 as Date).getTime() === this.arg0.getTime())) {\n  issues.push({ code: "INVALID_VALUE", message: "Date is not the expected date", path: [...path1, "name"] });\n}',
  },
] as const)('DateSchemaEmitter.postModifierSteps.$name', ({ name, check }) => {
  // N/A: wrong types, `undefined` and `null` as the value, strings, collections, special keys and objects, because the base check has passed, so the value is a valid Date.
  const method = DateSchemaEmitter.postModifierSteps[name];

  it('compares the value’s time value with its Runtime Argument bound’s, reporting its default message', () => {
    const [bound] = readRuntimeArguments();

    expect(method({ ...INPUT, args: [bound] })).toStrictEqual({ check });
  });

  it.each([
    ['the epoch', EPOCH],
    ['the earliest Date', new Date(-8.64e15)],
    ['another realm’s Date', vm.runInNewContext('new Date(0)') as Date],
    ['an invalid Date', new Date(Number.NaN)],
  ])('runs as the interpreted Constraint does around %s', (_label, bound) => {
    const [boundArgument] = readRuntimeArguments();

    expectIssuesAsInterpreted({
      statements: [textOf(method({ ...ROOT_INPUT, args: [boundArgument] }))],
      interpreted: pvl.date()[name](bound),
      inputs: DATES,
      runtimeArguments: [bound],
    });
  });

  it.each([undefined, { message: 'Špatné datum 😀' }, { message: '' }])(
    'reports the options %j, static or a Runtime Argument',
    (options) => {
      const [bound, runtimeOptions] = readRuntimeArguments();

      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [bound, options] }))],
        interpreted: pvl.date()[name](EPOCH, options),
        inputs: DATES,
        runtimeArguments: [EPOCH],
      });
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [bound, runtimeOptions] }))],
        interpreted: pvl.date()[name](EPOCH, options),
        inputs: DATES,
        runtimeArguments: [EPOCH, options],
      });
    },
  );
});

describe('DateSchemaEmitter.preModifierSteps.coerce', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects as arguments, because `.coerce()` takes none; the values its conversion is handed are walked below.

  it('converts a string or a number at the target with new Date()', () => {
    expect(DateSchemaEmitter.preModifierSteps.coerce({ ...INPUT, args: [] })).toStrictEqual({
      coercion: expect.stringContaining('field0 = new Date(field0);'),
    });
  });

  it('coerces every checklist value as the interpreted Schema does', () => {
    expectResultsAsInterpreted({
      schema: readSchema('pvl.date().coerce()'),
      interpreted: interpret('pvl.date().coerce()'),
      inputs: [...SAMPLES.map(([, value]) => value), '2020-01-01', 'not a date', 8.64e15 + 1],
    });
  });
});

describe('DateSchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong values, because it reads nothing.

  it('types the Input and Output Date', () => {
    const date = { text: 'Date', undefinedness: UNDEFINEDNESS.NEVER };

    expect(DateSchemaEmitter._spellFactoryTypes()).toStrictEqual({ input: date, output: date });
  });
});

describe('DateSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema, target and scope are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('reads the time value into a fresh local, reporting INVALID_TYPE without the slot and INVALID_VALUE for NaN', () => {
    const scope = new Scope();
    scope.nextLocal('probe');

    expect(
      DateSchemaEmitter._emitBaseCheck({ schema: readSchema('pvl.date()'), target: FIELD, scope }),
    ).toBe(
      [
        'let time1: number | undefined;',
        'try {',
        '  time1 = Date.prototype.getTime.call(field0);',
        '} catch {',
        '  // No [[DateValue]] slot.',
        '}',
        'if (time1 === undefined) {',
        '  issues.push({ code: "INVALID_TYPE", message: "Expected date", path: [...path1, "name"] });',
        '} else if (Number.isNaN(time1)) {',
        '  issues.push({ code: "INVALID_VALUE", message: "Invalid date", path: [...path1, "name"] });',
        '}',
      ].join('\n'),
    );
  });

  it('reports the factory’s static message for both Issues', () => {
    const check = DateSchemaEmitter._emitBaseCheck({
      schema: readSchema('pvl.date({ message: "Datum!" })'),
      target: FIELD,
      scope: new Scope(),
    });

    expect(check.match(/message: "Datum!"/gu)).toHaveLength(2);
  });

  it('runs as the interpreted type check does on every checklist value, a Date of another realm and a fake one', () => {
    expectIssuesAsInterpreted({
      statements: [
        DateSchemaEmitter._emitBaseCheck({
          schema: readSchema('pvl.date()'),
          target: ROOT,
          scope: new Scope(),
        }),
      ],
      interpreted: pvl.date(),
      inputs: [
        ...SAMPLES.map(([, value]) => value),
        ...DATES,
        Object.create(Date.prototype),
        vm.runInNewContext('new Date(NaN)'),
      ],
    });
  });
});
