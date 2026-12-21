import { describe, expect, it } from 'vitest';
import { DateSchemaEmitter } from '../emitters/dateSchemaEmitter.js';
import { optionsOf, readSchema } from '../testing/schema.js';
import { DateSchema } from './dateSchema.js';

describe('DateSchema.readFactoryArgument', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because `pvl.date()` reads no argument: `readSchema` reads its only one, its `{ message }`.

  it('builds a DateSchema holding what every Schema does, compiled by DateSchemaEmitter', () => {
    const options = optionsOf(readSchema('pvl.date().optional()'));
    const schema = DateSchema.readFactoryArgument()(options);

    expect(schema).toBeInstanceOf(DateSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.factory).toBe('date');
    expect(schema.emitter).toBe(DateSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(0);
  });
});
