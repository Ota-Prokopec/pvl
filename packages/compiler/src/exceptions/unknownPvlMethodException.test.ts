import { describe, expect, it } from 'vitest';
import type { PropertyAccessCallExpression } from '../ast/genericAst.js';
import { GenericAst } from '../ast/genericAst.js';
import { createModule, findNode } from '../testing/module.js';
import { BaseException } from './baseException.js';
import { UnknownPvlMethodException } from './unknownPvlMethodException.js';

/** The method call `written`. */
const callOf = (written: string): PropertyAccessCallExpression => {
  const node = findNode(createModule(`f(${written});`).moduleFile, written);
  if (!GenericAst.isPropertyAccessCall(node)) {
    throw new Error(`\`${written}\` is no method call.`);
  }
  return node;
};

describe('UnknownPvlMethodException', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the call is typed and read from the AST.

  it('names a method chained onto a Schema, reported as UNSUPPORTED_SCHEMA', () => {
    const call = callOf('pvl.string().foo()');
    const exception = new UnknownPvlMethodException(call);
    expect(exception).toBeInstanceOf(BaseException);
    expect(exception.name).toBe('UnknownPvlMethodException');
    expect(exception.message).toBe("`.foo()` isn't a method `@pcvl/schema` has.");
    expect(exception.errorCode).toBe('UNSUPPORTED_SCHEMA');
    expect(exception.offendingNode).toBe(call);
  });

  it.each([
    ['pvl.foo()', 'foo'],
    ['pvl.string().__proto__()', '__proto__'],
    ['pvl.string().constructor()', 'constructor'],
    ['pvl.string().příliš()', 'příliš'],
  ])('names the method of %s', (written, name) => {
    expect(new UnknownPvlMethodException(callOf(written)).message).toBe(
      `\`.${name}()\` isn't a method \`@pcvl/schema\` has.`,
    );
  });
});
