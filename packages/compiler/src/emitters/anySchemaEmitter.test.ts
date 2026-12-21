import { describe, expect, it } from 'vitest';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import { expectResultsAsInterpreted, interpret } from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readSchema } from '../testing/schema.js';
import { AnySchemaEmitter } from './anySchemaEmitter.js';

const SCHEMA = readSchema('pvl.any()');

describe('AnySchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because it takes nothing and checks nothing.

  it('writes no base check', () => {
    expect(AnySchemaEmitter._emitBaseCheck()).toBeUndefined();
  });

  it('accepts every checklist value as the interpreted Schema does', () => {
    expectResultsAsInterpreted({
      schema: SCHEMA,
      interpreted: interpret('pvl.any()'),
      inputs: SAMPLES.map(([, value]) => value),
    });
  });
});

describe('AnySchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong values, because it reads nothing.

  it('types the Input and Output unknown, not any', () => {
    const unknown = { text: 'unknown', undefinedness: UNDEFINEDNESS.ALWAYS };

    expect(AnySchemaEmitter._spellFactoryTypes()).toStrictEqual({
      input: unknown,
      output: unknown,
    });
  });
});
