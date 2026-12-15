// The exception reading a Schema throws at a Shape Method chained after
// another call, which `@pcvl/schema` no longer has there (ADR-0057).
import type { SchemaCall } from '../ast/types.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { BaseException } from './baseException.js';

/**
 * Thrown at a Shape Method chained onto an object after another call, a
 * Modifier, `.strict()`, `.passthrough()` or `.standalone()`, which drops
 * the Shape Methods, reported as UNSUPPORTED_SCHEMA. Reading stops at it, so
 * a Schema reports only the first one.
 */
export class ShapeMethodAfterCallException extends BaseException {
  /**
   * The exception at `shapeMethod`, naming it and `earlierCall`, the first
   * call chained before it that isn't a Shape Method.
   *
   * ```ts
   * new ShapeMethodAfterCallException(<.extend(extra)>, <.strict()>).message
   * // "`.extend()` is not available after `.strict()`: chain the Shape Methods first."
   * ```
   */
  public constructor(shapeMethod: SchemaCall, earlierCall: SchemaCall) {
    super(
      `\`.${shapeMethod.methodName}()\` is not available after \`.${earlierCall.methodName}()\`: chain the Shape Methods first.`,
      { errorCode: DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA, offendingNode: shapeMethod.call },
    );
  }
}
