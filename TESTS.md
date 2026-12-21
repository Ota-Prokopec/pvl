# Testing

The testing rules every workspace entry follows. Read this before you write, change or review a test. Each package with its own testing strategy layers it on top of these rules:

- [`docs/specification/schema/testing.md`](./docs/specification/schema/testing.md): the `@pcvl/schema` strategy (its unit level, and the seams and required pipeline cases of its integration level).
- [`docs/specification/compiler/testing.md`](./docs/specification/compiler/testing.md): the `@pcvl/compiler` strategy (its unit level, and the two seams and per-diagnostic cases of its integration level).

## Where each test goes

[ADR-0062](./docs/adr/0062-unit-tests-sit-next-to-their-source-and-test-every-function.md) records this layout.

- **Unit tests** sit next to their source as `<name>.test.ts`, in `@pcvl/schema`, `@pcvl/compiler`, `@pcvl/react-hook-form-adapter` and `@repo/utils`. Shared unit-test builders (the compiler's in-memory ts-morph `createModule`, the schema's `assertSuccess` and `samplesOf`) go in the package's own `src/testing/` folder, which no barrel exports.
- **Integration tests** go in `@repo/integration-tests`: anything that runs a built package as a user gets it, spans packages, or compares Compiled Schemas with their Interpreted Schemas.
- **Type tests** (`*.test-d.ts`, `expectTypeOf`, run by Vitest's typecheck mode) test the public types users write code against, so they exist only in `@repo/integration-tests`.

## Rules

- **Every new or changed function, method and check ships with its unit tests in the same change**, on its happy paths and on the [wrong-values checklist](#the-wrong-values-checklist).
- **Test every function of a file directly.** Call exported functions and public methods as they are. Export a module-local function from its own module, never from a barrel, and import it from there. Call a `private` or `protected` method through bracket access (`writer['flush']()`).
- **Assert on return values and thrown errors only**, never on private fields or on which helper was called.
- **Tests cover every error and warning path**, not only the happy path: every `throw` and every diagnostic branch gets a case. Enumerate every diagnostic a component (CLI included) can produce and write a case per diagnostic.
- **Compare against a reference implementation where one exists**, rather than asserting the output is non-empty. For the compiler, that reference is the interpreted `@pcvl/schema` path.

## Known divergences

A known difference between a Compiled Schema's result and its Interpreted Schema's is an expected failure (`it.fails`), so it turns red once fixed. It names the difference: a corpus case's `divergent` marker, or a `// divergent: <reason>` comment above a unit test. Odd behaviour on a single path, with no reference to compare against, gets a plain test pinning the current behaviour and a `shortcut:` comment.

## The wrong-values checklist

Walk every item for each function. A test file covers an item with a case, or says why it can't apply with a one-line comment in that function's `describe`: `// N/A: <item>, because <reason>.`

- **Wrong types**, only where a value crosses an untyped boundary: `validate(input: unknown)`, a config file, argv, the AST. Elsewhere TypeScript already rules them out, so mark them N/A.
- `undefined` and `null`.
- Numbers: `NaN`, `Infinity` and `-Infinity`, `-0`, and the boundaries off by one (exactly `min`, one below, exactly `max`, one above).
- Empty strings and empty collections (array, object, `Set`, `Map`).
- Object keys `__proto__`, `constructor` and numeric strings (`'0'`).
- Cyclic objects, frozen objects and class instances where a plain object is expected.
- Non-ASCII strings (accents, emoji, right-to-left) and very long strings.
