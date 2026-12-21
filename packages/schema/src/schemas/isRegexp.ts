// The RegExp check `pvl.regexp()` runs. Internal-only, so the schemas barrel leaves it out.
import { hasInternalSlot } from '../utils.js';

/**
 * Whether `value` is a `RegExp`, from this realm or another, a subclass
 * included: whether it has an `[[OriginalSource]]` slot, which the
 * `RegExp.prototype.source` getter, called on `value` as its receiver,
 * throws without. A Proxy of a RegExp has none; `RegExp.prototype` itself
 * is the getter's one exception.
 */
export const isRegexp = (value: unknown): value is RegExp =>
  hasInternalSlot(value, (regexp) => Reflect.get(RegExp.prototype, 'source', regexp));
