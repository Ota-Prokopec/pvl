import { describe, expect, it } from 'vitest';
import { createModule, findNode } from '../testing/module.js';
import { BaseException } from './baseException.js';
import { ConstCycleException } from './constCycleException.js';
import { UnresolvedNodeException } from './unresolvedNodeException.js';

describe('ConstCycleException', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the node is typed and read from the AST.

  it('names the `const` read again, reported as COMPILE_ARGUMENT_CYCLE', () => {
    const node = findNode(createModule('const user = { friend: user };').moduleFile, 'user', 1);
    const exception = new ConstCycleException(node);
    expect(exception).toBeInstanceOf(BaseException);
    expect(exception).not.toBeInstanceOf(UnresolvedNodeException);
    expect(exception.name).toBe('ConstCycleException');
    expect(exception.message).toBe(
      '`user` names a const that refers back to itself, so reading it would never end.',
    );
    expect(exception.errorCode).toBe('COMPILE_ARGUMENT_CYCLE');
    expect(exception.offendingNode).toBe(node);
  });

  it.each(['příliš', '__proto__', 'constructor'])('names the `const` %s as written', (name) => {
    const node = findNode(createModule(`const ${name} = [${name}];`).moduleFile, name, 1);
    expect(new ConstCycleException(node).message).toBe(
      `\`${name}\` names a const that refers back to itself, so reading it would never end.`,
    );
  });
});
