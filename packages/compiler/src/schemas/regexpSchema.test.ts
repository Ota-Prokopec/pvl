import { describe, expect, it } from 'vitest';
import { RegexpSchemaEmitter } from '../emitters/regexpSchemaEmitter.js';
import { optionsOf, readSchema } from '../testing/schema.js';
import { RegexpSchema } from './regexpSchema.js';

describe('RegexpSchema.readFactoryArgument', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because `pvl.regexp()` reads no argument: `readSchema` reads its only one, its `{ message }`.

  it('builds a RegexpSchema holding what every Schema does, compiled by RegexpSchemaEmitter', () => {
    const options = optionsOf(readSchema('pvl.regexp()'));
    const schema = RegexpSchema.readFactoryArgument()(options);

    expect(schema).toBeInstanceOf(RegexpSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.factory).toBe('regexp');
    expect(schema.emitter).toBe(RegexpSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(0);
  });
});
