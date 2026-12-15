// The types of a Runtime Argument: where it is chained, as
// `Schema.findChainedRuntimeArguments` finds it, and how its Compiled Schema's
// constructor takes it, which `RuntimeArgument.getArgumentParameters` reads
// and the Frame writes the class from.
import type { Schema } from '../schemas/schema.js';
import type { SchemaModifierCall } from '../schemas/types/modifierCall.js';
import type { RuntimeArgument } from './runtimeArgument.js';

/**
 * A Runtime Argument with where it is chained: the Schema (`owner`) and the
 * call it is passed to with its position among the call's arguments, a
 * method's, or `undefined` for its owner's factory, as `pvl.instance(Class)`'s
 * class is passed. Passed to the factory as its `{ message }` (ADR-0056), it
 * has neither.
 */
export type ChainedRuntimeArgument =
  | { argument: RuntimeArgument; owner: Schema }
  | {
      argument: RuntimeArgument;
      owner: Schema;
      call: SchemaModifierCall | undefined;
      position: number;
    };

/** A Runtime Argument as its Compiled Schema's constructor takes it. */
export type RuntimeArgumentParameter = {
  /** The field holding its value, which the checks read: `arg0`. */
  fieldName: string;
  /** The type of the parameter it is passed as: `number`. */
  type: string;
  /** What is passed for it where the `pvl.compile(...)` call was: the argument as written, or the hoisted `const` holding it. */
  passedExpression: string;
  /** The type parameter the root's class is generic in for it, as declared: `TArg0Output = unknown` for a `.transform()`'s function at the root, `TArg0Refined extends string = string` for a `.refine()`'s, `undefined` otherwise, as a nested class is written inside the root, where its type parameters are in scope. */
  typeParameter: string | undefined;
};
