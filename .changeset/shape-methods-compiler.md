---
'@pcvl/compiler': minor
---

Compile a Schema built with `.extend()`, `.omit()` and `.pick()` to exactly what the `pvl.object()` of its final shape compiles to. Their argument is read as a factory's is: an object literal, or a `const` holding one, imported from another file too; anything else is `COMPILE_ARGUMENT_UNRESOLVABLE`. A mask key the shape doesn't declare is the new error `SHAPE_METHOD_UNKNOWN_KEY`, and a Shape Method chained after another call is `UNSUPPORTED_SCHEMA`.
