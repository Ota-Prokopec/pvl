---
'@pcvl/schema': patch
'@pcvl/compiler': patch
---

Type a `.refine()` on `pvl.any()` as its type predicate's type alone, adding the `undefined` or `null` only when an `.optional()` or `.nullable()` before it let one past, where it always added both. A chain method on a Schema whose Output is `unknown` no longer resolves to `any` in the built declarations.
