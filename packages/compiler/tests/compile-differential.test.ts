// The differential test: every case in `DIFFERENTIAL_CASES` compiled,
// validating generated inputs as the interpreted path does and typing as
// `pvl.compile()` does under strict TypeScript.
import * as path from 'node:path';
import * as vm from 'node:vm';
import fc from 'fast-check';
import { Project, ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import {
  compileProject,
  configJson,
  createFixture,
  describeResult,
  type CompiledFixture,
  linkSchemaPackage,
  readFixtureFile,
  schemaFile,
  type SchemasModule,
} from './helpers.js';

// Every Schema the differential test compiles, by export name: each feature
// of an object or array at least once, alone, combined and nested, each
// primitive, literal and enum at the root, `.optional()`/`.nullable()` on a
// root of each kind, and an Imported Schema nested and chained onto.
const DIFFERENTIAL_CASES: Readonly<Record<string, string>> = {
  everyPrimitive: [
    'pvl.object({',
    '  name: pvl.string().min(2).max(5),',
    '  code: pvl.string().length(2),',
    '  age: pvl.number().int().min(0).max(120).optional(),',
    '  admin: pvl.boolean().nullable(),',
    '  id: pvl.bigint().min(1n).max(100n),',
    "  kind: pvl.literal('user'),",
    "  role: pvl.enum(['ADMIN', 'USER']),",
    '})',
  ].join('\n'),
  strict: "pvl.object({ name: pvl.string(), role: pvl.enum({ A: 'a', B: 1 }) }).strict()",
  strictWithMessage: "pvl.object({ name: pvl.string() }).strict({ message: 'no extras' })",
  passthrough: 'pvl.object({ name: pvl.string().optional() }).passthrough()',
  passthroughThenStrict: 'pvl.object({ name: pvl.string() }).passthrough().strict()',
  strictThenPassthrough: 'pvl.object({ name: pvl.string() }).strict().passthrough()',
  strictReplacedAfterRefine:
    "pvl.object({ name: pvl.string() }).strict().refine((value) => value.name !== 'a').strict({ message: 'extra' })",
  extended:
    'pvl.object({ id: pvl.string(), name: pvl.string().optional() }).extend({ id: pvl.number().int(), age: pvl.number() })',
  omitted:
    'pvl.object({ id: pvl.string(), password: pvl.string(), name: pvl.string().standalone() }).omit({ password: true }).strict()',
  picked:
    'pvl.object({ id: pvl.string(), password: pvl.string(), tags: pvl.array(pvl.string()) }).extend({ age: pvl.number() }).pick({ id: true, age: true }).passthrough()',
  empty: 'pvl.object({})',
  integerKeys: 'pvl.object({ b: pvl.string(), 1: pvl.number(), 0: pvl.boolean() })',
  duplicateEnumMembers: "pvl.array(pvl.enum(['A', 'A', 'B']))",
  customMessages: [
    'pvl.object({',
    "  name: pvl.string().min(3, { message: 'too short' }).max(4, { message: '' }),",
    "  count: pvl.number().int({ message: 'whole' }).min(-1, { message: 'low' }),",
    "  'e-mail': pvl.string().nullable().optional(),",
    "  ['__proto__']: pvl.string().optional(),",
    '})',
  ].join('\n'),
  literals: [
    'pvl.object({',
    '  one: pvl.literal(1),',
    '  negativeZero: pvl.literal(-0).optional(),',
    '  big: pvl.literal(1n).optional(),',
    '  yes: pvl.literal(true).optional(),',
    '})',
  ].join('\n'),
  constants: 'pvl.object({ name, age: pvl.number().max(MAX) })',
  unaryOperators: [
    'pvl.object({',
    '  yes: pvl.literal(!0),',
    '  admin: pvl.literal(!!!1).optional(),',
    "  name: pvl.string().min(+'2').max(+5),",
    '  count: pvl.number().min(-+1).max(+MAX).optional(),',
    '})',
  ].join('\n'),
  strings: 'pvl.array(pvl.string().min(1)).min(1).max(3)',
  optionalNumbers: 'pvl.array(pvl.number().optional()).length(2)',
  nullableEnums: "pvl.array(pvl.enum(['A', 'B']).nullable())",
  bigints: 'pvl.array(pvl.literal(1n))',
  arrayMessages: "pvl.array(pvl.boolean()).min(2, { message: '' }).max(3, { message: 'too many' })",
  nestedObjects: [
    'pvl.object({',
    '  name: pvl.string(),',
    '  inner: pvl.object({ name: pvl.string().min(2), inner: pvl.object({ age: pvl.number() }).strict() }),',
    '  list: pvl.object({ name: pvl.string() }).passthrough().optional(),',
    '})',
  ].join('\n'),
  arrayOfObjects:
    "pvl.array(pvl.object({ name: pvl.string(), list: pvl.array(pvl.number().int()).min(1) }).strict({ message: 'extra' })).max(3)",
  arrayOfArrays: 'pvl.array(pvl.array(pvl.boolean()).length(2).nullable()).min(1)',
  objectOfArrays:
    'pvl.object({ list: pvl.array(pvl.object({ inner: pvl.array(pvl.string()) })), inner: pvl.array(pvl.number()).max(2).optional() })',
  rootString: 'pvl.string().min(1).max(2)',
  rootNumber: "pvl.number().int({ message: 'whole' }).min(0).max(120)",
  rootBoolean: 'pvl.boolean()',
  rootBigint: 'pvl.bigint().min(1n).max(100n)',
  rootSymbol: 'pvl.symbol()',
  symbolModifiers: [
    'pvl.object({',
    '  tag: pvl.symbol().nullable(),',
    '  list: pvl.array(pvl.symbol().optional()).max(2),',
    "  id: pvl.symbol().refine((value) => value.description === 'id').transform((value) => value.description),",
    '})',
  ].join('\n'),
  rootDate: 'pvl.date()',
  dateConstraints: [
    'pvl.object({',
    '  at: pvl.date().min(EARLIEST).max(new Date(1000)).optional(),',
    "  on: pvl.date().exact(new Date(1000), { message: 'not then' }).nullable(),",
    '  list: pvl.array(pvl.date().optional().coerce().exact(EARLIEST, OPTIONS)).max(2),',
    '  id: pvl.date().coerce().min(new Date(999)).refine((value) => value.getTime() % 2 === 0).transform((value) => value.getTime()),',
    '})',
  ].join('\n'),
  // An invalid bound fails every Date, whose default message then throws, as the interpreted one does.
  invalidDateBounds:
    "pvl.object({ at: pvl.date().min(new Date('x')).optional(), on: pvl.date().max(new Date('x')).optional(), id: pvl.date().exact(new Date('x')).optional() })",
  rootFunction: 'pvl.function()',
  functionConstraints: [
    'pvl.object({',
    "  on: pvl.function().min(LIMIT - 3, { message: 'needs one' }).max(LIMIT - 2).optional(),",
    '  list: pvl.array(pvl.function().length(LIMIT - 2, OPTIONS).nullable()).max(2),',
    '  id: pvl.function().max(1).refine((value) => value.length === 0).transform((value) => value.name),',
    '})',
  ].join('\n'),
  rootRegexp: 'pvl.regexp()',
  regexpModifiers: [
    'pvl.object({',
    '  pattern: pvl.regexp().nullable(),',
    '  list: pvl.array(pvl.regexp().optional()).max(2),',
    "  global: pvl.regexp().refine((value) => value.global, { message: 'not global' }).transform((value) => value.source),",
    '})',
  ].join('\n'),
  rootInstance: 'pvl.instance(Error)',
  instanceModifiers: [
    'pvl.object({',
    '  at: pvl.instance(Date).optional(),',
    '  on: hoistedError.nullable(),',
    '  list: pvl.array(pvl.instance(Uint8Array).nullable()).max(2),',
    "  id: pvl.instance(Error).refine((value) => value.message === 'e').transform((value) => value.message),",
    '  kind: pvl.instance(ArrayBuffer).default(new ArrayBuffer(1)),',
    '})',
  ].join('\n'),
  rootNever: 'pvl.never()',
  neverModifiers: [
    'pvl.object({',
    '  absent: pvl.never().optional(),',
    '  empty: pvl.never().nullable(),',
    '  either: pvl.never().optional().nullable(),',
    '  list: pvl.array(pvl.never().nullable()).max(2),',
    '  named: pvl.never().nullable().refine((value) => value === null).transform((value) => String(value)),',
    "  defaulted: pvl.never().default('x' as never).optional(),",
    '})',
  ].join('\n'),
  rootLiteral: "pvl.literal('user')",
  rootEnum: "pvl.enum({ A: 'a', B: 1 })",
  optionalString: "pvl.string().max(2, { message: 'long' }).optional()",
  nullableNumber: 'pvl.number().min(0).nullable()',
  nullableOptionalString: 'pvl.string().min(1).nullable().optional()',
  optionalObject: 'pvl.object({ name: pvl.string() }).strict().optional()',
  nullableObject: 'pvl.object({ age: pvl.number().optional() }).passthrough().nullable()',
  optionalNullableObject: 'pvl.object({ name: pvl.string().min(2) }).optional().nullable()',
  optionalArray: 'pvl.array(pvl.string()).min(1).optional()',
  nullableArray: 'pvl.array(pvl.object({ name: pvl.string() })).nullable()',
  nullableOptionalArray: 'pvl.array(pvl.boolean().nullable()).max(2).nullable().optional()',
  runtimeArguments: [
    'pvl.object({',
    '  name: pvl.string().min(LIMIT - 3).max(LIMIT, OPTIONS),',
    '  count: pvl.number().int({ message: getMessage() }).max(LIMIT * 10),',
    '  big: pvl.bigint().max(BigInt(LIMIT)).optional(),',
    '  list: pvl.array(pvl.boolean()).length(LIMIT - 2, { message: emptyMessage() }).optional(),',
    '}).strict(OPTIONS)',
  ].join('\n'),
  // Every Constraint given a Runtime Argument and no options, so each reports its default message.
  runtimeArgumentDefaultMessages: [
    'pvl.object({',
    '  name: pvl.string().min(LIMIT - 3).max(LIMIT).optional(),',
    '  code: pvl.string().length(LIMIT - 3).optional(),',
    '  count: pvl.number().min(-LIMIT).max(LIMIT).optional(),',
    '  big: pvl.bigint().min(BigInt(-LIMIT)).max(BigInt(LIMIT)).optional(),',
    '  list: pvl.array(pvl.boolean()).min(LIMIT - 4).max(LIMIT - 2).optional(),',
    '  tags: pvl.array(pvl.boolean()).length(LIMIT - 4).optional(),',
    '}).strict()',
  ].join('\n'),
  hoistedRuntimeArgument: 'hoistedBase.min(LIMIT - 2)',
  refinedString:
    "pvl.string().refine((value) => value.length !== 1, { message: 'one' }).max(4).refine(isNotUser).optional()",
  refinedStrippedObject:
    'pvl.object({ name: pvl.string().refine(isNotUser) }).refine((value) => Object.keys(value).length === 1)',
  refinedStrictObject: [
    'pvl.object({ name: pvl.string() })',
    "  .refine((value) => Object.keys(value).length < 2, { message: 'keys' })",
    '  .strict()',
    "  .refine((value) => value.name !== 'a', OPTIONS)",
    '  .nullable()',
  ].join('\n'),
  refinedPassthroughObject:
    'pvl.object({ name: pvl.string().optional() }).passthrough().refine((value) => value.extra !== 1)',
  coercedFields: [
    'pvl.object({',
    '  name: pvl.string().optional().coerce(),',
    '  code: pvl.string().coerce().optional(),',
    '  age: pvl.number().coerce().int().max(MAX),',
    '  admin: pvl.boolean().coerce().nullable(),',
    '  id: pvl.bigint().coerce().min(1n),',
    '  one: pvl.literal(1).coerce(),',
    "  kind: pvl.literal('user').coerce().optional(),",
    '  yes: pvl.literal(true).coerce().optional(),',
    '  big: pvl.literal(1n).nullable().coerce().optional(),',
    '})',
  ].join('\n'),
  coercedArray: 'pvl.array(pvl.number().coerce().nullable()).optional()',
  rootCoercedNumber: 'pvl.number().coerce().min(0)',
  rootCoercedBigint: 'pvl.bigint().optional().coerce()',
  rootTransform: 'pvl.string().min(1).refine(isNotUser).transform((value) => value.length)',
  // A type predicate's `.refine()` narrows the Output (ADR-0051).
  narrowedRoot: "pvl.string().refine((value) => value === 'ahoj')",
  narrowedByNamedPredicate: 'pvl.string().max(4).refine(isAhoj)',
  narrowedAfterNullable: 'pvl.string().nullable().refine((value) => value !== null)',
  narrowedBeforeOptional: 'pvl.string().refine(isAhoj).optional()',
  narrowedTwice:
    "pvl.string().refine((value) => value === 'ahoj' || value === 'user').refine((value) => value !== 'user')",
  narrowedBeforeTransform: 'pvl.string().refine(isAhoj).transform((value) => ({ value }))',
  narrowedField:
    "pvl.object({ name: pvl.string().refine((value) => value === 'ahoj'), list: pvl.array(pvl.number()).refine((value) => value.length > 0).optional() })",
  // A field whose Output admits `undefined` before the predicate, which keeps it or not.
  narrowedOptionalFields: [
    'pvl.object({',
    "  kept: pvl.string().optional().refine((value): value is 'a' | undefined => value === undefined || value === 'a'),",
    "  dropped: pvl.string().optional().refine((value): value is 'a' => value === 'a').nullable(),",
    '})',
  ].join('\n'),
  transformedFields: [
    'pvl.object({',
    "  name: pvl.string().optional().transform((value) => value ?? 'none'),",
    '  age: pvl.number().transform((value) => (value > 3 ? value : undefined)),',
    "  code: pvl.string().coerce().transform((value) => (value === 'undefined' ? undefined : value)),",
    '  kind: pvl.string().optional().transform((value) => value),',
    '  list: pvl.array(pvl.string().coerce().transform((value) => value.length)).optional(),',
    '})',
  ].join('\n'),
  transformedObject: [
    'pvl.object({ name: pvl.string().transform((value) => value.length) })',
    '  .strict()',
    '  .refine((value) => value.name !== 1)',
    '  .nullable()',
    "  .transform((value) => (value === null ? 'none' : [value.name]))",
  ].join('\n'),
  transformedArray:
    "pvl.array(pvl.number()).max(2).optional().transform((value) => value?.join(','))",
  unboundFunctions: [
    'pvl',
    '  .string()',
    '  .refine(function (this: unknown) {',
    '    return this === undefined;',
    '  })',
    '  .transform(function (this: unknown, value) {',
    '    return [value, typeof this];',
    '  })',
  ].join('\n'),
  refinedArray:
    "pvl.array(pvl.object({ name: pvl.string() })).min(1).refine((value) => value.length !== 2, { message: '' })",
  standaloneKeys: [
    'pvl.object({',
    '  name: pvl.string().min(LIMIT - 3).max(LIMIT).standalone(),',
    '  age: pvl.number().int(),',
    '  inner: pvl.object({ name: pvl.string().min(2).standalone(), code: pvl.string() }).strict().optional().standalone(),',
    '  list: pvl.array(pvl.number().max(LIMIT)).min(1).standalone(),',
    '  tags: pvl.array(pvl.object({ kind: pvl.literal(1).standalone() }).standalone()).standalone(),',
    '  count: pvl.string().transform((value) => value.length).standalone(),',
    "  'e-mail': pvl.compile(pvl.string().refine(isNotUser)).standalone(),",
    "  ['__proto__']: pvl.compile(pvl.boolean().standalone()),",
    '})',
  ].join('\n'),
  standaloneTransformedObject:
    'pvl.object({ name: pvl.string().max(LIMIT).standalone() }).transform((value) => value.name)',
  standaloneElement:
    'pvl.array(pvl.object({ name: pvl.string().min(1).standalone() }).standalone()).max(3)',
  standaloneRoot: 'pvl.string().min(1).standalone()',
  // `.standalone()` keeps the chain going, so Modifiers can follow it.
  standaloneMidChain: [
    'pvl.object({',
    '  name: pvl.string().standalone().min(2).optional(),',
    '  inner: pvl.object({ code: pvl.string().standalone().max(LIMIT) }).standalone().strict(),',
    '  list: pvl.array(pvl.number().standalone().int()).standalone().min(1),',
    '  count: pvl.string().standalone().transform((value) => value.length),',
    '})',
  ].join('\n'),
  // `.default()` replaces `undefined`, and the value is then validated, in chain order.
  defaultedFields: [
    'pvl.object({',
    "  name: pvl.string().min(2).default('guest'),",
    "  code: pvl.string().min(5).default('ab'),",
    "  role: pvl.string().optional().default('dead'),",
    "  kind: pvl.string().default('first').optional(),",
    '  admin: pvl.boolean().coerce().default(true),',
    '  age: pvl.number().default(LIMIT).nullable(),',
    "  list: pvl.array(pvl.string()).default(['a']).min(1),",
    "  inner: pvl.object({ name: pvl.string().default('x') }).default({ name: 'y' }),",
    "  count: pvl.string().default('abc').transform((value) => value.length),",
    '})',
  ].join('\n'),
  defaultedRoot: 'pvl.string().refine(isNotUser).max(4).default(getMessage())',
  defaultedAfterBooleanRefine: "pvl.string().refine(isNotUser).default('guest')",
  defaultedNarrowedRoot: "pvl.string().refine(isAhoj).default('ahoj')",
  defaultedEnum: "pvl.enum(['A', 'B']).default('B')",
  defaultedLiteral: 'pvl.literal(1n).default(1n)',
  // A Set is recognised by its [[SetData]] slot, its items pathed by iteration index.
  setOfStrings: "pvl.set(pvl.string().min(1, { message: 'empty' }))",
  setOfObjects:
    'pvl.object({ tags: pvl.set(pvl.object({ name: pvl.string() }).strict()).optional(), list: pvl.array(pvl.set(pvl.number())) })',
  setOfSets: 'pvl.set(pvl.set(pvl.boolean().nullable()))',
  transformedSetItems:
    'pvl.set(pvl.number().coerce().transform((value) => value * 2)).refine((value) => value.size !== 2)',
  standaloneSetElement: 'pvl.set(pvl.string().min(1).standalone()).nullable()',
  defaultedSet: "pvl.set(pvl.string()).default(new Set(['a'])).optional()",
  transformedSet: 'pvl.set(pvl.string().standalone()).transform((value) => [...value].length)',
  // A Map is recognised by its [[MapData]] slot, its keys and values pathed by iteration index.
  mapOfStrings: "pvl.map(pvl.string().min(1, { message: 'empty' }), pvl.number().int())",
  mapOfObjects:
    'pvl.object({ scores: pvl.map(pvl.string(), pvl.object({ name: pvl.string() }).strict()).optional(), list: pvl.array(pvl.map(pvl.number(), pvl.boolean())) })',
  mapOfMaps: 'pvl.map(pvl.map(pvl.string(), pvl.number()).nullable(), pvl.set(pvl.boolean()))',
  transformedMapEntries:
    'pvl.map(pvl.string().transform((key) => key.length), pvl.number().coerce().transform((value) => value * 2)).refine((value) => value.size !== 2)',
  standaloneMapKeyAndValue:
    'pvl.map(pvl.string().min(1).standalone(), pvl.number().standalone()).nullable()',
  standaloneMapValue: "pvl.map(pvl.string(), pvl.enum(['A', 'B']).standalone())",
  defaultedMap: "pvl.map(pvl.string(), pvl.number()).default(new Map([['a', 1]])).optional()",
  transformedMap:
    'pvl.map(pvl.string().standalone(), pvl.number()).transform((value) => value.size)',
  // `pvl.any()` has no base check, so its Modifiers run on every value, typed `unknown`.
  rootAny: 'pvl.any()',
  anyModifiers: [
    'pvl.object({',
    '  data: pvl.any(),',
    '  list: pvl.array(pvl.any().optional()).max(2),',
    "  name: pvl.any().nullable().refine((value) => value !== 'user', { message: 'user' }).transform((value) => typeof value),",
    "  kind: pvl.any().default('none'),",
    '})',
  ].join('\n'),
  narrowedAny:
    "pvl.any().refine((value): value is string => typeof value === 'string').refine((value) => value !== 'user').optional()",
  narrowedOptionalAny:
    "pvl.object({ data: pvl.any().optional().refine((value): value is string => typeof value === 'string') })",
  importedSchema:
    'pvl.object({ owner: sharedUser, list: pvl.array(sharedUser.nullable()).max(2) })',
  // A factory's `{ message }` replaces only its own check's message (ADR-0060).
  factoryLiteralMessages: [
    'pvl.object({',
    "  name: pvl.string({ message: 'not text' }).min(2, { message: 'short' }).max(4),",
    "  age: pvl.number({ message: 'not a number' }).int().optional(),",
    "  admin: pvl.boolean({ message: 'not a flag' }).nullable(),",
    "  id: pvl.bigint({ message: 'not a bigint' }).min(1n),",
    "  kind: pvl.literal('user', { message: 'not user' }),",
    "  role: pvl.enum(['ADMIN', 'USER'], { message: 'no role' }).optional(),",
    '})',
  ].join('\n'),
  factoryRuntimeArgumentMessages: [
    'pvl.object({',
    '  name: pvl.string(OPTIONS).max(LIMIT),',
    '  age: pvl.number({ message: getMessage() }).optional(),',
    '  admin: pvl.boolean(OPTIONS).nullable(),',
    '  id: pvl.bigint({ message: getMessage() }),',
    '  kind: pvl.literal(KIND, OPTIONS),',
    "  role: pvl.enum(['ADMIN', 'USER'], { message: getMessage() }).optional(),",
    '})',
  ].join('\n'),
  factoryEmptyMessages: [
    'pvl.object({',
    "  name: pvl.string({ message: '' }),",
    '  age: pvl.number({ message: emptyMessage() }).optional(),',
    "  admin: pvl.boolean({ message: '' }).nullable(),",
    '  id: pvl.bigint({ message: emptyMessage() }),',
    "  kind: pvl.literal('user', { message: '' }).optional(),",
    "  role: pvl.enum({ A: 'ADMIN', B: 'USER' }, { message: emptyMessage() }),",
    '})',
  ].join('\n'),
  rootFactoryMessage: 'pvl.literal(1n, { message: getMessage() }).coerce().optional()',
  // The factories of the Schemas beyond the primitives, composites, literal
  // and enum take one the same way; a date's replaces both its own checks'.
  otherFactoryLiteralMessages: [
    'pvl.object({',
    "  tags: pvl.set(pvl.string({ message: 'not text' }), { message: 'no tags' }).optional(),",
    "  list: pvl.map(pvl.string(), pvl.number(), { message: 'no scores' }).nullable(),",
    "  at: pvl.date({ message: 'no date' }).min(EARLIEST).optional(),",
    "  on: pvl.function({ message: 'no callback' }).max(1).optional(),",
    "  id: pvl.symbol({ message: 'no symbol' }).optional(),",
    "  code: pvl.regexp({ message: 'no pattern' }).nullable(),",
    "  kind: pvl.instance(Error, { message: 'no error' }).optional(),",
    "  role: pvl.never({ message: 'no role' }).optional(),",
    '})',
  ].join('\n'),
  otherFactoryRuntimeArgumentMessages: [
    'pvl.object({',
    '  tags: pvl.set(pvl.string(), OPTIONS).optional(),',
    '  list: pvl.map(pvl.string(), pvl.number(), { message: getMessage() }).nullable(),',
    '  at: pvl.date(OPTIONS).min(EARLIEST).optional(),',
    '  on: pvl.function({ message: getMessage() }).max(LIMIT - 3).optional(),',
    '  id: pvl.symbol(OPTIONS).optional(),',
    '  code: pvl.regexp({ message: getMessage() }).nullable(),',
    '  kind: messagedError.optional(),',
    '  role: pvl.never(OPTIONS).optional(),',
    '})',
  ].join('\n'),
  otherFactoryEmptyMessages: [
    'pvl.object({',
    "  tags: pvl.set(pvl.string(), { message: '' }).optional(),",
    '  list: pvl.map(pvl.string(), pvl.number(), { message: emptyMessage() }).nullable(),',
    '  at: pvl.date({ message: emptyMessage() }).optional(),',
    "  on: pvl.function({ message: '' }).optional(),",
    '  id: pvl.symbol({ message: emptyMessage() }).optional(),',
    "  code: pvl.regexp({ message: '' }).nullable(),",
    '  kind: pvl.instance(Error, { message: emptyMessage() }).optional(),',
    "  role: pvl.never({ message: '' }).optional(),",
    '})',
  ].join('\n'),
  rootDateMessage: 'pvl.date({ message: getMessage() }).coerce().optional()',
  // An object's or array's `{ message }` replaces only its own type check's:
  // its fields', elements' and `.strict()`'s keep theirs, at every level.
  compositeLiteralMessages: [
    'pvl.object({',
    "  inner: pvl.object({ name: pvl.string({ message: 'not text' }) }, { message: 'no inner' }).strict(),",
    "  list: pvl.array(pvl.array(pvl.number(), { message: 'no row' }), { message: 'no list' }).min(1).optional(),",
    "  tags: pvl.array(pvl.object({ code: pvl.string() }, { message: 'no tag' })).nullable(),",
    "}, { message: 'no form' }).strict({ message: 'unknown' })",
  ].join('\n'),
  compositeRuntimeArgumentMessages: [
    'pvl.object({',
    '  inner: pvl.object({ name: pvl.string().max(LIMIT) }, OPTIONS).strict(),',
    '  list: pvl.array(pvl.array(pvl.number(), { message: getMessage() }), OPTIONS).optional(),',
    '  tags: pvl.array(pvl.string(), { message: emptyMessage() }).nullable(),',
    '}, { message: getMessage() })',
  ].join('\n'),
  compositeEmptyMessages:
    "pvl.object({ list: pvl.array(pvl.boolean(), { message: '' }) }, { message: emptyMessage() })",
  // Standalone Keys of a composite with a `{ message }` keep working (ADR-0036).
  compositeStandaloneMessages: [
    'pvl.object({',
    "  inner: pvl.object({ name: pvl.string().standalone() }, { message: 'no inner' }).standalone(),",
    '  list: pvl.array(pvl.number().standalone(), OPTIONS).standalone(),',
    '})',
  ].join('\n'),
};

// The file the Imported Schema case reads, outside `include`, importing `pvl`
// under a Local Name of its own.
const SHARED_FILE = [
  "import { pvl as p } from '@pcvl/schema';",
  '',
  "export const sharedUser = p.object({ name: p.string().min(2), role: p.enum(['ADMIN', 'USER']).optional() }).strict();",
  '',
].join('\n');

// An interpreted object whose fields are Compiled Schemas, so their Issues
// are reported under the parent's path, one of them marked `.standalone()`
// once compiled, so the parent's `shape` holds it.
const INTERPRETED_PARENT =
  'pvl.object({ inner: pvl.compile(pvl.object({ name: pvl.string().standalone() }).strict()).standalone(), list: pvl.compile(pvl.array(pvl.number()).min(1)) })' as const;

// The scanned file the differential test compiles: every case, exported
// compiled, the interpreted parent, the constants one case reads, the
// Imported Schema one case nests, and the values the Runtime Argument cases
// evaluate, one of them in a const a case follows.
const DIFFERENTIAL_FILE = schemaFile(
  [
    "import { sharedUser } from '../shared/user.js';",
    'const MAX = 9;',
    "const KIND = 'user';",
    'const name = pvl.string().min(2);',
    'let LIMIT = 4;',
    "const getMessage = (): string => 'from a call';",
    "const emptyMessage = (): string => '';",
    'const OPTIONS = { message: getMessage() };',
    'const hoistedBase = pvl.string().max(LIMIT + 1);',
    'const hoistedError = pvl.instance(TypeError);',
    'const messagedError = pvl.instance(TypeError, OPTIONS);',
    "const isNotUser = (value: string): boolean => value !== 'user';",
    "const isAhoj = (value: string) => value === 'ahoj';",
    'const EARLIEST = new Date(0);',
    ...Object.entries(DIFFERENTIAL_CASES).map(
      ([exportName, source]) => `export const ${exportName} = pvl.compile(${source});`,
    ),
    `export const interpretedParent = ${INTERPRETED_PARENT};`,
  ].join('\n'),
);

// The keys any case declares, plus one none does, so generated objects hit
// declared, missing and unknown keys alike.
const KEYS = [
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
  'extra',
];

// Values near every boundary and member the cases check.
const primitiveValue: fc.Arbitrary<unknown> = fc.oneof(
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

// A primitive, or an object or array a few levels deep built of them, so the
// nested cases are hit at every depth. The constants aren't Plain Objects, and
// a null-prototype object is, so both sides of the object check are hit too.
const { fieldValue } = fc.letrec<{ fieldValue: unknown }>((tie) => {
  const record = fc.dictionary(fc.constantFrom(...KEYS), tie('fieldValue'), { maxKeys: 4 });
  return {
    fieldValue: fc.oneof(
      { depthSize: 'small', withCrossShrink: true },
      primitiveValue,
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

const validatedValue: fc.Arbitrary<unknown> = fc.oneof(
  fc.dictionary(fc.constantFrom(...KEYS), fieldValue),
  fc.record(Object.fromEntries(KEYS.map((key) => [key, fieldValue])), { requiredKeys: [] }),
  fc.array(fieldValue, { maxLength: 4 }),
  fc.array(fieldValue, { maxLength: 4 }).map((items) => new Set(items)),
  fc.array(fc.tuple(fieldValue, fieldValue), { maxLength: 4 }).map((entries) => new Map(entries)),
  fc.anything({ withBigInt: true }),
);

// An object whose `inner` and `list` hit the interpreted parent's compiled
// fields with values near what they accept.
const parentValue: fc.Arbitrary<unknown> = fc.record(
  {
    inner: fc.oneof(fc.dictionary(fc.constantFrom('name', 'extra'), fieldValue), fieldValue),
    list: fc.oneof(fc.array(fieldValue, { maxLength: 3 }), fieldValue),
  },
  { requiredKeys: [] },
);

/** A Schema's `shape`, `element`, `key` and `value`, any of which it may lack, as may an absent Schema. */
type SchemaStructure = {
  shape?: Readonly<Record<string, SchemasModule[string]>>;
  element?: SchemasModule[string];
  key?: SchemasModule[string];
  value?: SchemasModule[string];
};

/** The {@link SchemaStructure} `schema` holds at runtime, typed or not. */
const readStructure = (schema: SchemasModule[string] | undefined): SchemaStructure =>
  (schema ?? {}) as SchemaStructure;

/**
 * Every Schema the compiled `compiled` exposes through `shape`,
 * `element`, `key` and `value`, at any depth, by the path it is read at
 * (`shape.inner.shape.name`), itself at `''`, beside the one the
 * interpreted `interpreted` holds at that path, `undefined` where it holds
 * none: what both must expose, and validate alike. Walked from the compiled
 * side, as an interpreted transformed object or array is a clone of the one
 * `.transform()` was called on, so it still holds a `shape` or `element` at
 * runtime that its type doesn't expose (ADR-0016). The type check below
 * asserts the exposed types identical.
 */
const findExposedSchemas = (
  compiled: SchemasModule[string],
  interpreted: SchemasModule[string] | undefined,
  at = '',
): Array<[string, SchemasModule[string], SchemasModule[string] | undefined]> => {
  const { shape, element, key, value } = readStructure(compiled);
  const interpretedStructure = readStructure(interpreted);
  return [
    [at, compiled, interpreted],
    // `shape` itself, owned by `compiled`, so an object with no Standalone Key must have `{}` on both sides.
    ...(shape === undefined
      ? []
      : [
          [
            `${at}.shape`,
            compiled,
            interpretedStructure.shape === undefined ? undefined : interpreted,
          ] as [string, SchemasModule[string], SchemasModule[string] | undefined],
        ]),
    ...Object.keys(shape ?? {}).flatMap((key) =>
      findExposedSchemas(
        shape![key]!,
        interpretedStructure.shape !== undefined && Object.hasOwn(interpretedStructure.shape, key)
          ? interpretedStructure.shape[key]
          : undefined,
        `${at}.shape.${key}`,
      ),
    ),
    ...(element === undefined
      ? []
      : findExposedSchemas(element, interpretedStructure.element, `${at}.element`)),
    ...(key === undefined ? [] : findExposedSchemas(key, interpretedStructure.key, `${at}.key`)),
    ...(value === undefined
      ? []
      : findExposedSchemas(value, interpretedStructure.value, `${at}.value`)),
  ];
};

/**
 * What validating `value` with `schema` does, as plain data: its Result
 * (`describeResult`), or the error it throws, as `.coerce()` does where
 * `String()` throws, on an object with no prototype.
 */
const describeValidation = (schema: SchemasModule[string], value: unknown): unknown => {
  try {
    return describeResult(schema.validate(value));
  } catch (error) {
    return { throws: String(error) };
  }
};

/** A fixture holding DIFFERENTIAL_FILE, with `@pcvl/schema` linked so both it and its mirror run, compiled. */
const compileDifferentialFixture = async (): Promise<CompiledFixture> => {
  const root = await createFixture({
    'pvlconfig.json': configJson({}),
    'src/schemas/cases.ts': DIFFERENTIAL_FILE,
    'src/shared/user.ts': SHARED_FILE,
  });
  await linkSchemaPackage(root);
  return { root, payload: await compileProject({ cwd: root }) };
};

// A file asserting, for every case, that the compiled export's inferred
// Input and Output, and its whole type, `shape` and `element` included, are
// identical to the interpreted one's.
const TYPE_CHECK_FILE = [
  "import type { InferInput, InferOutput } from '@pcvl/schema';",
  "import type * as compiled from './.pvl/schemas/cases.ts';",
  "import type * as interpreted from './src/schemas/cases.ts';",
  '',
  'type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;',
  '',
  ...[...Object.keys(DIFFERENTIAL_CASES), 'interpretedParent'].flatMap((exportName) => [
    `export const ${exportName}Input: Equal<InferInput<typeof compiled.${exportName}>, InferInput<typeof interpreted.${exportName}>> = true;`,
    `export const ${exportName}Output: Equal<InferOutput<typeof compiled.${exportName}>, InferOutput<typeof interpreted.${exportName}>> = true;`,
    `export const ${exportName}Type: Equal<typeof compiled.${exportName}, typeof interpreted.${exportName}> = true;`,
  ]),
  '',
].join('\n');

describe('runCompilation(): Compiled Schemas validate as the interpreted path does', () => {
  it('returns the same value, Issue messages and Issue paths for generated inputs', async () => {
    const { root, payload } = await compileDifferentialFixture();
    const interpreted = (await import(path.join(root, 'src/schemas/cases.ts'))) as SchemasModule;
    const compiled = (await import(path.join(root, '.pvl/schemas/cases.ts'))) as SchemasModule;

    expect(payload.diagnostics).toEqual([]);
    expect(await readFixtureFile(root, '.pvl/schemas/cases.ts')).not.toMatch(
      /pvl\.compile\((?!\))/,
    );
    for (const exportName of [...Object.keys(DIFFERENTIAL_CASES), 'interpretedParent']) {
      for (const [at, compiledSchema, interpretedSchema] of findExposedSchemas(
        compiled[exportName]!,
        interpreted[exportName]!,
      )) {
        expect(interpretedSchema, `${exportName}${at}`).toBeDefined();
        // `shape` itself only has to be there, on both sides; its owner is diffed already.
        if (interpretedSchema === undefined || at.endsWith('.shape')) {
          continue;
        }
        fc.assert(
          fc.property(fc.oneof(validatedValue, parentValue, primitiveValue), (value) => {
            expect(describeValidation(compiledSchema, value)).toStrictEqual(
              describeValidation(interpretedSchema, value),
            );
          }),
          { numRuns: 300 },
        );
      }
    }
  });
});

// Values a slot check must tell apart, which the generated ones can't hold:
// vitest's own comparison reads `.size` off a fake Set or Map a passthrough keeps.
const SLOT_CHECK_VALUES: ReadonlyArray<unknown> = [
  vm.runInNewContext('new Set(["a", 1])'),
  new Proxy(new Set(['a']), {}),
  Object.create(Set.prototype) as object,
  new (class Tags extends Set<string> {})(['a']),
  vm.runInNewContext('new Map([["a", 1], ["", 2.5]])'),
  new Proxy(new Map([['a', 1]]), {}),
  Object.create(Map.prototype) as object,
  new (class Scores extends Map<string, number> {})([['a', 1]]),
];

describe('runCompilation(): Compiled Schemas recognise a value by its internal slot as the interpreted path does', () => {
  it('accepts a Set or a Map from another realm or a subclass, and rejects a Proxy of one or a fake one', async () => {
    const { root, payload } = await compileDifferentialFixture();
    const interpreted = (await import(path.join(root, 'src/schemas/cases.ts'))) as SchemasModule;
    const compiled = (await import(path.join(root, '.pvl/schemas/cases.ts'))) as SchemasModule;

    expect(payload.diagnostics).toEqual([]);
    for (const slotValue of SLOT_CHECK_VALUES) {
      for (const [exportName, value] of [
        ['setOfStrings', slotValue],
        ['setOfSets', new Set([slotValue])],
        ['standaloneSetElement', slotValue],
        ['setOfObjects', { tags: slotValue, list: [slotValue] }],
        ['mapOfStrings', slotValue],
        ['mapOfMaps', new Map([[slotValue, new Set()]])],
        ['standaloneMapKeyAndValue', slotValue],
        ['mapOfObjects', { scores: slotValue, list: [slotValue] }],
      ] as const) {
        expect(describeValidation(compiled[exportName]!, value)).toStrictEqual(
          describeValidation(interpreted[exportName]!, value),
        );
      }
    }
    expect(describeValidation(compiled.setOfStrings!, SLOT_CHECK_VALUES[1])).toStrictEqual({
      issues: [{ code: 'INVALID_TYPE', message: 'Expected set', path: undefined }],
    });
    expect(describeValidation(compiled.mapOfStrings!, SLOT_CHECK_VALUES[5])).toStrictEqual({
      issues: [{ code: 'INVALID_TYPE', message: 'Expected map', path: undefined }],
    });
    expect(describeValidation(compiled.mapOfStrings!, SLOT_CHECK_VALUES[4])).toStrictEqual({
      issues: [
        { code: 'TOO_SMALL', message: 'empty', path: [1, 'key'] },
        { code: 'NOT_INTEGER', message: 'Number must be an integer', path: [1, 'value'] },
      ],
    });
  });
});

describe('runCompilation(): Compiled Schemas type as the interpreted path does', () => {
  it('emits code that typechecks strictly, inferring the Input and Output pvl.compile() does', async () => {
    const { root, payload } = await compileDifferentialFixture();
    const project = new Project({
      compilerOptions: {
        strict: true,
        noImplicitOverride: true,
        noUncheckedIndexedAccess: true,
        noEmit: true,
        allowImportingTsExtensions: true,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        target: ts.ScriptTarget.ES2022,
      },
    });
    project.addSourceFileAtPath(path.join(root, '.pvl/schemas/cases.ts'));
    project.createSourceFile(path.join(root, 'types.ts'), TYPE_CHECK_FILE);

    expect(payload.diagnostics).toEqual([]);
    expect(
      project
        .getPreEmitDiagnostics()
        .map(
          (diagnostic) =>
            `${String(diagnostic.getLineNumber())}: ${ts.flattenDiagnosticMessageText(diagnostic.compilerObject.messageText, ' ')}`,
        ),
    ).toEqual([]);
  });
});
