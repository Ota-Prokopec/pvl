// The messages of the errors the library throws, which `@pcvl/compiler` reuses in its diagnostics.
import type { ShapeMaskMethodName } from './schemas/shapeableInterpretedObjectSchema.js';

/**
 * The message of the error a Shape Method's mistake throws, which
 * `@pcvl/compiler` reports in its diagnostic too.
 *
 * @internal
 */
export const shapeMethodErrorMessage = {
  unknownKey: (methodName: ShapeMaskMethodName, key: string): string =>
    `.${methodName}() got the key "${key}", which the shape doesn't declare.`,
} as const;
