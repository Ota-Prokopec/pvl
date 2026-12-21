// Reads a Result's value without narrowing it first, for an assertion that
// compares it by identity (`toBe`) or by `Object.is` (`-0`, `NaN`).
import type { Result } from '../result.js';

/**
 * The value a success Result holds, or `undefined` for a failure.
 *
 * @internal
 */
export const valueOf = (result: Result<unknown>): unknown =>
  'value' in result ? result.value : undefined;
