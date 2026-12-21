// The `pvl.literal()` cases of the case corpus: the `Object.is` check for a
// string, number, boolean and bigint literal, `0` apart from `-0`, every
// Modifier, `.coerce()` by the literal's own type, and the wrong-values
// checklist. Only `defaultMessageWording` spells a default message out.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  LITERAL_VALUE_FAILURE,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  OTHER_PRIMITIVE_INPUTS,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

/** The literals the cases check, their look-alikes, and any other value. */
const LITERAL_ARBITRARY = fc.oneof(
  fc.constantFrom('OWNER', 'owner', 42, '42', 0, -0, true, 'true', 7n, '7', 1, ''),
  ANY_INPUT,
);

export const string = {
  schema: pvl.compile(pvl.literal('OWNER')),
  valid: [{ input: 'OWNER', expected: { value: 'OWNER' } }],
  invalid: [
    ...ABSENT_INPUTS,
    'owner',
    'OWNER ',
    ...STRING_INPUTS,
    ...NUMBER_INPUTS,
    ...OTHER_PRIMITIVE_INPUTS,
    ...OBJECT_INPUTS,
    new String('OWNER'),
  ].map((input): Row => ({ input, expected: LITERAL_VALUE_FAILURE })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const nonAsciiString = {
  schema: pvl.compile(pvl.literal('žluťoučký kůň 😀')),
  valid: [{ input: 'žluťoučký kůň 😀', expected: { value: 'žluťoučký kůň 😀' } }],
  invalid: ['zlutoucky kun 😀', 'žluťoučký kůň'].map((input): Row => ({
    input,
    expected: LITERAL_VALUE_FAILURE,
  })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const emptyString = {
  schema: pvl.compile(pvl.literal('')),
  valid: [{ input: '', expected: { value: '' } }],
  invalid: [' ', 0, false, null, undefined].map((input): Row => ({
    input,
    expected: LITERAL_VALUE_FAILURE,
  })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

// No loose equality: `'42'` and `42n` aren't `42`.
export const number = {
  schema: pvl.compile(pvl.literal(42)),
  valid: [{ input: 42, expected: { value: 42 } }],
  invalid: [43, 41.999_999, '42', 42n, new Number(42), Number.NaN].map((input): Row => ({
    input,
    expected: LITERAL_VALUE_FAILURE,
  })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

// `Object.is` keeps `0` and `-0` apart, both ways.
export const zero = {
  schema: pvl.compile(pvl.literal(0)),
  valid: [{ input: 0, expected: { value: 0 } }],
  invalid: [-0, 0n, '0', false].map((input): Row => ({ input, expected: LITERAL_VALUE_FAILURE })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const negativeZero = {
  schema: pvl.compile(pvl.literal(-0)),
  valid: [{ input: -0, expected: { value: -0 } }],
  invalid: [0, '-0'].map((input): Row => ({ input, expected: LITERAL_VALUE_FAILURE })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

// `Object.is` matches `NaN` with itself.
export const notANumber = {
  schema: pvl.literal(Number.NaN),
  compiled: false,
  reason:
    "the compiler reads a factory's argument only as a literal written in place, and `NaN` has none, so `Number.NaN` is COMPILE_ARGUMENT_UNRESOLVABLE",
  valid: [{ input: Number.NaN, expected: { value: Number.NaN } }],
  invalid: [0, 'NaN', undefined].map((input): Row => ({ input, expected: LITERAL_VALUE_FAILURE })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const negativeNumber = {
  schema: pvl.compile(pvl.literal(-1.5)),
  valid: [{ input: -1.5, expected: { value: -1.5 } }],
  invalid: [1.5, '-1.5'].map((input): Row => ({ input, expected: LITERAL_VALUE_FAILURE })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const boolean = {
  schema: pvl.compile(pvl.literal(true)),
  valid: [{ input: true, expected: { value: true } }],
  invalid: [false, 'true', 1, new Boolean(true)].map((input): Row => ({
    input,
    expected: LITERAL_VALUE_FAILURE,
  })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const bigint = {
  schema: pvl.compile(pvl.literal(7n)),
  valid: [{ input: 7n, expected: { value: 7n } }],
  invalid: [7, '7', 8n, -7n].map((input): Row => ({ input, expected: LITERAL_VALUE_FAILURE })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.literal('OWNER')),
  valid: [{ input: 'OWNER', expected: { value: 'OWNER' } }],
  invalid: [
    {
      input: 'MEMBER',
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: 'Value does not match the literal', path: undefined },
        ],
      },
    },
  ],
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const factoryMessage = {
  schema: pvl.compile(pvl.literal('OWNER', { message: 'owners only' })),
  valid: [{ input: 'OWNER', expected: { value: 'OWNER' } }],
  invalid: [
    {
      input: 'MEMBER',
      expected: { issues: [{ code: 'INVALID_VALUE', message: 'owners only', path: undefined }] },
    },
  ],
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default.
export const emptyMessages = {
  schema: pvl.compile(pvl.literal('OWNER', { message: '' }).refine(() => false, { message: '' })),
  valid: [],
  invalid: [
    {
      input: 'MEMBER',
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.common.empty, path: undefined },
        ],
      },
    },
    {
      input: 'OWNER',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
  ],
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

// The predicate runs only after the literal check passes.
export const refine = {
  schema: pvl.compile(pvl.literal('OWNER').refine(() => false, { message: 'refused' })),
  valid: [],
  invalid: [
    {
      input: 'OWNER',
      expected: { issues: [{ code: 'CUSTOM', message: 'refused', path: undefined }] },
    },
    { input: 'MEMBER', expected: LITERAL_VALUE_FAILURE },
  ],
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const transform = {
  schema: pvl.compile(pvl.literal('OWNER').transform((value) => value.toLowerCase())),
  valid: [{ input: 'OWNER', expected: { value: 'owner' } }],
  invalid: [{ input: 'owner', expected: LITERAL_VALUE_FAILURE }],
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

// `.coerce()` converts as the literal's own primitive does, then the literal check decides.
export const coerceString = {
  schema: pvl.compile(pvl.literal('42').coerce()),
  valid: [
    { input: '42', expected: { value: '42' } },
    { input: 42, expected: { value: '42' } },
    { input: 42n, expected: { value: '42' } },
  ],
  invalid: [43, undefined].map((input): Row => ({ input, expected: LITERAL_VALUE_FAILURE })),
  arbitrary: LITERAL_ARBITRARY,
  mayThrow: "`String()` throws on an object it can't convert, such as a null-prototype one",
} satisfies Case;

export const coerceNumber = {
  schema: pvl.compile(pvl.literal(42).coerce()),
  valid: [
    { input: '42', expected: { value: 42 } },
    { input: ' 42 ', expected: { value: 42 } },
    { input: 42, expected: { value: 42 } },
  ],
  invalid: ['43', 42n, null].map((input): Row => ({ input, expected: LITERAL_VALUE_FAILURE })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const coerceBoolean = {
  schema: pvl.compile(pvl.literal(true).coerce()),
  valid: [
    { input: 'false', expected: { value: true } },
    { input: 1, expected: { value: true } },
    { input: 1n, expected: { value: true } },
  ],
  invalid: ['', 0, null, {}].map((input): Row => ({ input, expected: LITERAL_VALUE_FAILURE })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const coerceBigint = {
  schema: pvl.compile(pvl.literal(7n).coerce()),
  valid: [
    { input: '7', expected: { value: 7n } },
    { input: 7, expected: { value: 7n } },
  ],
  invalid: ['7.5', 7.5, true].map((input): Row => ({ input, expected: LITERAL_VALUE_FAILURE })),
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.literal('OWNER').optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 'OWNER', expected: { value: 'OWNER' } },
  ],
  invalid: [{ input: null, expected: LITERAL_VALUE_FAILURE }],
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.literal('OWNER').nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: 'OWNER', expected: { value: 'OWNER' } },
  ],
  invalid: [{ input: undefined, expected: LITERAL_VALUE_FAILURE }],
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;

export const withDefault = {
  schema: pvl.compile(pvl.literal('OWNER').default('OWNER')),
  valid: [
    { input: undefined, expected: { value: 'OWNER' } },
    { input: 'OWNER', expected: { value: 'OWNER' } },
  ],
  invalid: [{ input: null, expected: LITERAL_VALUE_FAILURE }],
  arbitrary: LITERAL_ARBITRARY,
} satisfies Case;
