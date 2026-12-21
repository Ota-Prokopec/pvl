import { describe, expect, it } from 'vitest';
import { createModule, findNode } from '../testing/module.js';
import { BaseException } from './baseException.js';
import { ConstCycleException } from './constCycleException.js';
import { UnresolvedNodeException } from './unresolvedNodeException.js';

describe('UnresolvedNodeException', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the node is typed and read from the AST.

  it('names the node it can’t read, reported as COMPILE_ARGUMENT_UNRESOLVABLE', () => {
    const node = findNode(createModule('f(makeSchema());').moduleFile, 'makeSchema()');
    const exception = new UnresolvedNodeException(node);
    expect(exception).toBeInstanceOf(BaseException);
    expect(exception).not.toBeInstanceOf(ConstCycleException);
    expect(exception.name).toBe('UnresolvedNodeException');
    expect(exception.message).toBe(
      "`makeSchema()` isn't a pvl Schema, a literal or a const holding one, so it can't be read statically.",
    );
    expect(exception.errorCode).toBe('COMPILE_ARGUMENT_UNRESOLVABLE');
    expect(exception.offendingNode).toBe(node);
  });

  it.each([
    ['an empty string literal', "''"],
    ['a non-ASCII literal', "'příliš 😀 שלום'"],
    ['a very long literal', `'${'a'.repeat(10_000)}'`],
    ['a multiline node', '{\n  a: f(),\n}'],
  ])('names %s as written', (_label, written) => {
    const node = findNode(createModule(`g(${written});`).moduleFile, written);
    expect(new UnresolvedNodeException(node).message).toBe(
      `\`${written}\` isn't a pvl Schema, a literal or a const holding one, so it can't be read statically.`,
    );
  });
});
