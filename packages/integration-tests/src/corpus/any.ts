// The `pvl.any()` cases of the case corpus: no type check, so every value of
// the wrong-values checklist comes back as it is, and every Modifier, a
// `.refine()` being the only way it rejects anything.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  CYCLIC_OBJECT,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  OTHER_PRIMITIVE_INPUTS,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

type User = { name: string };

const isUser = (value: unknown): value is User =>
  typeof value === 'object' && value !== null && typeof Reflect.get(value, 'name') === 'string';

// N/A: the wrong-values checklist as rejected input, because `pvl.any()` has no check to fail.
export const plain = {
  schema: pvl.compile(pvl.any()),
  valid: [
    ...ABSENT_INPUTS,
    ...STRING_INPUTS,
    ...NUMBER_INPUTS,
    ...OTHER_PRIMITIVE_INPUTS,
    ...OBJECT_INPUTS,
    (): number => 1,
    new Date(Number.NaN),
  ].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const optionalNullable = {
  schema: pvl.compile(pvl.any().optional().nullable()),
  valid: [undefined, null, 'text'].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

// `.default()` replaces only `undefined`, and a `.refine()` after it checks the default.
export const withDefault = {
  schema: pvl.compile(
    pvl
      .any()
      .default('fallback')
      .refine((value) => value !== 0),
  ),
  valid: [
    { input: undefined, expected: { value: 'fallback' } },
    { input: null, expected: { value: null } },
  ],
  invalid: [
    {
      input: 0,
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const invalidDefault = {
  schema: pvl.compile(
    pvl
      .any()
      .default('fallback')
      .refine((value) => typeof value === 'number', { message: 'a number' }),
  ),
  valid: [{ input: 1, expected: { value: 1 } }],
  invalid: [
    {
      input: undefined,
      expected: { issues: [{ code: 'CUSTOM', message: 'a number', path: undefined }] },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// The `.refine()` Issue is the only one, and its predicate sees `undefined` and `null` too.
export const refine = {
  schema: pvl.compile(pvl.any().refine(isUser, { message: 'must be a user' })),
  valid: [{ input: { name: 'a' }, expected: { value: { name: 'a' } } }],
  invalid: [{ name: 1 }, 'a', undefined, null, CYCLIC_OBJECT].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'CUSTOM', message: 'must be a user', path: undefined }] },
  })),
  arbitrary: ANY_INPUT,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default.
export const emptyMessage = {
  schema: pvl.compile(pvl.any().refine((value) => value !== null, { message: '' })),
  valid: [{ input: undefined, expected: { value: undefined } }],
  invalid: [
    {
      input: null,
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A value `.optional()` accepted never reaches the predicate.
export const optionalThenRefine = {
  schema: pvl.compile(
    pvl
      .any()
      .optional()
      .refine(() => {
        throw new Error('the predicate ran');
      }),
  ),
  valid: [{ input: undefined, expected: { value: undefined } }],
  invalid: [],
} satisfies Case;

export const transform = {
  schema: pvl.compile(pvl.any().transform((value) => typeof value)),
  valid: [
    { input: 1n, expected: { value: 'bigint' } },
    { input: undefined, expected: { value: 'undefined' } },
    { input: null, expected: { value: 'object' } },
  ],
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A failed `.refine()` skips the transform.
export const refineThenTransform = {
  schema: pvl.compile(
    pvl
      .any()
      .refine(isUser)
      .transform((value) => value.name),
  ),
  valid: [{ input: { name: 'ada' }, expected: { value: 'ada' } }],
  invalid: [
    {
      input: 'ada',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;
