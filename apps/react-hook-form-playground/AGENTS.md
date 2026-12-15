# `react-hook-form-playground`

A private Vite + React app for trying [`@pcvl/react-hook-form-adapter`](../../packages/react-hook-form-adapter/AGENTS.md) by hand. `src/schemas/signup.ts` holds one sign-up Schema marked with `pvl.compile(...)`; `pvl compile` mirrors it into `.pvl/` (git-ignored) with the Schema compiled. `src/App.tsx` validates a `useForm` form on every change with `pvlResolver`, switches between the Interpreted and the Compiled Schema, shows `formState.errors` and the last valid submit, and benchmarks both resolvers on the current values (`src/benchmark.ts`).

## Build first

`dev`, `build` and `check-types` need the workspace packages built (`pnpm build` at the root), since `pvl compile` is `packages/compiler/dist/bin.js` and the app imports the adapter's `dist`.

## Commands

- `pnpm --filter react-hook-form-playground compile`: run `pvl compile` only. Re-run it after editing the Schema, since Vite doesn't recompile it.
- `pnpm --filter react-hook-form-playground dev`: compile, then start the Vite dev server.
- `build`, `lint` and `check-types` are the usual entry scripts; `build` and `check-types` compile first.

`pvlconfig.json` is empty on purpose: the default config mirrors `src/` into `.pvl/`. The Schema's `.refine()` callbacks stay opaque callbacks in the Compiled Schema, so the benchmark's gap comes from the rest of the checks.

## Rules

- The package stays `private`.
- No tests, by decision: the adapter's own suite covers the resolver, and this app is a manual surface.
