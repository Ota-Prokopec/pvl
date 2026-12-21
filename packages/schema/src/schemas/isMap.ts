// The Map check `pvl.map()` runs. Internal-only, so the schemas barrel leaves it out.
import { hasInternalSlot } from '../utils.js';

/**
 * Whether `value` is a `Map`, from this realm or another, a subclass
 * included: whether it has a `[[MapData]]` slot, which
 * `Map.prototype.has` throws without. A Proxy of a Map has none.
 */
export const isMap = (value: unknown): value is ReadonlyMap<unknown, unknown> =>
  hasInternalSlot(value, (map) => Map.prototype.has.call(map, undefined));
