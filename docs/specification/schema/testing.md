# Testing `@pcvl/schema`

The testing strategy for `@pcvl/schema`, on top of the repo-wide rules in [`TESTS.md`](../../../TESTS.md). Read this before you write, change or review a test of the package. Apply it as-is to every schema type, so the suite stays uniform.

Vitest, with [`fast-check`](https://fast-check.dev) for property-based tests. Tests sit at two levels ([ADR-0062](../../adr/0062-unit-tests-sit-next-to-their-source-and-test-every-function.md)).

## Unit level

A `<name>.test.ts` beside each source file with runtime logic tests every function in it: a coercion, a Modifier helper, an Issue helper, a schema class's methods, `private` ones through bracket access. Shared builders go in `src/testing/`.

## Integration level

The four seams below test the package as a user calls it: feed a Schema an input and assert on what `.validate()` or the type system reports. Internal state (private fields, the modifier arrays) stays out of every assertion. These tests live in `@repo/integration-tests`' schema suite (`packages/integration-tests/src/schema/`, [its `AGENTS.md`](../../../packages/integration-tests/AGENTS.md)): seam 1 and seam 4 as case corpus rows, the rest as one test file per concern.

### The four seams

Every schema type ships with seam 1 coverage, and every composite (`object`, `array`, `union`) with seam 4 coverage too.

1. **`schema.validate(input)` → `Result`**, the uniform seam. For every Constraint and Modifier, cover a passing value, a failing value, and for numeric and length Constraints the exact boundary (exactly `min`, exactly `max`). An invalid value yields a `Result`, by contract ([public-contract.md](./public-contract.md)), so assert on the `Result`. Example: the corpus' `string.ts`.
2. **Type-level inference.** `expectTypeOf` assertions that `StandardSchemaV1.InferInput`/`InferOutput` (from `@standard-schema/spec`) give the expected static type. At minimum: a primitive, an `object`, and a `.transform()`ed schema whose `Input` differs from its `Output`. Examples: `inference.test-d.ts`, and `result.test-d.ts` for the `Result` and `Issue` types `validate()` returns.
3. **`pvl.compile()` identity.** Before compilation, `pvl.compile(schema)` returns `schema` itself (`toBe`). It gets its own test, so the guarantee can't regress unnoticed behind a `.validate()` call ([compile.md](./compile.md)). Example: `compile.test.ts`.
4. **`Issue` shape on nested failures.** Exact `Issue.code`, `message` and `path` for a failure inside an `object`, `array` or `union`, since consumers point users at the failing field by `path`. Example: the corpus' `object.ts`.

### Required cases: the Modifier pipeline

The corpus' `pipeline.ts` pins down [ADR-0010](../../adr/0010-modifiers-run-in-chain-order-around-the-type-check.md)'s steps through seam 1. Each row below is a required case; a change to `_validate` keeps every one passing, and a new tag or Modifier adds its own row.

| Schema / input                                                                                        | Result                                                                             |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `pvl.string().min(5).length(3)` on `'ab'`                                                             | `TOO_SMALL`, `INVALID_LENGTH` (post-modifiers collect)                             |
| `pvl.string().min(5)` on `42`                                                                         | `INVALID_TYPE` only (no post-modifier after a failed type check)                   |
| `pvl.array(pvl.string()).max(2)` on `['a', 2, 3]`                                                     | `[1] INVALID_TYPE`, `[2] INVALID_TYPE` (children failed, `.max()` skipped)         |
| `pvl.object({ a: pvl.string() }).strict()` on `{ a: 1, b: 2 }`                                        | `['a'] INVALID_TYPE` only                                                          |
| `pvl.object({ a: pvl.string() }).strict()` on `{ a: 'x', b: 2 }`                                      | `['b'] UNRECOGNIZED_KEY`                                                           |
| `pvl.number().refine(isEven, { message: 'must be even' }).int()` on `2.5`                             | `CUSTOM 'must be even'`, `NOT_INTEGER`, in chain order                             |
| `pvl.string().coerce().optional()` on `undefined`                                                     | `{ value: 'undefined' }` (coerce runs first)                                       |
| `pvl.string().optional().coerce()` on `undefined`                                                     | `{ value: undefined }` (optional short-circuits first)                             |
| `pvl.date().coerce().optional()` on `undefined`                                                       | `{ value: undefined }` (date's coerce leaves `undefined` alone)                    |
| `pvl.date().optional().coerce()` on `0`                                                               | `{ value: new Date(0) }` (a defined value is converted)                            |
| `pvl.never().optional()` on `undefined`                                                               | `{ value: undefined }` (`.optional()` short-circuits the base check)               |
| `pvl.never().nullable()` on `null`                                                                    | `{ value: null }` (`.nullable()` short-circuits the base check)                    |
| `pvl.string().default('x')` on `undefined`                                                            | `{ value: 'x' }`                                                                   |
| `pvl.string().min(5).default('')` on `undefined`                                                      | `TOO_SMALL` (the default is validated, by a post-modifier chained before it too)   |
| `pvl.string().optional().default('x')` on `undefined`                                                 | `{ value: undefined }` (optional short-circuits first)                             |
| `pvl.string().default('x').optional()` on `undefined`                                                 | `{ value: 'x' }` (default runs first)                                              |
| `pvl.string().coerce().default('x')` on `undefined`                                                   | `{ value: 'undefined' }` (coerce runs first)                                       |
| `pvl.string().default('x').transform(f)` on `undefined`                                               | `f('x')` is the output                                                             |
| `pvl.string().default('x')` on `null`                                                                 | `INVALID_TYPE` (only `undefined` is defaulted)                                     |
| `pvl.array(pvl.string()).default(tags)` on `undefined`, twice                                         | equal to `tags`, a fresh copy each time (the type check builds the output)         |
| `pvl.string().nullable().transform(f)` on `null`                                                      | `f(null)` is called, and its return value is the output                            |
| `pvl.string().nullable().refine(p)` on `null`                                                         | `{ value: null }`, `p` is not called                                               |
| `pvl.object({ id: pvl.string() }).passthrough().refine((v) => 'meta' in v)` on `{ id: 'a', meta: 1 }` | passes: `.refine()` sees `meta`                                                    |
| the same with `.refine(...)` chained before `.passthrough()`                                          | passes: the mode applies to the whole chain                                        |
| `pvl.object({ id: pvl.string() }).strict().refine((v) => 'meta' in v)` on `{ id: 'a', meta: 1 }`      | `['meta'] UNRECOGNIZED_KEY` only: `.refine()` sees `meta`, chained before or after |
| `pvl.object({ id: pvl.string() }).refine((v) => 'meta' in v)` on `{ id: 'a', meta: 1 }`               | `CUSTOM`: `.refine()` ran on the stripped value                                    |
| `pvl.string().min(5).transform(f)` on `'ab'`                                                          | `TOO_SMALL`, `f` is not called                                                     |

### Property-based tests

Use `fast-check` on primitives and composites where generated inputs find what hand-picked examples miss: off-by-one Constraint boundaries, unusual-but-valid strings and numbers, deeply nested `object`/`array` shapes. A case's `arbitrary` feeds the schema suite, where every generated input must give a well-formed Result without throwing unless the case names why in `mayThrow`, and the comparison suite; give one to every case.

### Scope

This suite covers the interpreted path. Compiled output is diffed against this path by `@repo/integration-tests`' comparison suite ([code-generation.md](../compiler/code-generation.md#issues-are-literals-so-the-comparison-suite-is-load-bearing)), so this package's compile coverage ends at seam 3.
