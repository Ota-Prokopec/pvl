// The compiler's differential cases whose root is a non-composite Schema
// other than a string, each with the generated inputs it was diffed on: a
// root of every kind, and the Modifiers they chain there. Each type's own
// module holds its full coverage; this one keeps the differential set whole.
// Only the type modules spell a default message out; these rows read it from
// `DEFAULT_MESSAGES`.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import { ANY_INPUT, COMPOSITE_INPUT } from './consts.js';
import type { Case } from './types.js';

// A call the compiler can't evaluate, so its result is emitted as a Runtime Argument.
const getMessage = (): string => 'from a call';

export const rootNumber = {
  schema: pvl.compile(pvl.number().int({ message: 'whole' }).min(0).max(120)),
  valid: [
    { input: 0, expected: { value: 0 } },
    { input: 120, expected: { value: 120 } },
  ],
  invalid: [
    {
      input: -1,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        ],
      },
    },
    {
      input: 120.5,
      expected: {
        issues: [
          { code: 'NOT_INTEGER', message: 'whole', path: undefined },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: undefined },
        ],
      },
    },
  ],
  arbitrary: fc.oneof(fc.double({ min: -2, max: 122 }), ANY_INPUT),
} satisfies Case;

export const rootBoolean = {
  schema: pvl.compile(pvl.boolean()),
  valid: [
    { input: true, expected: { value: true } },
    { input: false, expected: { value: false } },
  ],
  invalid: [
    {
      input: 0,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.booleanSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const rootBigint = {
  schema: pvl.compile(pvl.bigint().min(1n).max(100n)),
  valid: [
    { input: 1n, expected: { value: 1n } },
    { input: 100n, expected: { value: 100n } },
  ],
  invalid: [
    {
      input: 0n,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.bigintSchema.min, path: undefined },
        ],
      },
    },
    {
      input: 101n,
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.bigintSchema.max, path: undefined }],
      },
    },
    {
      input: 1,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.bigintSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: fc.oneof(fc.bigInt({ min: -2n, max: 102n }), ANY_INPUT),
} satisfies Case;

export const rootSymbol = {
  schema: pvl.compile(pvl.symbol()),
  valid: [{ input: Symbol.iterator, expected: { value: Symbol.iterator } }],
  invalid: [
    {
      input: 'Symbol(a)',
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.symbolSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const rootDate = {
  schema: pvl.compile(pvl.date()),
  valid: [{ input: new Date(0), expected: { value: new Date(0) } }],
  invalid: [
    {
      input: 0,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.dateSchema.type, path: undefined },
        ],
      },
    },
    {
      input: new Date(Number.NaN),
      expected: {
        issues: [
          {
            code: 'INVALID_VALUE',
            message: DEFAULT_MESSAGES.dateSchema.invalidDate,
            path: undefined,
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A date's factory `{ message }` replaces both its own checks' messages.
export const rootDateMessage = {
  schema: pvl.compile(pvl.date({ message: getMessage() }).coerce().optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 0, expected: { value: new Date(0) } },
  ],
  invalid: [
    {
      input: 'x',
      expected: { issues: [{ code: 'INVALID_VALUE', message: 'from a call', path: undefined }] },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const rootFunction = {
  schema: pvl.compile(pvl.function()),
  valid: [{ input: getMessage, expected: { value: getMessage } }],
  invalid: [
    {
      input: {},
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.functionSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const rootRegexp = {
  schema: pvl.compile(pvl.regexp()),
  valid: [{ input: /a/u, expected: { value: /a/u } }],
  invalid: [
    {
      input: 'a',
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.regexpSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const rootInstance = {
  schema: pvl.compile(pvl.instance(Error)),
  valid: [{ input: new TypeError('e'), expected: { value: new TypeError('e') } }],
  invalid: [
    {
      input: { message: 'e' },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.instanceSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const rootNever = {
  schema: pvl.compile(pvl.never()),
  valid: [],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.neverSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const rootLiteral = {
  schema: pvl.compile(pvl.literal('user')),
  valid: [{ input: 'user', expected: { value: 'user' } }],
  invalid: [
    {
      input: 'User',
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constant('user'), ANY_INPUT),
} satisfies Case;

export const rootEnum = {
  schema: pvl.compile(pvl.enum({ A: 'a', B: 1 })),
  valid: [
    { input: 'a', expected: { value: 'a' } },
    { input: 1, expected: { value: 1 } },
  ],
  invalid: [
    {
      input: 'A',
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.enumSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constantFrom('a', 1, 'A'), ANY_INPUT),
} satisfies Case;

export const nullableNumber = {
  schema: pvl.compile(pvl.number().min(0).nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: 0, expected: { value: 0 } },
  ],
  invalid: [
    {
      input: -1,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const coercedNumber = {
  schema: pvl.compile(pvl.number().coerce().min(0)),
  valid: [{ input: '1', expected: { value: 1 } }],
  invalid: [
    {
      input: '-1',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const optionalThenCoercedBigint = {
  schema: pvl.compile(pvl.bigint().optional().coerce()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: '2', expected: { value: 2n } },
  ],
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const defaultedEnum = {
  schema: pvl.compile(pvl.enum(['A', 'B']).default('B')),
  valid: [{ input: undefined, expected: { value: 'B' } }],
  invalid: [
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.enumSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const defaultedLiteral = {
  schema: pvl.compile(pvl.literal(1n).default(1n)),
  valid: [{ input: undefined, expected: { value: 1n } }],
  invalid: [
    {
      input: 1,
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A literal factory's `{ message }` read from a call.
export const literalFactoryMessage = {
  schema: pvl.compile(pvl.literal(1n, { message: getMessage() }).coerce().optional()),
  valid: [
    { input: '1', expected: { value: 1n } },
    { input: undefined, expected: { value: undefined } },
  ],
  invalid: [
    {
      input: '2',
      expected: { issues: [{ code: 'INVALID_VALUE', message: 'from a call', path: undefined }] },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// `pvl.any()` has no base check, so it accepts every value as it is.
export const rootAny = {
  schema: pvl.compile(pvl.any()),
  valid: [undefined, null, 'a', 1n].map((input) => ({ input, expected: { value: input } })),
  invalid: [],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const narrowedAny = {
  schema: pvl.compile(
    pvl
      .any()
      .refine((value): value is string => typeof value === 'string')
      .refine((value) => value !== 'user')
      .optional(),
  ),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 'a', expected: { value: 'a' } },
  ],
  invalid: [
    {
      input: 1,
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
    {
      input: 'user',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constant('user'), ANY_INPUT),
} satisfies Case;
