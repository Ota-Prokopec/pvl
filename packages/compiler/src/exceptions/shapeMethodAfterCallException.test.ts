import { describe, expect, it } from 'vitest';
import { PvlAst } from '../ast/pvlAst.js';
import type { SchemaCall } from '../ast/types.js';
import { createModule, findNode } from '../testing/module.js';
import { BaseException } from './baseException.js';
import { ShapeMethodAfterCallException } from './shapeMethodAfterCallException.js';

/** The methods chained in `written`, read as a call chain. */
const methodsOf = (written: string): ReadonlyArray<SchemaCall> =>
  PvlAst.readCallChain(
    findNode(
      createModule(`import { pvl } from '@pcvl/schema';\nf(${written});`).moduleFile,
      written,
    ),
  ).methods;

describe('ShapeMethodAfterCallException', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because both calls are typed and read by PvlAst.

  it('names the Shape Method and the call before it, reported as UNSUPPORTED_SCHEMA at the Shape Method', () => {
    const [strict, extend] = methodsOf('pvl.object({}).strict().extend(extra)');
    if (strict === undefined || extend === undefined) {
      throw new Error('Two methods were not read.');
    }
    const exception = new ShapeMethodAfterCallException(extend, strict);
    expect(exception).toBeInstanceOf(BaseException);
    expect(exception.name).toBe('ShapeMethodAfterCallException');
    expect(exception.message).toBe(
      '`.extend()` is not available after `.strict()`: chain the Shape Methods first.',
    );
    expect(exception.errorCode).toBe('UNSUPPORTED_SCHEMA');
    expect(exception.offendingNode).toBe(extend.call);
  });

  it('names an `.omit()` after `.optional()`', () => {
    const [optional, omit] = methodsOf('pvl.object({}).optional().omit({ a: true })');
    if (optional === undefined || omit === undefined) {
      throw new Error('Two methods were not read.');
    }
    expect(new ShapeMethodAfterCallException(omit, optional).message).toBe(
      '`.omit()` is not available after `.optional()`: chain the Shape Methods first.',
    );
  });
});
