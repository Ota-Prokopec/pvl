import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { samplesExcept } from '../testing/samples.js';
import { NeverInterpretedSchema } from './neverInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.neverSchema;

describe('NeverInterpretedSchema', () => {
  describe('constructor', () => {
    // N/A: wrong types, `null`, collections, special keys, cyclic, frozen and class-instance objects, because it takes typed arguments; `_checkType` walks them through the shared samples.
    it("reports the type check's default message without options", () => {
      expect(new NeverInterpretedSchema().validate(1)).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new NeverInterpretedSchema({ message: 'Leave it out' }).validate(1)).toEqual(
        failure('INVALID_TYPE', 'Leave it out'),
      );
      expect(new NeverInterpretedSchema({ message: '' }).validate(1)).toEqual(
        failure('INVALID_TYPE', DEFAULT_MESSAGES.common.empty),
      );
    });
  });

  describe('_checkType', () => {
    it.each(samplesExcept())('rejects %s with INVALID_TYPE', (_, value) => {
      expect(new NeverInterpretedSchema()._checkType(value, [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('reports at the path', () => {
      expect(new NeverInterpretedSchema()._checkType(undefined, ['x', 0])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type, ['x', 0]),
      );
    });
  });
});
