---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Add `pvl.any()`, a Schema accepting every value with no type check, its Input and Output typed `unknown` rather than `any`. Build a validation of your own on it with `.refine()`, whose type predicate narrows the Output to its type plus `null | undefined`, which an `.optional()` or `.nullable()` before it may let past. It takes every Shared Modifier, nests as an object field, array item or union member, and `pvl compile` compiles it to no check at all.
