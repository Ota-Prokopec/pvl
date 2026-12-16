// The `pvl.regexp()` cases of the case corpus: the type check, recognising a
// RegExp by its internal slot, every Modifier, and the wrong-values
// checklist. Only `defaultMessageWording` spells a default message out.
import * as vm from 'node:vm';
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  OTHER_PRIMITIVE_INPUTS,
  REGEXP_TYPE_FAILURE,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

const DIGITS = /\d+/u;

/** RegExps of every flag, with look-alikes and any other value mixed in. */
const REGEXP_ARBITRARY = fc.oneof(
  fc.constantFrom('', 'g', 'u', 'gimsuy').map((flags) => new RegExp('a', flags)),
  fc.constantFrom(DIGITS, '\\d+', Object.create(RegExp.prototype) as object),
  ANY_INPUT,
);

/** A RegExp subclass, still holding RegExp's internal slot. */
class Pattern extends RegExp {}

// The same RegExp comes back, one from another realm or a subclass included; a look-alike without the internal slot fails.
export const plain = {
  schema: pvl.compile(pvl.regexp()),
  valid: [
    DIGITS,
    /(?:)/u,
    new RegExp('ž😀', 'gu'),
    new Pattern('a'),
    RegExp.prototype,
    vm.runInNewContext('/a/g'),
  ].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    ...ABSENT_INPUTS,
    ...NUMBER_INPUTS,
    ...STRING_INPUTS,
    '/a/',
    ...OTHER_PRIMITIVE_INPUTS,
    ...OBJECT_INPUTS,
    { [Symbol.match]: true, source: 'a' },
    Object.create(RegExp.prototype) as object,
    new Proxy(/a/u, {}),
  ].map((input): Row => ({ input, expected: REGEXP_TYPE_FAILURE })),
  arbitrary: REGEXP_ARBITRARY,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.regexp()),
  valid: [{ input: DIGITS, expected: { value: DIGITS } }],
  invalid: [
    {
      input: '\\d+',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected regexp', path: undefined }] },
    },
  ],
  arbitrary: REGEXP_ARBITRARY,
} satisfies Case;

export const factoryMessage = {
  schema: pvl.compile(pvl.regexp({ message: 'not a pattern' })),
  valid: [{ input: DIGITS, expected: { value: DIGITS } }],
  invalid: [
    {
      input: '\\d+',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'not a pattern', path: undefined }] },
    },
  ],
  arbitrary: REGEXP_ARBITRARY,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default.
export const emptyMessages = {
  schema: pvl.compile(pvl.regexp({ message: '' }).refine((value) => value.global, { message: '' })),
  valid: [{ input: /a/gu, expected: { value: /a/gu } }],
  invalid: [
    {
      input: 'a',
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
    {
      input: DIGITS,
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
  ],
  arbitrary: REGEXP_ARBITRARY,
} satisfies Case;

// The predicate runs only on a RegExp.
export const refine = {
  schema: pvl.compile(
    pvl.regexp().refine((value) => value.flags.includes('g'), { message: 'must be global' }),
  ),
  valid: [{ input: /a/gu, expected: { value: /a/gu } }],
  invalid: [
    {
      input: DIGITS,
      expected: { issues: [{ code: 'CUSTOM', message: 'must be global', path: undefined }] },
    },
    { input: 'a', expected: REGEXP_TYPE_FAILURE },
  ],
  arbitrary: REGEXP_ARBITRARY,
} satisfies Case;

export const transform = {
  schema: pvl.compile(pvl.regexp().transform((value) => value.source)),
  valid: [{ input: DIGITS, expected: { value: '\\d+' } }],
  invalid: [{ input: 'a', expected: REGEXP_TYPE_FAILURE }],
  arbitrary: REGEXP_ARBITRARY,
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.regexp().optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: DIGITS, expected: { value: DIGITS } },
  ],
  invalid: [{ input: null, expected: REGEXP_TYPE_FAILURE }],
  arbitrary: REGEXP_ARBITRARY,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.regexp().nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: DIGITS, expected: { value: DIGITS } },
  ],
  invalid: [{ input: undefined, expected: REGEXP_TYPE_FAILURE }],
  arbitrary: REGEXP_ARBITRARY,
} satisfies Case;

// `.default()` replaces `undefined` and leaves a given RegExp alone.
export const withDefault = {
  schema: pvl.compile(pvl.regexp().default(DIGITS)),
  valid: [
    { input: undefined, expected: { value: DIGITS } },
    { input: /a/u, expected: { value: /a/u } },
  ],
  invalid: [{ input: null, expected: REGEXP_TYPE_FAILURE }],
  arbitrary: REGEXP_ARBITRARY,
} satisfies Case;
