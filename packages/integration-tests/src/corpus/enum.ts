// The `pvl.enum()` cases of the case corpus: the membership check for an
// array source and an `as const` object source, string and numeric, every
// Modifier, and the wrong-values checklist. Only `defaultMessageWording`
// spells a default message out.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  ENUM_VALUE_FAILURE,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  OTHER_PRIMITIVE_INPUTS,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

const SYSTEM_ROLE = { OWNER: 'OWNER', MEMBER: 'MEMBER' } as const;

const HTTP_STATUS = { OK_200: 200, NOT_FOUND_404: 404, ZERO: 0 } as const;

/** The members the cases check, their keys and look-alikes, and any other value. */
const ENUM_ARBITRARY = fc.oneof(
  fc.constantFrom('A', 'B', 'C', 'a', 'OWNER', 'MEMBER', 'OK_200', 200, 404, '404', 0, -0),
  ANY_INPUT,
);

export const arraySource = {
  schema: pvl.compile(pvl.enum(['A', 'B'])),
  valid: ['A', 'B'].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    ...ABSENT_INPUTS,
    'C',
    'a',
    'A ',
    ...STRING_INPUTS,
    ...NUMBER_INPUTS,
    ...OTHER_PRIMITIVE_INPUTS,
    ...OBJECT_INPUTS,
    ['A'],
    new String('A'),
  ].map((input): Row => ({ input, expected: ENUM_VALUE_FAILURE })),
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

// The members are the object's values, never its keys.
export const objectSource = {
  schema: pvl.compile(pvl.enum(SYSTEM_ROLE)),
  valid: ['OWNER', 'MEMBER'].map((input): Row => ({ input, expected: { value: input } })),
  invalid: ['ADMIN', 'owner', undefined].map((input): Row => ({
    input,
    expected: ENUM_VALUE_FAILURE,
  })),
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

// A numeric member matches no string form, and `-0` matches a `0` member, as a Set and `===` both do.
export const numericObjectSource = {
  schema: pvl.compile(pvl.enum(HTTP_STATUS)),
  valid: [
    { input: 200, expected: { value: 200 } },
    { input: 404, expected: { value: 404 } },
    { input: 0, expected: { value: 0 } },
    { input: -0, expected: { value: -0 } },
  ],
  invalid: ['OK_200', '404', 404n, Number.NaN, 200.5].map((input): Row => ({
    input,
    expected: ENUM_VALUE_FAILURE,
  })),
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

export const nonAsciiMembers = {
  schema: pvl.compile(pvl.enum(['žluťoučký', '😀', 'שלום', ''])),
  valid: ['žluťoučký', '😀', 'שלום', ''].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: ['zlutoucky', ' '].map((input): Row => ({ input, expected: ENUM_VALUE_FAILURE })),
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

// Member names that are also `Object.prototype`'s keys match only as strings.
export const prototypeKeyMembers = {
  schema: pvl.compile(pvl.enum(['__proto__', 'constructor', 'toString', '0'])),
  valid: ['__proto__', 'constructor', 'toString', '0'].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [0, {}, Object.prototype].map((input): Row => ({ input, expected: ENUM_VALUE_FAILURE })),
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.enum(['A', 'B'])),
  valid: [{ input: 'A', expected: { value: 'A' } }],
  invalid: [
    {
      input: 'C',
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: 'Value matches no enum option', path: undefined },
        ],
      },
    },
  ],
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

export const factoryMessage = {
  schema: pvl.compile(pvl.enum(['small', 'large'], { message: 'pick a size' })),
  valid: [{ input: 'large', expected: { value: 'large' } }],
  invalid: [
    {
      input: 'medium',
      expected: { issues: [{ code: 'INVALID_VALUE', message: 'pick a size', path: undefined }] },
    },
  ],
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default.
export const emptyMessages = {
  schema: pvl.compile(
    pvl.enum(['A', 'B'], { message: '' }).refine((value) => value === 'A', { message: '' }),
  ),
  valid: [{ input: 'A', expected: { value: 'A' } }],
  invalid: [
    {
      input: 'C',
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.common.empty, path: undefined },
        ],
      },
    },
    {
      input: 'B',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
  ],
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

// The predicate runs only after the membership check passes.
export const refine = {
  schema: pvl.compile(
    pvl.enum(SYSTEM_ROLE).refine((value) => value === 'OWNER', { message: 'owners only' }),
  ),
  valid: [{ input: 'OWNER', expected: { value: 'OWNER' } }],
  invalid: [
    {
      input: 'MEMBER',
      expected: { issues: [{ code: 'CUSTOM', message: 'owners only', path: undefined }] },
    },
    { input: 'ADMIN', expected: ENUM_VALUE_FAILURE },
  ],
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

export const transform = {
  schema: pvl.compile(pvl.enum(SYSTEM_ROLE).transform((value) => value.toLowerCase())),
  valid: [{ input: 'OWNER', expected: { value: 'owner' } }],
  invalid: [{ input: 'owner', expected: ENUM_VALUE_FAILURE }],
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.enum(['A', 'B']).optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 'A', expected: { value: 'A' } },
  ],
  invalid: [{ input: null, expected: ENUM_VALUE_FAILURE }],
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.enum(['A', 'B']).nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: 'B', expected: { value: 'B' } },
  ],
  invalid: [{ input: undefined, expected: ENUM_VALUE_FAILURE }],
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;

// `.default()` replaces `undefined`, and the value is then validated.
export const withDefault = {
  schema: pvl.compile(
    pvl
      .enum(['A', 'B'])
      .default('B')
      .refine((value) => value === 'A', { message: 'A only' }),
  ),
  valid: [{ input: 'A', expected: { value: 'A' } }],
  invalid: [
    {
      input: undefined,
      expected: { issues: [{ code: 'CUSTOM', message: 'A only', path: undefined }] },
    },
    { input: null, expected: ENUM_VALUE_FAILURE },
  ],
  arbitrary: ENUM_ARBITRARY,
} satisfies Case;
