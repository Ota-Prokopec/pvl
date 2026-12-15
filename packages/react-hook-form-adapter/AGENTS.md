# `@pcvl/react-hook-form-adapter`

A React Hook Form resolver for `@pcvl/schema`: `pvlResolver(schema)` validates a form with an Interpreted or a Compiled Schema and turns each Issue into a field error. [ADR-0059](../../docs/adr/0059-the-react-hook-form-adapter-has-its-own-synchronous-resolver-mapping-each-issue-to-a-field-error.md) records why it is its own resolver and how an Issue maps onto a field error. See [`GLOSSARY.md`](../../GLOSSARY.md) for the domain terms (`Schema`, `Issue`, `Compiled Schema`).

## Technology

- TypeScript, ESM source, built with tsup to ESM and CJS like `@pcvl/schema` ([ADR-0004](../../docs/adr/0004-dual-esm-cjs-publish-via-tsup.md)). Published to npm with the other `@pcvl` packages ([`releasing.md`](../../docs/agents/releasing.md)).
- Peers: `react-hook-form` `^7.55.0` and `@pcvl/schema`. Dependency: `@hookform/resolvers` `^5`, for its `toNestErrors` and `validateFieldsNatively` helpers only; the resolver itself is this package's own.

## Rules

- **`pvlResolver` and its types are the whole public API**, exported through `src/index.ts`. The README documents the `raw` option and the Issue-to-field-error mapping, each citing React Hook Form's documentation; keep it in step with the resolver.
- **Validation stays synchronous**: the resolver calls the Schema's `validate()` and returns its result directly, never a Promise.

## Tests

Read [`TESTS.md`](../../TESTS.md) first. The one seam is `pvlResolver(schema)` called as React Hook Form calls it, with the values, the context and the resolver options (`tests/pvlResolver.test.ts`); `tests/pvlResolver-types.test.ts` checks how `useForm` is typed, through `tsc`. One integration test, `tests/useForm.test.tsx`, renders a real `useForm` form with Testing Library in happy-dom (its own `@vitest-environment` docblock) and submits it, proving the wiring end to end; the docs site's adapter page shows the same form.

- **Every case runs against an Interpreted Schema and its Compiled Schema**, which must give identical results. The Schemas live in `tests/schemas/`, marked with `pvl.compile(...)`. `pnpm test` and `pnpm check-types` first run `pvl compile` (`pvlconfig.json`), which mirrors them into the git-ignored `.pvl/schemas/`, so a test imports the Interpreted Schema from `./schemas/` and the Compiled one from `../.pvl/schemas/`. Both need `@pcvl/schema` and `@pcvl/compiler` built, which Turborepo does first.
- The `compile` script runs `node_modules/@pcvl/compiler/dist/bin.js` rather than the `pvl` bin: pnpm links a workspace package's bin only when its `dist` existed at install time, which a fresh checkout's doesn't.
- **Assert custom messages**, never a default message's wording.

## Commands

- `pnpm --filter @pcvl/react-hook-form-adapter compile`: run `pvl compile` on the test Schemas only.
