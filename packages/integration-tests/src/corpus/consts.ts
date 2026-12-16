// The inputs and arbitraries the case modules share.
import fc from 'fast-check';

/** Any value, strings near the boundaries the cases check weighted in, bigints and null-prototype objects included. */
export const ANY_INPUT = fc.oneof(
  fc.string({ maxLength: 6 }),
  fc.anything({ withBigInt: true, withNullPrototype: true }),
);

/** An object holding itself, for the wrong-values checklist's cyclic object. */
export const CYCLIC_OBJECT = ((): Record<string, unknown> => {
  const cyclicObject: Record<string, unknown> = {};
  cyclicObject.self = cyclicObject;
  return cyclicObject;
})();
