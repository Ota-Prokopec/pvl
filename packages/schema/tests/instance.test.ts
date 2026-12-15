import * as vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { pvl } from '../src/index.js';
import { assertSuccess, issueCodes } from './helpers.js';

class User {
  constructor(readonly name: string) {}
}

class Admin extends User {}

abstract class Shape {
  abstract area(): number;
}

class Square extends Shape {
  area(): number {
    return 1;
  }
}

const ADA = new User('ada');

describe('pvl.instance()', () => {
  describe('{ message }', () => {
    it("replaces the type check's message and keeps its code", () => {
      expect(pvl.instance(User, { message: 'custom' }).validate({}).issues).toMatchObject([
        { code: 'INVALID_TYPE', message: 'custom' },
      ]);
    });

    it('falls back to "Invalid type" when empty', () => {
      expect(pvl.instance(User, { message: '' }).validate({}).issues?.[0]?.message).toBe(
        'Invalid type',
      );
    });
  });

  it('accepts an instance of the class, handing back the same instance', () => {
    const result = pvl.instance(User).validate(ADA);
    assertSuccess(result);
    expect(result.value).toBe(ADA);
  });

  it.each([
    ['a subclass instance', User, new Admin('root')],
    ['an instance of an abstract class', Shape, new Square()],
    ['an Error', Error, new TypeError('x')],
    ['a typed array', Uint8Array, new Uint8Array(2)],
    ['an ArrayBuffer', ArrayBuffer, new ArrayBuffer(2)],
    ['an object whose prototype chain holds the class', User, Object.create(User.prototype)],
  ] as const)('accepts %s', (_, Class, value) => {
    expect(pvl.instance(Class).validate(value).issues).toBeUndefined();
  });

  it('accepts a detached ArrayBuffer, which a refinement rejects', () => {
    const buffer = new ArrayBuffer(2);
    structuredClone(buffer, { transfer: [buffer] });
    expect(pvl.instance(ArrayBuffer).validate(buffer).issues).toBeUndefined();
    expect(
      issueCodes(
        pvl
          .instance(ArrayBuffer)
          .refine((value) => Reflect.get(value, 'detached') !== true)
          .validate(buffer),
      ),
    ).toEqual(['CUSTOM']);
  });

  it.each([
    ['a plain object shaped like one', { name: 'ada' }],
    ['an instance of a superclass', new User('ada')],
    ['an instance from another realm', vm.runInNewContext('new (class Admin {})()') as unknown],
    ['the class itself', Admin],
    ['null', null],
    ['undefined', undefined],
    ['a string', 'ada'],
  ])('rejects %s with INVALID_TYPE "Expected an instance of the expected class"', (_, value) => {
    expect(pvl.instance(Admin).validate(value).issues).toEqual([
      expect.objectContaining({
        code: 'INVALID_TYPE',
        message: 'Expected an instance of the expected class',
        path: undefined,
      }),
    ]);
  });

  it('rejects a cross-realm Error, as instanceof is realm-specific', () => {
    expect(issueCodes(pvl.instance(Error).validate(vm.runInNewContext('new Error()')))).toEqual([
      'INVALID_TYPE',
    ]);
  });

  it("follows the class's Symbol.hasInstance", () => {
    class Even {
      static [Symbol.hasInstance](value: unknown): boolean {
        return typeof value === 'number' && value % 2 === 0;
      }
    }
    expect(pvl.instance(Even).validate(2).issues).toBeUndefined();
    expect(issueCodes(pvl.instance(Even).validate(3))).toEqual(['INVALID_TYPE']);
  });

  describe('.optional()', () => {
    it('accepts undefined', () => {
      const result = pvl.instance(User).optional().validate(undefined);
      assertSuccess(result);
      expect(result.value).toBeUndefined();
    });

    it('still validates a defined value', () => {
      expect(issueCodes(pvl.instance(User).optional().validate(null))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.nullable()', () => {
    it('accepts null', () => {
      const result = pvl.instance(User).nullable().validate(null);
      assertSuccess(result);
      expect(result.value).toBeNull();
    });

    it('still validates a non-null value', () => {
      expect(issueCodes(pvl.instance(User).nullable().validate(undefined))).toEqual([
        'INVALID_TYPE',
      ]);
    });
  });

  describe('.default()', () => {
    it('replaces undefined with the default', () => {
      const result = pvl.instance(User).default(ADA).validate(undefined);
      assertSuccess(result);
      expect(result.value).toBe(ADA);
    });

    it('leaves a given instance alone', () => {
      const other = new User('bob');
      const result = pvl.instance(User).default(ADA).validate(other);
      assertSuccess(result);
      expect(result.value).toBe(other);
    });
  });

  describe('.refine()', () => {
    it('accepts an instance satisfying the predicate', () => {
      const schema = pvl.instance(User).refine((value) => value.name === 'ada');
      expect(schema.validate(ADA).issues).toBeUndefined();
    });

    it('rejects an instance failing the predicate with its message', () => {
      const schema = pvl
        .instance(User)
        .refine((value) => value.name === 'ada', { message: 'must be ada' });
      expect(schema.validate(new User('bob')).issues?.[0]?.message).toBe('must be ada');
    });

    it('never runs the predicate when the base check already failed', () => {
      const schema = pvl.instance(User).refine(() => {
        throw new Error('should not be called');
      });
      expect(issueCodes(schema.validate({ name: 'ada' }))).toEqual(['INVALID_TYPE']);
    });
  });

  describe('.transform()', () => {
    it('converts the accepted instance', () => {
      const result = pvl
        .instance(User)
        .transform((value) => value.name)
        .validate(ADA);
      assertSuccess(result);
      expect(result.value).toBe('ada');
    });

    it('still rejects an invalid input without running the transform', () => {
      expect(
        issueCodes(
          pvl
            .instance(User)
            .transform((value) => value.name)
            .validate('ada'),
        ),
      ).toEqual(['INVALID_TYPE']);
    });
  });

  describe('nested', () => {
    it('reports a failing object field at its key', () => {
      const result = pvl.object({ owner: pvl.instance(User) }).validate({ owner: {} });
      expect(result.issues).toEqual([
        expect.objectContaining({
          code: 'INVALID_TYPE',
          message: 'Expected an instance of the expected class',
          path: ['owner'],
        }),
      ]);
    });

    it('reports a failing array item at its index', () => {
      const result = pvl.array(pvl.instance(User)).validate([ADA, 1]);
      expect(result.issues).toEqual([
        expect.objectContaining({
          code: 'INVALID_TYPE',
          message: 'Expected an instance of the expected class',
          path: [1],
        }),
      ]);
    });

    it('accepts an instance as a union member', () => {
      const schema = pvl.union([pvl.string(), pvl.instance(User)]);
      expect(schema.validate(ADA).issues).toBeUndefined();
      expect(issueCodes(schema.validate(1))).toEqual([
        'INVALID_UNION',
        'INVALID_TYPE',
        'INVALID_TYPE',
      ]);
    });
  });
});
