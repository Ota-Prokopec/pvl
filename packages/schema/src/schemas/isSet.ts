// The Set check `pvl.set()` runs. Internal-only, so the schemas barrel leaves it out.
import { hasInternalSlot } from '../utils.js';

/**
 * Whether `value` is a `Set`, from this realm or another, a subclass
 * included: whether it has a `[[SetData]]` slot, which
 * `Set.prototype.has` throws without. A Proxy of a Set has none.
 */
export const isSet = (value: unknown): value is ReadonlySet<unknown> =>
  hasInternalSlot(value, (set) => Set.prototype.has.call(set, undefined));
