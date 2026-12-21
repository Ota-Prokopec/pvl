// The `pvl.map()` cases of the case corpus: the type check by the
// [[MapData]] slot, keys and values pathed by iteration index, entry and Map
// Modifiers, the exposed `key` and `value` and the wrong-values checklist,
// plus the compiler's differential cases built on a Map, each with the
// generated inputs it was diffed on. Only `defaultMessageWording` spells a
// default message out; every other row reads it from `DEFAULT_MESSAGES`.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import { COMPOSITE_INPUT, CYCLIC_OBJECT, FAKE_MAP, FOREIGN_MAP, MAP_PROXY } from './consts.js';
import type { Case, Row } from './types.js';

// A Map is recognised by its [[MapData]] slot, its keys and values pathed by iteration index.
export const mapOfStrings = {
  schema: pvl.compile(pvl.map(pvl.string().min(1, { message: 'empty' }), pvl.number().int())),
  valid: [
    { input: new Map(), expected: { value: new Map() } },
    {
      input: new Map([
        ['a', 1],
        ['žluť 😀', -0],
      ]),
      expected: {
        value: new Map([
          ['a', 1],
          ['žluť 😀', -0],
        ]),
      },
    },
    // A Map from another realm and a subclass of Map have the slot.
    {
      input: new (class Scores extends Map<string, number> {})([['a', 1]]),
      expected: { value: new Map([['a', 1]]) },
    },
  ],
  invalid: [
    ...[
      undefined,
      null,
      42,
      'a',
      [['a', 1]],
      { a: 1 },
      new Set(),
      new WeakMap(),
      MAP_PROXY,
      FAKE_MAP,
      CYCLIC_OBJECT,
    ].map((input): Row => ({
      input,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.mapSchema.type, path: undefined },
        ],
      },
    })),
    {
      input: FOREIGN_MAP,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: 'empty', path: [1, 'key'] },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: [1, 'value'] },
        ],
      },
    },
    {
      input: new Map<unknown, unknown>([
        ['ok', 1],
        [{}, 'x'],
        ['ok2', 'y'],
      ]),
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [1, 'key'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: [1, 'value'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: [2, 'value'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The few rows that pin the default message's literal wording.
export const defaultMessageWording = {
  schema: pvl.compile(pvl.map(pvl.string(), pvl.number())),
  valid: [{ input: new Map([['a', 1]]), expected: { value: new Map([['a', 1]]) } }],
  invalid: [
    {
      input: {},
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected map', path: undefined }] },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A factory's `{ message }` replaces only its own type check's message, an empty one falling back.
export const factoryMessage = {
  schema: pvl.compile(
    pvl.object({
      named: pvl.map(pvl.string(), pvl.number(), { message: 'no scores' }),
      empty: pvl.map(pvl.string(), pvl.number(), { message: '' }).optional(),
    }),
  ),
  valid: [{ input: { named: new Map() }, expected: { value: { named: new Map() } } }],
  invalid: [
    {
      input: { named: {}, empty: [] },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'no scores', path: ['named'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['empty'] },
        ],
      },
    },
    {
      input: { named: new Map([[1, 'a']]) },
      expected: {
        issues: [
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['named', 0, 'key'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.numberSchema.type,
            path: ['named', 0, 'value'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Paths compose a field key, an entry's index, 'key' or 'value', and an object's own keys.
export const mapOfObjects = {
  schema: pvl.compile(
    pvl.object({
      scores: pvl.map(pvl.string(), pvl.object({ name: pvl.string() }).strict()).optional(),
      list: pvl.array(pvl.map(pvl.number(), pvl.boolean())),
    }),
  ),
  valid: [
    {
      input: { scores: new Map([['a', { name: 'x' }]]), list: [new Map([[1, true]])] },
      expected: {
        value: { scores: new Map([['a', { name: 'x' }]]), list: [new Map([[1, true]])] },
      },
    },
  ],
  invalid: [
    {
      input: { scores: new Map([['a', { name: 'x', extra: 1 }]]), list: [] },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['scores', 0, 'value', 'extra'],
          },
        ],
      },
    },
    {
      input: {
        scores: new Map<unknown, unknown>([
          ['a', { name: 'x' }],
          [2, { name: 1 }],
        ]),
        list: [new Map([[1, 'yes']])],
      },
      expected: {
        issues: [
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['scores', 1, 'key'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['scores', 1, 'value', 'name'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.booleanSchema.type,
            path: ['list', 0, 0, 'value'],
          },
        ],
      },
    },
    {
      input: { scores: {}, list: [] },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.mapSchema.type, path: ['scores'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const objectKeysAndValues = {
  schema: pvl.compile(pvl.map(pvl.object({ id: pvl.string() }), pvl.object({ n: pvl.number() }))),
  valid: [
    {
      input: new Map([[{ id: 'a' }, { n: 1 }]]),
      expected: { value: new Map([[{ id: 'a' }, { n: 1 }]]) },
    },
  ],
  invalid: [
    {
      input: new Map([[{ id: 1 }, { n: 'x' }]]),
      expected: {
        issues: [
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: [0, 'key', 'id'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.numberSchema.type,
            path: [0, 'value', 'n'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const mapOfMaps = {
  schema: pvl.compile(
    pvl.map(pvl.map(pvl.string(), pvl.number()).nullable(), pvl.set(pvl.boolean())),
  ),
  valid: [
    {
      input: new Map([[null, new Set([true])]]),
      expected: { value: new Map([[null, new Set([true])]]) },
    },
  ],
  invalid: [
    {
      input: new Map<unknown, unknown>([
        [new Map([['a', 'b']]), new Set([1])],
        [{}, []],
      ]),
      expected: {
        issues: [
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.numberSchema.type,
            path: [0, 'key', 0, 'value'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.booleanSchema.type,
            path: [0, 'value', 0],
          },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.mapSchema.type, path: [1, 'key'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.setSchema.type, path: [1, 'value'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Each key's and value's own Output builds the output Map, whose `.refine()` runs once every entry passed.
export const transformedMapEntries = {
  schema: pvl.compile(
    pvl
      .map(
        pvl.string().transform((key) => key.length),
        pvl
          .number()
          .coerce()
          .transform((value) => value * 2),
      )
      .refine((value) => value.size !== 2),
  ),
  valid: [
    { input: new Map([['ab', '1']]), expected: { value: new Map([[2, 2]]) } },
    // 'a' and 'b' both have length 1, so the later entry wins.
    {
      input: new Map([
        ['a', 1],
        ['b', 2],
      ]),
      expected: { value: new Map([[1, 4]]) },
    },
  ],
  invalid: [
    {
      input: new Map([
        ['a', 1],
        ['bb', 2],
      ]),
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
    {
      input: new Map([['a', 'x']]),
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: [0, 'value'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneMapKeyAndValue = {
  schema: pvl.compile(
    pvl.map(pvl.string().min(1).standalone(), pvl.number().standalone()).nullable(),
  ),
  valid: [
    { input: null, expected: { value: null } },
    { input: new Map([['a', 1]]), expected: { value: new Map([['a', 1]]) } },
  ],
  invalid: [
    {
      input: new Map([['', 1]]),
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: [0, 'key'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The exposed `key` and `value` validate on their own; the mirror's are read off the Compiled Schema.
export const standaloneMapKey = {
  schema: standaloneMapKeyAndValue.schema.key,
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

export const standaloneMapValue = {
  schema: pvl.compile(pvl.map(pvl.string(), pvl.enum(['A', 'B']).standalone())),
  valid: [{ input: new Map([['a', 'A']]), expected: { value: new Map([['a', 'A']]) } }],
  invalid: [
    {
      input: new Map([['a', 'C']]),
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.enumSchema.type, path: [0, 'value'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneMapValueItem = {
  schema: standaloneMapValue.schema.value,
  valid: [{ input: 'B', expected: { value: 'B' } }],
  invalid: [
    {
      input: 'C',
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.enumSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A `.default()` Map is validated into a fresh copy.
export const defaultedMap = {
  schema: pvl.compile(
    pvl
      .map(pvl.string(), pvl.number())
      .default(new Map([['a', 1]]))
      .optional(),
  ),
  valid: [
    { input: undefined, expected: { value: new Map([['a', 1]]) } },
    { input: new Map(), expected: { value: new Map() } },
  ],
  invalid: [
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.mapSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const transformedMap = {
  schema: pvl.compile(
    pvl.map(pvl.string().standalone(), pvl.number()).transform((value) => value.size),
  ),
  valid: [{ input: new Map([['a', 1]]), expected: { value: 1 } }],
  invalid: [
    {
      input: new Map([[1, 1]]),
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [0, 'key'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;
