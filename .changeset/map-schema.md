---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Add `pvl.map(key, value)`: a Schema accepting a `Map` from any realm, recognised by its internal slot, so a Proxy of a Map or an object faking `Map.prototype` is rejected with `INVALID_TYPE` "Expected map". Every entry is validated, its key against `key` at `[i, 'key']` and its value against `value` at `[i, 'value']`, `i` being the entry's iteration index, and a valid Map comes out as a new `Map` of each entry's key and value Output. `.key` and `.value` hold their Schemas when marked `.standalone()`, as an array's `element` does. `@pcvl/compiler` compiles it.
