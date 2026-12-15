---
'@pcvl/schema': minor
---

Add the Shape Methods `.extend(shape)`, `.omit({ key: true })` and `.pick({ key: true })` to `pvl.object()`, each building a new object schema from a changed shape, as `pvl.object(newShape)` would. `.extend()` replaces a field it declares again in its original place. A mask key the shape doesn't declare is a type error, and throws a `TypeError` naming the key and the method. Shape Methods come first in the chain: once any other method is chained, `.standalone()` included, they are gone from the type and the schema. `pvl.object()` now returns the new `ShapeableInterpretedObjectSchema`, a subclass of `ObjectInterpretedSchema`, which `.strict()` now hands back retyped rather than as `this`.
