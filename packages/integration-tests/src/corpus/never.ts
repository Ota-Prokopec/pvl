// The `pvl.never()` cases of the case corpus: a type check every value fails,
// the `undefined` and `null` Schemas its Modifiers make of it, and the
// wrong-values checklist. Only `defaultMessageWording` spells a default
// message out.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  NEVER_TYPE_FAILURE,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  OTHER_PRIMITIVE_INPUTS,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

export const plain = {
  schema: pvl.compile(pvl.never()),
  valid: [],
  invalid: [
    ...ABSENT_INPUTS,
    ...STRING_INPUTS,
    ...NUMBER_INPUTS,
    ...OTHER_PRIMITIVE_INPUTS,
    ...OBJECT_INPUTS,
  ].map((input): Row => ({ input, expected: NEVER_TYPE_FAILURE })),
  arbitrary: ANY_INPUT,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.never()),
  valid: [],
  invalid: [
    {
      input: 'x',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected never', path: undefined }] },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A factory's `{ message }` replaces its type check's message, and a value a Modifier short-circuits past still passes.
export const factoryMessage = {
  schema: pvl.compile(pvl.never({ message: 'leave it empty' }).optional()),
  valid: [{ input: undefined, expected: { value: undefined } }],
  invalid: [
    {
      input: 'x',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'leave it empty', path: undefined }] },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const emptyMessage = {
  schema: pvl.compile(pvl.never({ message: '' })),
  valid: [],
  invalid: [
    {
      input: 'x',
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// `.optional()` makes it the Schema of `undefined` alone.
export const optional = {
  schema: pvl.compile(pvl.never().optional()),
  valid: [{ input: undefined, expected: { value: undefined } }],
  invalid: [null, '', 0, false, {}].map((input): Row => ({ input, expected: NEVER_TYPE_FAILURE })),
  arbitrary: ANY_INPUT,
} satisfies Case;

// `.nullable()` makes it the Schema of `null` alone.
export const nullable = {
  schema: pvl.compile(pvl.never().nullable()),
  valid: [{ input: null, expected: { value: null } }],
  invalid: [undefined, 0, Number.NaN, []].map((input): Row => ({
    input,
    expected: NEVER_TYPE_FAILURE,
  })),
  arbitrary: ANY_INPUT,
} satisfies Case;

export const optionalNullable = {
  schema: pvl.compile(pvl.never().optional().nullable()),
  valid: [undefined, null].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [false, ''].map((input): Row => ({ input, expected: NEVER_TYPE_FAILURE })),
  arbitrary: ANY_INPUT,
} satisfies Case;

// The default is validated, so it fails too.
export const withDefault = {
  schema: pvl.compile(pvl.never().default('x' as never)),
  valid: [],
  invalid: [undefined, 'x'].map((input): Row => ({ input, expected: NEVER_TYPE_FAILURE })),
  arbitrary: ANY_INPUT,
} satisfies Case;

// The predicate never runs: not on a rejected value, nor on one `.nullable()` accepted.
export const refine = {
  schema: pvl.compile(
    pvl
      .never()
      .nullable()
      .refine(() => {
        throw new Error('the predicate ran');
      }),
  ),
  valid: [{ input: null, expected: { value: null } }],
  invalid: [{ input: 1, expected: NEVER_TYPE_FAILURE }],
  arbitrary: ANY_INPUT,
} satisfies Case;

// The transform runs on the value `.optional()` accepted, and never on a rejected one.
export const transform = {
  schema: pvl.compile(
    pvl
      .never()
      .optional()
      .transform((value) => value ?? 'absent'),
  ),
  valid: [{ input: undefined, expected: { value: 'absent' } }],
  invalid: [{ input: 'x', expected: NEVER_TYPE_FAILURE }],
  arbitrary: ANY_INPUT,
} satisfies Case;
