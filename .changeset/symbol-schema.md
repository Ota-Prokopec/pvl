---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Add `pvl.symbol()`, a Schema accepting any `symbol` and rejecting every other value with an `INVALID_TYPE` "Expected symbol" Issue. It takes every Shared Modifier, nests as an object field, array item or union member, and `pvl compile` compiles it.
