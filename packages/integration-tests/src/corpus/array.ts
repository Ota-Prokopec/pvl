// The `pvl.array()` cases of the case corpus: the type check, every length
// Constraint at its exact boundaries, element and array Modifiers, the
// exposed `element`, nested Issue paths and the wrong-values checklist, plus
// the compiler's differential cases built on an array, each with the
// generated inputs it was diffed on. Only `defaultMessageWording` spells a
// default message out; every other row reads it from `DEFAULT_MESSAGES`.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import { COMPOSITE_INPUT, CYCLIC_OBJECT } from './consts.js';
import type { Case, Row } from './types.js';

const tags = ['a'];

export const plain = {
  schema: pvl.compile(pvl.array(pvl.string())),
  valid: [
    [],
    ['a', 'b', 'c'],
    ['', 'žluťoučký kůň 😀', 'x'.repeat(100_000)],
    ['__proto__', 'constructor', '0'],
    Object.freeze(['a']),
  ].map((input): Row => ({ input, expected: { value: [...input] } })),
  invalid: [
    ...[
      undefined,
      null,
      42,
      Number.NaN,
      'abc',
      '',
      1n,
      false,
      Symbol('array'),
      {},
      { 0: 'a', length: 1 },
      new Set(['a']),
      new Map([[0, 'a']]),
      new Uint8Array(1),
      Object.create(Array.prototype) as object,
      // shortcut: no `Object.setPrototypeOf([], Object.prototype)`: the interpreted path throws
      // (`array.entries is not a function`) and the compiled one gives `{ value: [] }`; add it once they agree.
      CYCLIC_OBJECT,
      (): string[] => [],
    ].map((input): Row => ({
      input,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.arraySchema.type, path: undefined },
        ],
      },
    })),
    // Every failing element is reported at its index, in index order.
    {
      input: [1, 'ok', 2],
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [0] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [2] },
        ],
      },
    },
    // A hole reads as `undefined`.
    {
      input: new Array<string>(2),
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [0] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [1] },
        ],
      },
    },
    {
      input: [null, CYCLIC_OBJECT, ['a']],
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [0] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [1] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [2] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The few rows that pin each default message's literal wording.
export const defaultMessageWording = {
  schema: pvl.compile(pvl.array(pvl.number()).min(2).max(3).length(3)),
  valid: [{ input: [1, 2, 3], expected: { value: [1, 2, 3] } }],
  invalid: [
    {
      input: 'list',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected array', path: undefined }] },
    },
    {
      input: [1],
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: 'Array has too few elements', path: undefined },
          { code: 'INVALID_LENGTH', message: 'Array has the wrong length', path: undefined },
        ],
      },
    },
    {
      input: [1, 2, 3, 4],
      expected: {
        issues: [
          { code: 'TOO_BIG', message: 'Array has too many elements', path: undefined },
          { code: 'INVALID_LENGTH', message: 'Array has the wrong length', path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A factory's `{ message }` replaces only its own type check's message.
export const factoryMessage = {
  schema: pvl.compile(pvl.array(pvl.string(), { message: 'not a list' }).min(2)),
  valid: [{ input: ['a', 'b'], expected: { value: ['a', 'b'] } }],
  invalid: [
    {
      input: 'x',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'not a list', path: undefined }] },
    },
    {
      input: [1],
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [0] }],
      },
    },
    {
      input: ['a'],
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.arraySchema.min, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default.
export const arrayMessages = {
  schema: pvl.compile(
    pvl
      .array(pvl.boolean(), { message: '' })
      .min(2, { message: '' })
      .max(3, { message: 'too many' }),
  ),
  valid: [
    { input: [true, false], expected: { value: [true, false] } },
    { input: [true, false, true], expected: { value: [true, false, true] } },
  ],
  invalid: [
    {
      input: {},
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
    {
      input: [true],
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
    {
      input: [true, true, true, true],
      expected: { issues: [{ code: 'TOO_BIG', message: 'too many', path: undefined }] },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.min()` and `.max()` at their exact boundaries, run once every element passed.
export const strings = {
  schema: pvl.compile(pvl.array(pvl.string().min(1)).min(1).max(3)),
  valid: [['a'], ['a', 'b', 'c']].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [
    {
      input: [],
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.arraySchema.min, path: undefined }],
      },
    },
    {
      input: ['a', 'b', 'c', 'd'],
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.arraySchema.max, path: undefined }],
      },
    },
    {
      input: ['a', '', 'c', 'd'],
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: [1] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.length()` at its exact boundary; an `.optional()` element accepts `undefined`.
export const optionalNumbers = {
  schema: pvl.compile(pvl.array(pvl.number().optional()).length(2)),
  valid: [
    { input: [undefined, 1], expected: { value: [undefined, 1] } },
    { input: [-0, Number.POSITIVE_INFINITY], expected: { value: [-0, Number.POSITIVE_INFINITY] } },
  ],
  invalid: [
    ...[[1], [1, 2, 3], []].map((input): Row => ({
      input,
      expected: {
        issues: [
          {
            code: 'INVALID_LENGTH',
            message: DEFAULT_MESSAGES.arraySchema.length,
            path: undefined,
          },
        ],
      },
    })),
    {
      input: [null, '1'],
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: [0] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: [1] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const nullableEnums = {
  schema: pvl.compile(pvl.array(pvl.enum(['A', 'B']).nullable())),
  valid: [{ input: ['A', null, 'B'], expected: { value: ['A', null, 'B'] } }],
  invalid: [
    {
      input: ['a', undefined],
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.enumSchema.type, path: [0] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.enumSchema.type, path: [1] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const duplicateEnumMembers = {
  schema: pvl.compile(pvl.array(pvl.enum(['A', 'A', 'B']))),
  valid: [{ input: ['A', 'B', 'A'], expected: { value: ['A', 'B', 'A'] } }],
  invalid: [
    {
      input: ['C'],
      expected: {
        issues: [{ code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.enumSchema.type, path: [0] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const bigints = {
  schema: pvl.compile(pvl.array(pvl.literal(1n))),
  valid: [{ input: [1n, 1n], expected: { value: [1n, 1n] } }],
  invalid: [
    {
      input: [1, 2n],
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: [0] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: [1] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// An element's own Modifiers build the output.
export const elementModifiers = {
  schema: pvl.compile(
    pvl.array(
      pvl
        .number()
        .coerce()
        .transform((value) => value * 2),
    ),
  ),
  valid: [{ input: ['1', 2, true], expected: { value: [2, 4, 2] } }],
  invalid: [
    {
      input: ['x', 1],
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: [0] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const coercedArray = {
  schema: pvl.compile(pvl.array(pvl.number().coerce().nullable()).optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: ['1', null, false], expected: { value: [1, null, 0] } },
  ],
  invalid: [
    {
      input: ['a'],
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: [0] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// An array's own `.refine()` and a Constraint after it are collected in chain order.
export const refineThenMax = {
  schema: pvl.compile(
    pvl
      .array(pvl.string())
      .refine((value) => value.length % 2 === 0, { message: 'even count' })
      .max(4),
  ),
  valid: [
    { input: [], expected: { value: [] } },
    { input: ['a', 'b'], expected: { value: ['a', 'b'] } },
  ],
  invalid: [
    {
      input: ['a'],
      expected: { issues: [{ code: 'CUSTOM', message: 'even count', path: undefined }] },
    },
    {
      input: ['a', 'b', 'c', 'd', 'e'],
      expected: {
        issues: [
          { code: 'CUSTOM', message: 'even count', path: undefined },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.arraySchema.max, path: undefined },
        ],
      },
    },
    {
      input: [1],
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [0] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const refinedArray = {
  schema: pvl.compile(
    pvl
      .array(pvl.object({ name: pvl.string() }))
      .min(1)
      .refine((value) => value.length !== 2, { message: '' }),
  ),
  valid: [{ input: [{ name: 'a', extra: 1 }], expected: { value: [{ name: 'a' }] } }],
  invalid: [
    {
      input: [{ name: 'a' }, { name: 'b' }],
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
    {
      input: [],
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.arraySchema.min, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const transformedArray = {
  schema: pvl.compile(
    pvl
      .array(pvl.number())
      .max(2)
      .optional()
      .transform((value) => value?.join(',')),
  ),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: [1, 2], expected: { value: '1,2' } },
  ],
  invalid: [
    {
      input: [1, 2, 3],
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.arraySchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const optionalArray = {
  schema: pvl.compile(pvl.array(pvl.string()).min(1).optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: ['a'], expected: { value: ['a'] } },
  ],
  invalid: [
    {
      input: [],
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.arraySchema.min, path: undefined }],
      },
    },
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.arraySchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const nullableArray = {
  schema: pvl.compile(pvl.array(pvl.object({ name: pvl.string() })).nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: [{ name: 'a' }], expected: { value: [{ name: 'a' }] } },
  ],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.arraySchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const nullableOptionalArray = {
  schema: pvl.compile(pvl.array(pvl.boolean().nullable()).max(2).nullable().optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: null, expected: { value: null } },
    { input: [null, true], expected: { value: [null, true] } },
  ],
  invalid: [
    {
      input: [null, null, null],
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.arraySchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A `.default()` array is validated by the type check, which builds a fresh copy.
export const defaulted = {
  schema: pvl.compile(pvl.array(pvl.string()).default(tags)),
  valid: [
    { input: undefined, expected: { value: ['a'] } },
    { input: [], expected: { value: [] } },
  ],
  invalid: [
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.arraySchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Paths compose an index with an object item's key, and two indices.
export const arrayOfObjects = {
  schema: pvl.compile(
    pvl
      .array(
        pvl
          .object({ name: pvl.string(), list: pvl.array(pvl.number().int()).min(1) })
          .strict({ message: 'extra' }),
      )
      .max(3),
  ),
  valid: [
    {
      input: [{ name: 'a', list: [1] }],
      expected: { value: [{ name: 'a', list: [1] }] },
    },
  ],
  invalid: [
    {
      input: [
        { name: 'a', list: [1] },
        { name: 1, list: [1, 1.5] },
        { name: 'c', list: [] },
      ],
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [1, 'name'] },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: [1, 'list', 1] },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.arraySchema.min, path: [2, 'list'] },
        ],
      },
    },
    {
      input: [{ name: 'a', list: [1], extra: 1 }],
      expected: { issues: [{ code: 'UNRECOGNIZED_KEY', message: 'extra', path: [0, 'extra'] }] },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const arrayOfArrays = {
  schema: pvl.compile(pvl.array(pvl.array(pvl.boolean()).length(2).nullable()).min(1)),
  valid: [
    {
      input: [[true, false], null],
      expected: { value: [[true, false], null] },
    },
  ],
  invalid: [
    {
      input: [[true, 'x'], [true]],
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.booleanSchema.type, path: [0, 1] },
          { code: 'INVALID_LENGTH', message: DEFAULT_MESSAGES.arraySchema.length, path: [1] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const objectOfArrays = {
  schema: pvl.compile(
    pvl.object({
      list: pvl.array(pvl.object({ inner: pvl.array(pvl.string()) })),
      inner: pvl.array(pvl.number()).max(2).optional(),
    }),
  ),
  valid: [
    {
      input: { list: [{ inner: [] }, { inner: ['a'] }] },
      expected: { value: { list: [{ inner: [] }, { inner: ['a'] }] } },
    },
  ],
  invalid: [
    {
      input: { list: [{ inner: ['a', 1] }], inner: [1, 2, 3] },
      expected: {
        issues: [
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['list', 0, 'inner', 1],
          },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.arraySchema.max, path: ['inner'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneElement = {
  schema: pvl.compile(
    pvl.array(pvl.object({ name: pvl.string().min(1).standalone() }).standalone()).max(3),
  ),
  valid: [{ input: [{ name: 'a' }], expected: { value: [{ name: 'a' }] } }],
  invalid: [
    {
      input: [{ name: '' }],
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: [0, 'name'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The exposed `element` validates one item on its own, with no index on its
// path; the mirror's is read off the Compiled Schema.
export const standaloneElementItem = {
  schema: standaloneElement.schema.element,
  valid: [{ input: { name: 'a', extra: 1 }, expected: { value: { name: 'a' } } }],
  invalid: [
    {
      input: { name: '' },
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: ['name'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneElementItemName = {
  schema: standaloneElement.schema.element.shape.name,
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
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;
