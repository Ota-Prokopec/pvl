---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Add `pvl.date()`, a Schema accepting a valid `Date` from any realm, recognised by its internal time value. A non-Date fails `INVALID_TYPE` "Expected date" and an invalid Date `INVALID_VALUE` "Invalid date". `.min(d)`, `.max(d)` and `.exact(d)` bound it by time value, and `.coerce()` turns a string or a number into `new Date(value)`. It takes every Shared Modifier, nests as an object field, array item or union member, and `pvl compile` compiles it.
