// The schema suite's type half for what a Schema offers: which methods each
// one has, what a composite takes as a child, the type `.standalone()` hands
// back, and the exposed Schemas a `.transform()` or a Shape Method leaves.
import {
  pvl,
  VENDOR,
  type NumberInterpretedSchema,
  type Schema,
  type StandaloneMarker,
  type StringInterpretedSchema,
} from '@pcvl/schema';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { describe, expectTypeOf, it } from 'vitest';

// A Standard Schema that is not an `@pcvl/schema` Schema, down to reporting
// this library's vendor and a coded, synchronous Result.
const foreignString: StandardSchemaV1<string> = {
  '~standard': {
    version: 1,
    vendor: VENDOR,
    validate: (value) =>
      typeof value === 'string'
        ? { value }
        : { issues: [{ code: 'INVALID_TYPE', message: 'Expected string' }] },
  },
};

describe('the methods a Schema has', () => {
  it('has no .coerce() on a composite, an enum or a union, having no single conversion', () => {
    expectTypeOf(pvl.object({ name: pvl.string() })).not.toHaveProperty('coerce');
    expectTypeOf(pvl.array(pvl.string())).not.toHaveProperty('coerce');
    expectTypeOf(pvl.enum(['A', 'B'])).not.toHaveProperty('coerce');
    expectTypeOf(pvl.union([pvl.string(), pvl.number()])).not.toHaveProperty('coerce');
  });

  it('has no .coerce() and no size Constraints on a Set or a Map', () => {
    const set = pvl.set(pvl.string());
    const map = pvl.map(pvl.string(), pvl.number());

    expectTypeOf(set).not.toHaveProperty('coerce');
    expectTypeOf(set).not.toHaveProperty('min');
    expectTypeOf(set).not.toHaveProperty('max');
    expectTypeOf(map).not.toHaveProperty('coerce');
    expectTypeOf(map).not.toHaveProperty('min');
    expectTypeOf(map).not.toHaveProperty('max');
  });
});

// ADR-0018: a field, element or member is an `@pcvl/schema` Schema, never a
// Standard Schema from elsewhere.
describe('composite children', () => {
  it('rejects a non-pvl Standard Schema as an object field, an array element and a union member', () => {
    // @ts-expect-error a field must be an `@pcvl/schema` Schema
    pvl.object({ name: foreignString });
    // @ts-expect-error an element must be an `@pcvl/schema` Schema
    pvl.array(foreignString);
    // @ts-expect-error a member must be an `@pcvl/schema` Schema
    pvl.union([pvl.number(), foreignString]);
  });

  it('takes a transformed Schema as a field, element and member, typed by its Output', () => {
    const length = pvl.string().transform((value) => value.length);
    const schema = pvl.object({ name: length, tags: pvl.array(length), id: pvl.union([length]) });

    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      name: number;
      tags: number[];
      id: number;
    }>();
  });

  it('takes a compiled Schema as a field, which is no Standalone Key', () => {
    const address = pvl.compile(pvl.object({ city: pvl.string() }));
    const schema = pvl.object({ address, history: pvl.array(address) });

    expectTypeOf(schema.shape).toEqualTypeOf<{}>();
  });
});

describe('.standalone()', () => {
  it('keeps the chain going: the Schema comes back as its own class, marked', () => {
    const marked = pvl.string().standalone();

    expectTypeOf(marked).toEqualTypeOf<StringInterpretedSchema & StandaloneMarker>();
    expectTypeOf(marked.min(3)).toEqualTypeOf<StringInterpretedSchema & StandaloneMarker>();
    expectTypeOf(pvl.object({}).standalone().strict()).toExtend<StandaloneMarker>();
    expectTypeOf(pvl.array(pvl.string()).standalone().max(1)).toExtend<StandaloneMarker>();
  });

  it('stays marked through every Modifier that follows it, .transform() included', () => {
    const marked = pvl.string().standalone();

    expectTypeOf(marked.optional()).toEqualTypeOf<
      StringInterpretedSchema<string | undefined, string | undefined> & StandaloneMarker
    >();
    expectTypeOf(
      marked
        .nullable()
        .coerce()
        .refine(() => true),
    ).toExtend<StandaloneMarker>();
    expectTypeOf(marked.transform((value) => value.length)).toEqualTypeOf<
      Schema<string, number> & StandaloneMarker
    >();
    expectTypeOf(pvl.string().optional()).not.toExtend<StandaloneMarker>();
    expectTypeOf(pvl.string().transform((value) => value.length)).toEqualTypeOf<
      Schema<string, number>
    >();
  });

  it('is callable twice, and on the plain Schema .transform() returns', () => {
    expectTypeOf(pvl.number().standalone().standalone()).toEqualTypeOf<
      NumberInterpretedSchema & StandaloneMarker
    >();
    expectTypeOf(
      pvl
        .string()
        .transform((value) => value.length)
        .standalone(),
    ).toEqualTypeOf<Schema<string, number> & StandaloneMarker>();
  });
});

describe('the exposed Schemas', () => {
  it('are gone from a transformed Set or Map', () => {
    const set = pvl.set(pvl.string().standalone());
    const map = pvl.map(pvl.string().standalone(), pvl.number().standalone());

    expectTypeOf(set.transform((value) => value)).not.toHaveProperty('element');
    expectTypeOf(map.transform((value) => value)).not.toHaveProperty('key');
    expectTypeOf(map.transform((value) => value)).not.toHaveProperty('value');
  });

  it('drop an omitted Standalone Key from the type of shape', () => {
    const email = pvl.string().standalone();
    const base = pvl.object({ id: pvl.string().standalone(), email, name: pvl.string() });

    expectTypeOf(base.omit({ id: true }).shape).toEqualTypeOf<{ readonly email: typeof email }>();
  });
});
