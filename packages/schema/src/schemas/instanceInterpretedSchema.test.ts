import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { failure } from '../testing/failure.js';
import { valueOf } from '../testing/valueOf.js';
import { DEFAULT_MESSAGES } from '../consts.js';
import { Point } from '../testing/point.js';
import { samplesExcept } from '../testing/samples.js';
import { InstanceInterpretedSchema } from './instanceInterpretedSchema.js';

const MESSAGES = DEFAULT_MESSAGES.instanceSchema;

describe('InstanceInterpretedSchema', () => {
  // N/A for the constructor and each Constraint: wrong types, `null`, collections, special keys,
  // cyclic, frozen and class-instance objects, because each takes typed arguments and a
  // Constraint runs only on a value the type check accepted. `_checkType` walks every item
  // through the shared samples.

  describe('constructor', () => {
    it("reports the type check's default message without options", () => {
      expect(new InstanceInterpretedSchema(Point).validate({ x: 1 })).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it("reports the options' message, and the empty-message default for an empty one", () => {
      expect(new InstanceInterpretedSchema(Point, { message: 'A point' }).validate({})).toEqual(
        failure('INVALID_TYPE', 'A point'),
      );
      expect(new InstanceInterpretedSchema(Point, { message: '' }).validate({})).toEqual(
        failure('INVALID_TYPE', DEFAULT_MESSAGES.common.empty),
      );
    });
  });

  describe('_checkType', () => {
    it('accepts an instance, a subclass instance and a frozen one, handing back the same one', () => {
      class Point3 extends Point {}
      for (const value of [new Point(), new Point3(), Object.freeze(new Point())]) {
        expect(valueOf(new InstanceInterpretedSchema(Point)._checkType(value, []))).toBe(value);
      }
    });

    it('accepts an object whose prototype chain holds the prototype', () => {
      expect(
        new InstanceInterpretedSchema(Point)._checkType(Object.create(Point.prototype), []).issues,
      ).toBeUndefined();
    });

    it.each(samplesExcept('class instance'))('rejects %s with INVALID_TYPE', (_, value) => {
      expect(new InstanceInterpretedSchema(Point)._checkType(value, [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('rejects an instance of the same class from another realm, at the path', () => {
      const foreign = vm.runInNewContext('new Map()');
      expect(new InstanceInterpretedSchema(Map)._checkType(foreign, ['m'])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type, ['m']),
      );
    });

    it("lets a class's Symbol.hasInstance decide", () => {
      class Anything {
        static [Symbol.hasInstance](): boolean {
          return true;
        }
      }
      expect(valueOf(new InstanceInterpretedSchema(Anything)._checkType(1, []))).toBe(1);
    });

    it('accepts an object and rejects a primitive and a null-prototype object for Object', () => {
      const schema = new InstanceInterpretedSchema(Object);
      expect(schema._checkType([], []).issues).toBeUndefined();
      expect(schema._checkType('a', [])).toEqual(failure('INVALID_TYPE', MESSAGES.type));
      expect(schema._checkType(Object.create(null), [])).toEqual(
        failure('INVALID_TYPE', MESSAGES.type),
      );
    });

    it('throws what a throwing Symbol.hasInstance throws', () => {
      class Throwing {
        static [Symbol.hasInstance](): boolean {
          throw new RangeError('boom');
        }
      }
      expect(() => new InstanceInterpretedSchema(Throwing)._checkType({}, [])).toThrow(RangeError);
    });
  });
});
