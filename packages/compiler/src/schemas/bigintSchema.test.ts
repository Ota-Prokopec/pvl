import { describe, expect, it } from 'vitest';
import { BigintSchemaEmitter } from '../emitters/bigintSchemaEmitter.js';
import { optionsOf, readSchema } from '../testing/schema.js';
import { BigintSchema } from './bigintSchema.js';

describe('BigintSchema.readFactoryArgument', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because `pvl.bigint()` reads no argument: `readSchema` reads its only one, its `{ message }`.

  it('builds a BigintSchema holding what every Schema does, compiled by BigintSchemaEmitter', () => {
    const options = optionsOf(readSchema('pvl.bigint().min(0n).nullable()'));
    const schema = BigintSchema.readFactoryArgument()(options);

    expect(schema).toBeInstanceOf(BigintSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.factory).toBe('bigint');
    expect(schema.emitter).toBe(BigintSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(0);
  });
});
