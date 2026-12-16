// The `pvl.function()` cases of the case corpus: the type check, every
// Constraint on `fn.length` at its exact boundaries, every Modifier, and the
// wrong-values checklist. Only `defaultMessageWording` spells a default
// message out.
import * as vm from 'node:vm';
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  FUNCTION_TYPE_FAILURE,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  OTHER_PRIMITIVE_INPUTS,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

const noParameters = (): void => {};
const oneParameter = (a: unknown): unknown => a;
const twoParameters = (a: unknown, b: unknown): unknown => [a, b];
const threeParameters = (a: unknown, b: unknown, c: unknown): unknown => [a, b, c];
// `fn.length` counts neither the rest parameter nor anything from `b`, the first defaulted one.
const restAndDefault = (a: unknown, b = 1, ...rest: unknown[]): unknown => [a, b, rest];
const overriddenLength = Object.defineProperty(noParameters.bind(null), 'length', { value: 3 });
// A generator can't be an arrow function, which lint requires here.
const generatorFunction = vm.runInNewContext('(function* generate() {})');

/** Functions declaring 0 to 3 parameters, look-alikes, and any other value. */
const FUNCTION_ARBITRARY = fc.oneof(
  fc.constantFrom(noParameters, oneParameter, twoParameters, threeParameters, restAndDefault),
  fc.constantFrom({ call: noParameters, length: 0 }, 'function'),
  ANY_INPUT,
);

// The same function comes back, whatever kind it is.
export const plain = {
  schema: pvl.compile(pvl.function()),
  valid: [
    noParameters,
    twoParameters,
    twoParameters.bind(null),
    async (): Promise<void> => {},
    generatorFunction,
    class Account {},
    new Proxy(noParameters, {}),
    vm.runInNewContext('(function (a) {})'),
    Math.max,
  ].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    ...ABSENT_INPUTS,
    ...NUMBER_INPUTS,
    ...STRING_INPUTS,
    'function',
    ...OTHER_PRIMITIVE_INPUTS,
    ...OBJECT_INPUTS,
    { call: noParameters, length: 0 },
  ].map((input): Row => ({ input, expected: FUNCTION_TYPE_FAILURE })),
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.function().min(1).max(2).length(2)),
  valid: [{ input: twoParameters, expected: { value: twoParameters } }],
  invalid: [
    {
      input: 'f',
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: 'Expected function', path: undefined }],
      },
    },
    {
      input: noParameters,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: 'Function declares too few parameters', path: undefined },
          {
            code: 'INVALID_LENGTH',
            message: 'Function declares the wrong number of parameters',
            path: undefined,
          },
        ],
      },
    },
    {
      input: threeParameters,
      expected: {
        issues: [
          { code: 'TOO_BIG', message: 'Function declares too many parameters', path: undefined },
          {
            code: 'INVALID_LENGTH',
            message: 'Function declares the wrong number of parameters',
            path: undefined,
          },
        ],
      },
    },
  ],
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

// A factory's `{ message }` replaces only its own type check's message.
export const factoryMessage = {
  schema: pvl.compile(pvl.function({ message: 'not a callback' }).min(1)),
  valid: [{ input: oneParameter, expected: { value: oneParameter } }],
  invalid: [
    {
      input: 'f',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'not a callback', path: undefined }] },
    },
    {
      input: noParameters,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.functionSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default, on the factory and on every Constraint.
export const emptyMessages = {
  schema: pvl.compile(
    pvl
      .function({ message: '' })
      .min(1, { message: '' })
      .max(2, { message: '' })
      .length(2, { message: '' })
      .refine((value) => value !== Math.min, { message: '' }),
  ),
  valid: [{ input: Math.max, expected: { value: Math.max } }],
  invalid: (
    [
      { input: 'f', codes: ['INVALID_TYPE'] },
      { input: noParameters, codes: ['TOO_SMALL', 'INVALID_LENGTH'] },
      { input: threeParameters, codes: ['TOO_BIG', 'INVALID_LENGTH'] },
      { input: Math.min, codes: ['CUSTOM'] },
    ] as const
  ).map(({ input, codes }): Row => ({
    input,
    expected: {
      issues: codes.map((code) => ({
        code,
        message: DEFAULT_MESSAGES.common.empty,
        path: undefined,
      })),
    },
  })),
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

export const min = {
  schema: pvl.compile(pvl.function().min(2, { message: 'needs two arguments' })),
  valid: [twoParameters, threeParameters, overriddenLength].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [oneParameter, noParameters, restAndDefault].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'TOO_SMALL', message: 'needs two arguments', path: undefined }] },
  })),
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

export const max = {
  schema: pvl.compile(pvl.function().max(1, { message: 'takes one at most' })),
  valid: [oneParameter, noParameters, restAndDefault].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [twoParameters, overriddenLength].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'TOO_BIG', message: 'takes one at most', path: undefined }] },
  })),
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

// `fn.length` counts no rest parameter and nothing from the first defaulted one, and can be overridden.
export const length = {
  schema: pvl.compile(pvl.function().length(1, { message: 'one argument' })),
  valid: [oneParameter, restAndDefault].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [noParameters, twoParameters, overriddenLength].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'INVALID_LENGTH', message: 'one argument', path: undefined }] },
  })),
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

export const lengthZero = {
  schema: pvl.compile(pvl.function().length(0)),
  valid: [noParameters, async (): Promise<void> => {}].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [
    {
      input: oneParameter,
      expected: {
        issues: [
          {
            code: 'INVALID_LENGTH',
            message: DEFAULT_MESSAGES.functionSchema.length,
            path: undefined,
          },
        ],
      },
    },
  ],
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

// No Constraint runs when the type check fails.
export const contradictoryConstraints = {
  schema: pvl.compile(pvl.function().min(1).max(0)),
  valid: [],
  invalid: [
    { input: 'f', expected: FUNCTION_TYPE_FAILURE },
    {
      input: noParameters,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.functionSchema.min, path: undefined },
        ],
      },
    },
    {
      input: oneParameter,
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.functionSchema.max, path: undefined },
        ],
      },
    },
  ],
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

// A `fn.length` that isn't a number fails every Constraint on the interpreted path, whose
// comparisons with it are all false. The compiled checks negate those comparisons
// (`fn.length < min` fails), so they accept it instead.
export const lengthNotANumber = {
  schema: pvl.function().min(1).max(1),
  compiled: false,
  reason:
    'the Compiled Schema accepts a `fn.length` of `NaN` or `undefined` that `.min()` and `.max()` reject on the interpreted path',
  valid: [],
  invalid: [Number.NaN, undefined].map((value): Row => ({
    input: Object.defineProperty(oneParameter.bind(null), 'length', { value }),
    expected: {
      issues: [
        { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.functionSchema.min, path: undefined },
        { code: 'TOO_BIG', message: DEFAULT_MESSAGES.functionSchema.max, path: undefined },
      ],
    },
  })),
} satisfies Case;

// The predicate runs only on a function, and may read its name.
export const refine = {
  schema: pvl.compile(
    pvl.function().refine((value) => value.name === 'max', { message: 'wrong function' }),
  ),
  valid: [{ input: Math.max, expected: { value: Math.max } }],
  invalid: [
    {
      input: Math.min,
      expected: { issues: [{ code: 'CUSTOM', message: 'wrong function', path: undefined }] },
    },
    { input: 'max', expected: FUNCTION_TYPE_FAILURE },
  ],
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

// The transform can call the accepted function.
export const transform = {
  schema: pvl.compile(pvl.function().transform((value) => value(1, 2))),
  valid: [
    { input: twoParameters, expected: { value: [1, 2] } },
    { input: Math.max, expected: { value: 2 } },
  ],
  invalid: [{ input: [1, 2], expected: FUNCTION_TYPE_FAILURE }],
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.function().min(1).optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: oneParameter, expected: { value: oneParameter } },
  ],
  invalid: [{ input: null, expected: FUNCTION_TYPE_FAILURE }],
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.function().nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: noParameters, expected: { value: noParameters } },
  ],
  invalid: [{ input: undefined, expected: FUNCTION_TYPE_FAILURE }],
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

// `.default()` replaces `undefined`, and the value is then validated.
export const withDefault = {
  schema: pvl.compile(pvl.function().min(1).default(Date.now)),
  valid: [{ input: oneParameter, expected: { value: oneParameter } }],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.functionSchema.min, path: undefined },
        ],
      },
    },
    { input: null, expected: FUNCTION_TYPE_FAILURE },
  ],
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;

export const validDefault = {
  schema: pvl.compile(pvl.function().default(Date.now)),
  valid: [
    { input: undefined, expected: { value: Date.now } },
    { input: noParameters, expected: { value: noParameters } },
  ],
  invalid: [{ input: null, expected: FUNCTION_TYPE_FAILURE }],
  arbitrary: FUNCTION_ARBITRARY,
} satisfies Case;
