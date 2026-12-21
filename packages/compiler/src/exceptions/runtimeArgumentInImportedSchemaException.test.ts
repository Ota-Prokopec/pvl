import { describe, expect, it } from 'vitest';
import { createModule, findNode } from '../testing/module.js';
import { BaseException } from './baseException.js';
import { RuntimeArgumentInImportedSchemaException } from './runtimeArgumentInImportedSchemaException.js';

const REST =
  "is a Runtime Argument of a Schema imported from that file. A Runtime Argument is evaluated in the file it is written in, so it can't be inlined into this one. Move the Schema into this file, or compile it in its own file and nest it here in a Schema that isn't compiled." as const;

const LIMIT = findNode(
  createModule('export const user = pvl.string().max(LIMIT);').moduleFile,
  'LIMIT',
);

describe('RuntimeArgumentInImportedSchemaException', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the node and call are typed and read by the compiler.

  it('names the argument and the method it is passed to, reported as RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA', () => {
    const exception = new RuntimeArgumentInImportedSchemaException(LIMIT, {
      kind: 'method',
      name: 'max',
    });
    expect(exception).toBeInstanceOf(BaseException);
    expect(exception.name).toBe('RuntimeArgumentInImportedSchemaException');
    expect(exception.message).toBe(`\`LIMIT\`, passed to \`.max()\`, ${REST}`);
    expect(exception.errorCode).toBe('RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA');
    expect(exception.offendingNode).toBe(LIMIT);
  });

  it('names a factory as called on `pvl`', () => {
    const user = findNode(createModule('export const a = pvl.instance(User);').moduleFile, 'User');
    expect(
      new RuntimeArgumentInImportedSchemaException(user, { kind: 'factory', name: 'instance' })
        .message,
    ).toBe(`\`User\`, passed to \`pvl.instance()\`, ${REST}`);
  });
});
