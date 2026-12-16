// The package-wide internal types: its own copies of `@repo/types`'
// `ValueOfEnum` and `AnyFunction`, so neither its source nor its per-file
// declarations import a private package (ADR-0062).

// Any function, as a parameter type accepting one: its parameters are
// `never[]`, which every function's parameters accept, where `any[]` would
// turn off checking and `unknown[]` would reject a function taking a string.
export type AnyFunction = (...args: never[]) => unknown;

// `ReadonlyArray` rather than `any[]`: a `const`-inferred array source such
// as `pvl.enum(['A', 'B'])`'s is a readonly tuple, which `any[]` doesn't match.
export type ValueOfEnum<T> = T extends ReadonlyArray<unknown> ? T[number] : T[keyof T];
