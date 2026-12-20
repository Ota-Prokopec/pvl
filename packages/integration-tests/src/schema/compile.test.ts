// The `pvl.compile()` identity check: before `pvl compile` replaces it, a
// `pvl.compile(schema)` call hands back `schema` itself, whatever it is.
// These files aren't in `pvlconfig.json`, so the calls stay as written.
import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';

const SCHEMAS = {
  'a primitive': pvl.string(),
  'a never': pvl.never(),
  'an any': pvl.any(),
  'a regexp': pvl.regexp(),
  'a symbol': pvl.symbol(),
  'a date with a Constraint and .coerce()': pvl.date().min(new Date(0)).coerce(),
  'an instance': pvl.instance(Error),
  'a function with Constraints': pvl.function().min(1).max(2),
  'an object': pvl.object({ name: pvl.string() }),
  'an array': pvl.array(pvl.string()),
  'a set': pvl.set(pvl.string()),
  'a map': pvl.map(pvl.string(), pvl.number()),
  'a union': pvl.union([pvl.string(), pvl.number()]),
  'a refined object': pvl.object({ name: pvl.string() }).refine((value) => value.name.length > 0),
  'an optional object': pvl.object({ name: pvl.string() }).optional(),
  'a nullable object': pvl.object({ name: pvl.string() }).nullable(),
  'a transformed object': pvl.object({ name: pvl.string() }).transform((value) => value.name),
  'a refined array': pvl.array(pvl.string()).refine((value) => value.length % 2 === 0),
  'an optional array': pvl.array(pvl.string()).optional(),
  'a nullable array': pvl.array(pvl.string()).nullable(),
  'a transformed array': pvl.array(pvl.string()).transform((value) => value.length),
  'a strict object with a chain of Modifiers': pvl
    .object({ name: pvl.string() })
    .strict()
    .refine((value) => value.name !== 'root')
    .nullable(),
  'an object with a Standalone Key': pvl.object({
    email: pvl.string().standalone(),
    age: pvl.number(),
  }),
  'a marked primitive': pvl.string().standalone(),
};

describe('pvl.compile()', () => {
  it.each(Object.entries(SCHEMAS))('returns %s unchanged before compilation', (_, schema) => {
    expect(pvl.compile(schema)).toBe(schema);
  });
});
