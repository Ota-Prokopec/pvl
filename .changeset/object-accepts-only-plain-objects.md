---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Breaking: `pvl.object()` accepts only plain objects, interpreted and compiled alike: a non-null, non-array object whose prototype is `Object.prototype` or `null`. A class instance, a `Date`, a `Map`, an `Object.create(proto)` object or a plain object from another realm (an iframe, `node:vm`) now fails with the same `INVALID_TYPE` "Expected object" Issue, where it used to pass as a bare object. Object literals, `JSON.parse` output and `Object.create(null)` objects still pass.
