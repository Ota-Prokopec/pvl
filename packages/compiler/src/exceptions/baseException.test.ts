import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { createModule, findNode } from '../testing/module.js';
import { BaseException } from './baseException.js';

/** A subclass of no meaning of its own, as BaseException is abstract. */
class ProbeException extends BaseException {}

const NODE = findNode(createModule('f(makeSchema());').moduleFile, 'makeSchema()');

describe('BaseException', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the message, code and node are typed and passed by the compiler.

  it('carries its message, code and node, named after its subclass', () => {
    const exception = new ProbeException('cannot read', {
      errorCode: DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
      offendingNode: NODE,
    });
    expect(exception).toBeInstanceOf(Error);
    expect(exception.name).toBe('ProbeException');
    expect(exception.message).toBe('cannot read');
    expect(exception.errorCode).toBe('COMPILE_ARGUMENT_UNRESOLVABLE');
    expect(exception.offendingNode).toBe(NODE);
  });

  it('hands an Error’s own options on, such as its cause', () => {
    const cause = new Error('underlying');
    const exception = new ProbeException('cannot read', {
      errorCode: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
      offendingNode: NODE,
      cause,
    });
    expect(exception.cause).toBe(cause);
    expect(Object.hasOwn(exception, 'cause')).toBe(true);
  });

  it('has no cause when none is given', () => {
    const exception = new ProbeException('x', {
      errorCode: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
      offendingNode: NODE,
    });
    expect(Object.hasOwn(exception, 'cause')).toBe(false);
  });

  it.each([
    ['an empty message', ''],
    ['a non-ASCII message', 'příliš 😀 שלום'],
    ['a very long message', 'a'.repeat(10_000)],
  ])('keeps %s as written', (_label, message) => {
    expect(
      new ProbeException(message, {
        errorCode: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
        offendingNode: NODE,
      }).message,
    ).toBe(message);
  });
});
