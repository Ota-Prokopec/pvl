// The `pvl.symbol()` cases of the case corpus: the type check, every
// Modifier, and the wrong-values checklist. Only `defaultMessageWording`
// spells a default message out.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  STRING_INPUTS,
  SYMBOL_TYPE_FAILURE,
} from './consts.js';
import type { Case, Row } from './types.js';
// Registered, so a Schema here and its mirror's copy capture the same symbol.
// Registered, so the case module and its mirror, which a Schema here captures it in, share it.
const TAG = Symbol.for('tag');

/** Unique, registered and well-known symbols, with any other value mixed in. */
const SYMBOL_ARBITRARY = fc.oneof(
  fc.string().map((description) => Symbol(description)),
  fc.constantFrom(TAG, Symbol.iterator, Symbol.for('app.tag'), Symbol()),
  ANY_INPUT,
);

// The same symbol comes back.
export const plain = {
  schema: pvl.compile(pvl.symbol()),
  valid: [TAG, Symbol('tag'), Symbol(), Symbol(''), Symbol.iterator].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [
    ...ABSENT_INPUTS,
    ...NUMBER_INPUTS,
    ...STRING_INPUTS,
    'Symbol(tag)',
    1n,
    true,
    false,
    ...OBJECT_INPUTS,
    { description: 'tag' },
    // A boxed symbol. Vitest names a row by printing its input, which converts one to a string and throws, unless it has its own `Symbol.toPrimitive`.
    Object.defineProperty(Object(TAG) as object, Symbol.toPrimitive, {
      value: (): string => 'Object(TAG)',
    }),
  ].map((input): Row => ({ input, expected: SYMBOL_TYPE_FAILURE })),
  arbitrary: SYMBOL_ARBITRARY,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.symbol()),
  valid: [{ input: TAG, expected: { value: TAG } }],
  invalid: [
    {
      input: 'tag',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected symbol', path: undefined }] },
    },
  ],
  arbitrary: SYMBOL_ARBITRARY,
} satisfies Case;

export const factoryMessage = {
  schema: pvl.compile(pvl.symbol({ message: 'not a symbol' })),
  valid: [{ input: TAG, expected: { value: TAG } }],
  invalid: [
    {
      input: 'tag',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'not a symbol', path: undefined }] },
    },
  ],
  arbitrary: SYMBOL_ARBITRARY,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default.
export const emptyMessages = {
  schema: pvl.compile(
    pvl.symbol({ message: '' }).refine((value) => value === TAG, { message: '' }),
  ),
  valid: [{ input: TAG, expected: { value: TAG } }],
  invalid: [
    {
      input: 'tag',
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
    {
      input: Symbol('tag'),
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
  ],
  arbitrary: SYMBOL_ARBITRARY,
} satisfies Case;

// `.refine()` narrows to one symbol, and runs only on a symbol.
export const refine = {
  schema: pvl.compile(
    pvl.symbol().refine((value) => value.description === 'tag', { message: 'must be the tag' }),
  ),
  valid: [TAG, Symbol('tag')].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    {
      input: Symbol('other'),
      expected: { issues: [{ code: 'CUSTOM', message: 'must be the tag', path: undefined }] },
    },
    {
      input: Symbol(),
      expected: { issues: [{ code: 'CUSTOM', message: 'must be the tag', path: undefined }] },
    },
    { input: 'tag', expected: SYMBOL_TYPE_FAILURE },
  ],
  arbitrary: SYMBOL_ARBITRARY,
} satisfies Case;

export const transform = {
  schema: pvl.compile(pvl.symbol().transform((value) => value.description)),
  valid: [
    { input: TAG, expected: { value: 'tag' } },
    { input: Symbol(), expected: { value: undefined } },
  ],
  invalid: [{ input: 'tag', expected: SYMBOL_TYPE_FAILURE }],
  arbitrary: SYMBOL_ARBITRARY,
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.symbol().optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: TAG, expected: { value: TAG } },
  ],
  invalid: [{ input: null, expected: SYMBOL_TYPE_FAILURE }],
  arbitrary: SYMBOL_ARBITRARY,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.symbol().nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: TAG, expected: { value: TAG } },
  ],
  invalid: [{ input: undefined, expected: SYMBOL_TYPE_FAILURE }],
  arbitrary: SYMBOL_ARBITRARY,
} satisfies Case;

// `.default()` replaces `undefined` and leaves a given symbol alone.
export const withDefault = {
  schema: pvl.compile(pvl.symbol().default(TAG)),
  valid: [
    { input: undefined, expected: { value: TAG } },
    { input: Symbol.iterator, expected: { value: Symbol.iterator } },
  ],
  invalid: [{ input: null, expected: SYMBOL_TYPE_FAILURE }],
  arbitrary: SYMBOL_ARBITRARY,
} satisfies Case;
