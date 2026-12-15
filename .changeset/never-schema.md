---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Add `pvl.never()`, a Schema accepting no value, rejecting each with an `INVALID_TYPE` "Expected never" Issue. With `.optional()` it is the `undefined` Schema, with `.nullable()` the `null` one, and both chained accept either. It takes every Shared Modifier, nests as an object field, array item or union member, and `pvl compile` compiles it.
