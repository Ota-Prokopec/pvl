// When `.extend()`, `.omit()` and `.pick()` refuse to run: a mask naming a key
// the shape doesn't declare, and any call chained before them. What a derived
// shape validates is a corpus case.
import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';

const user = pvl.object({ id: pvl.string(), name: pvl.string(), password: pvl.string() });

describe('Shape Methods', () => {
  it("throw a TypeError naming a masked key the shape doesn't declare", () => {
    // @ts-expect-error `pasword` isn't a key of the shape
    expect(() => user.omit({ pasword: true })).toThrow(
      new TypeError('.omit() got the key "pasword", which the shape doesn\'t declare.'),
    );
    // @ts-expect-error `email` isn't a key of the shape
    expect(() => user.pick({ id: true, email: true })).toThrow(
      new TypeError('.pick() got the key "email", which the shape doesn\'t declare.'),
    );
  });

  describe('after any other call', () => {
    const chained = {
      '.strict()': user.strict(),
      '.passthrough()': user.passthrough(),
      '.optional()': user.optional(),
      '.nullable()': user.nullable(),
      '.default()': user.default({ id: 'a', name: 'Ada', password: 'x' }),
      '.refine()': user.refine(() => true),
      '.standalone()': user.standalone(),
    };

    it.each(Object.entries(chained))('are gone after %s', (_, schema) => {
      expect(schema).not.toHaveProperty('extend');
      expect(schema).not.toHaveProperty('omit');
      expect(schema).not.toHaveProperty('pick');
    });

    it('are a type error, and throw a TypeError when the types are bypassed', () => {
      // @ts-expect-error `.strict()` came first
      expect(() => chained['.strict()'].extend({})).toThrow(TypeError);
      // @ts-expect-error `.passthrough()` came first
      expect(() => chained['.passthrough()'].omit({ id: true })).toThrow(TypeError);
      // @ts-expect-error `.optional()` came first
      expect(() => chained['.optional()'].pick({ id: true })).toThrow(TypeError);
      // @ts-expect-error `.nullable()` came first
      expect(() => chained['.nullable()'].extend({})).toThrow(TypeError);
      // @ts-expect-error `.default()` came first
      expect(() => chained['.default()'].extend({})).toThrow(TypeError);
      // @ts-expect-error `.refine()` came first
      expect(() => chained['.refine()'].extend({})).toThrow(TypeError);
      // @ts-expect-error `.standalone()` came first
      expect(() => chained['.standalone()'].extend({})).toThrow(TypeError);
    });
  });
});
