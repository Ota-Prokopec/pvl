// What a compiled composite exposes besides validating: an object's `shape`
// (ADR-0036), an array's or a Set's marked `element` and a Map's marked `key`
// and `value` (ADR-0039).

/** A compiled object's `shape` (ADR-0036), a compiled array's or Set's marked `element`, or a compiled Map's marked `key` and `value` (ADR-0039), as its class holds it. */
export type EmittedStandaloneProperty = {
  /** Its type, which the Compiled Schema's type intersects: `{ readonly shape: {} }`. */
  type: string;
  /** The field declaring it: `readonly shape: { … };`. */
  declaration: string;
  /** The constructor's statement building it, `undefined` when the declaration initializes it. */
  statement: string | undefined;
};
