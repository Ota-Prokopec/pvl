// The inputs and arbitraries the case modules share.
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
