---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

`pvl.object(shape, …)`, `pvl.array(element, …)` and `pvl.union(members, …)` take an optional trailing `{ message }`, which replaces only the message of their own check: the "not an object" or "not an array" `INVALID_TYPE`, and a union's `INVALID_UNION`. A field's, an element's and `.strict()`'s Issues keep their own messages, and a failing union still reports every member's rejection after its `INVALID_UNION` Issue. `pvl compile` writes a literal `{ message }` on an object or an array into its check and passes any other as a Runtime Argument; the shape, element and members are still read statically.
