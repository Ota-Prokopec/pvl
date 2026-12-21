import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { createModule, findNode } from '../testing/module.js';
import { BaseException } from './baseException.js';
import { ShapeMethodUnknownKeyException } from './shapeMethodUnknownKeyException.js';

const CALL = findNode(
  createModule('f(user.omit({ pasword: true }));').moduleFile,
  'user.omit({ pasword: true })',
);

/** The message `@pcvl/schema` throws building `pvl.object({}).<methodName>({ [key]: true })`. */
const interpretedMessage = (methodName: 'omit' | 'pick', key: string): string => {
  try {
    pvl.object({ name: pvl.string() })[methodName]({ [key]: true } as never);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('Nothing was thrown.');
};

describe('ShapeMethodUnknownKeyException', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the call, method name and key are typed and read by the compiler.

  it('names the method and key as `@pcvl/schema` throws them, reported as SHAPE_METHOD_UNKNOWN_KEY', () => {
    const exception = new ShapeMethodUnknownKeyException(CALL, 'omit', 'pasword');
    expect(exception).toBeInstanceOf(BaseException);
    expect(exception.name).toBe('ShapeMethodUnknownKeyException');
    expect(exception.message).toBe(interpretedMessage('omit', 'pasword'));
    expect(exception.errorCode).toBe('SHAPE_METHOD_UNKNOWN_KEY');
    expect(exception.offendingNode).toBe(CALL);
  });

  it.each([
    ['pick', 'pasword'],
    ['omit', ''],
    ['pick', '__proto__'],
    ['omit', 'constructor'],
    ['pick', '0'],
    ['omit', 'příliš 😀 שלום'],
    ['pick', 'a'.repeat(10_000)],
  ] as const)('names `.%s()` with the key %j as `@pcvl/schema` does', (methodName, key) => {
    expect(new ShapeMethodUnknownKeyException(CALL, methodName, key).message).toBe(
      interpretedMessage(methodName, key),
    );
  });
});
