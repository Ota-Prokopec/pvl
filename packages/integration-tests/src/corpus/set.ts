// The `pvl.set()` cases of the case corpus: the type check by the
// [[SetData]] slot, items pathed by iteration index, item and Set Modifiers,
// the exposed `element` and the wrong-values checklist, plus the compiler's
// differential cases built on a Set, each with the generated inputs it was
// diffed on. Only `defaultMessageWording` spells a default message out;
// every other row reads it from `DEFAULT_MESSAGES`.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import { COMPOSITE_INPUT, CYCLIC_OBJECT, FAKE_SET, FOREIGN_SET, SET_PROXY } from './consts.js';
import type { Case, Row } from './types.js';

// A Set is recognised by its [[SetData]] slot, its items pathed by iteration index.
export const setOfStrings = {
  schema: pvl.compile(pvl.set(pvl.string().min(1, { message: 'empty' }))),
  valid: [
    { input: new Set(), expected: { value: new Set() } },
    { input: new Set(['a', 'žluť 😀']), expected: { value: new Set(['a', 'žluť 😀']) } },
    { input: FOREIGN_SET, expected: { value: new Set(['a', 'b']) } },
    // A Set from another realm and a subclass of Set have the slot.
    { input: new (class Tags extends Set<string> {})(['a']), expected: { value: new Set(['a']) } },
  ],
  invalid: [
    ...[
      undefined,
      null,
      42,
      'a',
      [],
      ['a'],
      {},
      { size: 0 },
      new Map(),
      new WeakSet(),
      SET_PROXY,
      FAKE_SET,
      CYCLIC_OBJECT,
    ].map((input): Row => ({
      input,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.setSchema.type, path: undefined },
        ],
      },
    })),
    {
      input: new Set<unknown>([1, 'ok', '', 2]),
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [0] },
          { code: 'TOO_SMALL', message: 'empty', path: [2] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [3] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The few rows that pin the default message's literal wording.
export const defaultMessageWording = {
  schema: pvl.compile(pvl.set(pvl.number())),
  valid: [{ input: new Set([1]), expected: { value: new Set([1]) } }],
  invalid: [
    {
      input: [1],
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected set', path: undefined }] },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A factory's `{ message }` replaces only its own type check's message, an empty one falling back.
export const factoryMessage = {
  schema: pvl.compile(
    pvl.object({
      named: pvl.set(pvl.string(), { message: 'no tags' }),
      empty: pvl.set(pvl.string(), { message: '' }).optional(),
    }),
  ),
  valid: [{ input: { named: new Set() }, expected: { value: { named: new Set() } } }],
  invalid: [
    {
      input: { named: [], empty: 'x' },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'no tags', path: ['named'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['empty'] },
        ],
      },
    },
    {
      input: { named: new Set([1]) },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['named', 0] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Paths compose a field key with an item's index, and an index with an object item's key.
export const setOfObjects = {
  schema: pvl.compile(
    pvl.object({
      tags: pvl.set(pvl.object({ name: pvl.string() }).strict()).optional(),
      list: pvl.array(pvl.set(pvl.number())),
    }),
  ),
  valid: [
    {
      input: { tags: new Set([{ name: 'a' }]), list: [new Set([1])] },
      expected: { value: { tags: new Set([{ name: 'a' }]), list: [new Set([1])] } },
    },
  ],
  invalid: [
    {
      input: {
        tags: new Set([{ name: 'a' }, { name: 1 }, { name: 'b', extra: 1 }]),
        list: [new Set(['x'])],
      },
      expected: {
        issues: [
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['tags', 1, 'name'],
          },
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['tags', 2, 'extra'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.numberSchema.type,
            path: ['list', 0, 0],
          },
        ],
      },
    },
    {
      input: { tags: ['a'], list: [] },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.setSchema.type, path: ['tags'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const setOfSets = {
  schema: pvl.compile(pvl.set(pvl.set(pvl.boolean().nullable()))),
  valid: [
    {
      input: new Set([new Set([true, null]), new Set()]),
      expected: { value: new Set([new Set([true, null]), new Set()]) },
    },
  ],
  invalid: [
    {
      input: new Set([new Set([true]), new Set([1, false]), [true]]),
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.booleanSchema.type, path: [1, 0] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.setSchema.type, path: [2] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Each item's own Output builds the output Set, whose `.refine()` runs once every item passed.
export const transformedSetItems = {
  schema: pvl.compile(
    pvl
      .set(
        pvl
          .number()
          .coerce()
          .transform((value) => value * 2),
      )
      .refine((value) => value.size !== 2),
  ),
  valid: [
    { input: new Set(['1']), expected: { value: new Set([2]) } },
    // '1' and 1 both double to 2, so the output Set is smaller than the input.
    { input: new Set(['1', 1]), expected: { value: new Set([2]) } },
  ],
  invalid: [
    {
      input: new Set([1, 2]),
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
    {
      input: new Set(['x', 1]),
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: [0] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneSetElement = {
  schema: pvl.compile(pvl.set(pvl.string().min(1).standalone()).nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: new Set(['a']), expected: { value: new Set(['a']) } },
  ],
  invalid: [
    {
      input: new Set(['']),
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: [0] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The exposed `element` validates one item on its own; the mirror's is read off the Compiled Schema.
export const standaloneSetElementItem = {
  schema: standaloneSetElement.schema.element,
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

// A `.default()` Set is validated into a fresh copy.
export const defaultedSet = {
  schema: pvl.compile(
    pvl
      .set(pvl.string())
      .default(new Set(['a']))
      .optional(),
  ),
  valid: [
    { input: undefined, expected: { value: new Set(['a']) } },
    { input: new Set(), expected: { value: new Set() } },
  ],
  invalid: [
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.setSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const invalidDefault = {
  schema: pvl.compile(pvl.set(pvl.string()).default(new Set([1] as never))),
  valid: [{ input: new Set(['a']), expected: { value: new Set(['a']) } }],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [0] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const transformedSet = {
  schema: pvl.compile(pvl.set(pvl.string().standalone()).transform((value) => [...value].length)),
  valid: [{ input: new Set(['a', 'b']), expected: { value: 2 } }],
  invalid: [
    {
      input: new Set([1]),
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: [0] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;
