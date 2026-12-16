// The `pvl.number()` cases of the case corpus: the type check, every
// Constraint at its exact boundaries, every Modifier, and the wrong-values
// checklist. Only `defaultMessageWording` spells a default message out.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  NUMBER_TYPE_FAILURE,
  OBJECT_INPUTS,
  OTHER_PRIMITIVE_INPUTS,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

/** Numbers around the boundaries the cases check, with any other value mixed in. */
const NUMBER_ARBITRARY = fc.oneof(
  fc.integer({ min: -2, max: 12 }),
  fc.double(),
  fc.constantFrom('42', ' 3 ', '', '1e3', '0x10', 'abc'),
  ANY_INPUT,
);

// `-0` keeps its sign, `Infinity` is a number, and `NaN` is not.
export const plain = {
  schema: pvl.compile(pvl.number()),
  valid: [
    0,
    -0,
    42,
    -1.5,
    Number.MAX_SAFE_INTEGER,
    Number.MIN_VALUE,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    ...ABSENT_INPUTS,
    Number.NaN,
    ...STRING_INPUTS,
    ...OTHER_PRIMITIVE_INPUTS,
    ...OBJECT_INPUTS,
    new Number(1),
    new Date(0),
  ].map((input): Row => ({ input, expected: NUMBER_TYPE_FAILURE })),
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.number().min(2).max(3).int()),
  valid: [{ input: 2, expected: { value: 2 } }],
  invalid: [
    {
      input: '2',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected number', path: undefined }] },
    },
    {
      input: 1.5,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: 'Number is too small', path: undefined },
          { code: 'NOT_INTEGER', message: 'Number must be an integer', path: undefined },
        ],
      },
    },
    {
      input: 4,
      expected: { issues: [{ code: 'TOO_BIG', message: 'Number is too big', path: undefined }] },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

// A factory's `{ message }` replaces only its own type check's message.
export const factoryMessage = {
  schema: pvl.compile(pvl.number({ message: 'not a number' }).int({ message: 'whole' }).max(2)),
  valid: [{ input: 2, expected: { value: 2 } }],
  invalid: [
    {
      input: Number.NaN,
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'not a number', path: undefined }] },
    },
    {
      input: 1.5,
      expected: { issues: [{ code: 'NOT_INTEGER', message: 'whole', path: undefined }] },
    },
    {
      input: 3,
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default, on the factory and on every Constraint.
export const emptyMessages = {
  schema: pvl.compile(
    pvl
      .number({ message: '' })
      .min(2, { message: '' })
      .max(3, { message: '' })
      .int({ message: '' })
      .refine((value) => value !== 3, { message: '' }),
  ),
  valid: [{ input: 2, expected: { value: 2 } }],
  invalid: [
    {
      input: '2',
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
    {
      input: 1.5,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.common.empty, path: undefined },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.common.empty, path: undefined },
        ],
      },
    },
    {
      input: 3.5,
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.common.empty, path: undefined },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.common.empty, path: undefined },
        ],
      },
    },
    {
      input: 3,
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

export const min = {
  schema: pvl.compile(pvl.number().min(3)),
  valid: [3, 3.000_001, 4, Number.POSITIVE_INFINITY].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [2, 2.999_999, -0, Number.NEGATIVE_INFINITY].map((input): Row => ({
    input,
    expected: {
      issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined }],
    },
  })),
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

// A negative bound reads under its `-`, and `-0` meets a bound of `0`.
export const minNegativeAndZero = {
  schema: pvl.compile(pvl.number().min(-1).max(0, { message: 'not positive' })),
  valid: [-1, -0.5, 0, -0].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    {
      input: -1.5,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        ],
      },
    },
    {
      input: Number.MIN_VALUE,
      expected: { issues: [{ code: 'TOO_BIG', message: 'not positive', path: undefined }] },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

export const max = {
  schema: pvl.compile(pvl.number().max(3, { message: 'too big' })),
  valid: [3, 2, -0, Number.NEGATIVE_INFINITY].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [4, 3.000_001, Number.POSITIVE_INFINITY].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'TOO_BIG', message: 'too big', path: undefined }] },
  })),
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

// A `NaN` bound fails every number on the interpreted path, whose comparisons with it are all
// false. The compiled checks negate those comparisons (`value < min` fails), so they accept it instead.
export const notANumberBound = {
  schema: pvl.number().min(Number.NaN).max(Number.NaN),
  compiled: false,
  reason:
    'the Compiled Schema accepts every number against a `NaN` bound that `.min()` and `.max()` reject on the interpreted path',
  valid: [],
  invalid: [0, Number.POSITIVE_INFINITY].map((input): Row => ({
    input,
    expected: {
      issues: [
        { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        { code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: undefined },
      ],
    },
  })),
} satisfies Case;

// `Number.isInteger`: `-0` and `1e21` are integers, `Infinity` is not.
export const int = {
  schema: pvl.compile(pvl.number().int({ message: 'must be whole' })),
  valid: [3, 0, -0, -7, 1e21, Number.MAX_SAFE_INTEGER + 2].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [3.5, -0.1, Number.EPSILON, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY].map(
    (input): Row => ({
      input,
      expected: { issues: [{ code: 'NOT_INTEGER', message: 'must be whole', path: undefined }] },
    }),
  ),
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

// Every failing Constraint is reported, in chain order.
export const contradictoryConstraints = {
  schema: pvl.compile(pvl.number().max(2).min(4).int()),
  valid: [],
  invalid: [
    {
      input: 3.5,
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: undefined },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: undefined },
        ],
      },
    },
    {
      input: 1,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

// The predicate runs only on a number, and a Constraint chained after it is still checked.
export const refine = {
  schema: pvl.compile(
    pvl
      .number()
      .refine((value) => value % 2 === 0, { message: 'must be even' })
      .int(),
  ),
  valid: [4, 0, -2].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    {
      input: 3,
      expected: { issues: [{ code: 'CUSTOM', message: 'must be even', path: undefined }] },
    },
    {
      input: 2.5,
      expected: {
        issues: [
          { code: 'CUSTOM', message: 'must be even', path: undefined },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: undefined },
        ],
      },
    },
    { input: 'x', expected: NUMBER_TYPE_FAILURE },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

export const refineDefaultMessage = {
  schema: pvl.compile(pvl.number().refine((value) => value > 0)),
  valid: [{ input: 1, expected: { value: 1 } }],
  invalid: [
    {
      input: 0,
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

export const transform = {
  schema: pvl.compile(
    pvl
      .number()
      .min(0)
      .transform((value) => value * 2),
  ),
  valid: [
    { input: 4, expected: { value: 8 } },
    { input: -0, expected: { value: -0 } },
    { input: Number.POSITIVE_INFINITY, expected: { value: Number.POSITIVE_INFINITY } },
  ],
  invalid: [
    { input: 'x', expected: NUMBER_TYPE_FAILURE },
    {
      input: -1,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

// Strings and booleans become their `Number()` form; anything else, a bigint included, is left for the type check.
export const coerce = {
  schema: pvl.compile(pvl.number().coerce()),
  valid: [
    { input: '42', expected: { value: 42 } },
    { input: ' 3 ', expected: { value: 3 } },
    { input: '', expected: { value: 0 } },
    { input: '-0', expected: { value: -0 } },
    { input: '1e3', expected: { value: 1000 } },
    { input: '0x10', expected: { value: 16 } },
    { input: 'Infinity', expected: { value: Number.POSITIVE_INFINITY } },
    { input: true, expected: { value: 1 } },
    { input: false, expected: { value: 0 } },
    { input: 7, expected: { value: 7 } },
  ],
  invalid: ['not a number', '1,5', Number.NaN, 42n, undefined, null, {}, []].map((input): Row => ({
    input,
    expected: NUMBER_TYPE_FAILURE,
  })),
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

// `.coerce()` runs before the type check wherever it is chained, and the Constraints check the converted number.
export const refineThenCoerce = {
  schema: pvl.compile(
    pvl
      .number()
      .refine((value) => value > 0)
      .min(10)
      .coerce(),
  ),
  valid: [{ input: '42', expected: { value: 42 } }],
  invalid: [
    {
      input: '5',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        ],
      },
    },
    {
      input: '-5',
      expected: {
        issues: [
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.number().min(1).optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 1, expected: { value: 1 } },
  ],
  invalid: [
    { input: null, expected: NUMBER_TYPE_FAILURE },
    { input: Number.NaN, expected: NUMBER_TYPE_FAILURE },
    {
      input: 0,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.number().int().nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: 1, expected: { value: 1 } },
  ],
  invalid: [
    { input: undefined, expected: NUMBER_TYPE_FAILURE },
    {
      input: 0.5,
      expected: {
        issues: [
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: undefined },
        ],
      },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

// `.nullable()` chained before `.coerce()` keeps `null` from the conversion.
export const nullableThenCoerce = {
  schema: pvl.compile(pvl.number().nullable().coerce()),
  valid: [
    { input: null, expected: { value: null } },
    { input: '1', expected: { value: 1 } },
  ],
  invalid: [{ input: undefined, expected: NUMBER_TYPE_FAILURE }],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

// `.default()` replaces `undefined`, and the value is then validated.
export const withDefault = {
  schema: pvl.compile(pvl.number().min(1).default(5)),
  valid: [
    { input: undefined, expected: { value: 5 } },
    { input: 1, expected: { value: 1 } },
  ],
  invalid: [
    { input: null, expected: NUMBER_TYPE_FAILURE },
    {
      input: 0,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;

export const invalidDefault = {
  schema: pvl.compile(pvl.number().int().default(0.5)),
  valid: [{ input: 1, expected: { value: 1 } }],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: undefined },
        ],
      },
    },
  ],
  arbitrary: NUMBER_ARBITRARY,
} satisfies Case;
