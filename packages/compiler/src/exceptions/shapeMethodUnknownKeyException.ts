// The exception reading a Schema throws at an `.omit()` or `.pick()` mask
// naming a key the object's shape doesn't declare (ADR-0057).
import { SHAPE_METHOD_ERROR_MESSAGE, type ShapeMaskMethodName } from '@pcvl/schema';
import type { Node } from 'ts-morph';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { BaseException } from './baseException.js';

/**
 * Thrown at an `.omit()` or `.pick()` whose mask names a key the shape it
 * is chained onto doesn't declare, reported as SHAPE_METHOD_UNKNOWN_KEY:
 * `@pcvl/schema` throws a `TypeError` building that Schema.
 */
export class ShapeMethodUnknownKeyException extends BaseException {
  /**
   * The exception at `call`, the `.omit()` or `.pick()` named `methodName`, naming it and `key`.
   *
   * ```ts
   * new ShapeMethodUnknownKeyException(<.omit({ pasword: true })>, 'omit', 'pasword').message
   * // '.omit() got the key "pasword", which the shape doesn't declare.', as `@pcvl/schema` throws it
   * ```
   */
  public constructor(call: Node, methodName: ShapeMaskMethodName, key: string) {
    super(SHAPE_METHOD_ERROR_MESSAGE.unknownKey(methodName, key), {
      errorCode: DIAGNOSTIC_CODE.SHAPE_METHOD_UNKNOWN_KEY,
      offendingNode: call,
    });
  }
}
