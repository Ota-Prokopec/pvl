import { describe, expect, it } from 'vitest';
import { NumberSchemaEmitter } from '../emitters/numberSchemaEmitter.js';
import { optionsOf, readSchema } from '../testing/schema.js';
import { NumberSchema } from './numberSchema.js';

describe('NumberSchema.readFactoryArgument', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because `pvl.number()` reads no argument: `readSchema` reads its only one, its `{ message }`.

  it('builds a NumberSchema holding what every Schema does, compiled by NumberSchemaEmitter', () => {
    const options = optionsOf(
      readSchema(
        'pvl.number(options).min(-0).max(Infinity)',
        'declare const options: { message: string };',
      ),
    );
    const schema = NumberSchema.readFactoryArgument()(options);

    expect(schema).toBeInstanceOf(NumberSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.factory).toBe('number');
    expect(schema.emitter).toBe(NumberSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(0);
  });
});
