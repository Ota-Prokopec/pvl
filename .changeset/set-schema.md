---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Add `pvl.set(item)`: a Schema accepting a `Set` from any realm, recognised by its internal slot, so a Proxy of a Set or an object faking `Set.prototype` is rejected with `INVALID_TYPE` "Expected set". Every item is validated against `item`, each failure at its iteration index, and a valid Set comes out as a new `Set` of each item's Output. `.element` holds the item Schema when it is marked `.standalone()`, as an array's does. `@pcvl/compiler` compiles it.
