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
  | { readonly compiled?: never; readonly reason?: never }
  | { readonly compiled: false; readonly reason: string };

/**
 * One case of the case corpus: a Schema, the rows it accepts, the rows it
 * rejects, and an optional arbitrary the comparison suite feeds both paths.
 */
export type Case = {
  readonly schema: { readonly validate: (input: unknown) => Result<unknown> };
  readonly valid: readonly Row[];
  readonly invalid: readonly Row[];
  readonly arbitrary?: fc.Arbitrary<unknown>;
} & CaseCompilation;
