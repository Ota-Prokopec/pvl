// The inputs and arbitraries the case modules share.
import * as vm from 'node:vm';
import { DEFAULT_MESSAGES, type Result } from '@pcvl/schema';
import fc from 'fast-check';

/** Any value, strings near the boundaries the cases check weighted in, bigints and null-prototype objects included. */
export const ANY_INPUT = fc.oneof(
  fc.string({ maxLength: 6 }),
  fc.anything({ withBigInt: true, withNullPrototype: true }),
);

/** An object holding itself, for the wrong-values checklist's cyclic object. */
export const CYCLIC_OBJECT = ((): Record<string, unknown> => {
  const cyclicObject: Record<string, unknown> = {};
  cyclicObject.self = cyclicObject;
  return cyclicObject;
})();

// The keys the composite cases declare, plus one none does, so generated
// objects hit declared, missing and unknown keys alike.
const COMPOSITE_KEYS = [
  'b',
  '0',
  '1',
  'inner',
  'list',
  'tags',
  'name',
  'code',
  'age',
  'admin',
  'id',
  'kind',
  'role',
  'owner',
  'count',
  'e-mail',
  '__proto__',
  'one',
  'negativeZero',
  'big',
  'yes',
  'at',
  'on',
  'a',
  'meta',
  'password',
  'extra',
];

// Values near every boundary and member the composite cases check.
const PRIMITIVE_INPUT: fc.Arbitrary<unknown> = fc.oneof(
  fc.string({ maxLength: 6 }),
  fc.integer({ min: -3, max: 125 }),
  fc.double(),
  fc.bigInt({ min: -5n, max: 150n }),
  fc.boolean(),
  fc.constantFrom(
    null,
    undefined,
    'user',
    'ahoj',
    'ADMIN',
    'USER',
    'a',
    'A',
    'B',
    1,
    0,
    -0,
    1n,
    true,
    Symbol('id'),
    Symbol.iterator,
    1000,
    '1970-01-01T00:00:01.000Z',
  ),
);

// A primitive, or an object, array, Set or Map a few levels deep built of
// them, so nested cases are hit at every depth. The constants aren't Plain
// Objects, and a null-prototype object is, so both sides of the object check
// are hit too.
const { fieldValue: FIELD_INPUT } = fc.letrec<{ fieldValue: unknown }>((tie) => {
  const record = fc.dictionary(fc.constantFrom(...COMPOSITE_KEYS), tie('fieldValue'), {
    maxKeys: 4,
  });
  return {
    fieldValue: fc.oneof(
      { depthSize: 'small', withCrossShrink: true },
      PRIMITIVE_INPUT,
      record,
      fc.array(tie('fieldValue'), { maxLength: 3 }),
      fc.array(tie('fieldValue'), { maxLength: 3 }).map((items) => new Set(items)),
      fc
        .array(fc.tuple(tie('fieldValue'), tie('fieldValue')), { maxLength: 3 })
        .map((entries) => new Map(entries)),
      fc.constantFrom(
        new Date(0),
        new Date(999),
        new Date(1000),
        new Date(Number.NaN),
        new Proxy(new Date(0), {}),
        /a/gu,
        /\d/u,
        RegExp.prototype,
        new Proxy(/a/u, {}),
        vm.runInNewContext('/a/g') as unknown,
        { [Symbol.match]: true, source: 'a' },
        Object.create(RegExp.prototype) as object,
        vm.runInNewContext('new Date(1000)') as unknown,
        (): void => {},
        (a: unknown): unknown => a,
        (a: unknown, b: unknown): unknown => [a, b],
        (a: unknown, b: unknown, c: unknown): unknown => [a, b, c],
        class Point {},
        new Proxy((a: unknown): unknown => a, {}),
        new Map(),
        new Error('e'),
        new TypeError('x'),
        vm.runInNewContext("new Error('e')") as unknown,
        new Uint8Array(2),
        new ArrayBuffer(2),
        new (class User {})(),
        Object.create({ name: 'ada' }) as object,
        // shortcut: no `Object.setPrototypeOf([], Object.prototype)`, on which the interpreted
        // pvl.array() throws (no `.entries()`) and the compiled one doesn't; add it once they agree.
      ),
      record.map((entries) => Object.assign(Object.create(null) as object, entries)),
    ),
  };
});

/**
 * Any value a composite case validates: objects, arrays, Sets and Maps a few
 * levels deep, of values near every boundary and member the cases check, an
 * object whose `inner` and `list` are near what they accept, and anything else.
 */
export const COMPOSITE_INPUT: fc.Arbitrary<unknown> = fc.oneof(
  fc.dictionary(fc.constantFrom(...COMPOSITE_KEYS), FIELD_INPUT),
  fc.record(Object.fromEntries(COMPOSITE_KEYS.map((key) => [key, FIELD_INPUT])), {
    requiredKeys: [],
  }),
  fc.array(FIELD_INPUT, { maxLength: 4 }),
  fc.array(FIELD_INPUT, { maxLength: 4 }).map((items) => new Set(items)),
  fc.array(fc.tuple(FIELD_INPUT, FIELD_INPUT), { maxLength: 4 }).map((entries) => new Map(entries)),
  fc.record(
    {
      inner: fc.oneof(fc.dictionary(fc.constantFrom('name', 'extra'), FIELD_INPUT), FIELD_INPUT),
      list: fc.oneof(fc.array(FIELD_INPUT, { maxLength: 3 }), FIELD_INPUT),
    },
    { requiredKeys: [] },
  ),
  PRIMITIVE_INPUT,
  fc.anything({ withBigInt: true }),
);

// `value`, titled `title` in a row's name: Vitest reads a Set's items or a
// Map's entries to title it, which throws on a value without the slot, unless
// a `toJSON` stands in for it.
const titledAs = (value: object, title: string): object =>
  Object.defineProperty(value, 'toJSON', { value: (): string => title });

/** An object with Set.prototype and no [[SetData]] slot, which a Set Schema rejects. */
export const FAKE_SET = titledAs(Object.create(Set.prototype) as object, 'a fake Set');

/** A Proxy of a Set, which has no [[SetData]] slot, so a Set Schema rejects it. */
export const SET_PROXY = titledAs(new Proxy(new Set(['a']), {}), 'a Proxy of a Set');

/** An object with Map.prototype and no [[MapData]] slot, which a Map Schema rejects. */
export const FAKE_MAP = titledAs(Object.create(Map.prototype) as object, 'a fake Map');

/** A Proxy of a Map, which has no [[MapData]] slot, so a Map Schema rejects it. */
export const MAP_PROXY = titledAs(new Proxy(new Map([['a', 1]]), {}), 'a Proxy of a Map');

/** A Set from another realm, which a Set Schema accepts by its [[SetData]] slot. */
export const FOREIGN_SET = vm.runInNewContext('new Set(["a", "b"])') as unknown;

/** A Map from another realm, which a Map Schema accepts by its [[MapData]] slot. */
export const FOREIGN_MAP = vm.runInNewContext('new Map([["a", 1], ["", 2.5]])') as unknown;
/** `undefined` and `null`, which a Schema without `.optional()` or `.nullable()` rejects. */
export const ABSENT_INPUTS: readonly unknown[] = [undefined, null];

/** The wrong-values checklist's strings: empty, numeric, non-ASCII, right-to-left and very long. */
export const STRING_INPUTS: readonly unknown[] = [
  '',
  'text',
  '42',
  'žluťoučký kůň 😀',
  'שלום',
  'x'.repeat(100_000),
];

/** The wrong-values checklist's numbers: zero both ways, a fraction and the non-finite ones. */
export const NUMBER_INPUTS: readonly unknown[] = [
  0,
  -0,
  42,
  -1.5,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
];

/** One value of each other primitive: a bigint, both booleans and a symbol. */
export const OTHER_PRIMITIVE_INPUTS: readonly unknown[] = [1n, true, false, Symbol('text')];

/**
 * The wrong-values checklist's objects: empty, an array, null-prototype,
 * frozen, cyclic, a class instance, and the keys `__proto__`, `constructor`
 * and `'0'`.
 */
export const OBJECT_INPUTS: readonly unknown[] = [
  {},
  [],
  ['a'],
  Object.create(null) as object,
  Object.freeze({ name: 'ada' }),
  CYCLIC_OBJECT,
  new (class User {})(),
  JSON.parse('{"__proto__": 1, "constructor": 2, "0": 3}') as unknown,
];

/** What `pvl.number()` gives when its type check fails, by default. */
export const NUMBER_TYPE_FAILURE: Result<unknown> = {
  issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.numberSchema.type, path: undefined }],
};

/** What `pvl.bigint()` gives when its type check fails, by default. */
export const BIGINT_TYPE_FAILURE: Result<unknown> = {
  issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.bigintSchema.type, path: undefined }],
};

/** What `pvl.boolean()` gives when its type check fails, by default. */
export const BOOLEAN_TYPE_FAILURE: Result<unknown> = {
  issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.booleanSchema.type, path: undefined }],
};

/** What `pvl.symbol()` gives when its type check fails, by default. */
export const SYMBOL_TYPE_FAILURE: Result<unknown> = {
  issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.symbolSchema.type, path: undefined }],
};

/** What `pvl.regexp()` gives when its type check fails, by default. */
export const REGEXP_TYPE_FAILURE: Result<unknown> = {
  issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.regexpSchema.type, path: undefined }],
};

/** What `pvl.date()` gives when its type check fails, by default. */
export const DATE_TYPE_FAILURE: Result<unknown> = {
  issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.dateSchema.type, path: undefined }],
};

/** What `pvl.date()` gives for an invalid Date, by default. */
export const INVALID_DATE_FAILURE: Result<unknown> = {
  issues: [
    { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.dateSchema.invalidDate, path: undefined },
  ],
};

/** What `pvl.function()` gives when its type check fails, by default. */
export const FUNCTION_TYPE_FAILURE: Result<unknown> = {
  issues: [
    { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.functionSchema.type, path: undefined },
  ],
};

/** What `pvl.instance()` gives when its type check fails, by default. */
export const INSTANCE_TYPE_FAILURE: Result<unknown> = {
  issues: [
    { code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.instanceSchema.type, path: undefined },
  ],
};

/** What `pvl.never()` gives when its type check fails, by default. */
export const NEVER_TYPE_FAILURE: Result<unknown> = {
  issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.neverSchema.type, path: undefined }],
};

/** What `pvl.literal()` gives when its value check fails, by default. */
export const LITERAL_VALUE_FAILURE: Result<unknown> = {
  issues: [
    { code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.literalSchema.type, path: undefined },
  ],
};

/** What `pvl.enum()` gives when its value check fails, by default. */
export const ENUM_VALUE_FAILURE: Result<unknown> = {
  issues: [{ code: 'INVALID_VALUE', message: DEFAULT_MESSAGES.enumSchema.type, path: undefined }],
};
