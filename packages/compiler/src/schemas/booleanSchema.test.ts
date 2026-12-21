import { describe, expect, it } from 'vitest';
import { BooleanSchemaEmitter } from '../emitters/booleanSchemaEmitter.js';
import { optionsOf, readSchema } from '../testing/schema.js';
import { BooleanSchema } from './booleanSchema.js';

describe('BooleanSchema.readFactoryArgument', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because `pvl.boolean()` reads no argument: `readSchema` reads its only one, its `{ message }`.

  it('builds a BooleanSchema holding what every Schema does, compiled by BooleanSchemaEmitter', () => {
    const options = optionsOf(readSchema("pvl.boolean({ message: 'ne 🙅' }).optional()"));
    const schema = BooleanSchema.readFactoryArgument()(options);

    expect(schema).toBeInstanceOf(BooleanSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.factory).toBe('boolean');
    expect(schema.emitter).toBe(BooleanSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(0);
  });
});
