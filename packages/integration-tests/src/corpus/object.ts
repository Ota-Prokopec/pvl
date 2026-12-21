// The `pvl.object()` cases of the case corpus: the type check, the
// unknown-key modes, the Shape Methods, Standalone Keys, field and object
// Modifiers, nested Issue paths and the wrong-values checklist, plus the
// compiler's differential cases built on an object, each with the generated
// inputs it was diffed on. Only `defaultMessageWording` spells a default
// message out; every other row reads it from `DEFAULT_MESSAGES`.
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import type { Schema } from '@pcvl/schema';
import { COMPOSITE_INPUT, CYCLIC_OBJECT } from './consts.js';
import { sharedUser } from '../shared/user.js';
import type { Case, Row } from './types.js';

// What the Runtime Argument cases read: a call the compiler can't evaluate,
// so each is emitted as a reference, beside constants it can inline.
const MAX = 9 as const;
const name = pvl.string().min(2);
const LIMIT = Number('4');
const getMessage = (): string => 'from a call';
const emptyMessage = (): string => '';
const messageOptions = { message: getMessage() };
const isNotUser = (value: string): boolean => value !== 'user';
const hoistedError = pvl.instance(TypeError);
const messagedError = pvl.instance(TypeError, messageOptions);
const earliest = new Date(0);
const oneParameter = (a: unknown): unknown => a;
const twoParameters = (a: unknown, b: unknown): unknown => [a, b];
const namedCallback = (): void => {};

export const plain = {
  schema: pvl.compile(pvl.object({ name: pvl.string(), age: pvl.number() })),
  valid: [
    { input: { name: 'ada', age: 36 }, expected: { value: { name: 'ada', age: 36 } } },
    // The output follows the shape's key order, which the comparison suite checks.
    { input: { age: 36, name: 'ada' }, expected: { value: { name: 'ada', age: 36 } } },
    { input: { name: '', age: -0 }, expected: { value: { name: '', age: -0 } } },
    {
      input: Object.freeze({ name: 'žluť 😀', age: 1 }),
      expected: { value: { name: 'žluť 😀', age: 1 } },
    },
    // A null-prototype object is a Plain Object, and the output a plain copy.
    {
      input: Object.assign(Object.create(null) as object, { name: 'ada', age: 1 }),
      expected: { value: { name: 'ada', age: 1 } },
    },
    {
      // Parsed, as a literal `constructor` key trips TypeScript's declaration check.
      input: JSON.parse(
        '{ "name": "ada", "age": 1, "extra": true, "constructor": 1, "0": "zero" }',
      ) as unknown,
      expected: { value: { name: 'ada', age: 1 } },
    },
  ],
  invalid: [
    ...[
      undefined,
      null,
      42,
      Number.NaN,
      'ada',
      '',
      1n,
      true,
      Symbol('object'),
      [],
      ['ada', 36],
      new Date(0),
      new Map([['name', 'ada']]),
      new Set(),
      new (class User {
        public name = 'ada';
        public age = 36;
      })(),
      Object.create({ name: 'ada', age: 36 }) as object,
      Object.setPrototypeOf([], Object.prototype) as object,
      (): void => {},
      new String('ada'),
    ].map((input): Row => ({
      input,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.objectSchema.type, path: undefined },
        ],
      },
    })),
    // Every failing field is reported, in shape order.
    ...[{}, { name: 42, age: 'old' }, CYCLIC_OBJECT].map((input): Row => ({
      input,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['name'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: ['age'] },
        ],
      },
    })),
    {
      input: Object.freeze({ name: 'ada', age: null }),
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: ['age'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The few rows that pin each default message's literal wording.
export const defaultMessageWording = {
  schema: pvl.compile(pvl.object({ name: pvl.string() }).strict()),
  valid: [{ input: { name: 'ada' }, expected: { value: { name: 'ada' } } }],
  invalid: [
    {
      input: 'ada',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'Expected object', path: undefined }] },
    },
    {
      input: { name: 'ada', extra: 1 },
      expected: {
        issues: [{ code: 'UNRECOGNIZED_KEY', message: 'Unrecognized key', path: ['extra'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const empty = {
  schema: pvl.compile(pvl.object({})),
  valid: [
    { input: {}, expected: { value: {} } },
    { input: { extra: 1 }, expected: { value: {} } },
  ],
  invalid: [
    {
      input: [],
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.objectSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// An object's `{ message }` replaces only its own type check's: its fields',
// elements' and `.strict()`'s keep theirs, at every level.
export const compositeLiteralMessages = {
  schema: pvl.compile(
    pvl
      .object(
        {
          inner: pvl
            .object({ name: pvl.string({ message: 'not text' }) }, { message: 'no inner' })
            .strict(),
          list: pvl
            .array(pvl.array(pvl.number(), { message: 'no row' }), { message: 'no list' })
            .min(1)
            .optional(),
          tags: pvl.array(pvl.object({ code: pvl.string() }, { message: 'no tag' })).nullable(),
        },
        { message: 'no form' },
      )
      .strict({ message: 'unknown' }),
  ),
  valid: [
    {
      input: { inner: { name: 'a' }, list: [[1]], tags: null },
      expected: { value: { inner: { name: 'a' }, list: [[1]], tags: null } },
    },
  ],
  invalid: [
    {
      input: 'form',
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'no form', path: undefined }] },
    },
    {
      input: { inner: 1, list: 1, tags: [1] },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'no inner', path: ['inner'] },
          { code: 'INVALID_TYPE', message: 'no list', path: ['list'] },
          { code: 'INVALID_TYPE', message: 'no tag', path: ['tags', 0] },
        ],
      },
    },
    {
      input: { inner: { name: 1, extra: 1 }, list: [1], tags: [{ code: 1 }] },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'not text', path: ['inner', 'name'] },
          { code: 'INVALID_TYPE', message: 'no row', path: ['list', 0] },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['tags', 0, 'code'],
          },
        ],
      },
    },
    // A failed field skips the outer `.strict()`.
    {
      input: { inner: { name: 'a', extra: 1 }, list: [], tags: null, extra: 1 },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['inner', 'extra'],
          },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.arraySchema.min, path: ['list'] },
        ],
      },
    },
    {
      input: { inner: { name: 'a' }, tags: null, extra: 1 },
      expected: { issues: [{ code: 'UNRECOGNIZED_KEY', message: 'unknown', path: ['extra'] }] },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const compositeRuntimeArgumentMessages = {
  schema: pvl.compile(
    pvl.object(
      {
        inner: pvl.object({ name: pvl.string().max(LIMIT) }, messageOptions).strict(),
        list: pvl
          .array(pvl.array(pvl.number(), { message: getMessage() }), messageOptions)
          .optional(),
        tags: pvl.array(pvl.string(), { message: emptyMessage() }).nullable(),
      },
      { message: getMessage() },
    ),
  ),
  valid: [
    {
      input: { inner: { name: 'abcd' }, tags: [] },
      expected: { value: { inner: { name: 'abcd' }, tags: [] } },
    },
  ],
  invalid: [
    {
      input: 1,
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'from a call', path: undefined }] },
    },
    {
      input: { inner: [], list: [1], tags: 'a' },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'from a call', path: ['inner'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['list', 0] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['tags'] },
        ],
      },
    },
    {
      input: { inner: { name: 'abcde' }, list: 1, tags: null },
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: ['inner', 'name'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['list'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default.
export const compositeEmptyMessages = {
  schema: pvl.compile(
    pvl.object({ list: pvl.array(pvl.boolean(), { message: '' }) }, { message: emptyMessage() }),
  ),
  valid: [{ input: { list: [true] }, expected: { value: { list: [true] } } }],
  invalid: [
    {
      input: null,
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
    {
      input: { list: {} },
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['list'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Unknown keys are stripped by default, and the input is never mutated.
export const strip = {
  schema: pvl.compile(pvl.object({ name: pvl.string() })),
  valid: [
    { input: { name: 'ada', extra: true }, expected: { value: { name: 'ada' } } },
    {
      input: JSON.parse('{ "name": "ada", "__proto__": { "polluted": true } }') as unknown,
      expected: { value: { name: 'ada' } },
    },
  ],
  invalid: [
    {
      input: { extra: 'ada' },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['name'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.strict()` reports each undeclared key once every field passes, in key order.
export const strict = {
  schema: pvl.compile(
    pvl.object({ name: pvl.string(), role: pvl.enum({ A: 'a', B: 1 }) }).strict(),
  ),
  valid: [
    { input: { name: 'ada', role: 'a' }, expected: { value: { name: 'ada', role: 'a' } } },
    { input: { role: 1, name: '' }, expected: { value: { name: '', role: 1 } } },
  ],
  invalid: [
    {
      input: { name: 'ada', role: 1, b: 2, a: 1, 0: 0 },
      expected: {
        issues: [
          { code: 'UNRECOGNIZED_KEY', message: DEFAULT_MESSAGES.objectSchema.strict, path: ['0'] },
          { code: 'UNRECOGNIZED_KEY', message: DEFAULT_MESSAGES.objectSchema.strict, path: ['b'] },
          { code: 'UNRECOGNIZED_KEY', message: DEFAULT_MESSAGES.objectSchema.strict, path: ['a'] },
        ],
      },
    },
    {
      input: JSON.parse('{ "name": "ada", "role": "a", "__proto__": 1 }') as unknown,
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['__proto__'],
          },
        ],
      },
    },
    {
      input: { name: 1, role: 'A', extra: 1 },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['name'] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.enumSchema.type, path: ['role'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const strictWithMessage = {
  schema: pvl.compile(pvl.object({ name: pvl.string() }).strict({ message: 'no extras' })),
  valid: [{ input: { name: 'ada' }, expected: { value: { name: 'ada' } } }],
  invalid: [
    {
      input: { name: 'ada', extra: true },
      expected: { issues: [{ code: 'UNRECOGNIZED_KEY', message: 'no extras', path: ['extra'] }] },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.passthrough()` keeps undeclared keys, a parsed `__proto__` one as an own key.
export const passthrough = {
  schema: pvl.compile(pvl.object({ name: pvl.string().optional() }).passthrough()),
  valid: [
    {
      input: { name: 'ada', extra: true },
      expected: { value: { name: 'ada', extra: true } },
    },
    { input: { extra: [1] }, expected: { value: { extra: [1] } } },
    {
      input: JSON.parse('{ "name": "ada", "__proto__": { "polluted": true } }') as unknown,
      expected: {
        value: JSON.parse('{ "name": "ada", "__proto__": { "polluted": true } }') as unknown,
      },
    },
  ],
  invalid: [
    {
      input: { name: 42, extra: true },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['name'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The unknown-key mode chained last wins.
export const passthroughThenStrict = {
  schema: pvl.compile(pvl.object({ name: pvl.string() }).passthrough().strict()),
  valid: [{ input: { name: 'ada' }, expected: { value: { name: 'ada' } } }],
  invalid: [
    {
      input: { name: 'ada', extra: true },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['extra'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const strictThenPassthrough = {
  schema: pvl.compile(pvl.object({ name: pvl.string() }).strict().passthrough()),
  valid: [
    { input: { name: 'ada', extra: true }, expected: { value: { name: 'ada', extra: true } } },
  ],
  invalid: [
    {
      input: { extra: true },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['name'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A second `.strict()` replaces the first, at its own place in the chain.
export const strictReplacedAfterRefine = {
  schema: pvl.compile(
    pvl
      .object({ name: pvl.string() })
      .strict()
      .refine((value) => value.name !== 'a')
      .strict({ message: 'extra' }),
  ),
  valid: [{ input: { name: 'b' }, expected: { value: { name: 'b' } } }],
  invalid: [
    {
      input: { name: 'a', other: 1 },
      expected: {
        issues: [
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined },
          { code: 'UNRECOGNIZED_KEY', message: 'extra', path: ['other'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.optional()` survives a later `.strict()`, and `.refine()` before `.strict()` still runs.
export const optionalThenStrict = {
  schema: pvl.compile(
    pvl
      .object({ name: pvl.string() })
      .refine((value) => value.name !== 'root', { message: 'reserved name' })
      .optional()
      .strict(),
  ),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: { name: 'ada' }, expected: { value: { name: 'ada' } } },
  ],
  invalid: [
    {
      input: { name: 'root' },
      expected: { issues: [{ code: 'CUSTOM', message: 'reserved name', path: undefined }] },
    },
    {
      input: { name: 'ada', extra: 1 },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['extra'],
          },
        ],
      },
    },
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.objectSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.extend()` adds fields and replaces a redeclared one in its place.
export const extended = {
  schema: pvl.compile(
    pvl
      .object({ id: pvl.string(), name: pvl.string().optional() })
      .extend({ id: pvl.number().int(), age: pvl.number() }),
  ),
  valid: [
    {
      input: { age: 36, name: 'ada', id: 1 },
      expected: { value: { id: 1, name: 'ada', age: 36 } },
    },
    { input: { id: 0, age: 0 }, expected: { value: { id: 0, age: 0 } } },
  ],
  invalid: [
    {
      input: { id: 'a', name: 1 },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: ['id'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['name'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: ['age'] },
        ],
      },
    },
    {
      input: { id: 1.5, age: 1 },
      expected: {
        issues: [{ code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: ['id'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.omit()` drops a field, and `.strict()` after it reports that key.
export const omitted = {
  schema: pvl.compile(
    pvl
      .object({ id: pvl.string(), password: pvl.string(), name: pvl.string().standalone() })
      .omit({ password: true })
      .strict(),
  ),
  valid: [{ input: { id: 'a', name: 'ada' }, expected: { value: { id: 'a', name: 'ada' } } }],
  invalid: [
    {
      input: { id: 'a', name: 'ada', password: 'x' },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['password'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The `pvl.object()` of `omitted`'s final shape, which compiles to exactly what `omitted` does.
export const omittedHandwritten = {
  schema: pvl.compile(pvl.object({ id: pvl.string(), name: pvl.string().standalone() }).strict()),
  valid: [{ input: { id: 'a', name: 'ada' }, expected: { value: { id: 'a', name: 'ada' } } }],
  invalid: [
    {
      input: { id: 'a', name: 'ada', password: 'x' },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['password'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.pick()` keeps only the masked keys, in shape order, after an `.extend()`.
export const picked = {
  schema: pvl.compile(
    pvl
      .object({ id: pvl.string(), password: pvl.string(), tags: pvl.array(pvl.string()) })
      .extend({ age: pvl.number() })
      .pick({ id: true, age: true })
      .passthrough(),
  ),
  valid: [
    {
      input: { age: 1, password: 1, id: 'a' },
      expected: { value: { age: 1, password: 1, id: 'a' } },
    },
  ],
  invalid: [
    {
      input: { tags: [] },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['id'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: ['age'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The Shape Methods chain, and `.refine()` follows them.
export const shapeMethodsChained = {
  schema: pvl.compile(
    pvl
      .object({ id: pvl.string(), name: pvl.string(), password: pvl.string() })
      .extend({ email: pvl.string() })
      .omit({ password: true })
      .pick({ id: true, email: true })
      .refine((value) => value.id !== 'root'),
  ),
  valid: [
    {
      input: { id: 'a', name: 'ada', password: 'x', email: 'a@b.c' },
      expected: { value: { id: 'a', email: 'a@b.c' } },
    },
  ],
  invalid: [
    {
      input: { id: 'root', email: '' },
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
    {
      input: { id: 'a', password: 'x' },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['email'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A masked key with a dot, `constructor`, `prototype` or `__proto__` is read as a key.
export const maskedSpecialKeys = {
  schema: pvl.compile(
    pvl
      .object({
        'a.b': pvl.string(),
        a: pvl.object({ b: pvl.string() }),
        ['constructor']: pvl.string(),
        prototype: pvl.string(),
        ['__proto__']: pvl.string(),
      })
      .pick({ ['__proto__']: true, prototype: true, ['constructor']: true, 'a.b': true }),
  ),
  valid: [
    {
      input: JSON.parse(
        '{ "a.b": "x", "constructor": "y", "prototype": "z", "__proto__": "w", "a": 1 }',
      ) as unknown,
      expected: {
        value: JSON.parse(
          '{ "a.b": "x", "constructor": "y", "prototype": "z", "__proto__": "w" }',
        ) as unknown,
      },
    },
  ],
  invalid: [
    {
      input: { a: { b: 'x' } },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['a.b'] },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['constructor'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['prototype'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['__proto__'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Integer keys come first, in ascending order, as JavaScript enumerates them.
export const integerKeys = {
  schema: pvl.compile(pvl.object({ b: pvl.string(), 1: pvl.number(), 0: pvl.boolean() })),
  valid: [
    {
      input: { b: 'x', 1: 1, 0: false },
      expected: { value: { 0: false, 1: 1, b: 'x' } },
    },
  ],
  invalid: [
    {
      input: {},
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.booleanSchema.type, path: ['0'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: ['1'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['b'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const everyPrimitive = {
  schema: pvl.compile(
    pvl.object({
      name: pvl.string().min(2).max(5),
      code: pvl.string().length(2),
      age: pvl.number().int().min(0).max(120).optional(),
      admin: pvl.boolean().nullable(),
      id: pvl.bigint().min(1n).max(100n),
      kind: pvl.literal('user'),
      role: pvl.enum(['ADMIN', 'USER']),
    }),
  ),
  valid: [
    {
      input: { name: 'ada', code: 'cz', admin: null, id: 1n, kind: 'user', role: 'ADMIN' },
      expected: {
        value: { name: 'ada', code: 'cz', admin: null, id: 1n, kind: 'user', role: 'ADMIN' },
      },
    },
    {
      input: {
        name: 'abcde',
        code: 'cz',
        age: 120,
        admin: true,
        id: 100n,
        kind: 'user',
        role: 'USER',
      },
      expected: {
        value: {
          name: 'abcde',
          code: 'cz',
          age: 120,
          admin: true,
          id: 100n,
          kind: 'user',
          role: 'USER',
        },
      },
    },
  ],
  invalid: [
    {
      input: { name: 'a', code: 'c', age: 1.5, admin: 'x', id: 0n, kind: 'x', role: 'admin' },
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: ['name'] },
          {
            code: 'INVALID_LENGTH',
            message: DEFAULT_MESSAGES.stringSchema.length,
            path: ['code'],
          },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: ['age'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.booleanSchema.type, path: ['admin'] },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.bigintSchema.min, path: ['id'] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: ['kind'] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.enumSchema.type, path: ['role'] },
        ],
      },
    },
    {
      input: {
        name: 'abcdef',
        code: 'cz',
        age: 121,
        admin: false,
        id: 101n,
        kind: 'user',
        role: 'USER',
      },
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: ['name'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: ['age'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.bigintSchema.max, path: ['id'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const customMessages = {
  schema: pvl.compile(
    pvl.object({
      name: pvl.string().min(3, { message: 'too short' }).max(4, { message: '' }),
      count: pvl.number().int({ message: 'whole' }).min(-1, { message: 'low' }),
      'e-mail': pvl.string().nullable().optional(),
      ['__proto__']: pvl.string().optional(),
    }),
  ),
  valid: [
    {
      input: JSON.parse(
        '{ "name": "abc", "count": -1, "e-mail": null, "__proto__": "p" }',
      ) as unknown,
      expected: {
        value: JSON.parse(
          '{ "name": "abc", "count": -1, "e-mail": null, "__proto__": "p" }',
        ) as unknown,
      },
    },
    {
      input: Object.assign(Object.create(null) as object, { name: 'abcd', count: 0 }),
      expected: { value: { name: 'abcd', count: 0 } },
    },
  ],
  invalid: [
    // An optional `__proto__` field reads the inherited `Object.prototype` off
    // an object without that own key, and rejects it, on both paths alike.
    {
      input: { name: 'abcd', count: 0 },
      expected: {
        issues: [
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['__proto__'],
          },
        ],
      },
    },
    {
      input: JSON.parse('{ "name": "ab", "count": -1.5, "e-mail": 1, "__proto__": 1 }') as unknown,
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: 'too short', path: ['name'] },
          { code: 'NOT_INTEGER', message: 'whole', path: ['count'] },
          { code: 'TOO_SMALL', message: 'low', path: ['count'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['e-mail'] },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['__proto__'],
          },
        ],
      },
    },
    {
      input: Object.assign(Object.create(null) as object, { name: 'abcde', count: 0 }),
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.common.empty, path: ['name'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const literals = {
  schema: pvl.compile(
    pvl.object({
      one: pvl.literal(1),
      negativeZero: pvl.literal(-0).optional(),
      big: pvl.literal(1n).optional(),
      yes: pvl.literal(true).optional(),
    }),
  ),
  valid: [
    {
      input: { one: 1, negativeZero: -0, big: 1n, yes: true },
      expected: { value: { one: 1, negativeZero: -0, big: 1n, yes: true } },
    },
  ],
  invalid: [
    {
      input: { one: '1', negativeZero: 0, big: 1, yes: 1 },
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: ['one'] },
          {
            code: 'INVALID_VALUE',
            message: DEFAULT_MESSAGES.literalSchema.type,
            path: ['negativeZero'],
          },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: ['big'] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: ['yes'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A field read from a constant, and a bound read from a literal constant.
export const constants = {
  schema: pvl.compile(pvl.object({ name, age: pvl.number().max(MAX) })),
  valid: [{ input: { name: 'ab', age: 9 }, expected: { value: { name: 'ab', age: 9 } } }],
  invalid: [
    {
      input: { name: 'a', age: 10 },
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: ['name'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: ['age'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const unaryOperators = {
  schema: pvl.compile(
    pvl.object({
      yes: pvl.literal(!0),
      admin: pvl.literal(!1).optional(),
      name: pvl.string().min(+'2').max(+5),
      count: pvl.number().min(-+1).max(+MAX).optional(),
    }),
  ),
  valid: [
    {
      input: { yes: true, admin: false, name: 'ab', count: -1 },
      expected: { value: { yes: true, admin: false, name: 'ab', count: -1 } },
    },
  ],
  invalid: [
    {
      input: { yes: false, admin: true, name: 'abcdef', count: 10 },
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: ['yes'] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: ['admin'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: ['name'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: ['count'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const runtimeArguments = {
  schema: pvl.compile(
    pvl
      .object({
        name: pvl
          .string()
          .min(LIMIT - 3)
          .max(LIMIT, messageOptions),
        count: pvl
          .number()
          .int({ message: getMessage() })
          .max(LIMIT * 10),
        big: pvl.bigint().max(BigInt(LIMIT)).optional(),
        list: pvl
          .array(pvl.boolean())
          .length(LIMIT - 2, { message: emptyMessage() })
          .optional(),
      })
      .strict(messageOptions),
  ),
  valid: [
    {
      input: { name: 'abcd', count: 40, big: 4n, list: [true, false] },
      expected: { value: { name: 'abcd', count: 40, big: 4n, list: [true, false] } },
    },
  ],
  invalid: [
    {
      input: { name: 'abcde', count: 40.5, big: 5n, list: [true] },
      expected: {
        issues: [
          { code: 'TOO_BIG', message: 'from a call', path: ['name'] },
          { code: 'NOT_INTEGER', message: 'from a call', path: ['count'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: ['count'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.bigintSchema.max, path: ['big'] },
          { code: 'INVALID_LENGTH', message: DEFAULT_MESSAGES.common.empty, path: ['list'] },
        ],
      },
    },
    {
      input: { name: 'a', count: 1, extra: 1 },
      expected: { issues: [{ code: 'UNRECOGNIZED_KEY', message: 'from a call', path: ['extra'] }] },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Every Constraint given a Runtime Argument and no options reports its default message.
export const runtimeArgumentDefaultMessages = {
  schema: pvl.compile(
    pvl
      .object({
        name: pvl
          .string()
          .min(LIMIT - 3)
          .max(LIMIT)
          .optional(),
        code: pvl
          .string()
          .length(LIMIT - 3)
          .optional(),
        count: pvl.number().min(-LIMIT).max(LIMIT).optional(),
        big: pvl.bigint().min(BigInt(-LIMIT)).max(BigInt(LIMIT)).optional(),
        list: pvl
          .array(pvl.boolean())
          .min(LIMIT - 4)
          .max(LIMIT - 2)
          .optional(),
        tags: pvl
          .array(pvl.boolean())
          .length(LIMIT - 4)
          .optional(),
      })
      .strict(),
  ),
  valid: [
    {
      input: { name: 'a', code: 'c', count: -4, big: -4n, list: [], tags: [] },
      expected: { value: { name: 'a', code: 'c', count: -4, big: -4n, list: [], tags: [] } },
    },
  ],
  invalid: [
    {
      input: { name: '', code: 'cz', count: -5, big: -5n, list: [true, true, true], tags: [true] },
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: ['name'] },
          {
            code: 'INVALID_LENGTH',
            message: DEFAULT_MESSAGES.stringSchema.length,
            path: ['code'],
          },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: ['count'] },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.bigintSchema.min, path: ['big'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.arraySchema.max, path: ['list'] },
          { code: 'INVALID_LENGTH', message: DEFAULT_MESSAGES.arraySchema.length, path: ['tags'] },
        ],
      },
    },
    {
      input: { name: 'abcde', count: 5, big: 5n },
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: ['name'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: ['count'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.bigintSchema.max, path: ['big'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Nested objects report the full path, and each level keeps its own unknown-key mode.
export const nestedObjects = {
  schema: pvl.compile(
    pvl.object({
      name: pvl.string(),
      inner: pvl.object({
        name: pvl.string().min(2),
        inner: pvl.object({ age: pvl.number() }).strict(),
      }),
      list: pvl.object({ name: pvl.string() }).passthrough().optional(),
    }),
  ),
  valid: [
    {
      input: {
        name: 'a',
        inner: { name: 'ab', inner: { age: 1 }, extra: 1 },
        list: { name: 'b', extra: 2 },
      },
      expected: {
        value: {
          name: 'a',
          inner: { name: 'ab', inner: { age: 1 } },
          list: { name: 'b', extra: 2 },
        },
      },
    },
  ],
  invalid: [
    {
      input: { name: 'a', inner: { name: 'a', inner: { age: 'x' } }, list: { name: 1 } },
      expected: {
        issues: [
          {
            code: 'TOO_SMALL',
            message: DEFAULT_MESSAGES.stringSchema.min,
            path: ['inner', 'name'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.numberSchema.type,
            path: ['inner', 'inner', 'age'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['list', 'name'],
          },
        ],
      },
    },
    {
      input: { name: 'a', inner: { name: 'ab', inner: { age: 1, extra: 1 } } },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['inner', 'inner', 'extra'],
          },
        ],
      },
    },
    {
      input: { name: 'a', inner: 'ab' },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.objectSchema.type, path: ['inner'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Each field's own Modifiers run at its key: an absent `.optional()` field is
// left out of the output, an absent `.default()` field filled in and its
// failing default reported at its key.
export const fieldModifiers = {
  schema: pvl.compile(
    pvl.object({
      nickname: pvl.string().optional(),
      partner: pvl.string().nullable(),
      length: pvl.string().transform((value) => value.length),
      age: pvl.number().coerce(),
      role: pvl.string().default('guest'),
      code: pvl.string().min(3).default(''),
      title: pvl
        .string()
        .refine((value) => value.length > 3, { message: 'too short' })
        .optional(),
    }),
  ),
  valid: [
    {
      input: { partner: null, length: 'ada', age: '36', code: 'abc' },
      expected: { value: { partner: null, length: 3, age: 36, role: 'guest', code: 'abc' } },
    },
    {
      input: {
        nickname: 'a',
        partner: 'b',
        length: '',
        age: 1,
        role: 'admin',
        code: 'abc',
        title: 'dame',
      },
      expected: {
        value: {
          nickname: 'a',
          partner: 'b',
          length: 0,
          age: 1,
          role: 'admin',
          code: 'abc',
          title: 'dame',
        },
      },
    },
  ],
  invalid: [
    {
      input: { partner: undefined, length: 1, age: 'x', title: 'sir' },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['partner'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['length'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: ['age'] },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: ['code'] },
          { code: 'CUSTOM', message: 'too short', path: ['title'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const coercedFields = {
  schema: pvl.compile(
    pvl.object({
      name: pvl.string().optional().coerce(),
      code: pvl.string().coerce().optional(),
      age: pvl.number().coerce().int().max(MAX),
      admin: pvl.boolean().coerce().nullable(),
      id: pvl.bigint().coerce().min(1n),
      one: pvl.literal(1).coerce(),
      kind: pvl.literal('user').coerce().optional(),
      yes: pvl.literal(true).coerce().optional(),
      big: pvl.literal(1n).nullable().coerce().optional(),
    }),
  ),
  // A string's `.coerce()` converts an absent field; a boolean's and a literal `true`'s leave it alone.
  valid: [
    {
      input: { name: 1, age: '9', admin: 0, id: '1', one: '1', kind: 'user', yes: 1, big: null },
      expected: {
        value: {
          name: '1',
          code: 'undefined',
          age: 9,
          admin: false,
          id: 1n,
          one: 1,
          kind: 'user',
          yes: true,
          big: null,
        },
      },
    },
  ],
  invalid: [
    {
      input: { age: '9.5', id: '0', one: 2 },
      expected: {
        issues: [
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: ['age'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: ['age'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.booleanSchema.type, path: ['admin'] },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.bigintSchema.min, path: ['id'] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: ['one'] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: ['kind'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
  mayThrow: "`String()` throws on an object it can't convert, such as a null-prototype one",
} satisfies Case;

export const transformedFields = {
  schema: pvl.compile(
    pvl.object({
      name: pvl
        .string()
        .optional()
        .transform((value) => value ?? 'none'),
      age: pvl.number().transform((value) => (value > 3 ? value : undefined)),
      code: pvl
        .string()
        .coerce()
        .transform((value) => (value === 'undefined' ? undefined : value)),
      kind: pvl
        .string()
        .optional()
        .transform((value) => value),
      list: pvl
        .array(
          pvl
            .string()
            .coerce()
            .transform((value) => value.length),
        )
        .optional(),
    }),
  ),
  // A field absent from the input is left out of the output when it transforms to `undefined`.
  valid: [
    {
      input: { age: 1 },
      expected: { value: { name: 'none', age: undefined } },
    },
    {
      input: { name: 'a', age: 4, code: 1, kind: 'k', list: [1, 'ab'] },
      expected: { value: { name: 'a', age: 4, code: '1', kind: 'k', list: [1, 2] } },
    },
  ],
  invalid: [
    {
      input: { name: 1, age: '4' },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['name'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: ['age'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
  mayThrow: "`String()` throws on an object it can't convert, such as a null-prototype one",
} satisfies Case;

// An object's own Modifiers run on its output, a failed field skipping them.
export const transformedObject = {
  schema: pvl.compile(
    pvl
      .object({ name: pvl.string().transform((value) => value.length) })
      .strict()
      .refine((value) => value.name !== 1)
      .nullable()
      .transform((value) => (value === null ? 'none' : [value.name])),
  ),
  valid: [
    { input: null, expected: { value: 'none' } },
    { input: { name: 'ab' }, expected: { value: [2] } },
  ],
  invalid: [
    {
      input: { name: 'a' },
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
    {
      input: { name: 'ab', extra: 1 },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['extra'],
          },
        ],
      },
    },
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.objectSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.refine()` runs on the stripped value by default.
export const refinedStrippedObject = {
  schema: pvl.compile(
    pvl
      .object({ name: pvl.string().refine(isNotUser) })
      .refine((value) => Object.keys(value).length === 1),
  ),
  valid: [{ input: { name: 'ada', extra: 1 }, expected: { value: { name: 'ada' } } }],
  invalid: [
    {
      input: { name: 'user' },
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: ['name'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A `.refine()` before or after `.strict()` sees the undeclared keys, and every one runs.
export const refinedStrictObject = {
  schema: pvl.compile(
    pvl
      .object({ name: pvl.string() })
      .refine((value) => Object.keys(value).length < 2, { message: 'keys' })
      .strict()
      .refine((value) => value.name !== 'a', messageOptions)
      .nullable(),
  ),
  valid: [
    { input: null, expected: { value: null } },
    { input: { name: 'b' }, expected: { value: { name: 'b' } } },
  ],
  invalid: [
    {
      input: { name: 'a', extra: 1 },
      expected: {
        issues: [
          { code: 'CUSTOM', message: 'keys', path: undefined },
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['extra'],
          },
          { code: 'CUSTOM', message: 'from a call', path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const refinedPassthroughObject = {
  schema: pvl.compile(
    pvl
      .object({ name: pvl.string().optional() })
      .passthrough()
      .refine((value) => value.extra !== 1),
  ),
  valid: [{ input: { extra: 2 }, expected: { value: { extra: 2 } } }],
  invalid: [
    {
      input: { extra: 1 },
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.default()` replaces `undefined`, and the value is then validated, in chain order.
export const defaultedFields = {
  schema: pvl.compile(
    pvl.object({
      name: pvl.string().min(2).default('guest'),
      code: pvl.string().min(5).default('ab'),
      role: pvl.string().optional().default('dead'),
      kind: pvl.string().default('first').optional(),
      admin: pvl.boolean().coerce().default(true),
      age: pvl.number().default(LIMIT).nullable(),
      list: pvl.array(pvl.string()).default(['a']).min(1),
      inner: pvl.object({ name: pvl.string().default('x') }).default({ name: 'y' }),
      count: pvl
        .string()
        .default('abc')
        .transform((value) => value.length),
    }),
  ),
  valid: [
    {
      input: { code: 'abcde' },
      expected: {
        value: {
          name: 'guest',
          code: 'abcde',
          kind: 'first',
          admin: true,
          age: 4,
          list: ['a'],
          inner: { name: 'y' },
          count: 3,
        },
      },
    },
    {
      input: { code: 'abcde', admin: 1, age: null, inner: {}, count: '' },
      expected: {
        value: {
          name: 'guest',
          code: 'abcde',
          kind: 'first',
          admin: true,
          age: null,
          list: ['a'],
          inner: { name: 'x' },
          count: 0,
        },
      },
    },
  ],
  invalid: [
    {
      input: { name: null, list: [] },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['name'] },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: ['code'] },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.arraySchema.min, path: ['list'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const symbolModifiers = {
  schema: pvl.compile(
    pvl.object({
      tag: pvl.symbol().nullable(),
      list: pvl.array(pvl.symbol().optional()).max(2),
      id: pvl
        .symbol()
        .refine((value) => value.description === 'id')
        .transform((value) => value.description),
    }),
  ),
  valid: [
    {
      input: { tag: null, list: [undefined, Symbol.iterator], id: Symbol('id') },
      expected: { value: { tag: null, list: [undefined, Symbol.iterator], id: 'id' } },
    },
  ],
  invalid: [
    {
      input: { tag: 'a', list: [1], id: Symbol('x') },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.symbolSchema.type, path: ['tag'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.symbolSchema.type, path: ['list', 0] },
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: ['id'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const dateConstraints = {
  schema: pvl.compile(
    pvl.object({
      at: pvl.date().min(earliest).max(new Date(1000)).optional(),
      on: pvl.date().exact(new Date(1000), { message: 'not then' }).nullable(),
      list: pvl.array(pvl.date().optional().coerce().exact(earliest, messageOptions)).max(2),
      id: pvl
        .date()
        .coerce()
        .min(new Date(999))
        .refine((value) => value.getTime() % 2 === 0)
        .transform((value) => value.getTime()),
    }),
  ),
  valid: [
    {
      input: { at: new Date(1000), on: null, list: [0, undefined], id: 1000 },
      expected: {
        value: { at: new Date(1000), on: null, list: [new Date(0), undefined], id: 1000 },
      },
    },
  ],
  invalid: [
    {
      input: { at: new Date(1001), on: new Date(999), list: [1], id: 998 },
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.dateSchema.max, path: ['at'] },
          { code: 'INVALID_VALUE', message: 'not then', path: ['on'] },
          { code: 'INVALID_VALUE', message: 'from a call', path: ['list', 0] },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.dateSchema.min, path: ['id'] },
        ],
      },
    },
    {
      input: { at: new Date(Number.NaN), on: '1970', list: [], id: 'x' },
      expected: {
        issues: [
          {
            code: 'INVALID_VALUE',
            message: DEFAULT_MESSAGES.dateSchema.invalidDate,
            path: ['at'],
          },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.dateSchema.type, path: ['on'] },
          {
            code: 'INVALID_VALUE',
            message: DEFAULT_MESSAGES.dateSchema.invalidDate,
            path: ['id'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// An invalid bound fails every Date, whose default message then throws, as
// the interpreted one does: the arbitrary's Dates compare the throws.
export const invalidDateBounds = {
  schema: pvl.compile(
    pvl.object({
      at: pvl.date().min(new Date('x')).optional(),
      on: pvl.date().max(new Date('x')).optional(),
      id: pvl.date().exact(new Date('x')).optional(),
    }),
  ),
  valid: [{ input: {}, expected: { value: {} } }],
  invalid: [
    {
      input: { at: 1 },
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.dateSchema.type, path: ['at'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const functionConstraints = {
  schema: pvl.compile(
    pvl.object({
      on: pvl
        .function()
        .min(LIMIT - 3, { message: 'needs one' })
        .max(LIMIT - 2)
        .optional(),
      list: pvl
        .array(
          pvl
            .function()
            .length(LIMIT - 2, messageOptions)
            .nullable(),
        )
        .max(2),
      id: pvl
        .function()
        .max(1)
        .refine((value) => value.length === 0)
        .transform((value) => value.name),
    }),
  ),
  valid: [
    {
      input: { on: oneParameter, list: [null, twoParameters], id: namedCallback },
      expected: { value: { on: oneParameter, list: [null, twoParameters], id: 'namedCallback' } },
    },
  ],
  invalid: [
    {
      input: { on: (): void => {}, list: [(): void => {}], id: (a: unknown): unknown => a },
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: 'needs one', path: ['on'] },
          { code: 'INVALID_LENGTH', message: 'from a call', path: ['list', 0] },
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: ['id'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const regexpModifiers = {
  schema: pvl.compile(
    pvl.object({
      pattern: pvl.regexp().nullable(),
      list: pvl.array(pvl.regexp().optional()).max(2),
      global: pvl
        .regexp()
        .refine((value) => value.global, { message: 'not global' })
        .transform((value) => value.source),
    }),
  ),
  valid: [
    {
      input: { pattern: null, list: [undefined], global: /a/gu },
      expected: { value: { pattern: null, list: [undefined], global: 'a' } },
    },
  ],
  invalid: [
    {
      input: { pattern: 'a', list: [/a/u, /b/u, /c/u], global: /a/u },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.regexpSchema.type, path: ['pattern'] },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.arraySchema.max, path: ['list'] },
          { code: 'CUSTOM', message: 'not global', path: ['global'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const instanceModifiers = {
  schema: pvl.compile(
    pvl.object({
      at: pvl.instance(Date).optional(),
      on: hoistedError.nullable(),
      list: pvl.array(pvl.instance(Uint8Array).nullable()).max(2),
      id: pvl
        .instance(Error)
        .refine((value) => value.message === 'e')
        .transform((value) => value.message),
      kind: pvl.instance(ArrayBuffer).default(new ArrayBuffer(1)),
    }),
  ),
  valid: [
    {
      input: { on: new TypeError('t'), list: [null], id: new RangeError('e') },
      expected: {
        value: { on: new TypeError('t'), list: [null], id: 'e', kind: new ArrayBuffer(1) },
      },
    },
  ],
  invalid: [
    {
      input: {
        at: 0,
        on: new Error('t'),
        list: [new Uint16Array(1)],
        id: new Error('x'),
        kind: null,
      },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.instanceSchema.type, path: ['at'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.instanceSchema.type, path: ['on'] },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.instanceSchema.type,
            path: ['list', 0],
          },
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: ['id'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.instanceSchema.type, path: ['kind'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const neverModifiers = {
  schema: pvl.compile(
    pvl.object({
      absent: pvl.never().optional(),
      empty: pvl.never().nullable(),
      either: pvl.never().optional().nullable(),
      list: pvl.array(pvl.never().nullable()).max(2),
      named: pvl
        .never()
        .nullable()
        .refine((value) => value === null)
        .transform((value) => String(value)),
      defaulted: pvl
        .never()
        .default('x' as never)
        .optional(),
    }),
  ),
  // `defaulted` defaults before `.optional()` sees `undefined`, and no value is a never, so nothing is valid.
  valid: [],
  invalid: [
    {
      input: { empty: null, either: null, list: [null], named: null, defaulted: undefined },
      expected: {
        issues: [
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.neverSchema.type,
            path: ['defaulted'],
          },
        ],
      },
    },
    {
      input: { absent: null, empty: undefined, list: [1], named: 1 },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.neverSchema.type, path: ['absent'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.neverSchema.type, path: ['empty'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.neverSchema.type, path: ['list', 0] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.neverSchema.type, path: ['named'] },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.neverSchema.type,
            path: ['defaulted'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `pvl.any()` has no base check, so its Modifiers run on every value.
export const anyModifiers = {
  schema: pvl.compile(
    pvl.object({
      data: pvl.any(),
      list: pvl.array(pvl.any().optional()).max(2),
      name: pvl
        .any()
        .nullable()
        .refine((value) => value !== 'user', { message: 'user' })
        .transform((value) => typeof value),
      kind: pvl.any().default('none'),
    }),
  ),
  valid: [
    {
      input: { list: [undefined, 1], name: null },
      expected: { value: { list: [undefined, 1], name: 'object', kind: 'none' } },
    },
  ],
  invalid: [
    {
      input: { list: [1, 2, 3], name: 'user' },
      expected: {
        issues: [
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.arraySchema.max, path: ['list'] },
          { code: 'CUSTOM', message: 'user', path: ['name'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A type predicate's `.refine()` narrows a field's Output (ADR-0051).
export const narrowedField = {
  schema: pvl.compile(
    pvl.object({
      name: pvl.string().refine((value) => value === 'ahoj'),
      list: pvl
        .array(pvl.number())
        .refine((value) => value.length > 0)
        .optional(),
    }),
  ),
  valid: [{ input: { name: 'ahoj', list: [1] }, expected: { value: { name: 'ahoj', list: [1] } } }],
  invalid: [
    {
      input: { name: 'Ahoj', list: [] },
      expected: {
        issues: [
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: ['name'] },
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: ['list'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A field whose Output admits `undefined` before the predicate, which keeps it or not.
export const narrowedOptionalFields = {
  schema: pvl.compile(
    pvl.object({
      kept: pvl
        .string()
        .optional()
        .refine((value): value is 'a' | undefined => value === undefined || value === 'a'),
      dropped: pvl
        .string()
        .optional()
        .refine((value): value is 'a' => value === 'a')
        .nullable(),
    }),
  ),
  valid: [
    { input: {}, expected: { value: {} } },
    { input: { kept: 'a', dropped: null }, expected: { value: { kept: 'a', dropped: null } } },
  ],
  invalid: [
    {
      input: { kept: 'b', dropped: 'b' },
      expected: {
        issues: [
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: ['kept'] },
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: ['dropped'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const narrowedOptionalAny = {
  schema: pvl.compile(
    pvl.object({
      data: pvl
        .any()
        .optional()
        .refine((value): value is string => typeof value === 'string'),
    }),
  ),
  valid: [
    { input: {}, expected: { value: {} } },
    { input: { data: 'a' }, expected: { value: { data: 'a' } } },
  ],
  invalid: [
    {
      input: { data: 1 },
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: ['data'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// An Imported Schema, from a module `pvl compile` doesn't scan, nested and chained onto.
export const importedSchema = {
  schema: pvl.compile(
    pvl.object({ owner: sharedUser, list: pvl.array(sharedUser.nullable()).max(2) }),
  ),
  valid: [
    {
      input: { owner: { name: 'ada', role: 'ADMIN' }, list: [null, { name: 'bo' }] },
      expected: { value: { owner: { name: 'ada', role: 'ADMIN' }, list: [null, { name: 'bo' }] } },
    },
  ],
  invalid: [
    {
      input: { owner: { name: 'a', extra: 1 }, list: [{ name: 'ada', role: 'X' }] },
      expected: {
        issues: [
          {
            code: 'TOO_SMALL',
            message: DEFAULT_MESSAGES.stringSchema.min,
            path: ['owner', 'name'],
          },
          {
            code: 'INVALID_VALUE',
            message: DEFAULT_MESSAGES.enumSchema.type,
            path: ['list', 0, 'role'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A factory's `{ message }` replaces only its own check's message (ADR-0060).
export const factoryLiteralMessages = {
  schema: pvl.compile(
    pvl.object({
      name: pvl.string({ message: 'not text' }).min(2, { message: 'short' }).max(4),
      age: pvl.number({ message: 'not a number' }).int().optional(),
      admin: pvl.boolean({ message: 'not a flag' }).nullable(),
      id: pvl.bigint({ message: 'not a bigint' }).min(1n),
      kind: pvl.literal('user', { message: 'not user' }),
      role: pvl.enum(['ADMIN', 'USER'], { message: 'no role' }).optional(),
    }),
  ),
  valid: [
    {
      input: { name: 'ab', admin: null, id: 1n, kind: 'user' },
      expected: { value: { name: 'ab', admin: null, id: 1n, kind: 'user' } },
    },
  ],
  invalid: [
    {
      input: { name: 1, age: 'a', admin: 1, id: 1, kind: 'x', role: 'x' },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'not text', path: ['name'] },
          { code: 'INVALID_TYPE', message: 'not a number', path: ['age'] },
          { code: 'INVALID_TYPE', message: 'not a flag', path: ['admin'] },
          { code: 'INVALID_TYPE', message: 'not a bigint', path: ['id'] },
          { code: 'INVALID_VALUE', message: 'not user', path: ['kind'] },
          { code: 'INVALID_VALUE', message: 'no role', path: ['role'] },
        ],
      },
    },
    {
      input: { name: 'a', age: 1.5, admin: true, id: 0n, kind: 'user' },
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: 'short', path: ['name'] },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: ['age'] },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.bigintSchema.min, path: ['id'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const factoryRuntimeArgumentMessages = {
  schema: pvl.compile(
    pvl.object({
      name: pvl.string(messageOptions).max(LIMIT),
      age: pvl.number({ message: getMessage() }).optional(),
      admin: pvl.boolean(messageOptions).nullable(),
      id: pvl.bigint({ message: getMessage() }),
      kind: pvl.literal('user', messageOptions),
      role: pvl.enum(['ADMIN', 'USER'], { message: getMessage() }).optional(),
    }),
  ),
  valid: [
    {
      input: { name: 'abcd', admin: false, id: 0n, kind: 'user', role: 'USER' },
      expected: { value: { name: 'abcd', admin: false, id: 0n, kind: 'user', role: 'USER' } },
    },
  ],
  invalid: [
    {
      input: { name: 1, age: '1', admin: 'x', id: 1, kind: 1, role: 1 },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'from a call', path: ['name'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['age'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['admin'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['id'] },
          { code: 'INVALID_VALUE', message: 'from a call', path: ['kind'] },
          { code: 'INVALID_VALUE', message: 'from a call', path: ['role'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const factoryEmptyMessages = {
  schema: pvl.compile(
    pvl.object({
      name: pvl.string({ message: '' }),
      age: pvl.number({ message: emptyMessage() }).optional(),
      admin: pvl.boolean({ message: '' }).nullable(),
      id: pvl.bigint({ message: emptyMessage() }),
      kind: pvl.literal('user', { message: '' }).optional(),
      role: pvl.enum({ A: 'ADMIN', B: 'USER' }, { message: emptyMessage() }),
    }),
  ),
  valid: [
    {
      input: { name: '', admin: null, id: 1n, role: 'ADMIN' },
      expected: { value: { name: '', admin: null, id: 1n, role: 'ADMIN' } },
    },
  ],
  invalid: [
    {
      input: { name: 1, age: '1', admin: 'x', id: 1, kind: 1, role: 'A' },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['name'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['age'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['admin'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['id'] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.common.empty, path: ['kind'] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.common.empty, path: ['role'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// The factories beyond the primitives, composites, literal and enum take
// one the same way; a date's replaces both its own checks'.
export const otherFactoryLiteralMessages = {
  schema: pvl.compile(
    pvl.object({
      tags: pvl.set(pvl.string({ message: 'not text' }), { message: 'no tags' }).optional(),
      list: pvl.map(pvl.string(), pvl.number(), { message: 'no scores' }).nullable(),
      at: pvl.date({ message: 'no date' }).min(earliest).optional(),
      on: pvl.function({ message: 'no callback' }).max(1).optional(),
      id: pvl.symbol({ message: 'no symbol' }).optional(),
      code: pvl.regexp({ message: 'no pattern' }).nullable(),
      kind: pvl.instance(Error, { message: 'no error' }).optional(),
      role: pvl.never({ message: 'no role' }).optional(),
    }),
  ),
  valid: [
    {
      input: { tags: new Set(['a']), list: null, at: new Date(0), code: /a/u },
      expected: { value: { tags: new Set(['a']), list: null, at: new Date(0), code: /a/u } },
    },
  ],
  invalid: [
    {
      input: { tags: ['a'], list: {}, at: 0, on: 1, id: 's', code: 'a', kind: {}, role: 1 },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'no tags', path: ['tags'] },
          { code: 'INVALID_TYPE', message: 'no scores', path: ['list'] },
          { code: 'INVALID_TYPE', message: 'no date', path: ['at'] },
          { code: 'INVALID_TYPE', message: 'no callback', path: ['on'] },
          { code: 'INVALID_TYPE', message: 'no symbol', path: ['id'] },
          { code: 'INVALID_TYPE', message: 'no pattern', path: ['code'] },
          { code: 'INVALID_TYPE', message: 'no error', path: ['kind'] },
          { code: 'INVALID_TYPE', message: 'no role', path: ['role'] },
        ],
      },
    },
    {
      input: { tags: new Set([1]), list: null, at: new Date(Number.NaN), code: null },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'not text', path: ['tags', 0] },
          { code: 'INVALID_VALUE', message: 'no date', path: ['at'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const otherFactoryRuntimeArgumentMessages = {
  schema: pvl.compile(
    pvl.object({
      tags: pvl.set(pvl.string(), messageOptions).optional(),
      list: pvl.map(pvl.string(), pvl.number(), { message: getMessage() }).nullable(),
      at: pvl.date(messageOptions).min(earliest).optional(),
      on: pvl
        .function({ message: getMessage() })
        .max(LIMIT - 3)
        .optional(),
      id: pvl.symbol(messageOptions).optional(),
      code: pvl.regexp({ message: getMessage() }).nullable(),
      kind: messagedError.optional(),
      role: pvl.never(messageOptions).optional(),
    }),
  ),
  valid: [{ input: { list: null, code: null }, expected: { value: { list: null, code: null } } }],
  invalid: [
    {
      input: { tags: 1, list: 1, at: 1, on: 1, id: 1, code: 1, kind: new Error('e'), role: 1 },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'from a call', path: ['tags'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['list'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['at'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['on'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['id'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['code'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['kind'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['role'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const otherFactoryEmptyMessages = {
  schema: pvl.compile(
    pvl.object({
      tags: pvl.set(pvl.string(), { message: '' }).optional(),
      list: pvl.map(pvl.string(), pvl.number(), { message: emptyMessage() }).nullable(),
      at: pvl.date({ message: emptyMessage() }).optional(),
      on: pvl.function({ message: '' }).optional(),
      id: pvl.symbol({ message: emptyMessage() }).optional(),
      code: pvl.regexp({ message: '' }).nullable(),
      kind: pvl.instance(Error, { message: emptyMessage() }).optional(),
      role: pvl.never({ message: '' }).optional(),
    }),
  ),
  valid: [{ input: { list: null, code: null }, expected: { value: { list: null, code: null } } }],
  invalid: [
    {
      input: {
        tags: 1,
        list: 1,
        at: new Date(Number.NaN),
        on: 1,
        id: 1,
        code: 1,
        kind: 1,
        role: 1,
      },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['tags'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['list'] },
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.common.empty, path: ['at'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['on'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['id'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['code'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['kind'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: ['role'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const optionalObject = {
  schema: pvl.compile(pvl.object({ name: pvl.string() }).strict().optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: { name: 'a' }, expected: { value: { name: 'a' } } },
  ],
  invalid: [
    {
      input: null,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.objectSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const nullableObject = {
  schema: pvl.compile(pvl.object({ age: pvl.number().optional() }).passthrough().nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: { extra: 1 }, expected: { value: { extra: 1 } } },
  ],
  invalid: [
    {
      input: undefined,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.objectSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const optionalNullableObject = {
  schema: pvl.compile(
    pvl
      .object({ name: pvl.string().min(2) })
      .optional()
      .nullable(),
  ),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: null, expected: { value: null } },
  ],
  invalid: [
    {
      input: { name: 'a' },
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: ['name'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneKeys = {
  schema: pvl.compile(
    pvl.object({
      name: pvl
        .string()
        .min(LIMIT - 3)
        .max(LIMIT)
        .standalone(),
      age: pvl.number().int(),
      inner: pvl
        .object({ name: pvl.string().min(2).standalone(), code: pvl.string() })
        .strict()
        .optional()
        .standalone(),
      list: pvl.array(pvl.number().max(LIMIT)).min(1).standalone(),
      tags: pvl.array(pvl.object({ kind: pvl.literal(1).standalone() }).standalone()).standalone(),
      count: pvl
        .string()
        .transform((value) => value.length)
        .standalone(),
      'e-mail': pvl.compile(pvl.string().refine(isNotUser)).standalone(),
      ['__proto__']: pvl.compile(pvl.boolean().standalone()),
    }),
  ),
  valid: [
    {
      input: JSON.parse(
        '{ "name": "a", "age": 1, "list": [4], "tags": [{ "kind": 1 }], "count": "ab", "e-mail": "a", "__proto__": true }',
      ) as unknown,
      expected: {
        value: JSON.parse(
          '{ "name": "a", "age": 1, "list": [4], "tags": [{ "kind": 1 }], "count": 2, "e-mail": "a", "__proto__": true }',
        ) as unknown,
      },
    },
  ],
  invalid: [
    {
      input: {
        name: '',
        age: 1.5,
        inner: { name: 'a', code: 1 },
        list: [5],
        tags: [{ kind: 2 }],
        count: 1,
        'e-mail': 'user',
      },
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: ['name'] },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: ['age'] },
          {
            code: 'TOO_SMALL',
            message: DEFAULT_MESSAGES.stringSchema.min,
            path: ['inner', 'name'],
          },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['inner', 'code'],
          },
          { code: 'TOO_BIG', message: DEFAULT_MESSAGES.numberSchema.max, path: ['list', 0] },
          {
            code: 'INVALID_VALUE',
            message: DEFAULT_MESSAGES.literalSchema.type,
            path: ['tags', 0, 'kind'],
          },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['count'] },
          { code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: ['e-mail'] },
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.booleanSchema.type,
            path: ['__proto__'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Each Standalone Key validates on its own, with no key on its path; the
// mirror's are read off the Compiled Schema.
export const standaloneKeyName = {
  schema: standaloneKeys.schema.shape.name,
  valid: [{ input: 'abcd', expected: { value: 'abcd' } }],
  invalid: [
    {
      input: 'abcde',
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneKeyInner = {
  schema: standaloneKeys.schema.shape.inner,
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: { name: 'ab', code: '' }, expected: { value: { name: 'ab', code: '' } } },
  ],
  invalid: [
    {
      input: { name: 'ab', code: '', extra: 1 },
      expected: {
        issues: [
          {
            code: 'UNRECOGNIZED_KEY',
            message: DEFAULT_MESSAGES.objectSchema.strict,
            path: ['extra'],
          },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneKeyInnerName = {
  schema: standaloneKeys.schema.shape.inner.shape.name,
  valid: [{ input: 'ab', expected: { value: 'ab' } }],
  invalid: [
    {
      input: 'a',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneKeyListElement = {
  schema: standaloneKeys.schema.shape.list,
  valid: [{ input: [4], expected: { value: [4] } }],
  invalid: [
    {
      input: [],
      expected: {
        issues: [{ code: 'TOO_SMALL', message: DEFAULT_MESSAGES.arraySchema.min, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneKeyTagKind = {
  schema: standaloneKeys.schema.shape.tags.element.shape.kind,
  valid: [{ input: 1, expected: { value: 1 } }],
  invalid: [
    {
      input: '1',
      expected: {
        issues: [
          { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneKeyCount = {
  schema: standaloneKeys.schema.shape.count,
  valid: [{ input: 'abc', expected: { value: 3 } }],
  invalid: [
    {
      input: 3,
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneKeyEmail = {
  schema: standaloneKeys.schema.shape['e-mail'],
  valid: [{ input: 'a', expected: { value: 'a' } }],
  invalid: [
    {
      input: 'user',
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.refine, path: undefined }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneKeyProto = {
  schema: standaloneKeys.schema.shape['__proto__'],
  valid: [{ input: false, expected: { value: false } }],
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
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneTransformedObject = {
  schema: pvl.compile(
    pvl.object({ name: pvl.string().max(LIMIT).standalone() }).transform((value) => value.name),
  ),
  valid: [{ input: { name: 'abcd' }, expected: { value: 'abcd' } }],
  invalid: [
    {
      input: { name: 'abcde' },
      expected: {
        issues: [{ code: 'TOO_BIG', message: DEFAULT_MESSAGES.stringSchema.max, path: ['name'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// `.standalone()` keeps the chain going, so Modifiers can follow it.
export const standaloneMidChain = {
  schema: pvl.compile(
    pvl.object({
      name: pvl.string().standalone().min(2).optional(),
      inner: pvl
        .object({ code: pvl.string().standalone().max(LIMIT) })
        .standalone()
        .strict(),
      list: pvl.array(pvl.number().standalone().int()).standalone().min(1),
      count: pvl
        .string()
        .standalone()
        .transform((value) => value.length),
    }),
  ),
  valid: [
    {
      input: { inner: { code: '' }, list: [1], count: 'ab' },
      expected: { value: { inner: { code: '' }, list: [1], count: 2 } },
    },
  ],
  invalid: [
    {
      input: { name: 'a', inner: { code: 'abcde' }, list: [1.5], count: 'ab' },
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: ['name'] },
          {
            code: 'TOO_BIG',
            message: DEFAULT_MESSAGES.stringSchema.max,
            path: ['inner', 'code'],
          },
          { code: 'NOT_INTEGER', message: DEFAULT_MESSAGES.numberSchema.int, path: ['list', 0] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const standaloneMidChainName = {
  schema: standaloneMidChain.schema.shape.name,
  valid: [{ input: undefined, expected: { value: undefined } }],
  invalid: [
    {
      input: 'a',
      expected: {
        issues: [
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.stringSchema.min, path: undefined },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// Standalone Keys of a composite with a `{ message }` keep working (ADR-0036).
export const compositeStandaloneMessages = {
  schema: pvl.compile(
    pvl.object({
      inner: pvl.object({ name: pvl.string().standalone() }, { message: 'no inner' }).standalone(),
      list: pvl.array(pvl.number().standalone(), messageOptions).standalone(),
    }),
  ),
  valid: [
    {
      input: { inner: { name: 'a' }, list: [1] },
      expected: { value: { inner: { name: 'a' }, list: [1] } },
    },
  ],
  invalid: [
    {
      input: { inner: 1, list: 1 },
      expected: {
        issues: [
          { code: 'INVALID_TYPE', message: 'no inner', path: ['inner'] },
          { code: 'INVALID_TYPE', message: 'from a call', path: ['list'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const compositeStandaloneMessagesInner = {
  schema: compositeStandaloneMessages.schema.shape.inner,
  valid: [{ input: { name: 'a' }, expected: { value: { name: 'a' } } }],
  invalid: [
    {
      input: [],
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'no inner', path: undefined }] },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// An interpreted object whose fields are Compiled Schemas reports their
// Issues under its own path, and holds the marked one in its `shape`.
export const interpretedParent = {
  schema: pvl.object({
    inner: pvl.compile(pvl.object({ name: pvl.string().standalone() }).strict()).standalone(),
    list: pvl.compile(pvl.array(pvl.number()).min(1)),
  }),
  valid: [
    {
      input: { inner: { name: 'a' }, list: [1] },
      expected: { value: { inner: { name: 'a' }, list: [1] } },
    },
  ],
  invalid: [
    {
      input: { inner: { name: 1, extra: 1 }, list: [] },
      expected: {
        issues: [
          {
            code: 'INVALID_TYPE',
            message: DEFAULT_MESSAGES.stringSchema.type,
            path: ['inner', 'name'],
          },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.arraySchema.min, path: ['list'] },
        ],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

export const interpretedParentInnerName = {
  schema: interpretedParent.schema.shape.inner.shape.name,
  valid: [{ input: 'a', expected: { value: 'a' } }],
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
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;

// A factory's parameters reach the Compiled Schema its body returns as Runtime
// Arguments, a factory's `{ message }` among them, around a nested `pvl.compile(...)`.
type Profile = { name: string; nick: string; role: 'admin'; age?: number | undefined };
const makeProfile = (max: number, options?: { message?: string }): Schema<Profile> => {
  return pvl.compile(
    pvl
      .object({
        name: pvl.string().max(max, options),
        nick: pvl.compile(pvl.string()),
        role: pvl.literal('admin', options),
        age: pvl.number().min(-max).optional(),
      })
      .strict(options),
  );
};

export const factoryParameters = {
  schema: makeProfile(3, { message: 'from the factory' }),
  valid: [
    {
      input: { name: 'ada', nick: '', role: 'admin', age: -3 },
      expected: { value: { name: 'ada', nick: '', role: 'admin', age: -3 } },
    },
    {
      input: { name: '', nick: 'a', role: 'admin' },
      expected: { value: { name: '', nick: 'a', role: 'admin' } },
    },
  ],
  invalid: [
    {
      input: { name: 'adam', nick: 1, role: 'user', age: -4 },
      expected: {
        issues: [
          { code: 'TOO_BIG', message: 'from the factory', path: ['name'] },
          { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.stringSchema.type, path: ['nick'] },
          { code: 'INVALID_VALUE', message: 'from the factory', path: ['role'] },
          { code: 'TOO_SMALL', message: DEFAULT_MESSAGES.numberSchema.min, path: ['age'] },
        ],
      },
    },
    {
      input: { name: 'ada', nick: 'a', role: 'admin', extra: 1 },
      expected: {
        issues: [{ code: 'UNRECOGNIZED_KEY', message: 'from the factory', path: ['extra'] }],
      },
    },
  ],
  arbitrary: COMPOSITE_INPUT,
} satisfies Case;
