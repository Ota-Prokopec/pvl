# Unit tests sit next to their source and test every function

**Every source file with runtime logic in `@pcvl/schema`, `@pcvl/compiler`, `@pcvl/react-hook-form-adapter` and `@repo/utils` has a sibling `<name>.test.ts` that tests every function in it, module-local helpers and `private` methods included. Tests that span packages, or reach a package through what it publishes, live in one private package, `@repo/integration-tests`** ([#266](https://github.com/Ota-Prokopec/pvl/issues/266)). This reverses two rules the package testing strategies held: "`src/` holds only source", and "tests reach a package through its public interface only".

- **Why.** Every test was a black-box test in a package's `tests/` folder. A broken Frame helper, Emitter template or Modifier step failed far away, inside a large end-to-end case, and nothing pointed at the function. The wrong-value behaviour of single functions was never checked on purpose. A unit test next to its source names the broken function, and the [wrong-values checklist](../../TESTS.md#the-wrong-values-checklist) makes "well tested" reviewable.
- **Reaching what isn't exported.** A module-local function is exported from its own module and never from a barrel, so the public API doesn't change. A `private` or `protected` method is called through bracket access (`writer['flush']()`), which TypeScript allows, so it stays private in the published types. A test asserts only on return values and thrown errors, never on private fields or on which helper was called, so a refactor that keeps a function's contract keeps its test passing.
- **Which files.** A file exporting a function, a class or a constant computed by a call or a `new` needs a test. Types-only files, plain constant and enum files, barrels and each package's `src/testing/` helpers folder don't. `@repo/conventions`' `source-has-test` rule reports a file missing its test.
- **Nothing ships.** tsup bundles from each entry point, and no barrel imports a test or a testing helper (`barrel-exports-only` leaves them out), so the published build is unchanged.
- **Type tests stay at the integration level.** A `*.test-d.ts` tests a public type users write code against, so it lives only in `@repo/integration-tests`.

## Consequences

`compound-constant-file` is off for tests and testing helpers, which keep their case tables beside the cases that read them, as the `tests/` folders did. Every other lint rule applies to tests.

`source-has-test` lands as a warning while the backlog is covered, one change per package directory, and becomes an error once none is left. A warning fails `eslint --max-warnings 0`, so `@pcvl/schema`, `@pcvl/compiler` and `@pcvl/react-hook-form-adapter` lint without that flag until the rule is an error. Until the integration package takes their contents over, the packages' `tests/` folders stay, and Vitest collects both.

Two alternatives were rejected. Testing internals only through the public seams keeps the distant failures this decision removes. A separate `__tests__/` tree mirroring `src/` keeps `src/` source-only, but puts a function's test one tree away from the function, so it is missed when the function changes.
