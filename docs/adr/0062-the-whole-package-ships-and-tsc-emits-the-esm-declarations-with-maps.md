# The whole package ships, and `tsc` emits the ESM declarations with maps

**Every published `@pcvl/*` package ships its whole package directory, and `tsc` emits its ESM declarations per file with declaration maps, while tsup keeps building the JavaScript and the CJS `.d.cts` ([#285](https://github.com/Ota-Prokopec/pvl/issues/285)).** This supersedes [ADR-0048](./0048-tsup-bundles-the-declarations-and-inlines-the-private-repo-types.md) in part.

- **Why ship the source.** A consumer, or an AI agent in their project, can read the source, the tests and `AGENTS.md` in `node_modules` to audit what they run. Go-to-definition stopped at tsup's bundled `.d.ts`, which carries no declaration map, and the source it would point at wasn't shipped.
- **A deny-list, not an allow-list.** Each package has no `files` field and an `.npmignore` that leaves out `.turbo` and `.claude` (npm always leaves out `node_modules`). A new folder or doc ships without editing a list. An `.npmignore` also stops npm falling back to `.gitignore`, which lists `dist`. A nested `.gitignore` still applies, so the adapter's generated `.pvl/` stays out.
- **Two declaration builds.** `pnpm build` runs tsup, then `tsc --project tsconfig.build.json`, which emits per-file `.d.ts` and `.d.ts.map` files for `src` into `dist/types`. `tsc` runs second, because tsup cleans `dist`. `exports["."].import.types` and `types` point at `dist/types/index.d.ts`, so go-to-definition from ESM code lands in the shipped `.ts` source. `pnpm dev` runs `tsup --watch` and `tsc --watch` side by side, and tsup doesn't clean in watch mode, where it would delete `tsc`'s output on every rebuild.
- **CJS keeps tsup's `.d.cts`.** `tsc` can't emit `.d.cts` from `.ts` sources, and pointing `require` at ESM declarations is attw's "Masquerading as ESM" error. CJS consumers get no go-to-source.
- **No `@repo/types` in a published package.** ADR-0048 rejected `tsc`'s declarations because they imported the private `@repo/types`. `@pcvl/schema` and `@pcvl/compiler` now declare their own internal `ValueOfEnum` (and the compiler its `AnyFunction`), with the same definitions, so neither the declarations nor the shipped source import it, and `dts.resolve` is gone. `no-inline-enum-value` allows a local `ValueOfEnum` in a `@pcvl/*` package only.

## Consequences

- The shipped `tsconfig.json`, lint and test configs extend private `@repo/*` configs and import dev-only dependencies, so they don't run in a consumer's install. They ship to be read, not run.
- Each tarball grows by its source and tests.
- CI's `tarball` job still proves the declarations are self-contained (a leaked `@repo/*` import fails the consumer's type-check) and per-format correct (attw `--profile node16`).

## Considered options

- **Keep the `files` allow-list and add `src` to it.** Rejected: tests, configs and docs would each need adding, and a new folder would silently not ship.
- **Point both conditions at `tsc`'s declarations.** Rejected: CJS consumers would get ESM types, the error ADR-0048 fixed.
