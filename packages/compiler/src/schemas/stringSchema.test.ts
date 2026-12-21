import { describe, expect, it } from 'vitest';
import { StringSchemaEmitter } from '../emitters/stringSchemaEmitter.js';
import { optionsOf, readSchema } from '../testing/schema.js';
import { StringSchema } from './stringSchema.js';

describe('StringSchema.readFactoryArgument', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because `pvl.string()` reads no argument: `readSchema` reads its only one, its `{ message }`.

  it('builds a StringSchema holding what every Schema does, compiled by StringSchemaEmitter', () => {
    const options = optionsOf(readSchema("pvl.string({ message: 'no' }).min(3).standalone()"));
    const schema = StringSchema.readFactoryArgument()(options);

    expect(schema).toBeInstanceOf(StringSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.factory).toBe('string');
    expect(schema.emitter).toBe(StringSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(0);
  });
});
