# Monorepo

The inventory of this pnpm + Turborepo workspace: every entry under `apps/*`, `packages/*` and `scripts/*`, and how they depend on each other. Each entry's own `AGENTS.md` holds its technology, architecture, rules and commands, so how a package _behaves_ belongs there or in [`docs/specification/`](./docs/specification/), never here.

```
apps/
├── benchmark/         (benchmark, private)   — measures compiled Schemas against hand-split variants (ADR-0023)
├── docs/              (docs, private)        — documentation site for @pcvl/schema and the React Hook Form adapter
├── playground/        (playground, private)  — scratch app for watching @pcvl/compiler compile a Schema
├── react-hook-form-playground/ (react-hook-form-playground, private) — Vite + React app for trying the React Hook Form adapter by hand
└── thesis-web/        (thesis-web, private)  — the bachelor's thesis PDF, shown on a page, built from thesis/
packages/
├── schema/            (npm: @pcvl/schema)          — Zod-style schema/validation library
├── compiler/          (npm: @pcvl/compiler)        — the ahead-of-time compiler and its `pvl` CLI (in progress)
├── react-hook-form-adapter/ (npm: @pcvl/react-hook-form-adapter) — the React Hook Form resolver for pvl Schemas
├── integration-tests/ (@repo/integration-tests) — integration tests of the built packages, over a shared case corpus
├── types/             (@repo/types)               — the shared ValueOfEnum utility type
├── utils/             (@repo/utils)               — runtime helpers that aren't specific to the domain (pluralize)
├── conventions/       (@repo/conventions)         — the repo's conventions as ESLint rules and git hooks
├── eslint-config/     (@repo/eslint-config)       — shared ESLint presets
└── typescript-config/ (@repo/typescript-config)   — shared tsconfig bases
scripts/
├── claude/            (claude, private)         — `pnpm claude`: start Claude Code in a picked or new git worktree, in its own VS Code window
├── claude-list/       (claude-list, private)    — `pnpm claude-list`: remove picked git worktrees and their branches
└── git-worktrees/     (@repo/git-worktrees)     — the git worktree reader both scripts share
```

`thesis/` at the root isn't a workspace entry: it's the LaTeX source of the bachelor's thesis, built by `apps/thesis-web` ([`thesis/AGENTS.md`](./thesis/AGENTS.md)).

`stackblitz/` at the root isn't a workspace entry either: it holds the plain npm projects the docs site embeds as StackBlitz windows ([`stackblitz/AGENTS.md`](./stackblitz/AGENTS.md)).

## Dependencies

- `@pcvl/compiler` depends on `@pcvl/schema`, never the other way round. `@pcvl/react-hook-form-adapter` takes `@pcvl/schema` as a peer, and `@pcvl/compiler` as a devDependency to compile its test Schemas. Those three publish to npm; everything else is private.
- `@repo/integration-tests` takes `@pcvl/schema` and `@pcvl/compiler` as devDependencies and tests their built output, so Turborepo builds them before its `test` and `check-types`. Nothing depends on it.
- A published package takes a private `@repo/*` package as a devDependency only, and its build inlines it ([`private-packages.md`](./docs/specification/private-packages.md)). `@pcvl/schema` and `@pcvl/compiler` take `@repo/types` that way, inlined into the declarations they publish ([ADR-0048](./docs/adr/0048-tsup-bundles-the-declarations-and-inlines-the-private-repo-types.md)), and `@pcvl/compiler` takes `@repo/utils`, bundled into its code.
- Both scripts read worktrees through `@repo/git-worktrees`, and `claude` takes the branch-name pattern from `@repo/conventions`. Nothing depends on the scripts or the apps, and `thesis-web` depends on no workspace package.
- `@repo/eslint-config` and `@repo/typescript-config` are real, adopted dependencies, not create-turbo leftovers: every entry takes them as `workspace:*` devDependencies. `@repo/eslint-config` wires in `@repo/conventions`.

## Scripts

`scripts/` holds only folders. `git-worktrees/` is the library the scripts share; every other folder is a script: its own workspace package `scripts/<name>/` with its own `package.json`, `tsconfig.json`, `eslint.config.ts` and `AGENTS.md`, started from the root by a `"<name>": "tsx scripts/<name>/src/index.ts"` script in the root `package.json`. [`scripts/claude/AGENTS.md`](./scripts/claude/AGENTS.md) explains how they run.

## Wiring

`pnpm-workspace.yaml` declares the globs (`apps/*`, `packages/*`, `scripts/*`) and `turbo.json` the task graph; both are the source of truth for which entries exist and how their tasks chain.
