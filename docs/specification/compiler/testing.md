# Testing `@pcvl/compiler`

The testing strategy for `@pcvl/compiler`, on top of the repo-wide rules in [`TESTS.md`](../../../TESTS.md). Read this before you write, change or review a test of the package.

Vitest, with [`fast-check`](https://fast-check.dev) for the differential test. Tests sit at two levels ([ADR-0062](../../adr/0062-unit-tests-sit-next-to-their-source-and-test-every-function.md)).

## Unit level

A `<name>.test.ts` beside each source file with runtime logic tests every function in it: an AST helper, a Frame helper, an Emitter's methods, a scanner or config step, `private` ones through bracket access. A test that needs source code to read builds it in memory, with the builders in `src/testing/`. Three checks have no integration seam, so they are unit tests beside what they check:

- **The shipped JSON Schema's drift.** `src/config/json-schema.json` is written by hand, so a test beside the config module checks its keys against `pvlConfigFilePayloadSchema` and its defaults against `src/config/defaultConfig.ts`.
- **`CHECK_OPTIONS_TYPE_STRING`** (`src/emitters/consts/checkOptions.ts`) is `@pcvl/schema`'s `CheckOptions` spelled by hand. No seam can show two types are exactly equal, as a typed options variable passed to a Compiled Schema still type-checks once `CheckOptions` gains an optional key, so a test beside the constant parses the string and type-checks it against `CheckOptions` for exact equality.
- **`INTERNAL_ERROR`.** No fixture makes the compiler crash, so a CLI unit test mocks the compilation run to throw once it has entered the compiling phase.

Until they move there, all three sit in `packages/compiler/tests/` (`json-schema.test.ts`, `check-options-type.test.ts` and `cli.test.ts`), importing the internal modules.

## Integration level

Tests exercise external behaviour only: what the compiler writes and reports, and how the emitted code behaves when imported. The internal AST walk, any intermediate representation and how a step is structured stay out of every assertion. These tests live in `@repo/integration-tests`; until it takes them over, they sit in `packages/compiler/tests/` as `*.test.ts`, one file per seam or concern. `tests/helpers.ts` builds fixture projects in a temporary directory (`createFixture`, removed after each test), each with a default `tsconfig.json` unless the test brings its own and the workspace's built `@pcvl/schema` linked in, so the type check resolves `pvl` and its Destination Directory can be imported and run, reads diagnostics back by code (`diagnosticCodes`), asserts a failed run's errors with their `file`, plus that nothing was written (`expectFailure`), and turns a Result into plain data to compare a Compiled Schema's with the interpreted one's (`describeResult`).

### The two seams

1. **The programmatic entry point, `runCompilation()`**, run against a fixture project. One seam, five assertion styles:
   - the returned diagnostics, asserted by **code** (never by message wording), plus `written` and the file on disk, since nothing may be written once an error fired;
   - an inline snapshot of each emitted mirrored module, written by hand as the expected output, to catch unintended churn in generated output. These are the compiling suite of `@repo/integration-tests`, over the case corpus's mirror;
   - importing an emitted mirrored module and diffing its `validate()` against the source module it mirrors, which shows the mirror runs as its source did;
   - a differential test: import the generated output and diff its `validate()` against the source module it mirrors, whose `pvl.compile()` is the identity, under `fast-check`, comparing accepted values (key order included), Issue messages and Issue paths ([code-generation.md](./code-generation.md#issues-are-literals-so-the-differential-test-is-load-bearing)). A new compiled feature adds a case to `DIFFERENTIAL_CASES` in `tests/compile-differential.test.ts`;
   - typechecking the generated output under strict TypeScript, asserting each Compiled Schema infers the same `Input` and `Output` as the Schema it compiles.

   Examples, one file per concern: `tests/compile-destination.test.ts` (what a run writes), `tests/compile-settings.test.ts`, `tests/compile-diagnostics.test.ts`, `tests/compile-differential.test.ts`, `tests/compile-runtime-arguments.test.ts`, `tests/compile-deep-schemas.test.ts` and `tests/read-schemas.test.ts` (how each factory's argument is read).

2. **The CLI, `runCli()`**, kept deliberately thin: argv to settings and their precedence, exit codes, the three output modes (the UI, `--tty false`, `--json`), and `--strict` promoting warnings. It runs in process with collecting `Writable`s as `stdout`/`stderr`, and reads results back through `--json` or `--tty false`. UI assertions strip escape codes (`stripVTControlCharacters`) and look for key lines, never frame characters or timing; only the colour test, with `FORCE_COLOR` set, reads the raw red and yellow codes. It doesn't re-test what seam 1 already covers. Example: `tests/cli.test.ts`.

The shipped JSON Schema for `pvlconfig.json` is pinned by an inline snapshot of `src/config/json-schema.json` (`tests/json-schema.test.ts`), so a change to the config's schema shows up as a reviewed diff of what editors see.

### Required cases

- **Every diagnostic code has a test at each seam that can raise it** (`INVALID_ARGUMENTS` and `INTERNAL_ERROR` only exist at the CLI, and `INTERNAL_ERROR` has no `ERROR_CASES` row): at seam 1 its code, severity and `file`; at seam 2 its exit code (`1` for an error, `0` for a warning) and that nothing was written. A new code adds a row to `ERROR_CASES` in `tests/cli.test.ts` and a case in `tests/compile-diagnostics.test.ts`.
- **Every warning is also run with `strict`**, which must turn it into an error that writes nothing.
- **Relative paths** are checked from both the config's directory and an ancestor (`--config apps/web/pvlconfig.json`), which must produce identical output.
