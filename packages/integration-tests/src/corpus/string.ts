// The `pvl.string()` cases of the case corpus: the type check, every
// Constraint at its exact boundaries, every Modifier, and the wrong-values
// checklist, plus the compiler's differential cases with a string root. Only
// `defaultMessageWording` spells a default message out; every other row reads
// it from `DEFAULT_MESSAGES`.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import { ANY_INPUT, CYCLIC_OBJECT } from './consts.js';
import type { Case, Row } from './types.js';

// What the differential cases read: a call the compiler can't evaluate, so it
// is emitted as a Runtime Argument, and the predicates they chain.
const LIMIT = Number('4');
const getMessage = (): string => 'from a call';
const isNotUser = (value: string): boolean => value !== 'user';
const isAhoj = (value: string): value is 'ahoj' => value === 'ahoj';
const hoistedBase = pvl.string().max(LIMIT + 1);
const SHORTEST = 2 as const;
// A Runtime Argument in the second declarator, which the compiler hoists by splitting it off.
const FIRST = 'a' as const,
  declaratorBase = pvl.string().max(LIMIT + 2);
// Methods read `this`, so the case shows a predicate and a transform are called unbound.
const unbound = {
  isThisUndefined(this: unknown): boolean {
    return this === undefined;
  },
  pairWithThis(this: unknown, value: string): [string, string] {
    return [value, typeof this];
  },
};

export const plain = {
  schema: pvl.compile(pvl.string()),
  valid: [
    'hello',
    '',
    ' ',
    'žluťoučký kůň 😀',
    'x'.repeat(100_000),
    '__proto__',
    'constructor',
    '1',
    'undefined',
  ].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    undefined,
    null,
    42,
    0,
    -0,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    1n,
    true,
    false,
    Symbol('text'),
    {},
    [],
    ['a'],
    new String('ab'),
    new Date(0),
    (): string => 'a',
    Object.create(null) as object,
    Object.freeze({ name: 'ada' }),
    CYCLIC_OBJECT,
    new (class User {})(),
  ].map((input): Row => ({
    input,
    expected: {
      issues: [
        { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
      ],
    },
  })),
  arbitrary: ANY_INPUT,
} satisfies Case;

// The few rows that pin each default message's literal wording.
export const defaultMessageWording = {
  schema: pvl.compile(
    pvl
      .string()
      .min(2)
      .max(3)
      .length(3)
      .refine((value) => value !== 'abc'),
  ),
  valid: [{ input: 'abd', expected: { value: 'abd' } }],
  invalid: [
    {
      input: 42,
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected string', path: undefined }] },
    },
    {
      input: 'a',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: 'String is too short', path: undefined },
          { code: 'INVALID_LENGTH', message: 'String has the wrong length', path: undefined },
        ],
      },
    },
    {
      input: 'abcd',
      expected: {
        issues: [
          { code: 'TOO_BIG', message: 'String is too long', path: undefined },
          { code: 'INVALID_LENGTH', message: 'String has the wrong length', path: undefined },
        ],
      },
    },
    {
      input: 'abc',
      expected: { issues: [{ code: 'CUSTOM', message: 'Invalid type', path: undefined }] },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A factory's `{ message }` replaces only its own type check's message.
export const factoryMessage = {
  schema: pvl.compile(pvl.string({ message: 'not text' }).min(3)),
  valid: [{ input: 'abc', expected: { value: 'abc' } }],
  invalid: [
    {
      input: 42,
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'not text', path: undefined }] },
    },
    {
      input: 'ab',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default, on the factory and on every Constraint.
export const emptyMessages = {
  schema: pvl.compile(
    pvl
      .string({ message: '' })
      .min(2, { message: '' })
      .max(3, { message: '' })
      .length(3, { message: '' })
      .refine((value) => value !== 'abc', { message: '' }),
  ),
  valid: [{ input: 'abd', expected: { value: 'abd' } }],
  invalid: [
    {
      input: null,
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
    {
      input: 'a',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.common.empty, path: undefined },
          { code: 'INVALID_LENGTH', message: DEFAULT_MESSAGES.common.empty, path: undefined },
        ],
      },
    },
    {
      input: 'abcd',
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.common.empty, path: undefined },
          { code: 'INVALID_LENGTH', message: DEFAULT_MESSAGES.common.empty, path: undefined },
        ],
      },
    },
    {
      input: 'abc',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// Lengths count UTF-16 code units, so an emoji is two.
export const min = {
  schema: pvl.compile(pvl.string().min(3)),
  valid: ['abc', 'abcd', 'a😀', 'x'.repeat(100_000)].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: ['ab', '', '😀'].map((input): Row => ({
    input,
    expected: {
      issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined }],
    },
  })),
  arbitrary: ANY_INPUT,
} satisfies Case;

export const minZero = {
  schema: pvl.compile(pvl.string().min(0)),
  valid: [{ input: '', expected: { value: '' } }],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const max = {
  schema: pvl.compile(pvl.string().max(3, { message: 'too long' })),
  valid: ['abc', 'ab', '', 'a😀'].map((input): Row => ({ input, expected: { value: input } })),
  invalid: ['abcd', 'ab😀', 'x'.repeat(100_000)].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'TOO_BIG', message: 'too long', path: undefined }] },
  })),
  arbitrary: ANY_INPUT,
} satisfies Case;

export const length = {
  schema: pvl.compile(pvl.string().length(2, { message: 'two characters' })),
  valid: ['ab', '😀', '  '].map((input): Row => ({ input, expected: { value: input } })),
  invalid: ['a', 'abc', ''].map((input): Row => ({
    input,
    expected: { issues: [{ code: 'INVALID_LENGTH', message: 'two characters', path: undefined }] },
  })),
  arbitrary: ANY_INPUT,
} satisfies Case;

// Every failing Constraint is reported, in chain order.
export const contradictoryConstraints = {
  schema: pvl.compile(pvl.string().max(2).min(4)),
  valid: [],
  invalid: [
    {
      input: 'abc',
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: undefined },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
    {
      input: 'a',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// The predicate runs only on a string, and a Constraint chained after it is still checked.
export const refine = {
  schema: pvl.compile(
    pvl
      .string()
      .refine((value) => value.startsWith('a'), { message: 'must start with a' })
      .max(3),
  ),
  valid: ['a', 'abc'].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    {
      input: 'bcde',
      expected: {
        issues: [
          { code: 'CUSTOM', message: 'must start with a', path: undefined },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: undefined },
        ],
      },
    },
    {
      input: 'abcd',
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: undefined }],
      },
    },
    {
      input: '',
      expected: { issues: [{ code: 'CUSTOM', message: 'must start with a', path: undefined }] },
    },
    {
      input: 42,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A type predicate narrows the Output, which the comparison type test checks.
export const narrowingRefine = {
  schema: pvl.compile(pvl.string().refine((value): value is 'ahoj' => value === 'ahoj')),
  valid: [{ input: 'ahoj', expected: { value: 'ahoj' } }],
  invalid: [
    {
      input: 'Ahoj',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constantFrom('ahoj', 'Ahoj'), ANY_INPUT),
} satisfies Case;

export const transform = {
  schema: pvl.compile(
    pvl
      .string()
      .min(1)
      .transform((value) => value.length),
  ),
  valid: [
    { input: 'abcd', expected: { value: 4 } },
    { input: '😀', expected: { value: 2 } },
  ],
  invalid: [
    {
      input: '',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
    {
      input: 4,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A `.refine()` before `.transform()` sees the untransformed value, and a failed one skips the transform.
export const refineBeforeTransform = {
  schema: pvl.compile(
    pvl
      .string()
      .refine((value) => value.startsWith('a'))
      .transform((value) => {
        if (!value.startsWith('a')) {
          throw new Error('the transform ran after a failed refinement');
        }
        return value.toUpperCase();
      }),
  ),
  valid: [{ input: 'abc', expected: { value: 'ABC' } }],
  invalid: [
    {
      input: 'bcd',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A transform that throws throws out of `validate()`, on both paths alike.
export const throwingTransform = {
  schema: pvl.compile(
    pvl.string().transform((value) => {
      if (value === 'boom') {
        throw new TypeError('boom');
      }
      return value;
    }),
  ),
  valid: [{ input: 'ok', expected: { value: 'ok' } }],
  invalid: [
    {
      input: 1,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constant('boom'), ANY_INPUT),
  mayThrow: "the transform throws on `'boom'`",
} satisfies Case;

// `String()` runs on any input before the type check; it throws on a null-prototype object.
export const coerce = {
  schema: pvl.compile(pvl.string().coerce().min(2)),
  valid: [
    { input: 'ab', expected: { value: 'ab' } },
    { input: 42, expected: { value: '42' } },
    { input: true, expected: { value: 'true' } },
    { input: undefined, expected: { value: 'undefined' } },
    { input: null, expected: { value: 'null' } },
    { input: {}, expected: { value: '[object Object]' } },
    { input: 10n, expected: { value: '10' } },
    { input: Number.NaN, expected: { value: 'NaN' } },
    { input: Symbol('a'), expected: { value: 'Symbol(a)' } },
  ],
  invalid: [1, -0, '', 'a', []].map((input): Row => ({
    input,
    expected: {
      issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined }],
    },
  })),
  arbitrary: ANY_INPUT,
  mayThrow: "`String()` throws on an object it can't convert, such as a null-prototype one",
} satisfies Case;

// `.optional()` chained before `.coerce()` keeps `undefined`; chained after, `undefined` is coerced.
export const optionalThenCoerce = {
  schema: pvl.compile(pvl.string().optional().coerce()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: null, expected: { value: 'null' } },
  ],
  invalid: [],
  arbitrary: ANY_INPUT,
  mayThrow: "`String()` throws on an object it can't convert, such as a null-prototype one",
} satisfies Case;

export const coerceThenOptional = {
  schema: pvl.compile(pvl.string().coerce().optional()),
  valid: [{ input: undefined, expected: { value: 'undefined' } }],
  invalid: [],
  arbitrary: ANY_INPUT,
  mayThrow: "`String()` throws on an object it can't convert, such as a null-prototype one",
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.string().min(2).optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 'ab', expected: { value: 'ab' } },
  ],
  invalid: [
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
    {
      input: 'a',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.string().min(2).nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: 'ab', expected: { value: 'ab' } },
  ],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
    {
      input: '',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const nullableOptional = {
  schema: pvl.compile(pvl.string().nullable().optional()),
  valid: [
    { input: null, expected: { value: null } },
    { input: undefined, expected: { value: undefined } },
    { input: '', expected: { value: '' } },
  ],
  invalid: [
    {
      input: 0,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// An absent value short-circuits wherever `.optional()` is chained: the predicate, which reads `.length`, never sees it.
export const refineThenOptional = {
  schema: pvl.compile(
    pvl
      .string()
      .refine((value) => value.length > 0, { message: 'empty' })
      .optional(),
  ),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 'a', expected: { value: 'a' } },
  ],
  invalid: [
    {
      input: '',
      expected: { issues: [{ code: 'CUSTOM', message: 'empty', path: undefined }] },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// `.default()` replaces `undefined`, and the value is then validated.
export const withDefault = {
  schema: pvl.compile(pvl.string().min(2).default('guest')),
  valid: [
    { input: undefined, expected: { value: 'guest' } },
    { input: 'ab', expected: { value: 'ab' } },
  ],
  invalid: [
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
    {
      input: 'a',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const invalidDefault = {
  schema: pvl.compile(pvl.string().min(5).default('ab')),
  valid: [{ input: 'abcde', expected: { value: 'abcde' } }],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const standalone = {
  schema: pvl.compile(pvl.string().min(1).standalone()),
  valid: [{ input: 'a', expected: { value: 'a' } }],
  invalid: [
    {
      input: '',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const minMax = {
  schema: pvl.compile(pvl.string().min(1).max(2)),
  valid: ['a', 'ab'].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    {
      input: '',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
    {
      input: 'abc',
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const optionalWithMessage = {
  schema: pvl.compile(pvl.string().max(2, { message: 'long' }).optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 'ab', expected: { value: 'ab' } },
  ],
  invalid: [
    { input: 'abc', expected: { issues: [{ code: 'TOO_BIG', message: 'long', path: undefined }] } },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const nullableOptionalMin = {
  schema: pvl.compile(pvl.string().min(1).nullable().optional()),
  valid: [
    { input: null, expected: { value: null } },
    { input: undefined, expected: { value: undefined } },
  ],
  invalid: [
    {
      input: '',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A Constraint chained onto a Schema held in a const, with Runtime Arguments on both.
export const hoistedRuntimeArgument = {
  schema: pvl.compile(hoistedBase.min(LIMIT - 2)),
  valid: ['ab', 'abcde'].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    {
      input: 'a',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
    {
      input: 'abcdef',
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A Schema held in the second declarator of a const, and a literal written in
// place, copied in whatever its type names.
export const hoistedDeclarator = {
  schema: pvl.compile(declaratorBase.min(2 as typeof SHORTEST, { message: FIRST })),
  valid: ['a'.repeat(SHORTEST), 'abcdef'].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [
    { input: 'a', expected: { issues: [{ code: 'TOO_SMALL', message: FIRST, path: undefined }] } },
    {
      input: 'abcdefg',
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const refinedString = {
  schema: pvl.compile(
    pvl
      .string()
      .refine((value) => value.length !== 1, { message: 'one' })
      .max(4)
      .refine(isNotUser)
      .optional(),
  ),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 'ab', expected: { value: 'ab' } },
  ],
  invalid: [
    {
      input: 'a',
      expected: { issues: [{ code: 'CUSTOM', message: 'one', path: undefined }] },
    },
    {
      input: 'user',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
    {
      input: 'users',
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constant('user'), ANY_INPUT),
} satisfies Case;

export const refinedTransform = {
  schema: pvl.compile(
    pvl
      .string()
      .min(1)
      .refine(isNotUser)
      .transform((value) => value.length),
  ),
  valid: [{ input: 'ada', expected: { value: 3 } }],
  invalid: [
    {
      input: 'user',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constant('user'), ANY_INPUT),
} satisfies Case;

// A type predicate's `.refine()` narrows the Output (ADR-0051), wherever it is
// chained and however the predicate is written.
export const narrowedInline = {
  schema: pvl.compile(pvl.string().refine((value) => value === 'ahoj')),
  valid: [{ input: 'ahoj', expected: { value: 'ahoj' } }],
  invalid: [
    {
      input: 'user',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constant('ahoj'), ANY_INPUT),
} satisfies Case;

export const narrowedByNamedPredicate = {
  schema: pvl.compile(pvl.string().max(4).refine(isAhoj)),
  valid: [{ input: 'ahoj', expected: { value: 'ahoj' } }],
  invalid: [
    {
      input: 'ahoj!',
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: undefined },
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined },
        ],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constant('ahoj'), ANY_INPUT),
} satisfies Case;

// After `.nullable()` short-circuits, `.refine()` is skipped on `null`.
export const narrowedAfterNullable = {
  schema: pvl.compile(
    pvl
      .string()
      .nullable()
      .refine((value) => value !== null),
  ),
  valid: [
    { input: null, expected: { value: null } },
    { input: 'a', expected: { value: 'a' } },
  ],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const narrowedBeforeOptional = {
  schema: pvl.compile(pvl.string().refine(isAhoj).optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: 'ahoj', expected: { value: 'ahoj' } },
  ],
  invalid: [
    {
      input: 'a',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constant('ahoj'), ANY_INPUT),
} satisfies Case;

export const narrowedTwice = {
  schema: pvl.compile(
    pvl
      .string()
      .refine((value) => value === 'ahoj' || value === 'user')
      .refine((value) => value !== 'user'),
  ),
  valid: [{ input: 'ahoj', expected: { value: 'ahoj' } }],
  invalid: [
    {
      input: 'user',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
    {
      input: 'a',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constantFrom('ahoj', 'user'), ANY_INPUT),
} satisfies Case;

export const narrowedBeforeTransform = {
  schema: pvl.compile(
    pvl
      .string()
      .refine(isAhoj)
      .transform((value) => ({ value })),
  ),
  valid: [{ input: 'ahoj', expected: { value: { value: 'ahoj' } } }],
  invalid: [
    {
      input: 'a',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constant('ahoj'), ANY_INPUT),
} satisfies Case;

// A `.refine()` predicate and a `.transform()` run unbound, `this` undefined.
export const unboundFunctions = {
  schema: pvl.compile(pvl.string().refine(unbound.isThisUndefined).transform(unbound.pairWithThis)),
  valid: [{ input: 'a', expected: { value: ['a', 'undefined'] } }],
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A default read from a call is validated by the post-modifiers chained before it.
export const defaultedRuntimeArgument = {
  schema: pvl.compile(pvl.string().refine(isNotUser).max(4).default(getMessage())),
  valid: [{ input: 'ada', expected: { value: 'ada' } }],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const defaultedAfterBooleanRefine = {
  schema: pvl.compile(pvl.string().refine(isNotUser).default('guest')),
  valid: [{ input: undefined, expected: { value: 'guest' } }],
  invalid: [
    {
      input: 'user',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: fc.oneof(fc.constant('user'), ANY_INPUT),
} satisfies Case;

export const defaultedNarrowed = {
  schema: pvl.compile(pvl.string().refine(isAhoj).default('ahoj')),
  valid: [{ input: undefined, expected: { value: 'ahoj' } }],
  invalid: [
    {
      input: 'a',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;
