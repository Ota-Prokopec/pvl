---
'@pcvl/compiler': minor
---

`pvl compile` type-checks every scanned file under the application's own tsconfig before compiling, and reports each TypeScript error as a `TYPE_CHECK_FAILED` diagnostic naming its file, line, column and `TSxxxx` code; any type error stops the Destination Directory being written, `--no-emit` included. The tsconfig is named by the new `tsconfig` setting (`pvlconfig.json` key, `--tsconfig <path>` flag or `overrides`), default `tsconfig.json` in the base directory, and its compiler options are used as written: the compiler no longer lays bundler resolution over them. So under a `node10` tsconfig, a workspace package that `paths` maps to its source and that declares its entry only through `exports` is now rewritten to a relative import of that source, as `node10` can't find it in `node_modules`.

Breaking: a run that passed before now fails when a scanned file has a type error, when the tsconfig is missing, or when it is solution-style (`"files": []` with `references`): point `tsconfig` at the referenced config the schema files belong to.
