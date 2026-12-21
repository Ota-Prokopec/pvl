import { describe, expect, it } from 'vitest';
import { SymbolSchemaEmitter } from '../emitters/symbolSchemaEmitter.js';
import { optionsOf, readSchema } from '../testing/schema.js';
import { SymbolSchema } from './symbolSchema.js';

describe('SymbolSchema.readFactoryArgument', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because `pvl.symbol()` reads no argument: `readSchema` reads its only one, its `{ message }`.

  it('builds a SymbolSchema holding what every Schema does, compiled by SymbolSchemaEmitter', () => {
    const options = optionsOf(readSchema('pvl.symbol()'));
    const schema = SymbolSchema.readFactoryArgument()(options);

    expect(schema).toBeInstanceOf(SymbolSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.factory).toBe('symbol');
    expect(schema.emitter).toBe(SymbolSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(0);
  });
});
