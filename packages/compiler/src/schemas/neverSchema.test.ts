import { describe, expect, it } from 'vitest';
import { NeverSchemaEmitter } from '../emitters/neverSchemaEmitter.js';
import { optionsOf, readSchema } from '../testing/schema.js';
import { NeverSchema } from './neverSchema.js';

describe('NeverSchema.readFactoryArgument', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because `pvl.never()` reads no argument: `readSchema` reads its only one, its `{ message }`.

  it('builds a NeverSchema holding what every Schema does, compiled by NeverSchemaEmitter', () => {
    const options = optionsOf(readSchema("pvl.never({ message: '' })"));
    const schema = NeverSchema.readFactoryArgument()(options);

    expect(schema).toBeInstanceOf(NeverSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.factory).toBe('never');
    expect(schema.emitter).toBe(NeverSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(0);
  });
});
