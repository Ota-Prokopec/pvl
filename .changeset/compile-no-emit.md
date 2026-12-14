---
'@pcvl/compiler': minor
---

`pvl compile --no-emit` runs every check a normal run does, compiling every Schema in memory, and reports the same diagnostics and exit code without writing anything, for a pre-commit hook or a CI lint stage. `pvlconfig.json` and `resolveConfig`'s `overrides` take it as `emit` (default `true`; `--no-emit` sets it to `false`). `pvlconfig.json` also takes `tty` (default `true`), `strict` (default `false`) and `json` (default `false`), the settings behind `--tty`, `--strict` and `--json`.

Breaking: `runCompilation` no longer reads the config. Call the new `resolveConfig({ cwd, configPath, overrides })` and pass what it resolves: `if (config.isResolved) await runCompilation(config)`. `strict` is now a setting, `overrides: { strict: true }`.
