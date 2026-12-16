// The `pvl.boolean()` cases of the case corpus: the type check, every
// Modifier, and the wrong-values checklist. Only `defaultMessageWording`
// spells a default message out.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  BOOLEAN_TYPE_FAILURE,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

/** Booleans and the values `.coerce()` converts, with any other value mixed in. */
const BOOLEAN_ARBITRARY = fc.oneof(
  fc.boolean(),
  fc.constantFrom('', 'false', '0', 0, -0, Number.NaN, 0n, 1n),
  ANY_INPUT,
);

export const plain = {
  schema: pvl.compile(pvl.boolean()),
  valid: [true, false].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    ...ABSENT_INPUTS,
    ...NUMBER_INPUTS,
    ...STRING_INPUTS,
    'true',
    'false',
    1n,
    0n,
    Symbol('text'),
    ...OBJECT_INPUTS,
    new Boolean(true),
  ].map((input): Row => ({ input, expected: BOOLEAN_TYPE_FAILURE })),
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.boolean().refine((value) => value)),
  valid: [{ input: true, expected: { value: true } }],
  invalid: [
    {
      input: 'true',
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: 'Expected boolean', path: undefined }],
      },
    },
    {
      input: false,
      expected: { issues: [{ code: 'CUSTOM', message: 'Invalid type', path: undefined }] },
    },
  ],
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

export const factoryMessage = {
  schema: pvl.compile(pvl.boolean({ message: 'tick or untick' })),
  valid: [{ input: false, expected: { value: false } }],
  invalid: [
    {
      input: 'false',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'tick or untick', path: undefined }] },
    },
  ],
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default.
export const emptyMessages = {
  schema: pvl.compile(pvl.boolean({ message: '' }).refine((value) => value, { message: '' })),
  valid: [{ input: true, expected: { value: true } }],
  invalid: [
    {
      input: 1,
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
    {
      input: false,
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
  ],
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

// The predicate runs only on a boolean.
export const refine = {
  schema: pvl.compile(pvl.boolean().refine((value) => value, { message: 'must be true' })),
  valid: [{ input: true, expected: { value: true } }],
  invalid: [
    {
      input: false,
      expected: { issues: [{ code: 'CUSTOM', message: 'must be true', path: undefined }] },
    },
    { input: 'x', expected: BOOLEAN_TYPE_FAILURE },
  ],
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

export const transform = {
  schema: pvl.compile(pvl.boolean().transform((value) => (value ? 1 : 0))),
  valid: [
    { input: true, expected: { value: 1 } },
    { input: false, expected: { value: 0 } },
  ],
  invalid: [{ input: 1, expected: BOOLEAN_TYPE_FAILURE }],
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

// Strings, numbers and bigints become their truthiness, so `'false'` is `true`; anything else is left for the type check.
export const coerce = {
  schema: pvl.compile(pvl.boolean().coerce()),
  valid: [
    { input: 'hello', expected: { value: true } },
    { input: 'false', expected: { value: true } },
    { input: '0', expected: { value: true } },
    { input: '', expected: { value: false } },
    { input: 0, expected: { value: false } },
    { input: -0, expected: { value: false } },
    { input: Number.NaN, expected: { value: false } },
    { input: Number.NEGATIVE_INFINITY, expected: { value: true } },
    { input: 0n, expected: { value: false } },
    { input: 2n, expected: { value: true } },
    { input: true, expected: { value: true } },
  ],
  invalid: [undefined, null, {}, [], Symbol('a')].map((input): Row => ({
    input,
    expected: BOOLEAN_TYPE_FAILURE,
  })),
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

// `.coerce()` runs before the type check wherever it is chained.
export const refineThenCoerce = {
  schema: pvl.compile(
    pvl
      .boolean()
      .refine((value) => value, { message: 'must be true' })
      .coerce(),
  ),
  valid: [{ input: 1, expected: { value: true } }],
  invalid: [
    {
      input: '',
      expected: { issues: [{ code: 'CUSTOM', message: 'must be true', path: undefined }] },
    },
  ],
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

// `.optional()` chained before `.coerce()` keeps `undefined` from the conversion.
export const optionalThenCoerce = {
  schema: pvl.compile(pvl.boolean().optional().coerce()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 'no', expected: { value: true } },
  ],
  invalid: [{ input: null, expected: BOOLEAN_TYPE_FAILURE }],
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.boolean().optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: false, expected: { value: false } },
  ],
  invalid: [
    { input: null, expected: BOOLEAN_TYPE_FAILURE },
    { input: 'x', expected: BOOLEAN_TYPE_FAILURE },
  ],
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.boolean().nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: true, expected: { value: true } },
  ],
  invalid: [
    { input: undefined, expected: BOOLEAN_TYPE_FAILURE },
    { input: 'x', expected: BOOLEAN_TYPE_FAILURE },
  ],
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;

// `.default()` replaces `undefined`, and the value is then validated.
export const withDefault = {
  schema: pvl.compile(
    pvl
      .boolean()
      .default(false)
      .refine((value) => value, { message: 'must be true' }),
  ),
  valid: [{ input: true, expected: { value: true } }],
  invalid: [
    {
      input: undefined,
      expected: { issues: [{ code: 'CUSTOM', message: 'must be true', path: undefined }] },
    },
    { input: null, expected: BOOLEAN_TYPE_FAILURE },
  ],
  arbitrary: BOOLEAN_ARBITRARY,
} satisfies Case;
