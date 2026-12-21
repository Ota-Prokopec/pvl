import { describe, expect, it } from 'vitest';
import { FunctionSchemaEmitter } from '../emitters/functionSchemaEmitter.js';
import { optionsOf, readSchema } from '../testing/schema.js';
import { FunctionSchema } from './functionSchema.js';

describe('FunctionSchema.readFactoryArgument', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because `pvl.function()` reads no argument: `readSchema` reads its only one, its `{ message }`.

  it('builds a FunctionSchema holding what every Schema does, compiled by FunctionSchemaEmitter', () => {
    const options = optionsOf(readSchema('pvl.function()'));
    const schema = FunctionSchema.readFactoryArgument()(options);

    expect(schema).toBeInstanceOf(FunctionSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.factory).toBe('function');
    expect(schema.emitter).toBe(FunctionSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(0);
  });
});
