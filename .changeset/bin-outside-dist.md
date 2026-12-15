---
'@pcvl/compiler': patch
---

The `pvl` executable is now `bin/pvl.js`, a stub that loads the built CLI, so a workspace depending on `@pcvl/compiler` through `workspace:*` gets `pvl` linked on a fresh install, before the compiler is built.
