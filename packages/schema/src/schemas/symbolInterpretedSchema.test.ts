import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { valueOf } from '../testing/valueOf.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { samplesExcept } from '../testing/samples.js';
import { SymbolInterpretedSchema } from './symbolInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.symbolSchema;

describe('SymbolInterpretedSchema', () => {
  // N/A for the constructor and each Constraint: wrong types, `null`, collections, special keys,
  // cyclic, frozen and class-instance objects, because each takes typed arguments and a
  // Constraint runs only on a value the type check accepted. `_checkType` walks every item
  // through the shared samples.

  describe('constructor', () => {
    it("reports the type check's default message without options", () => {
      expect(new SymbolInterpretedSchema().validate('id')).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new SymbolInterpretedSchema({ message: 'A key' }).validate('id')).toEqual(
        failure('INVALID_TYPE', 'A key'),
      );
      expect(new SymbolInterpretedSchema({ message: '' }).validate('id')).toEqual(
        failure('INVALID_TYPE', DEFAULT_MESSAGES.common.empty),
      );
    });
  });

  describe('_checkType', () => {
    it('accepts a local, a registered and a well-known symbol, handing back the same one', () => {
      for (const value of [Symbol('id'), Symbol.for('id'), Symbol.iterator, Symbol('🐴')]) {
        expect(valueOf(new SymbolInterpretedSchema()._checkType(value, []))).toBe(value);
      }
    });

    it.each(samplesExcept('symbol'))('rejects %s with INVALID_TYPE', (_, value) => {
      expect(new SymbolInterpretedSchema()._checkType(value, [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('rejects a Symbol object at the path', () => {
      expect(new SymbolInterpretedSchema()._checkType(Object(Symbol('id')), ['s'])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type, ['s']),
      );
    });
  });
});
