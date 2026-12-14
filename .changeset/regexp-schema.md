---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Add `pvl.regexp()`, a Schema accepting a `RegExp` from any realm, recognised by its `[[OriginalSource]]` slot rather than its prototype or `Symbol.match`, so a duck-typed object or a Proxy of a RegExp fails with an `INVALID_TYPE` "Expected regexp" Issue. It takes every Shared Modifier, nests as an object field, array item or union member, and `pvl compile` compiles it with the slot check inlined.
