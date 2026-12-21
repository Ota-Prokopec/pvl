# Testing `@pcvl/compiler`

The testing strategy for `@pcvl/compiler`, on top of the repo-wide rules in [`TESTS.md`](../../../TESTS.md). Read this before you write, change or review a test of the package.

Vitest. Tests sit at two levels ([ADR-0062](../../adr/0062-unit-tests-sit-next-to-their-source-and-test-every-function.md)).

## Unit level

A `<name>.test.ts` beside each source file with runtime logic tests every function in it: an AST helper, a Frame helper, an Emitter's methods, a scanner or config step, `private` ones through bracket access. A test that needs source code to read builds it in memory, with the builders in `src/testing/`. Three checks have no integration seam, so they are unit tests beside what they check:

- **The shipped JSON Schema's drift.** `src/config/json-schema.json` is written by hand, so `src/config/configValidationSchemas.test.ts` checks its keys against `pvlConfigFilePayloadSchema` and its defaults against `src/config/defaultConfig.ts`.
- **`CHECK_OPTIONS_TYPE_STRING`** (`src/emitters/consts/checkOptions.ts`) is `@pcvl/schema`'s `CheckOptions` spelled by hand. No seam can show two types are exactly equal, as a typed options variable passed to a Compiled Schema still type-checks once `CheckOptions` gains an optional key, so `checkOptions.test.ts` beside the constant parses the string and type-checks it against `CheckOptions` for exact equality.
- **`INTERNAL_ERROR`.** No fixture makes the compiler crash, so `src/cli/runCompile.test.ts` mocks the compilation run to throw once it has entered the compiling phase.

## Integration level

Tests exercise external behaviour only: what the compiler writes and reports, and how the emitted code behaves when imported. The internal AST walk, any intermediate representation and how a step is structured stay out of every assertion. These tests live in `@repo/integration-tests` ([`AGENTS.md`](../../../packages/integration-tests/AGENTS.md)) and import `@pcvl/compiler` through its package exports, so they run the built compiler. They are split across three of its suites:

- **compiler** (`src/compiler/`): the compiler as a tool, at the two seams below, one `*.test.ts` per seam or concern. `src/testing/fixture.ts` builds fixture projects in a temporary directory (`createFixture`, removed after each test), each with a default `tsconfig.json` unless the test brings its own and the built `@pcvl/schema` linked in, so the type check resolves `pvl` and its Destination Directory can be imported and run, reads diagnostics back by code (`diagnosticCodes`), asserts a failed run's errors with their `file`, plus that nothing was written (`expectFailure`); `src/testing/results.ts` turns what a Compiled Schema's and the interpreted one's `validate()` do into plain data to compare (`validateCapturingThrow`).
- **compiling** (`src/compiling/`): a hand-written inline snapshot of what `pvl compile` emits for each module of the case corpus, to catch unintended churn in generated output, and a strict type check of the whole mirror.
- **comparison** (`src/comparison/`): every row and arbitrary of every compiled corpus case run on both the Compiled and the Interpreted Schema, whose `pvl.compile()` is the identity, which must give deep-strict-equal Results ([code-generation.md](./code-generation.md#issues-are-literals-so-the-comparison-suite-is-load-bearing)), and a type test that each Compiled Schema infers the same `Input` and `Output`. A new compiled feature adds corpus cases.

### The two seams

1. **The programmatic entry point, `runCompilation()`**, run against a fixture project. Its tests assert:
   - the returned diagnostics, by **code** (never by message wording), plus `written` and the file on disk, since nothing may be written once an error fired;
   - what an emitted mirrored module does once imported, diffed against the source module it mirrors, which shows the mirror runs as its source did (Runtime Arguments, deep and imported Schemas).

   One file per concern: `compile-destination.test.ts` (what a run writes), `compile-settings.test.ts`, `compile-diagnostics.test.ts`, `compile-no-emit.test.ts`, `compile-type-check.test.ts`, `compile-runtime-arguments.test.ts`, `compile-deep-schemas.test.ts` and `read-schemas.test.ts` (how each factory's argument is read).

2. **The CLI**, kept deliberately thin: argv to settings and their precedence, exit codes, the three output modes (the UI, `--tty false`, `--json`), and `--strict` promoting warnings. `cli.test.ts` runs the published `pvl` bin in a child process, as users run it, since `runCli()` isn't exported, and reads results back through its exit code, `--json` or `--tty false`. UI assertions strip escape codes (`stripVTControlCharacters`) and look for key lines, never frame characters or timing; only the colour test, with `FORCE_COLOR` set, reads the raw red and yellow codes. It doesn't re-test what seam 1 already covers.

The shipped JSON Schema for `pvlconfig.json` is pinned by an inline snapshot of `@pcvl/compiler/json-schema` (`json-schema.test.ts`), so a change to the config's schema shows up as a reviewed diff of what editors see.

### Required cases

- **Every diagnostic code has a test at each seam that can raise it** (`INVALID_ARGUMENTS` and `INTERNAL_ERROR` only exist at the CLI; `INTERNAL_ERROR` has no `ERROR_CASES` row, as its case is the unit test in `src/cli/runCompile.test.ts`): at seam 1 its code, severity and `file`; at seam 2 its exit code (`1` for an error, `0` for a warning) and that nothing was written. A new code adds a row to `ERROR_CASES` in `cli.test.ts` and a case in `compile-diagnostics.test.ts`.
- **Every warning is also run with `strict`**, which must turn it into an error that writes nothing.
- **Relative paths** are checked from both the config's directory and an ancestor (`--config apps/web/pvlconfig.json`), which must produce identical output.
