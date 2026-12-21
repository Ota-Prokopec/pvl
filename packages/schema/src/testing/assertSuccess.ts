// Unit-test helper: the value of a `Result` that must have succeeded, so a test can read it
// without narrowing, and compare it by identity (`toBe`) or by `Object.is` (`-0`, `NaN`).
// No barrel exports it, so it never ships.
import type { Result } from '../result.js';

/**
 * The value of a successful `result`. A failed one throws with its Issues,
 * failing the test that called it.
 */
export const assertSuccess = <Output>(result: Result<Output>): Output => {
  if (result.issues) {
    throw new Error(`Expected a success, got ${JSON.stringify(result.issues)}`);
  }
  return result.value;
};
