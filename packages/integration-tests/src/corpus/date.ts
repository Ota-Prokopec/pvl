// The `pvl.date()` cases of the case corpus: the type and invalid-date
// checks, recognising a Date by its internal time value, every Constraint at
// its exact boundaries, every Modifier, and the wrong-values checklist. Only
// `defaultMessageWording` spells a default message out.
import * as vm from 'node:vm';
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  DATE_TYPE_FAILURE,
  INVALID_DATE_FAILURE,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  OTHER_PRIMITIVE_INPUTS,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

const EPOCH = new Date(0);
const LATER = new Date(1000);

/** Dates around the bounds the cases check, invalid ones, and the strings and numbers `.coerce()` converts. */
const DATE_ARBITRARY = fc.oneof(
  fc.integer({ min: -2, max: 1002 }).map((time) => new Date(time)),
  fc.date({ noInvalidDate: false }),
  fc.integer({ min: -2, max: 1002 }),
  fc.constantFrom('1970-01-01T00:00:01.000Z', '2026-12-14', '', 'not a date'),
  ANY_INPUT,
);

/** A Date subclass, still holding Date's internal time value. */
class Moment extends Date {}

// The same Date comes back, one from another realm or a subclass included; a look-alike without the internal slot fails.
export const plain = {
  schema: pvl.compile(pvl.date()),
  valid: [
    EPOCH,
    new Date('2026-12-14T00:00:00.000Z'),
    new Date(-1),
    new Date(8.64e15),
    new Moment(0),
    vm.runInNewContext('new Date(0)'),
  ].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    ...ABSENT_INPUTS,
    ...NUMBER_INPUTS,
    ...STRING_INPUTS,
    '2026-12-14',
    ...OTHER_PRIMITIVE_INPUTS,
    ...OBJECT_INPUTS,
    { getTime: (): number => 0, toISOString: (): string => '1970-01-01T00:00:00.000Z' },
    Object.create(Date.prototype) as object,
    new Proxy(new Date(0), {}),
  ].map((input): Row => ({ input, expected: DATE_TYPE_FAILURE })),
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

// A Date whose time value is `NaN`, one past the range included, is an invalid one.
export const invalidDate = {
  schema: pvl.compile(pvl.date().min(LATER)),
  valid: [],
  invalid: [
    new Date(Number.NaN),
    new Date('not a date'),
    new Date(8.64e15 + 1),
    vm.runInNewContext('new Date(NaN)'),
  ].map((input): Row => ({ input, expected: INVALID_DATE_FAILURE })),
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.date().min(EPOCH).max(LATER).exact(EPOCH)),
  valid: [{ input: new Date(0), expected: { value: new Date(0) } }],
  invalid: [
    {
      input: '1970',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected date', path: undefined }] },
    },
    {
      input: new Date(Number.NaN),
      expected: { issues: [{ code: 'INVALID_VALUE', message: 'Invalid date', path: undefined }] },
    },
    {
      input: new Date(-1),
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: 'Date is too early', path: undefined },
          { code: 'INVALID_VALUE', message: 'Date is not the expected date', path: undefined },
        ],
      },
    },
    {
      input: new Date(1001),
      expected: {
        issues: [
          { code: 'TOO_BIG', message: 'Date is too late', path: undefined },
          { code: 'INVALID_VALUE', message: 'Date is not the expected date', path: undefined },
        ],
      },
    },
  ],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

// A factory's `{ message }` replaces both its own checks' messages, keeping their codes, and no Constraint's.
export const factoryMessage = {
  schema: pvl.compile(pvl.date({ message: 'pick a day' }).min(LATER)),
  valid: [{ input: LATER, expected: { value: LATER } }],
  invalid: [
    {
      input: 'x',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'pick a day', path: undefined }] },
    },
    {
      input: new Date(Number.NaN),
      expected: { issues: [{ code: 'INVALID_VALUE', message: 'pick a day', path: undefined }] },
    },
    {
      input: EPOCH,
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.dateSchema.min, path: undefined }],
      },
    },
  ],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default, on the factory and on every Constraint.
export const emptyMessages = {
  schema: pvl.compile(
    pvl
      .date({ message: '' })
      .min(EPOCH, { message: '' })
      .max(LATER, { message: '' })
      .exact(EPOCH, { message: '' })
      .refine((value) => value.getTime() !== 0, { message: '' }),
  ),
  valid: [],
  invalid: (
    [
      { input: 'x', codes: ['INVALID_TYPE'] },
      { input: new Date(Number.NaN), codes: ['INVALID_VALUE'] },
      { input: new Date(-1), codes: ['TOO_SMALL', 'INVALID_VALUE'] },
      { input: new Date(1001), codes: ['TOO_BIG', 'INVALID_VALUE'] },
      { input: new Date(0), codes: ['CUSTOM'] },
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
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

// The bounds compare time values, so another instance of the same time meets them.
export const min = {
  schema: pvl.compile(pvl.date().min(LATER, { message: 'too early' })),
  valid: [new Date(1000), new Date(1001), new Date(8.64e15)].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [new Date(999), EPOCH, new Date(-8.64e15)].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'TOO_SMALL', message: 'too early', path: undefined }] },
  })),
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

export const max = {
  schema: pvl.compile(pvl.date().max(LATER, { message: 'too late' })),
  valid: [new Date(1000), new Date(999), new Date(-8.64e15)].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [new Date(1001), new Date(8.64e15)].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'TOO_BIG', message: 'too late', path: undefined }] },
  })),
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

export const exact = {
  schema: pvl.compile(pvl.date().exact(LATER, { message: 'not then' })),
  valid: [{ input: new Date(1000), expected: { value: new Date(1000) } }],
  invalid: [new Date(999), new Date(1001)].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'INVALID_VALUE', message: 'not then', path: undefined }] },
  })),
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

// A bound written in place is a Runtime Argument too.
export const boundWrittenInPlace = {
  schema: pvl.compile(pvl.date().max(new Date('2000-01-01T00:00:00.000Z'))),
  valid: [{ input: EPOCH, expected: { value: EPOCH } }],
  invalid: [
    {
      input: new Date('2000-01-01T00:00:00.001Z'),
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.dateSchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

// An invalid bound fails every Date, as each comparison with `NaN` is false.
export const invalidBound = {
  schema: pvl.compile(pvl.date().min(new Date(Number.NaN))),
  valid: [],
  invalid: [EPOCH, new Date(8.64e15)].map((input): Row => ({
    input,
    expected: {
      issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.dateSchema.min, path: undefined }],
    },
  })),
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

// The predicate runs only on a valid Date, among the Constraints in chain order.
export const refine = {
  schema: pvl.compile(
    pvl
      .date()
      .refine((value) => value.getUTCDay() !== 0, { message: 'not on a Sunday' })
      .min(new Date('2026-12-14T00:00:00.000Z')),
  ),
  valid: [{ input: new Date('2026-12-14'), expected: { value: new Date('2026-12-14') } }],
  invalid: [
    {
      input: new Date('2026-12-13'),
      expected: {
        issues: [
          { code: 'CUSTOM', message: 'not on a Sunday', path: undefined },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.dateSchema.min, path: undefined },
        ],
      },
    },
    {
      input: new Date('2026-12-20'),
      expected: { issues: [{ code: 'CUSTOM', message: 'not on a Sunday', path: undefined }] },
    },
    { input: new Date(Number.NaN), expected: INVALID_DATE_FAILURE },
  ],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

export const transform = {
  schema: pvl.compile(pvl.date().transform((value) => value.toISOString())),
  valid: [{ input: EPOCH, expected: { value: '1970-01-01T00:00:00.000Z' } }],
  invalid: [
    { input: 0, expected: DATE_TYPE_FAILURE },
    { input: new Date(Number.NaN), expected: INVALID_DATE_FAILURE },
  ],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

// Strings and numbers become `new Date(value)`; a Date comes back as it is, and anything else is left for the type check.
export const coerce = {
  schema: pvl.compile(pvl.date().coerce()),
  valid: [
    { input: '1970-01-01T00:00:01.000Z', expected: { value: new Date(1000) } },
    { input: 1000, expected: { value: new Date(1000) } },
    { input: -0, expected: { value: new Date(0) } },
    { input: LATER, expected: { value: LATER } },
  ],
  invalid: [
    ...['not a date', '', Number.NaN, Number.POSITIVE_INFINITY, 8.64e15 + 1].map((input): Row => ({
      input,
      expected: INVALID_DATE_FAILURE,
    })),
    ...[true, null, undefined, 1n, {}].map((input): Row => ({
      input,
      expected: DATE_TYPE_FAILURE,
    })),
  ],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

// The Constraints check the converted Date.
export const minThenCoerce = {
  schema: pvl.compile(pvl.date().min(LATER).coerce()),
  valid: [{ input: 1000, expected: { value: new Date(1000) } }],
  invalid: [
    {
      input: 0,
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.dateSchema.min, path: undefined }],
      },
    },
  ],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.date().optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: EPOCH, expected: { value: EPOCH } },
  ],
  invalid: [
    { input: null, expected: DATE_TYPE_FAILURE },
    { input: new Date(Number.NaN), expected: INVALID_DATE_FAILURE },
  ],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.date().nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: EPOCH, expected: { value: EPOCH } },
  ],
  invalid: [{ input: undefined, expected: DATE_TYPE_FAILURE }],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

// `.default()` replaces `undefined`, and the value is then validated.
export const withDefault = {
  schema: pvl.compile(pvl.date().min(LATER).default(EPOCH)),
  valid: [{ input: LATER, expected: { value: LATER } }],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.dateSchema.min, path: undefined }],
      },
    },
    { input: null, expected: DATE_TYPE_FAILURE },
  ],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;

export const validDefault = {
  schema: pvl.compile(pvl.date().default(EPOCH)),
  valid: [
    { input: undefined, expected: { value: EPOCH } },
    { input: LATER, expected: { value: LATER } },
  ],
  invalid: [{ input: null, expected: DATE_TYPE_FAILURE }],
  arbitrary: DATE_ARBITRARY,
} satisfies Case;
