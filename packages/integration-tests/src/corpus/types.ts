// The shape of a case in the case corpus: one Schema with its valid and
// invalid rows, each holding the exact Result it must give.
import type { Result } from '@pcvl/schema';
import type fc from 'fast-check';

/** One input a case's Schema validates, and the whole Result it must give. */
export type Row = { readonly input: unknown; readonly expected: Result<unknown> };

/**
 * Whether `pvl compile` compiles a case. A case the compiler can't compile yet
 * (a union) leaves its Schema out of `pvl.compile` and says why, so the
 * schema suite still runs it and the comparison suite skips it.
 */
export type CaseCompilation =
  | {
      readonly compiled?: never;
      readonly reason?: never;
      /**
       * A known difference between the Compiled Schema's Result and the Interpreted
       * Schema's, named. The comparison suite runs the case as an expected failure.
       */
      readonly divergent?: string;
      /**
       * A known difference between the Input or Output the Compiled Schema infers and the
       * Interpreted Schema's, named. The comparison type test expects exactly these to differ.
       */
      readonly divergentTypes?: string;
    }
  | {
      readonly compiled: false;
      readonly reason: string;
      readonly divergent?: never;
      readonly divergentTypes?: never;
    };

/**
 * One case of the case corpus: a Schema, the rows it accepts, the rows it
 * rejects, and an optional arbitrary the comparison suite feeds both paths.
 */
export type Case = {
  readonly schema: { readonly validate: (input: unknown) => Result<unknown> };
  readonly valid: readonly Row[];
  readonly invalid: readonly Row[];
  readonly arbitrary?: fc.Arbitrary<unknown>;
  /**
   * Why `validate()` may throw on an input its arbitrary generates, named. The
   * schema suite's property test lets it throw then, and checks every Result it returns.
   */
  readonly mayThrow?: string;
} & CaseCompilation;
