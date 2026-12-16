// The types of the comparison suite.
import type { InferInput, InferOutput, StandardSchemaProps } from '@pcvl/schema';

/** The Input and Output a case's Schema infers, `never` for an export that isn't a case. */
export type SchemaTypesOfCase<TCase> = TCase extends {
  readonly schema: infer TSchema extends { readonly '~standard': StandardSchemaProps };
}
  ? { input: InferInput<TSchema>; output: InferOutput<TSchema> }
  : never;

/** {@link SchemaTypesOfCase} of every case, by case module and case name. */
export type SchemaTypesOfCorpus<TCorpus> = {
  [ModuleName in keyof TCorpus]: {
    [CaseName in keyof TCorpus[ModuleName]]: SchemaTypesOfCase<TCorpus[ModuleName][CaseName]>;
  };
};
