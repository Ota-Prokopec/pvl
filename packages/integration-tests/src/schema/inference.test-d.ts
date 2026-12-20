// The schema suite's type half for inference: the Input and Output each
// factory, Modifier and Shape Method infers, read as Standard Schema tools
// read them, and the Schema classes the chained methods hand back.
import {
  pvl,
  type DateInterpretedSchema,
  type ExtendedShape,
  type NumberInterpretedSchema,
  type ObjectInterpretedSchema,
  type ObjectShape,
  type ShapeableInterpretedObjectSchema,
  type Schema,
  type StandaloneMarker,
  type StringInterpretedSchema,
} from '@pcvl/schema';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { describe, expectTypeOf, it } from 'vitest';

const SYSTEM_ROLE = {
  OWNER: 'OWNER',
  MEMBER: 'MEMBER',
} as const;

const HTTP_STATUS = {
  OK_200: 200,
  NOT_FOUND_404: 404,
} as const;

const userShape = { id: pvl.string(), name: pvl.string(), password: pvl.string() };
const user = pvl.object(userShape);

// A helper taking an object schema it can still extend.
const withTimestamps = <Shape extends ObjectShape>(
  base: ShapeableInterpretedObjectSchema<Shape>,
): ShapeableInterpretedObjectSchema<ExtendedShape<Shape, { createdAt: DateInterpretedSchema }>> =>
  base.extend({ createdAt: pvl.date() });

// Annotated, as the return-type lint requires of a named function; the
// inline cases cover the predicates TypeScript infers.
const isAhoj = (value: string): value is 'ahoj' => value === 'ahoj';

type User = { name: string };
const isUser = (value: unknown): value is User =>
  typeof value === 'object' && value !== null && 'name' in value;

describe('type inference', () => {
  it("infers pvl.string()'s input/output as string", () => {
    const schema = pvl.string();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string>();
  });

  it("infers a transformed pvl.string()'s differing input/output", () => {
    const schema = pvl.string().transform((value) => value.length);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number>();
  });

  it("infers pvl.number()'s input/output as number", () => {
    const schema = pvl.number();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<number>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number>();
  });

  it("infers a transformed pvl.number()'s differing input/output", () => {
    const schema = pvl.number().transform((value) => value.toFixed(2));
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<number>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string>();
  });

  it("infers pvl.boolean()'s input/output as boolean", () => {
    const schema = pvl.boolean();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<boolean>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<boolean>();
  });

  it("infers a transformed pvl.boolean()'s differing input/output", () => {
    const schema = pvl.boolean().transform((value): number => (value ? 1 : 0));
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<boolean>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number>();
  });

  it("infers pvl.bigint()'s input/output as bigint", () => {
    const schema = pvl.bigint();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<bigint>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<bigint>();
  });

  it("infers a transformed pvl.bigint()'s differing input/output", () => {
    const schema = pvl.bigint().transform((value) => value.toString());
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<bigint>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string>();
  });

  it("infers pvl.never()'s input/output as never, widened to undefined and null by its Modifiers", () => {
    const schema = pvl.never();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<never>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<never>();

    const optional = pvl.never().optional();
    expectTypeOf<StandardSchemaV1.InferInput<typeof optional>>().toEqualTypeOf<undefined>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof optional>>().toEqualTypeOf<undefined>();

    const nullable = pvl.never().nullable();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof nullable>>().toEqualTypeOf<null>();

    const both = pvl.never().optional().nullable();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof both>>().toEqualTypeOf<undefined | null>();
  });

  it("infers pvl.symbol()'s input/output as symbol, widened by its Shared Modifiers", () => {
    const schema = pvl.symbol();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<symbol>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<symbol>();

    const optionalNullable = pvl.symbol().optional().nullable();
    expectTypeOf<StandardSchemaV1.InferInput<typeof optionalNullable>>().toEqualTypeOf<
      symbol | undefined | null
    >();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof optionalNullable>>().toEqualTypeOf<
      symbol | undefined | null
    >();
  });

  it("infers pvl.regexp()'s input/output as RegExp, widened by its Shared Modifiers", () => {
    const schema = pvl.regexp();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<RegExp>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<RegExp>();

    const optionalNullable = pvl.regexp().optional().nullable();
    expectTypeOf<StandardSchemaV1.InferInput<typeof optionalNullable>>().toEqualTypeOf<
      RegExp | undefined | null
    >();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof optionalNullable>>().toEqualTypeOf<
      RegExp | undefined | null
    >();

    const transformed = pvl.regexp().transform((value) => value.source);
    expectTypeOf<StandardSchemaV1.InferInput<typeof transformed>>().toEqualTypeOf<RegExp>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof transformed>>().toEqualTypeOf<string>();
  });

  it("infers a transformed pvl.symbol()'s differing input/output", () => {
    const schema = pvl.symbol().transform((value) => value.description);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<symbol>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string | undefined>();
  });

  it("infers pvl.any()'s input/output as unknown, never any, through its Shared Modifiers", () => {
    const schema = pvl.any().optional().nullable().default(1);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<unknown>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<unknown>();
  });

  it("narrows pvl.any()'s output to a .refine() type predicate's type, its input staying unknown", () => {
    const schema = pvl.any().refine(isUser);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<unknown>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<User>();

    // .default() short-circuits nothing, so its value meets the predicate too.
    const defaulted = pvl.any().default({ name: 'Ada' }).refine(isUser);
    expectTypeOf<StandardSchemaV1.InferInput<typeof defaulted>>().toEqualTypeOf<unknown>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof defaulted>>().toEqualTypeOf<User>();

    const narrowedTwice = pvl
      .any()
      .refine(isUser)
      .refine((value): value is User & { admin: true } => value.name === 'root');
    expectTypeOf<StandardSchemaV1.InferOutput<typeof narrowedTwice>>().toEqualTypeOf<
      User & { admin: true }
    >();
  });

  it("keeps the undefined and null pvl.any()'s .optional() and .nullable() let past a narrowing .refine()", () => {
    const optional = pvl.any().optional().refine(isUser);
    expectTypeOf<StandardSchemaV1.InferOutput<typeof optional>>().toEqualTypeOf<User | undefined>();

    const nullable = pvl.any().nullable().refine(isUser);
    expectTypeOf<StandardSchemaV1.InferOutput<typeof nullable>>().toEqualTypeOf<User | null>();

    const both = pvl.any().nullable().default(1).optional().refine(isUser);
    expectTypeOf<StandardSchemaV1.InferOutput<typeof both>>().toEqualTypeOf<
      User | null | undefined
    >();

    const chained = pvl
      .any()
      .optional()
      .refine((value) => typeof value === 'string')
      .refine((value): value is 'a' => value === 'a');
    expectTypeOf<StandardSchemaV1.InferOutput<typeof chained>>().toEqualTypeOf<'a' | undefined>();

    const optionalAfterwards = pvl.any().refine(isUser).optional();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof optionalAfterwards>>().toEqualTypeOf<
      User | undefined
    >();
  });

  it("infers a transformed pvl.any()'s output as its function's return type", () => {
    const transformed = pvl.any().transform((value) => typeof value);
    expectTypeOf<StandardSchemaV1.InferOutput<typeof transformed>>().toEqualTypeOf<
      'string' | 'number' | 'bigint' | 'boolean' | 'symbol' | 'undefined' | 'object' | 'function'
    >();
  });

  it("infers pvl.date()'s input/output as Date, its coerced input as unknown", () => {
    const schema = pvl.date().min(new Date(0)).exact(new Date(0)).nullable();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<Date | null>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<Date | null>();

    const coerced = pvl.date().coerce().optional();
    expectTypeOf<StandardSchemaV1.InferInput<typeof coerced>>().toEqualTypeOf<unknown>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof coerced>>().toEqualTypeOf<Date | undefined>();
  });

  it("infers a transformed pvl.date()'s differing input/output", () => {
    const schema = pvl.date().transform((value) => value.getTime());
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<Date>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number>();
  });

  it("infers pvl.function()'s input/output as a callable of unknown arguments and result", () => {
    const schema = pvl.function().min(1).length(2).optional();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<
      ((...args: unknown[]) => unknown) | undefined
    >();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<
      ((...args: unknown[]) => unknown) | undefined
    >();
  });

  it("infers a transformed pvl.function()'s differing input/output", () => {
    const schema = pvl.function().transform((value) => value.length);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<
      (...args: unknown[]) => unknown
    >();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number>();
  });

  it("infers pvl.instance(Class)'s input/output as InstanceType<Class>, abstract classes included", () => {
    class User {
      constructor(readonly name: string) {}
    }
    abstract class Shape {
      abstract area(): number;
    }
    const schema = pvl.instance(User).nullable();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<User | null>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<User | null>();

    const abstractSchema = pvl.instance(Shape);
    expectTypeOf<StandardSchemaV1.InferOutput<typeof abstractSchema>>().toEqualTypeOf<Shape>();

    const typedArray = pvl.instance(Uint8Array);
    expectTypeOf<StandardSchemaV1.InferOutput<typeof typedArray>>().toEqualTypeOf<
      Uint8Array<ArrayBuffer>
    >();
  });

  it("infers a transformed pvl.instance(Class)'s differing input/output", () => {
    const schema = pvl.instance(Error).transform((value) => value.message);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<Error>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string>();
  });

  it("infers pvl.literal()'s input/output as the literal type", () => {
    const schema = pvl.literal('OWNER');
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<'OWNER'>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<'OWNER'>();
  });

  it("infers a numeric pvl.literal()'s input/output as the literal type", () => {
    const schema = pvl.literal(42);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<42>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<42>();
  });

  it("infers pvl.enum()'s input/output from an `as const` object's values", () => {
    const schema = pvl.enum(SYSTEM_ROLE);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<'OWNER' | 'MEMBER'>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<'OWNER' | 'MEMBER'>();
  });

  it("infers pvl.enum()'s input/output from a string-literal array", () => {
    const schema = pvl.enum(['A', 'B']);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<'A' | 'B'>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<'A' | 'B'>();
  });

  it("infers a numeric enum object's values, not its keys", () => {
    const schema = pvl.enum(HTTP_STATUS);
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<200 | 404>();
  });

  it("infers pvl.object()'s input/output as the composed object type", () => {
    const schema = pvl.object({ name: pvl.string(), age: pvl.number() });
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<{
      name: string;
      age: number;
    }>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      name: string;
      age: number;
    }>();
  });

  it('infers an .optional() field as an optional key', () => {
    const schema = pvl.object({
      name: pvl.string(),
      nickname: pvl.string().optional(),
    });
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      name: string;
      nickname?: string | undefined;
    }>();
  });

  it('infers a .nullable() field as a required key that may be null', () => {
    const schema = pvl.object({ nickname: pvl.string().nullable() });
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      nickname: string | null;
    }>();
  });

  it('infers an .optional().nullable() field as an optional, nullable key', () => {
    const schema = pvl.object({ nickname: pvl.string().optional().nullable() });
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      nickname?: string | null | undefined;
    }>();
  });

  it('infers a .default() schema as accepting undefined and never outputting it', () => {
    const schema = pvl.string().default('x');
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string | undefined>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string>();
  });

  it('infers a .default() field as an optional input key and a required output key', () => {
    const schema = pvl.object({ role: pvl.string().default('guest') });
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<{
      role?: string | undefined;
    }>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{ role: string }>();
  });

  it("types .default()'s value as the Output at its place in the chain", () => {
    expectTypeOf(pvl.string().refine(isAhoj).default).parameter(0).toEqualTypeOf<'ahoj'>();
    expectTypeOf(pvl.string().nullable().default).parameter(0).toEqualTypeOf<string | null>();
    // @ts-expect-error -- a default outside the narrowed type
    pvl.string().refine(isAhoj).default('hi');
    // @ts-expect-error -- the value is required
    pvl.string().default();
  });

  it("infers a nested pvl.object()'s composed type", () => {
    const schema = pvl.object({
      user: pvl.object({ name: pvl.string() }),
    });
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      user: { name: string };
    }>();
  });

  it("infers a transformed field's differing input/output", () => {
    const schema = pvl.object({
      name: pvl.string().transform((value) => value.length),
    });
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<{
      name: string;
    }>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      name: number;
    }>();
  });

  it("infers .passthrough()'s output as the known keys plus untyped unknown ones", () => {
    const schema = pvl.object({ name: pvl.string() }).passthrough();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<
      { name: string } & Record<string, unknown>
    >();
  });

  it("infers .strict()'s output as the known keys only", () => {
    const schema = pvl.object({ name: pvl.string() }).strict();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      name: string;
    }>();
  });

  it("infers a transformed pvl.enum()'s differing input/output", () => {
    const schema = pvl.enum(SYSTEM_ROLE).transform((value) => value.length);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<'OWNER' | 'MEMBER'>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number>();
  });

  it("infers a pvl.union()'s input/output as the union of its members' types", () => {
    const schema = pvl.union([pvl.string(), pvl.number(), pvl.boolean()]);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<
      string | number | boolean
    >();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<
      string | number | boolean
    >();
  });

  it("infers a pvl.union()'s differing input/output when a member has a .transform()", () => {
    const schema = pvl.union([pvl.string(), pvl.number().transform((value) => value.toFixed(2))]);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string | number>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string>();
  });

  it("infers pvl.array()'s input/output as the item's element type", () => {
    const schema = pvl.array(pvl.string());
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string[]>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string[]>();
  });

  it("infers a transformed item's differing element input/output", () => {
    const schema = pvl.array(pvl.string().transform((value) => value.length));
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string[]>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number[]>();
  });

  it("infers pvl.set()'s input/output as a Set of the item's types, a transformed item's differing", () => {
    const schema = pvl.set(pvl.string().transform((value) => value.length));
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<Set<string>>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<Set<number>>();
    const optional = pvl.object({ tags: pvl.set(pvl.number()).optional() });
    expectTypeOf<StandardSchemaV1.InferOutput<typeof optional>>().toEqualTypeOf<{
      tags?: Set<number> | undefined;
    }>();
  });

  it("infers pvl.map()'s input/output as a Map of the key's and value's types, transformed ones differing", () => {
    const schema = pvl.map(
      pvl.string().transform((key) => key.length),
      pvl.number().transform((value) => String(value)),
    );
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<Map<string, number>>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<
      Map<number, string>
    >();
    const optional = pvl.object({ scores: pvl.map(pvl.string(), pvl.number()).optional() });
    expectTypeOf<StandardSchemaV1.InferOutput<typeof optional>>().toEqualTypeOf<{
      scores?: Map<string, number> | undefined;
    }>();
  });

  it("infers an array of objects' element type", () => {
    const schema = pvl.array(pvl.object({ name: pvl.string() }));
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{ name: string }[]>();
  });

  it("infers an object with an array field's composed type", () => {
    const schema = pvl.object({ tags: pvl.array(pvl.string()) });
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      tags: string[];
    }>();
  });

  it("infers an array of arrays' nested element type", () => {
    const schema = pvl.array(pvl.array(pvl.number()));
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number[][]>();
  });

  it("leaves a refined object schema's input/output untouched", () => {
    const schema = pvl.object({ name: pvl.string() }).refine((value) => value.name.length > 0);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<{ name: string }>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{ name: string }>();
  });

  it("widens an optional object schema's input/output with undefined", () => {
    const schema = pvl.object({ name: pvl.string() }).optional();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<
      { name: string } | undefined
    >();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<
      { name: string } | undefined
    >();
  });

  it('keeps an earlier widening through a later .strict()', () => {
    const schema = pvl.object({ name: pvl.string() }).optional().strict();
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<
      { name: string } | undefined
    >();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<
      { name: string } | undefined
    >();
  });

  it('keeps an earlier widening through a later .passthrough()', () => {
    const schema = pvl.object({ name: pvl.string() }).optional().passthrough();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<
      ({ name: string } & Record<string, unknown>) | undefined
    >();
  });

  it("widens a nullable object schema's input/output with null", () => {
    const schema = pvl.object({ name: pvl.string() }).nullable();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      name: string;
    } | null>();
  });

  it("infers a transformed object schema's differing input/output", () => {
    const schema = pvl.object({ name: pvl.string() }).transform((value) => value.name.length);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<{ name: string }>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number>();
  });

  it("widens an optional array schema's input/output with undefined", () => {
    const schema = pvl.array(pvl.string()).optional();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<
      string[] | undefined
    >();
  });

  it("infers a transformed array schema's differing input/output", () => {
    const schema = pvl.array(pvl.string()).transform((value) => value.length);
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string[]>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number>();
  });

  it('infers an .optional() composite field as an optional key', () => {
    const schema = pvl.object({
      name: pvl.string(),
      address: pvl.object({ city: pvl.string() }).optional(),
      tags: pvl.array(pvl.string()).optional(),
    });
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      name: string;
      address?: { city: string } | undefined;
      tags?: string[] | undefined;
    }>();
  });

  it("keeps a refined string schema's own constraint methods reachable", () => {
    const schema = pvl.string().refine((value) => value !== 'root');
    expectTypeOf(schema.min(1)).toEqualTypeOf<StringInterpretedSchema>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string>();
  });

  describe(".refine() narrowing the Output to its predicate's type", () => {
    it('narrows to an inline inferred type predicate', () => {
      const schema = pvl.string().refine((value) => value === 'ahoj');
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<'ahoj'>();
    });

    it("narrows to a union predicate's union", () => {
      const schema = pvl.string().refine((value) => value === 'a' || value === 'b');
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<'a' | 'b'>();
    });

    it('leaves the Output unchanged for a boolean predicate', () => {
      const schema = pvl.string().refine((value) => value.length > 3);
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string>();
    });

    it('narrows to a named predicate as to an inline one', () => {
      const schema = pvl.string().refine(isAhoj);
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<'ahoj'>();
    });

    it('narrows a coerced literal Schema to its literal, leaving its Input unknown', () => {
      const schema = pvl
        .literal(HTTP_STATUS.OK_200)
        .coerce()
        .refine((value) => value === HTTP_STATUS.OK_200);
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<unknown>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<200>();
    });

    it('narrows an enum Schema', () => {
      const schema = pvl.enum(SYSTEM_ROLE).refine((value) => value === 'OWNER');
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<
        'OWNER' | 'MEMBER'
      >();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<'OWNER'>();
    });

    it('narrows an object Schema to an annotated predicate and keeps shape', () => {
      const schema = pvl
        .object({ kind: pvl.string().standalone() })
        .refine((value): value is { kind: 'a' } => value.kind === 'a');
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<{
        kind: string;
      }>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{ kind: 'a' }>();
      expectTypeOf(schema.shape.kind).toEqualTypeOf<StringInterpretedSchema & StandaloneMarker>();
    });

    it('narrows an array Schema to an annotated predicate and keeps element', () => {
      const schema = pvl
        .array(pvl.string().standalone())
        .refine((value): value is [string] => value.length === 1);
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string[]>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<[string]>();
      expectTypeOf(schema.element).toEqualTypeOf<StringInterpretedSchema & StandaloneMarker>();
    });

    it('keeps the null .nullable() lets past the Refinement', () => {
      const schema = pvl
        .string()
        .nullable()
        .refine((value) => value !== null);
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string | null>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<string | null>();
    });

    it('keeps the undefined an earlier .optional() lets past the Refinement, its type unchanged', () => {
      const schema = pvl
        .string()
        .optional()
        .refine((value) => value === 'ahoj');
      expectTypeOf(schema).toEqualTypeOf<
        StringInterpretedSchema<string | undefined, 'ahoj' | undefined>
      >();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<
        'ahoj' | undefined
      >();
    });

    it('adds the undefined of a later .optional() to the narrowed Output', () => {
      const schema = pvl.string().refine(isAhoj).optional();
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<
        string | undefined
      >();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<
        'ahoj' | undefined
      >();
    });

    it('narrows chained Refinements in turn, each predicate seeing the earlier narrowing', () => {
      const schema = pvl
        .string()
        .refine((value) => value === 'a' || value === 'b')
        .refine((value) => {
          expectTypeOf(value).toEqualTypeOf<'a' | 'b'>();
          return value === 'a';
        })
        .min(1);
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<'a'>();
    });

    it('hands a later .transform() the narrowed type', () => {
      const schema = pvl
        .string()
        .refine(isAhoj)
        .transform((value) => {
          expectTypeOf(value).toEqualTypeOf<'ahoj'>();
          return value.length;
        });
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<number>();
    });

    it("narrows the parent object's Output at a narrowed field", () => {
      const schema = pvl.object({ greeting: pvl.string().refine(isAhoj) });
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<{
        greeting: string;
      }>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
        greeting: 'ahoj';
      }>();
    });

    it('keeps the .standalone() marker and takes the { message } option', () => {
      const schema = pvl.string().standalone().refine(isAhoj, { message: 'must be ahoj' });
      expectTypeOf(schema).toEqualTypeOf<
        StringInterpretedSchema<string, 'ahoj'> & StandaloneMarker
      >();
      expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<string>();
      expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<'ahoj'>();
    });
  });

  // standalone-keys.md: `shape` holds the Standalone Keys only.
  it("types shape as each Standalone Key's own schema, and no other key", () => {
    const schema = pvl.object({ name: pvl.string().standalone(), age: pvl.number() });
    expectTypeOf(schema.shape).toEqualTypeOf<{
      readonly name: StringInterpretedSchema & StandaloneMarker;
    }>();
    expectTypeOf(schema.shape).not.toHaveProperty('age');
  });

  it('types shape as {} for an object without a Standalone Key', () => {
    expectTypeOf(pvl.object({ name: pvl.string() }).shape).toEqualTypeOf<{}>();
    expectTypeOf(pvl.object({}).shape).toEqualTypeOf<{}>();
  });

  it('types every key of shape as read-only, not just the accessor', () => {
    const schema = pvl.object({ name: pvl.string().standalone() });
    expectTypeOf(schema.shape).not.toEqualTypeOf<{
      name: StringInterpretedSchema & StandaloneMarker;
    }>();
  });

  it("infers a field's own input/output through shape", () => {
    const schema = pvl.object({
      name: pvl
        .string()
        .transform((value) => value.length)
        .standalone(),
    });
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema.shape.name>>().toEqualTypeOf<string>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema.shape.name>>().toEqualTypeOf<number>();
  });

  it("types a nested composite's shape and element through a Standalone Key only", () => {
    const schema = pvl.object({
      user: pvl.object({ city: pvl.string().standalone(), zip: pvl.string() }).standalone(),
      tags: pvl.array(pvl.number().standalone()).standalone(),
      hidden: pvl.object({ city: pvl.string().standalone() }),
    });
    expectTypeOf(schema.shape.user.shape).toEqualTypeOf<{
      readonly city: StringInterpretedSchema & StandaloneMarker;
    }>();
    expectTypeOf(schema.shape.tags.element).toEqualTypeOf<
      NumberInterpretedSchema & StandaloneMarker
    >();
    expectTypeOf(schema.shape).not.toHaveProperty('hidden');
  });

  it('keeps shape typed through .strict(), .passthrough(), the base modifiers, .standalone() and pvl.compile()', () => {
    const base = pvl.object({ name: pvl.string().standalone() });
    type Name = StringInterpretedSchema & StandaloneMarker;
    expectTypeOf(base.strict().shape.name).toEqualTypeOf<Name>();
    expectTypeOf(base.passthrough().shape.name).toEqualTypeOf<Name>();
    expectTypeOf(base.optional().shape.name).toEqualTypeOf<Name>();
    expectTypeOf(base.nullable().shape.name).toEqualTypeOf<Name>();
    expectTypeOf(base.refine(() => true).shape.name).toEqualTypeOf<Name>();
    expectTypeOf(base.standalone().shape.name).toEqualTypeOf<Name>();
    // A compiled Standalone Key is a plain Schema, as its compiled validator is.
    expectTypeOf(pvl.compile(base).shape.name).toEqualTypeOf<
      Schema<string, string> & StandaloneMarker
    >();
  });

  it("types element as the item's own schema class when the item is marked, and undefined otherwise", () => {
    expectTypeOf(pvl.array(pvl.string().standalone()).element).toEqualTypeOf<
      StringInterpretedSchema & StandaloneMarker
    >();
    expectTypeOf(pvl.array(pvl.string()).element).toEqualTypeOf<undefined>();
  });

  it("infers the item's own input/output through element", () => {
    const schema = pvl.array(
      pvl
        .string()
        .transform((value) => value.length)
        .standalone(),
    );
    expectTypeOf<StandardSchemaV1.InferInput<typeof schema.element>>().toEqualTypeOf<string>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema.element>>().toEqualTypeOf<number>();
  });

  it('keeps element typed through the length constraints, the base modifiers, .standalone() and pvl.compile()', () => {
    const base = pvl.array(pvl.string().standalone());
    type Item = StringInterpretedSchema & StandaloneMarker;
    expectTypeOf(base.min(1).element).toEqualTypeOf<Item>();
    expectTypeOf(base.max(5).element).toEqualTypeOf<Item>();
    expectTypeOf(base.length(2).element).toEqualTypeOf<Item>();
    expectTypeOf(base.optional().element).toEqualTypeOf<Item>();
    expectTypeOf(base.nullable().element).toEqualTypeOf<Item>();
    expectTypeOf(base.refine(() => true).element).toEqualTypeOf<Item>();
    expectTypeOf(base.standalone().element).toEqualTypeOf<Item>();
    // A compiled marked element is a plain Schema, as its compiled validator is.
    expectTypeOf(pvl.compile(base).element).toEqualTypeOf<
      Schema<string, string> & StandaloneMarker
    >();
  });

  it('makes a transformed schema plain: no modifier, no shape and no element', () => {
    const string = pvl.string().transform((value) => value.length);
    const object = pvl.object({ name: pvl.string().standalone() }).transform((value) => value.name);
    const array = pvl.array(pvl.string()).transform((value) => value.length);

    expectTypeOf(string).toEqualTypeOf<Schema<string, number>>();
    expectTypeOf(object).toEqualTypeOf<Schema<{ name: string }, string>>();
    expectTypeOf(array).toEqualTypeOf<Schema<string[], number>>();
    expectTypeOf(object.standalone()).not.toHaveProperty('shape');
    expectTypeOf(array.standalone()).not.toHaveProperty('element');
    expectTypeOf(pvl.compile(object)).not.toHaveProperty('shape');
    expectTypeOf(pvl.compile(array)).not.toHaveProperty('element');
    for (const modifier of ['optional', 'nullable', 'refine', 'transform', 'coerce'] as const) {
      expectTypeOf(string).not.toHaveProperty(modifier);
      expectTypeOf(object).not.toHaveProperty(modifier);
    }
    expectTypeOf(object).not.toHaveProperty('strict');
    expectTypeOf(array).not.toHaveProperty('min');
  });

  it('exposes no member Schemas on a union', () => {
    const union = pvl.union([pvl.string().standalone(), pvl.number()]);
    expectTypeOf(union).not.toHaveProperty('shape');
    expectTypeOf(union).not.toHaveProperty('options');
    expectTypeOf(pvl.compile(union)).toEqualTypeOf<Schema<string | number, string | number>>();
  });

  it('types a .transform() chained after .nullable()/.optional() with null/undefined', () => {
    pvl
      .string()
      .nullable()
      .optional()
      .transform((value) => {
        expectTypeOf(value).toEqualTypeOf<string | null | undefined>();
        return value;
      });
  });

  it('keeps a primitive schema class through .optional(), .nullable() and .coerce()', () => {
    expectTypeOf(pvl.string().optional().min(2)).toEqualTypeOf<
      StringInterpretedSchema<string | undefined, string | undefined>
    >();
    expectTypeOf(pvl.number().nullable().int()).toEqualTypeOf<
      NumberInterpretedSchema<number | null, number | null>
    >();
    expectTypeOf(pvl.number().coerce().min(1)).toEqualTypeOf<
      NumberInterpretedSchema<unknown, number>
    >();
  });
});

describe('Shape Method types', () => {
  it('infer the input and output of the derived shape, optional fields included', () => {
    const schema = user
      .omit({ password: true })
      .extend({ nickname: pvl.string().optional(), age: pvl.string().transform(Number) });

    expectTypeOf<StandardSchemaV1.InferInput<typeof schema>>().toEqualTypeOf<{
      id: string;
      name: string;
      age: string;
      nickname?: string | undefined;
    }>();
    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      id: string;
      name: string;
      age: number;
      nickname?: string | undefined;
    }>();
  });

  it('type a field `.extend()` replaces by its new schema', () => {
    const schema = user.extend({ id: pvl.number() });

    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      id: number;
      name: string;
      password: string;
    }>();
  });

  it('hand back an object schema that has them until anything else is chained', () => {
    expectTypeOf(user.pick({ id: true })).toEqualTypeOf<
      ShapeableInterpretedObjectSchema<{ id: StringInterpretedSchema }>
    >();
    expectTypeOf(user.strict()).toEqualTypeOf<ObjectInterpretedSchema<typeof userShape>>();
    expectTypeOf(user.optional()).not.toHaveProperty('extend');
  });

  // A known gap (ADR-0057): `.standalone()` keeps the type it is called on,
  // so a marked schema still fits a ShapeableInterpretedObjectSchema parameter, though
  // its Shape Methods are gone and calling one directly is a type error.
  it('still type a marked object schema as one that can be extended', () => {
    expectTypeOf(user.standalone()).toExtend<ShapeableInterpretedObjectSchema<typeof userShape>>();
  });

  it('let a parameter take an object schema that can still be extended', () => {
    const schema = withTimestamps(pvl.object({ name: pvl.string() }));

    expectTypeOf<StandardSchemaV1.InferOutput<typeof schema>>().toEqualTypeOf<{
      name: string;
      createdAt: Date;
    }>();
  });
});
