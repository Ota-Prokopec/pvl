// The schema suite's type half for `pvl.compile()`: the Schema type it hands
// back, the type a Compiled Schema in the mirror is written with.
import { pvl, type Schema, type StandaloneMarker } from '@pcvl/schema';
import { describe, expectTypeOf, it } from 'vitest';

// ADR-0020 and ADR-0036: a Compiled Schema is a plain Schema, keeping its
// `shape`/`element` and its Standalone marker.
describe('the type pvl.compile() hands back', () => {
  it('chains no modifier or structural method onto a compiled schema', () => {
    const compiled = pvl.compile(pvl.object({ name: pvl.string() }));
    // @ts-expect-error a Compiled Schema takes no modifier
    compiled.optional();
    // @ts-expect-error a Compiled Schema takes no modifier
    compiled.strict();
    // @ts-expect-error a Compiled Schema takes no modifier
    compiled.passthrough();
    const array = pvl.compile(pvl.array(pvl.string()));
    // @ts-expect-error a Compiled Schema takes no modifier
    array.min(1);
    // @ts-expect-error a Compiled Schema takes no modifier
    array.max(1);
    // @ts-expect-error a Compiled Schema takes no modifier
    array.length(1);
  });

  it("hands back a plain Schema with an object schema's input/output and its shape", () => {
    const compiled = pvl.compile(
      pvl.object({ name: pvl.string().standalone(), age: pvl.number() }).optional(),
    );
    expectTypeOf(compiled).toEqualTypeOf<
      Schema<
        { name: string; age: number } | undefined,
        { name: string; age: number } | undefined
      > & {
        readonly shape: { readonly name: Schema<string, string> & StandaloneMarker };
      }
    >();
  });

  it('hands back a plain Schema with no element for an array schema whose item is unmarked', () => {
    const compiled = pvl.compile(pvl.array(pvl.string()).min(1));
    // @ts-expect-error an unmarked item is no `element`
    void compiled.element;
    expectTypeOf(compiled).toEqualTypeOf<Schema<string[], string[]>>();
  });

  it("carries a transformed composite's output type, without its shape or element", () => {
    const object = pvl.compile(
      pvl.object({ name: pvl.string().standalone() }).transform((value) => value.name),
    );
    const array = pvl.compile(pvl.array(pvl.string()).transform((value) => value.length));
    expectTypeOf(object).toEqualTypeOf<Schema<{ name: string }, string>>();
    expectTypeOf(array).toEqualTypeOf<Schema<string[], number>>();
  });

  it('hands back a plain Schema for a primitive, transformed or not', () => {
    const plain = pvl.compile(pvl.string().min(1));
    const transformed = pvl.compile(pvl.string().transform((value) => value.length));
    // @ts-expect-error a Compiled Schema takes no modifier
    plain.max(5);
    expectTypeOf(plain).toEqualTypeOf<Schema<string, string>>();
    expectTypeOf(transformed).toEqualTypeOf<Schema<string, number>>();
  });

  it('types pvl.compile(x.standalone()) as pvl.compile(x).standalone()', () => {
    const object = pvl.object({ name: pvl.string().standalone() });
    expectTypeOf(pvl.compile(object.standalone())).toEqualTypeOf(pvl.compile(object).standalone());
    expectTypeOf(pvl.compile(pvl.string().standalone())).toEqualTypeOf<
      Schema<string, string> & StandaloneMarker
    >();
    expectTypeOf(pvl.compile(pvl.string()).standalone()).toEqualTypeOf<
      Schema<string, string> & StandaloneMarker
    >();
  });

  it('keeps a marker chained before other modifiers, and types a marked element as compiled', () => {
    expectTypeOf(pvl.compile(pvl.string().standalone().min(1).optional())).toEqualTypeOf<
      Schema<string | undefined, string | undefined> & StandaloneMarker
    >();
    expectTypeOf(pvl.compile(pvl.array(pvl.string().standalone().min(1)))).toEqualTypeOf<
      Schema<string[], string[]> & {
        readonly element: Schema<string, string> & StandaloneMarker;
      }
    >();
    expectTypeOf(pvl.compile(pvl.set(pvl.string().standalone()))).toEqualTypeOf<
      Schema<Set<string>, Set<string>> & {
        readonly element: Schema<string, string> & StandaloneMarker;
      }
    >();
    expectTypeOf(pvl.compile(pvl.set(pvl.string()))).toEqualTypeOf<
      Schema<Set<string>, Set<string>>
    >();
    expectTypeOf(
      pvl.compile(pvl.map(pvl.string().standalone(), pvl.number().standalone())),
    ).toEqualTypeOf<
      Schema<Map<string, number>, Map<string, number>> & {
        readonly key: Schema<string, string> & StandaloneMarker;
      } & {
        readonly value: Schema<number, number> & StandaloneMarker;
      }
    >();
    expectTypeOf(pvl.compile(pvl.map(pvl.string(), pvl.number().standalone()))).toEqualTypeOf<
      Schema<Map<string, number>, Map<string, number>> & {
        readonly value: Schema<number, number> & StandaloneMarker;
      }
    >();
    expectTypeOf(pvl.compile(pvl.map(pvl.string(), pvl.number()))).toEqualTypeOf<
      Schema<Map<string, number>, Map<string, number>>
    >();
  });
});
