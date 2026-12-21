import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { valueOf } from '../testing/valueOf.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { samplesExcept } from '../testing/samples.js';
import { RegexpInterpretedSchema } from './regexpInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.regexpSchema;

describe('RegexpInterpretedSchema', () => {
  // N/A for the constructor and each Constraint: wrong types, `null`, collections, special keys,
  // cyclic, frozen and class-instance objects, because each takes typed arguments and a
  // Constraint runs only on a value the type check accepted. `_checkType` walks every item
  // through the shared samples.

  describe('constructor', () => {
    it("reports the type check's default message without options", () => {
      expect(new RegexpInterpretedSchema().validate('a')).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new RegexpInterpretedSchema({ message: 'A pattern' }).validate('a')).toEqual(
        failure('INVALID_TYPE', 'A pattern'),
      );
      expect(new RegexpInterpretedSchema({ message: '' }).validate('a')).toEqual(
        failure('INVALID_TYPE', DEFAULT_MESSAGES.common.empty),
      );
    });
  });

  describe('_checkType', () => {
    it('accepts a RegExp, handing back the same instance', () => {
      // Built in another realm from source text, as no regex literal may be written here (no-regex).
      const regexp = vm.runInNewContext('/a/g');
      expect(valueOf(new RegexpInterpretedSchema()._checkType(regexp, []))).toBe(regexp);
    });

    it('accepts RegExp.prototype', () => {
      expect(new RegexpInterpretedSchema()._checkType(RegExp.prototype, []).issues).toBeUndefined();
    });

    it.each(samplesExcept('RegExp.prototype'))('rejects %s with INVALID_TYPE', (_, value) => {
      expect(new RegexpInterpretedSchema()._checkType(value, [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('rejects an object inheriting from RegExp.prototype at the path', () => {
      expect(
        new RegexpInterpretedSchema()._checkType(Object.create(RegExp.prototype), ['r']),
      ).toEqual(failure('INVALID_TYPE', MESSAGES.type, ['r']));
    });
  });
});
