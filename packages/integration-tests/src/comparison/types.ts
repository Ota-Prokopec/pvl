// The types of the comparison suite.
import type { InferInput, InferOutput, StandardSchemaProps } from '@pcvl/schema';

/** The Input and Output a case's Schema infers, `never` for an export that isn't a case. */
export type SchemaTypesOfCase<TCase> = TCase extends {
  readonly schema: infer TSchema extends { readonly '~standard': StandardSchemaProps };
}
  ? { input: InferInput<TSchema>; output: InferOutput<TSchema> }
  : never;

/** `true` when `TLeft` and `TRight` are identical, as `expectTypeOf().toEqualTypeOf()` compares them. */
type Equals<TLeft, TRight> =
  (<T>() => T extends TLeft ? 1 : 2) extends <T>() => T extends TRight ? 1 : 2 ? true : false;

/** The names of a module's cases whose {@link SchemaTypesOfCase} differ in its mirror. */
export type MismatchedCases<TModule, TCompiledModule> = {
  [CaseName in keyof TModule]: Equals<
    SchemaTypesOfCase<TModule[CaseName]>,
    SchemaTypesOfCase<TCompiledModule[CaseName & keyof TCompiledModule]>
  > extends true
    ? never
    : CaseName;
}[keyof TModule];

/** The names of a module's cases that name a `divergentTypes`. */
export type DivergentTypesCases<TModule> = {
  [CaseName in keyof TModule]: TModule[CaseName] extends { readonly divergentTypes: string }
    ? CaseName
    : never;
}[keyof TModule];
