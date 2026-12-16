// The package's own copy of `@repo/types`' `ValueOfEnum`, so neither its
// source nor its per-file declarations import a private package (ADR-0062).
// Kept out of the public `types.ts`, so semver doesn't bind it.

/** @internal */
// `ReadonlyArray` rather than `any[]`: a `const`-inferred array source such
// as `pvl.enum(['A', 'B'])`'s is a readonly tuple, which `any[]` doesn't match.
export type ValueOfEnum<T> = T extends ReadonlyArray<unknown> ? T[number] : T[keyof T];
