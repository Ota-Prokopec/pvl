// The Modifier pipeline cases of the case corpus: every required case of
// ADR-0010's table in docs/specification/schema/testing.md, in its order.
// Pre-modifiers and post-modifiers each run in chain order around the type
// check, every Issue is collected, and a short-circuit skips everything but
// a `.transform()`.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import { ANY_INPUT, COMPOSITE_INPUT } from './consts.js';
import type { Case } from './types.js';

// The `.refine()` predicate the chain-order case chains: `isEven(2.5)` is false.
const isEven = (value: number): boolean => value % 2 === 0;

const tags = ['a'];

// Throws if a step a case says is skipped runs after all.
const failIfCalled = (): never => {
  throw new Error('a skipped pipeline step ran');
};

// Post-modifiers collect every failing Constraint.
export const postModifiersCollect = {
  schema: pvl.compile(pvl.string().min(5).length(3)),
  valid: [],
  invalid: [
    {
      input: 'ab',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
          {
            code: 'INVALID_LENGTH',
            message: DEFAULT_MESSAGES.stringSchema.length,
            path: undefined,
          },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// No post-modifier runs after a failed type check.
export const failedTypeCheckSkipsPostModifiers = {
  schema: pvl.compile(pvl.string().min(5)),
  valid: [{ input: 'abcde', expected: { value: 'abcde' } }],
  invalid: [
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

// Failed children skip a composite's Constraint.
export const failedChildrenSkipConstraint = {
  schema: pvl.compile(pvl.array(pvl.string()).max(2)),
  valid: [{ input: ['a', 'b'], expected: { value: ['a', 'b'] } }],
  invalid: [
    {
      input: ['a', 2, 3],
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [1] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [2] },
        ],
      },
    },
    {
      input: ['a', 'b', 'c'],
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.arraySchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A failed field skips `.strict()`, which reports an undeclared key once every field passed.
export const failedFieldSkipsStrict = {
  schema: pvl.compile(pvl.object({ a: pvl.string() }).strict()),
  valid: [{ input: { a: 'x' }, expected: { value: { a: 'x' } } }],
  invalid: [
    {
      input: { a: 1, b: 2 },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['a'] },
        ],
      },
    },
    {
      input: { a: 'x', b: 2 },
      expected: {
        issues: [
          { code: 'UNRECOGNIZED_KEY', message: DEFAULT_MESSAGES.objectSchema.strict, path: ['b'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A `.refine()` and a Constraint are collected in chain order.
export const refineThenConstraintInChainOrder = {
  schema: pvl.compile(pvl.number().refine(isEven, { message: 'must be even' }).int()),
  valid: [{ input: 2, expected: { value: 2 } }],
  invalid: [
    {
      input: 2.5,
      expected: {
        issues: [
          { code: 'CUSTOM', message: 'must be even', path: undefined },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// `.coerce()` chained first runs before `.optional()` can short-circuit.
export const coerceThenOptional = {
  schema: pvl.compile(pvl.string().coerce().optional()),
  valid: [{ input: undefined, expected: { value: 'undefined' } }],
  invalid: [],
  arbitrary: ANY_INPUT,
  mayThrow: "`String()` throws on an object it can't convert, such as a null-prototype one",
} satisfies Case;

// `.optional()` chained first short-circuits before `.coerce()` runs.
export const optionalThenCoerce = {
  schema: pvl.compile(pvl.string().optional().coerce()),
  valid: [{ input: undefined, expected: { value: undefined } }],
  invalid: [],
  arbitrary: ANY_INPUT,
  mayThrow: "`String()` throws on an object it can't convert, such as a null-prototype one",
} satisfies Case;

// A date's `.coerce()` leaves `undefined` alone for `.optional()`.
export const dateCoerceThenOptional = {
  schema: pvl.compile(pvl.date().coerce().optional()),
  valid: [{ input: undefined, expected: { value: undefined } }],
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

// A defined value is converted after `.optional()`.
export const optionalThenDateCoerce = {
  schema: pvl.compile(pvl.date().optional().coerce()),
  valid: [{ input: 0, expected: { value: new Date(0) } }],
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

// `.optional()` and `.nullable()` short-circuit a type check nothing passes.
export const neverOptional = {
  schema: pvl.compile(pvl.never().optional()),
  valid: [{ input: undefined, expected: { value: undefined } }],
  invalid: [
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.neverSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

export const neverNullable = {
  schema: pvl.compile(pvl.never().nullable()),
  valid: [{ input: null, expected: { value: null } }],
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

// `.default()` replaces `undefined` only; `null` is left to the type check.
export const withDefault = {
  schema: pvl.compile(pvl.string().default('x')),
  valid: [{ input: undefined, expected: { value: 'x' } }],
  invalid: [
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: ANY_INPUT,
} satisfies Case;

// The default is validated, by a post-modifier chained before it too.
export const constraintThenInvalidDefault = {
  schema: pvl.compile(pvl.string().min(5).default('')),
  valid: [],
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

// `.optional()` chained first short-circuits before `.default()` runs.
export const optionalThenDefault = {
  schema: pvl.compile(pvl.string().optional().default('x')),
  valid: [{ input: undefined, expected: { value: undefined } }],
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

// `.default()` chained first runs before `.optional()` can short-circuit.
export const defaultThenOptional = {
  schema: pvl.compile(pvl.string().default('x').optional()),
  valid: [{ input: undefined, expected: { value: 'x' } }],
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

// `.coerce()` chained first converts `undefined` before `.default()` sees it.
export const coerceThenDefault = {
  schema: pvl.compile(pvl.string().coerce().default('x')),
  valid: [{ input: undefined, expected: { value: 'undefined' } }],
  invalid: [],
  arbitrary: ANY_INPUT,
  mayThrow: "`String()` throws on an object it can't convert, such as a null-prototype one",
} satisfies Case;

// `.transform()` gets the default.
export const defaultThenTransform = {
  schema: pvl.compile(
    pvl
      .string()
      .default('x')
      .transform((value) => `${value}!`),
  ),
  valid: [
    { input: undefined, expected: { value: 'x!' } },
    { input: 'a', expected: { value: 'a!' } },
  ],
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

// The type check builds the output from the default, a fresh copy each time:
// the second row would see the first's push if it weren't.
export const arrayDefault = {
  schema: pvl.compile(
    pvl
      .array(pvl.string())
      .default(tags)
      .transform((value) => {
        value.push('b');
        return value;
      }),
  ),
  valid: [
    { input: undefined, expected: { value: ['a', 'b'] } },
    { input: undefined, expected: { value: ['a', 'b'] } },
  ],
  invalid: [],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.transform()` still runs after `.nullable()` short-circuits, on `null`.
export const nullableThenTransform = {
  schema: pvl.compile(
    pvl
      .string()
      .nullable()
      .transform((value) => value ?? 'none'),
  ),
  valid: [
    { input: null, expected: { value: 'none' } },
    { input: 'a', expected: { value: 'a' } },
  ],
  invalid: [],
  arbitrary: ANY_INPUT,
} satisfies Case;

// `.refine()` is skipped after `.nullable()` short-circuits.
export const nullableThenRefine = {
  schema: pvl.compile(pvl.string().nullable().refine(failIfCalled)),
  valid: [{ input: null, expected: { value: null } }],
  invalid: [],
  arbitrary: ANY_INPUT,
  mayThrow: '`failIfCalled` throws on a string that reaches it',
} satisfies Case;

// `.passthrough()` applies to the whole chain, so `.refine()` before or after it sees the undeclared keys.
export const passthroughThenRefine = {
  schema: pvl.compile(
    pvl
      .object({ id: pvl.string() })
      .passthrough()
      .refine((value) => 'meta' in value),
  ),
  valid: [{ input: { id: 'a', meta: 1 }, expected: { value: { id: 'a', meta: 1 } } }],
  invalid: [
    {
      input: { id: 'a' },
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Validates alike on both paths, so only the comparison type test treats it as divergent.
export const refineThenPassthrough = {
  schema: pvl.compile(
    pvl
      .object({ id: pvl.string() })
      .refine((value) => 'meta' in value)
      .passthrough(),
  ),
  valid: [{ input: { id: 'a', meta: 1 }, expected: { value: { id: 'a', meta: 1 } } }],
  invalid: [],
  arbitrary: COMPOSITE_INPUT,
  divergentTypes:
    "the Compiled Schema's Output drops `.passthrough()`'s `Record<string, unknown>` after a `.refine()`",
} satisfies Case;

// Under `.strict()`, chained before or after, `.refine()` sees the undeclared key and only `.strict()` reports.
export const strictThenRefine = {
  schema: pvl.compile(
    pvl
      .object({ id: pvl.string() })
      .strict()
      .refine((value) => 'meta' in value),
  ),
  valid: [],
  invalid: [
    {
      input: { id: 'a', meta: 1 },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['meta'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const refineThenStrict = {
  schema: pvl.compile(
    pvl
      .object({ id: pvl.string() })
      .refine((value) => 'meta' in value)
      .strict(),
  ),
  valid: [],
  invalid: [
    {
      input: { id: 'a', meta: 1 },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['meta'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// By default `.refine()` runs on the stripped value.
export const stripThenRefine = {
  schema: pvl.compile(pvl.object({ id: pvl.string() }).refine((value) => 'meta' in value)),
  valid: [],
  invalid: [
    {
      input: { id: 'a', meta: 1 },
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A collected Issue skips `.transform()`.
export const failedConstraintSkipsTransform = {
  schema: pvl.compile(pvl.string().min(5).transform(failIfCalled)),
  valid: [],
  invalid: [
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
  mayThrow: '`failIfCalled` throws on a string that reaches it',
} satisfies Case;
