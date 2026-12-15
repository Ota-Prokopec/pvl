---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Add `pvl.instance(Class)`, a Schema accepting a value whose prototype chain holds `Class.prototype` (`value instanceof Class`) and rejecting every other with an `INVALID_TYPE` "Expected an instance of the expected class" Issue, typed `InstanceType<Class>`, abstract classes included. It takes every Shared Modifier, nests as an object field, array item or union member, and `pvl compile` compiles it, passing the class as a Runtime Argument.
