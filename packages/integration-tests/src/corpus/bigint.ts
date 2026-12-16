// The `pvl.bigint()` cases of the case corpus: the type check, every
// Constraint at its exact boundaries, every Modifier, and the wrong-values
// checklist. Only `defaultMessageWording` spells a default message out.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  BIGINT_TYPE_FAILURE,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

/** Bigints around the boundaries the cases check, with numbers, strings and any other value mixed in. */
const BIGINT_ARBITRARY = fc.oneof(
  fc.bigInt({ min: -2n, max: 12n }),
  fc.bigInt(),
  fc.integer(),
  fc.constantFrom('42', ' 7 ', '', '12.5', '0x10', '1e3', 'abc'),
  ANY_INPUT,
);

// A number is never accepted, an integral one included.
export const plain = {
  schema: pvl.compile(pvl.bigint()),
  valid: [0n, -0n, 42n, -1n, 9_007_199_254_740_993n, 2n ** 100n].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [
    ...ABSENT_INPUTS,
    ...NUMBER_INPUTS,
    ...STRING_INPUTS,
    true,
    false,
    Symbol('text'),
    ...OBJECT_INPUTS,
    Object(1n) as object,
  ].map((input): Row => ({ input, expected: BIGINT_TYPE_FAILURE })),
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.bigint().min(2n).max(3n)),
  valid: [{ input: 2n, expected: { value: 2n } }],
  invalid: [
    {
      input: 2,
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected bigint', path: undefined }] },
    },
    {
      input: 1n,
      expected: {
        issues: [{ code: 'TOO_SMALL', message: 'Bigint is too small', path: undefined }],
      },
    },
    {
      input: 4n,
      expected: { issues: [{ code: 'TOO_BIG', message: 'Bigint is too big', path: undefined }] },
    },
  ],
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

// A factory's `{ message }` replaces only its own type check's message.
export const factoryMessage = {
  schema: pvl.compile(
    pvl.bigint({ message: 'not a bigint' }).min(2n, { message: 'small' }).max(3n),
  ),
  valid: [{ input: 3n, expected: { value: 3n } }],
  invalid: [
    {
      input: 1,
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'not a bigint', path: undefined }] },
    },
    {
      input: 1n,
      expected: { issues: [{ code: 'TOO_SMALL', message: 'small', path: undefined }] },
    },
    {
      input: 4n,
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.bigintSchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default, on the factory and on every Constraint.
export const emptyMessages = {
  schema: pvl.compile(
    pvl
      .bigint({ message: '' })
      .min(2n, { message: '' })
      .max(3n, { message: '' })
      .refine((value) => value !== 3n, { message: '' }),
  ),
  valid: [{ input: 2n, expected: { value: 2n } }],
  invalid: (
    [
      { input: 2, code: 'INVALID_TYPE' },
      { input: 1n, code: 'TOO_SMALL' },
      { input: 4n, code: 'TOO_BIG' },
      { input: 3n, code: 'CUSTOM' },
    ] as const
  ).map(({ input, code }): Row => ({
    input,
    expected: { issues: [{ code, message: DEFAULT_MESSAGES.common.empty, path: undefined }] },
  })),
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

export const min = {
  schema: pvl.compile(pvl.bigint().min(3n)),
  valid: [3n, 4n, 2n ** 64n].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [2n, 0n, -(2n ** 64n)].map((input): Row => ({
    input,
    expected: {
      issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.bigintSchema.min, path: undefined }],
    },
  })),
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

// A negative bound reads under its `-`.
export const negativeBounds = {
  schema: pvl.compile(pvl.bigint().min(-2n).max(-1n, { message: 'negative only' })),
  valid: [-2n, -1n].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    {
      input: -3n,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.bigintSchema.min, path: undefined },
        ],
      },
    },
    {
      input: 0n,
      expected: { issues: [{ code: 'TOO_BIG', message: 'negative only', path: undefined }] },
    },
  ],
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

export const max = {
  schema: pvl.compile(pvl.bigint().max(3n, { message: 'too big' })),
  valid: [3n, 2n, -(2n ** 64n)].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [4n, 2n ** 64n].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'TOO_BIG', message: 'too big', path: undefined }] },
  })),
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

// Every failing Constraint is reported, in chain order, a `.refine()` among them.
export const refine = {
  schema: pvl.compile(
    pvl
      .bigint()
      .refine((value) => value % 2n === 0n, { message: 'must be even' })
      .min(10n),
  ),
  valid: [{ input: 12n, expected: { value: 12n } }],
  invalid: [
    {
      input: 3n,
      expected: {
        issues: [
          { code: 'CUSTOM', message: 'must be even', path: undefined },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.bigintSchema.min, path: undefined },
        ],
      },
    },
    {
      input: 11n,
      expected: { issues: [{ code: 'CUSTOM', message: 'must be even', path: undefined }] },
    },
    {
      input: 4n,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.bigintSchema.min, path: undefined },
        ],
      },
    },
    { input: 'x', expected: BIGINT_TYPE_FAILURE },
  ],
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

export const transform = {
  schema: pvl.compile(pvl.bigint().transform((value) => value.toString())),
  valid: [
    { input: 4n, expected: { value: '4' } },
    { input: -(2n ** 64n), expected: { value: '-18446744073709551616' } },
  ],
  invalid: [{ input: 4, expected: BIGINT_TYPE_FAILURE }],
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

// Strings and numbers go through `BigInt()`; one it refuses is left for the type check, never thrown.
export const coerce = {
  schema: pvl.compile(pvl.bigint().coerce().min(0n)),
  valid: [
    { input: '42', expected: { value: 42n } },
    { input: ' 7 ', expected: { value: 7n } },
    { input: '', expected: { value: 0n } },
    { input: '0x10', expected: { value: 16n } },
    { input: 42, expected: { value: 42n } },
    { input: -0, expected: { value: 0n } },
    { input: 1e21, expected: { value: 1_000_000_000_000_000_000_000n } },
    { input: 5n, expected: { value: 5n } },
  ],
  invalid: [
    ...['12.5', '1e3', 'not a bigint', 1.5, Number.NaN, Number.POSITIVE_INFINITY, true, null].map(
      (input): Row => ({ input, expected: BIGINT_TYPE_FAILURE }),
    ),
    {
      input: '-1',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.bigintSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

export const refineThenCoerce = {
  schema: pvl.compile(
    pvl
      .bigint()
      .refine((value) => value > 0n)
      .coerce(),
  ),
  valid: [{ input: '42', expected: { value: 42n } }],
  invalid: [
    {
      input: 0,
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.bigint().optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 1n, expected: { value: 1n } },
  ],
  invalid: [
    { input: null, expected: BIGINT_TYPE_FAILURE },
    { input: 'x', expected: BIGINT_TYPE_FAILURE },
  ],
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.bigint().nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: 1n, expected: { value: 1n } },
  ],
  invalid: [
    { input: undefined, expected: BIGINT_TYPE_FAILURE },
    { input: 'x', expected: BIGINT_TYPE_FAILURE },
  ],
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;

// `.default()` replaces `undefined`, and the value is then validated.
export const withDefault = {
  schema: pvl.compile(pvl.bigint().max(5n).default(10n)),
  valid: [{ input: 5n, expected: { value: 5n } }],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.bigintSchema.max, path: undefined }],
      },
    },
    { input: null, expected: BIGINT_TYPE_FAILURE },
  ],
  arbitrary: BIGINT_ARBITRARY,
} satisfies Case;
