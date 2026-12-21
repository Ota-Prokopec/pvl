import { describe, expect, it } from 'vitest';
import { AnySchemaEmitter } from '../emitters/anySchemaEmitter.js';
import { optionsOf, readSchema } from '../testing/schema.js';
import { AnySchema } from './anySchema.js';

describe('AnySchema.readFactoryArgument', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because `pvl.any()` reads no argument, not even a `{ message }`.

  it('builds an AnySchema holding what every Schema does, compiled by AnySchemaEmitter, with no `{ message }` position', () => {
    const options = optionsOf(
      readSchema('pvl.any().refine(isOk)', 'declare const isOk: (value: unknown) => boolean;'),
    );
    const schema = AnySchema.readFactoryArgument()(options);

    expect(schema).toBeInstanceOf(AnySchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.factory).toBe('any');
    expect(schema.emitter).toBe(AnySchemaEmitter);
    expect(schema.factoryOptionsPosition).toBeUndefined();
  });
});
