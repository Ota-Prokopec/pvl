# `@repo/integration-tests`

The integration tests of the built `@pcvl/schema`, `@pcvl/compiler` and `@pcvl/react-hook-form-adapter`, as users get them, over one shared **case corpus** ([`GLOSSARY.md`](../../GLOSSARY.md#testing)). Read [`TESTS.md`](../../TESTS.md) first.

## Technology

- Vitest, with typecheck mode on: `*.test.ts` files run as tests and `*.test-d.ts` files through `tsc`, in the same `vitest run`.
- fast-check for each case's arbitrary.
- `@pcvl/schema`, `@pcvl/compiler` and `@pcvl/react-hook-form-adapter` are imported through their package exports, so a broken build or export map fails a test. Turborepo builds them before `test` and `check-types`.
- React, React Hook Form and Testing Library for the adapter suite; a `*.test.tsx` that renders a component runs in happy-dom through its own `@vitest-environment` docblock.

## The case corpus

`src/corpus/` holds one case module per schema type, each listed in `src/corpus/corpus.ts`, which every suite loops over. A case is one exported object that `satisfies Case` (`src/corpus/types.ts`): its Schema, its `valid` rows, its `invalid` rows and an optional `arbitrary`, with a `mayThrow` reason when `validate()` may throw on an input it generates.

- **Every row spells out its whole expected Result**: the value, or every Issue's `code`, `message` and `path` in order.
- **Default messages come from `DEFAULT_MESSAGES`.** Only the `defaultMessageWording` case of a module writes them as literals, so rewording a default breaks only those rows.
- **Each module covers the wrong-values checklist** of [`TESTS.md`](../../TESTS.md), plus every Constraint at its exact boundaries and every Modifier, each with valid and invalid rows.
- **A Schema is wrapped in `pvl.compile(...)`** unless the compiler can't compile it yet (a union). Then leave the wrap out and mark the case `compiled: false` with a `reason`: an `UNSUPPORTED_SCHEMA` error would stop `pvl compile` writing the whole mirror. Whoever adds compiler support flips the case back. Mark a case the same way when the compiler can't read it (`pvl.literal(Number.NaN)`).
- **A case that compiles but diverges stays compiled and names the difference** ([`TESTS.md`](../../TESTS.md#known-divergences)): `divergent: '<reason>'` when its Compiled Schema gives another Result, which the comparison suite runs as an expected failure, or `divergentTypes: '<reason>'` when it infers another Input or Output, which the comparison type test expects to differ. Whoever fixes the difference deletes the marker.
- **A value a Schema captures** (`.default()`'s, a `.refine()` closure's, `pvl.instance()`'s class) is a different object in the mirror, which evaluates its own copy of the module. Take it from outside `src/corpus/` (`src/testing/shape.ts`), or use one both copies share: a built-in (`Math.max`), a registered symbol (`Symbol.for()`), or a value `toStrictEqual` compares by content.
- **Add a schema type** as a new module beside `string.ts`, an `export * as <type>` line in `corpus.ts` and a compiling test file for it in `src/compiling/`. Shared inputs and arbitraries go in `src/corpus/consts.ts`: `ANY_INPUT` for a primitive case, `COMPOSITE_INPUT` for a composite one.
- **Two modules aren't one type.** `pipeline.ts` holds the Modifier pipeline required cases of [`docs/specification/schema/testing.md`](../../docs/specification/schema/testing.md), and `roots.ts` the compiler's former differential cases with a non-string primitive root.
- **A Standalone Key, `element`, `key` or `value` is a case of its own** (`schema: standaloneKeys.schema.shape.name`), so the comparison suite reads it off the Compiled Schema in the mirror.
- **An Imported Schema** lives in `src/shared/`, which `pvlconfig.json` doesn't include, so `pvl compile` follows the import into the Compiled Schemas that nest it.

## The pre-test compile

`pnpm test` and `pnpm check-types` first run `pvl compile` (`pvlconfig.json`), which mirrors `src/corpus/` into the git-ignored `.pvl/corpus/`, and the adapter suite's `src/adapter/forms.ts` into `.pvl/adapter/forms.ts`, each `pvl.compile(...)` replaced by its Compiled Schema. A suite imports a case module from `src/corpus/` and its mirror from `.pvl/corpus/`.

## The suites

- **schema** (`src/schema/`): every row of every case on the Interpreted Schema must deep-strict-equal its expected Result, and every input its arbitrary generates give a well-formed Result, throwing only for a `mayThrow` case (`corpus.test.ts`), through `'~standard'.validate` too (`standard-schema.test.ts`). What a row can't express gets a file of its own: the `pvl.compile()` identity check, the Schemas a composite exposes, when Shape Methods refuse to run, and which objects a Schema hands back. Its `*.test-d.ts` files test the public types: Input and Output inference, `Result` and `Issue`, what `pvl.compile()` hands back and which methods each Schema has.
- **comparison** (`src/comparison/`): every compiled case's rows and arbitrary run on both paths, as expected failures for a `divergent` case. The Compiled Schema's outcome must deep-strict-equal the Interpreted Schema's (value with its prototype, `-0` apart from `0`, key order, Issues in order), a throw included, and each row's expected Result. `corpus.test-d.ts` checks that each Compiled Schema infers the Interpreted Schema's Input and Output, except exactly the `divergentTypes` cases.
- **compiling** (`src/compiling/`): one test file per case module pins, by hand-written inline snapshots, the text `pvl compile` emitted into its mirror: the names of the compiled cases, each one's `schema`, and every top-level statement the compiler added or rewrote (the generated header, its imports, hoisted Runtime Arguments), read by `src/testing/mirror.ts`. A new or renamed case fails `compiles exactly these cases` until its snapshot is added. `type-check.test.ts` type-checks the whole mirror under strict TypeScript.
- **adapter** (`src/adapter/`): `pvlResolver(schema)` called as React Hook Form calls it, with the values, the context and the resolver options (`pvlResolver.test.ts`); how `useForm` is typed (`pvlResolver.test-d.ts`); and a real `useForm` form rendered and submitted with Testing Library (`useForm.test.tsx`). Its forms live in `forms.ts`, not the corpus: every case runs against the Interpreted Schema and its Compiled Schema, which must give identical results, and asserts custom messages, never a default message's wording.
- **compiler** (`src/compiler/`): `@pcvl/compiler` as a tool, on temporary fixture projects built by `src/testing/fixture.ts`: `runCompilation()`'s diagnostics by code, settings, destination, `--no-emit`, type check, Runtime Arguments, deep and imported Schemas and how each factory's argument is read, one file per concern; the `pvl` CLI (`cli.test.ts`), run as the published bin in a child process; and the shipped JSON Schema's snapshot. Its required cases are in [`docs/specification/compiler/testing.md`](../../docs/specification/compiler/testing.md).

`src/testing/` holds the helpers the suites share. Issues are compared as plain `{ code, message, path }`, since an interpreted Issue is an `Issue` instance and a compiled one an object literal.

## Commands

- `pnpm --filter @repo/integration-tests compile`: run `pvl compile` on the corpus and the adapter suite's forms only.
