// `pvl.object().strict()`'s post-modifier. Internal-only, so the schemas barrel leaves it out.
import { DEFAULT_MESSAGES } from '../consts.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Modifier } from '../modifiers/modifiers.js';
import type { Result } from '../result.js';
import type { CheckOptions } from '../types.js';
import { unknownKeysOfObject } from '../utils.js';

/**
 * `.strict()`'s post-modifier, which runs once `_checkType` has accepted the
 * value with the undeclared keys kept (`_keepsUnknownKeys`); no post-modifier
 * replaces it before this one (`.refine()` only reports).
 */
export const unknownKeysStrictModifier = (
  declaredKeys: ReadonlySet<string>,
  options?: CheckOptions,
): Modifier<unknown, unknown> => ({
  shape: unknownKeysStrictModifier,
  fn: (value, path): Result<unknown> | null => {
    const issues = unknownKeysOfObject(value, declaredKeys).map(
      (key) =>
        new Issue(
          ISSUE_CODE.UNRECOGNIZED_KEY,
          [...path, key],
          options?.message ?? DEFAULT_MESSAGES.objectSchema.strict,
        ),
    );
    return issues.length > 0 ? { issues } : null;
  },
});
