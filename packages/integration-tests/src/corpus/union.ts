// The `pvl.union()` cases of the case corpus: every member tried in order,
// INVALID_UNION followed by every member's own rejection, the union's
// Modifiers, nested Issue paths and the wrong-values checklist. Only
// `defaultMessageWording` spells a default message out; every other row
// reads it from `DEFAULT_MESSAGES`. The compiler can't compile a union yet,
// so no case is wrapped in `pvl.compile(...)`.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import { ANY_INPUT, COMPOSITE_INPUT, CYCLIC_OBJECT } from './consts.js';
import type { Case, Row } from './types.js';

const REASON = 'pvl compile reports UNSUPPORTED_SCHEMA for a union' as const;

export const members = {
  schema: pvl.union([pvl.string(), pvl.number(), pvl.boolean()]),
  valid: ['hello', '', 'žluť 😀', 42, -0, Number.POSITIVE_INFINITY, true, false].map(
    (input): Row => ({ input, expected: { value: input } }),
  ),
  invalid: [
    undefined,
    null,
    Number.NaN,
    1n,
    Symbol('member'),
    {},
    { nope: true },
    [],
    new Date(0),
    new Set(['a']),
    CYCLIC_OBJECT,
    new (class User {})(),
  ].map((input): Row => ({
    input,
    expected: {
      issues: [
        { code: 'INVALID_UNION', message: DEFAULT_MESSAGES.unionSchema.type, path: undefined },
        { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: undefined },
        { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.booleanSchema.type, path: undefined },
      ],
    },
  })),
  arbitrary: ANY_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

// The few rows that pin the default message's literal wording.
export const defaultMessageWording = {
  schema: pvl.union([pvl.string(), pvl.number()]),
  valid: [{ input: 'a', expected: { value: 'a' } }],
  invalid: [
    {
      input: true,
      expected: {
        issues: [
          { code: 'INVALID_UNION', message: 'Value matches no union member', path: undefined },
          { code: 'INVALID_TYPE', message: 'Expected string', path: undefined },
          { code: 'INVALID_TYPE', message: 'Expected number', path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

// A union's `{ message }` replaces INVALID_UNION's, and each member keeps its own.
export const factoryMessage = {
  schema: pvl.union([pvl.string(), pvl.number({ message: 'not a number' })], {
    message: 'text or a number',
  }),
  valid: [{ input: 1, expected: { value: 1 } }],
  invalid: [
    {
      input: true,
      expected: {
        issues: [
          { code: 'INVALID_UNION', message: 'text or a number', path: undefined },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
          { code: 'INVALID_TYPE', message: 'not a number', path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

export const emptyMessage = {
  schema: pvl.union([pvl.string()], { message: '' }),
  valid: [{ input: '', expected: { value: '' } }],
  invalid: [
    {
      input: 1,
      expected: {
        issues: [
          { code: 'INVALID_UNION', message: DEFAULT_MESSAGES.common.empty, path: undefined },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

// Every member is tried in turn, not dispatched on a discriminant, and the
// first to accept builds the output.
export const objectMembers = {
  schema: pvl.union([
    pvl.object({ kind: pvl.literal('a'), value: pvl.string() }),
    pvl.object({ kind: pvl.literal('b'), value: pvl.number() }).passthrough(),
  ]),
  valid: [
    {
      input: { kind: 'a', value: 'hi', extra: 1 },
      expected: { value: { kind: 'a', value: 'hi' } },
    },
    {
      input: { kind: 'b', value: 1, extra: 1 },
      expected: { value: { kind: 'b', value: 1, extra: 1 } },
    },
  ],
  invalid: [
    {
      input: { kind: 'b', value: 'wrong type' },
      expected: {
        issues: [
          { code: 'INVALID_UNION', message: DEFAULT_MESSAGES.unionSchema.type, path: undefined },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: ['kind'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: ['value'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

// A Set or a Map is a member like any other.
export const collectionMembers = {
  schema: pvl.union([pvl.string(), pvl.set(pvl.string()), pvl.map(pvl.string(), pvl.number())]),
  valid: [
    { input: new Set(['a']), expected: { value: new Set(['a']) } },
    { input: new Map([['a', 1]]), expected: { value: new Map([['a', 1]]) } },
  ],
  invalid: [
    {
      input: new Set([1]),
      expected: {
        issues: [
          { code: 'INVALID_UNION', message: DEFAULT_MESSAGES.unionSchema.type, path: undefined },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [0] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.mapSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

// A member's own `.coerce()` applies during that member's attempt only.
export const memberCoerce = {
  schema: pvl.union([pvl.boolean(), pvl.number().coerce()]),
  valid: [
    { input: true, expected: { value: true } },
    { input: '42', expected: { value: 42 } },
  ],
  invalid: [
    {
      input: 'x',
      expected: {
        issues: [
          { code: 'INVALID_UNION', message: DEFAULT_MESSAGES.unionSchema.type, path: undefined },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.booleanSchema.type, path: undefined },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

export const optional = {
  schema: pvl.union([pvl.string(), pvl.number()]).optional(),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 1, expected: { value: 1 } },
  ],
  invalid: [
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_UNION', message: DEFAULT_MESSAGES.unionSchema.type, path: undefined },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

export const nullable = {
  schema: pvl.union([pvl.string(), pvl.number()]).nullable(),
  valid: [
    { input: null, expected: { value: null } },
    { input: 'a', expected: { value: 'a' } },
  ],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'INVALID_UNION', message: DEFAULT_MESSAGES.unionSchema.type, path: undefined },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

// `.refine()` runs once a member accepted the value, and `.transform()` on its output.
export const refineThenTransform = {
  schema: pvl
    .union([pvl.string(), pvl.number()])
    .refine((value) => value !== 'forbidden', { message: 'value is forbidden' })
    .transform((value) => String(value)),
  valid: [
    { input: 42, expected: { value: '42' } },
    { input: 'ok', expected: { value: 'ok' } },
  ],
  invalid: [
    {
      input: 'forbidden',
      expected: { issues: [{ code: 'CUSTOM', message: 'value is forbidden', path: undefined }] },
    },
  ],
  arbitrary: ANY_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

// A transformed Schema is a member as it is a field or an element, its Output taking the value's place.
export const transformedMember = {
  schema: pvl.object({
    name: pvl.string().transform((value) => value.length),
    tags: pvl.array(pvl.string().transform((value) => value.length)),
    id: pvl.union([pvl.string().transform((value) => value.length)]),
  }),
  valid: [
    {
      input: { name: 'Ada', tags: ['a', 'bc'], id: 'x' },
      expected: { value: { name: 3, tags: [1, 2], id: 1 } },
    },
  ],
  invalid: [
    {
      input: { name: 'Ada', tags: [], id: 1 },
      expected: {
        issues: [
          { code: 'INVALID_UNION', message: DEFAULT_MESSAGES.unionSchema.type, path: ['id'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['id'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

// `.default()` is validated against the members and by a `.refine()` chained before it.
export const defaulted = {
  schema: pvl.union([pvl.string(), pvl.number()]).default(0),
  valid: [
    { input: undefined, expected: { value: 0 } },
    { input: 'a', expected: { value: 'a' } },
  ],
  invalid: [],
  arbitrary: ANY_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

export const refinedDefault = {
  schema: pvl
    .union([pvl.string(), pvl.number()])
    .refine((value) => value !== 0)
    .default(0),
  valid: [{ input: 1, expected: { value: 1 } }],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;

// Every collected rejection is pathed to the field or index the union occupies.
export const nested = {
  schema: pvl.object({
    id: pvl.union([pvl.string(), pvl.number()]),
    list: pvl.array(pvl.union([pvl.literal('a'), pvl.object({ name: pvl.string() })])).optional(),
  }),
  valid: [
    {
      input: { id: 1, list: ['a', { name: 'b', extra: 1 }] },
      expected: { value: { id: 1, list: ['a', { name: 'b' }] } },
    },
  ],
  invalid: [
    {
      input: { id: true, list: [{ name: 1 }] },
      expected: {
        issues: [
          { code: 'INVALID_UNION', message: DEFAULT_MESSAGES.unionSchema.type, path: ['id'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['id'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: ['id'] },
          {
            code: 'INVALID_UNION',
            message: DEFAULT_MESSAGES.unionSchema.type,
            path: ['list', 0],
          },
          {
            code: 'INVALID_VALUE',
            message: DEFAULT_MESSAGES.literalSchema.type,
            path: ['list', 0],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['list', 0, 'name'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
  compiled: false,
  reason: REASON,
} satisfies Case;
