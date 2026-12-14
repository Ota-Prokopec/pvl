---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Add `pvl.function()`, a Schema accepting any callable value and rejecting every other with an `INVALID_TYPE` "Expected function" Issue, typed `(...args: unknown[]) => unknown`. `.min(n)`, `.max(n)` and `.length(n)` bound its declared parameter count, `fn.length`, reporting `TOO_SMALL`, `TOO_BIG` and `INVALID_LENGTH`. It takes every Shared Modifier, nests as an object field, array item or union member, and `pvl compile` compiles it.
