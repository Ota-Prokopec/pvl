import { describe, expect, it } from 'vitest';
import { assertSuccess } from '../testing/assertSuccess.js';
import { samplesExcept } from '../testing/samples.js';
import { AnyInterpretedSchema } from './anyInterpretedSchema.js';

describe('AnyInterpretedSchema', () => {
  describe('constructor', () => {
    it('builds a schema accepting anything', () => {
      expect(new AnyInterpretedSchema().validate(1)).toEqual({ value: 1 });
    });

    // N/A: wrong values, because it takes no argument.
  });

  describe('_checkType', () => {
    it.each(samplesExcept())('hands back %s as it is', (_, value) => {
      expect(Object.is(assertSuccess(new AnyInterpretedSchema()._checkType(value)), value)).toBe(
        true,
      );
    });

    it('never reports an Issue', () => {
      expect(new AnyInterpretedSchema()._checkType(Object.create(null)).issues).toBeUndefined();
    });
  });
});
