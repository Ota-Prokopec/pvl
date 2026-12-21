# `@pcvl/react-hook-form-adapter`

A React Hook Form resolver for `@pcvl/schema`: `pvlResolver(schema)` validates a form with an Interpreted or a Compiled Schema and turns each Issue into a field error. [ADR-0059](../../docs/adr/0059-the-react-hook-form-adapter-has-its-own-synchronous-resolver-mapping-each-issue-to-a-field-error.md) records why it is its own resolver and how an Issue maps onto a field error. See [`GLOSSARY.md`](../../GLOSSARY.md) for the domain terms (`Schema`, `Issue`, `Compiled Schema`).

## Technology

- TypeScript, ESM source, built with tsup to ESM and CJS like `@pcvl/schema` ([ADR-0004](../../docs/adr/0004-dual-esm-cjs-publish-via-tsup.md)). Published to npm with the other `@pcvl` packages ([`releasing.md`](../../docs/agents/releasing.md)).
- Peers: `react-hook-form` `^7.55.0` and `@pcvl/schema`. Dependency: `@hookform/resolvers` `^5`, for its `toNestErrors` and `validateFieldsNatively` helpers only; the resolver itself is this package's own.

## Rules

- **`pvlResolver` and its types are the whole public API**, exported through `src/index.ts`. The README documents the `raw` option and the Issue-to-field-error mapping, each citing React Hook Form's documentation; keep it in step with the resolver.
- **Validation stays synchronous**: the resolver calls the Schema's `validate()` and returns its result directly, never a Promise.

## Tests

Read [`TESTS.md`](../../TESTS.md) first.

- **Unit level**: each source file with runtime logic has a sibling `*.test.ts` testing each of its functions on happy paths and the wrong-values checklist. `pvlResolver.ts`'s Issue-to-field-error helpers live in `fieldErrors.ts`, which the barrel leaves out, so they are tested directly without becoming public API.
- **Integration level**: the adapter suite in [`@repo/integration-tests`](../integration-tests/AGENTS.md) (`src/adapter/`) tests `pvlResolver(schema)` as React Hook Form calls it, against an Interpreted Schema and its Compiled Schema alike, how `useForm` is typed, and a real `useForm` form rendered and submitted in happy-dom; the docs site's adapter page shows the same form.
- **Assert custom messages**, never a default message's wording.
