---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

`pvl.symbol()`, `pvl.never()`, `pvl.function()`, `pvl.regexp()`, `pvl.date()`, `pvl.instance(Class, …)`, `pvl.set(item, …)` and `pvl.map(key, value, …)` take an optional trailing `{ message }`, which replaces only the message of their own check and keeps its code. `pvl.date()`'s replaces both its `INVALID_TYPE` and its invalid-date `INVALID_VALUE` message; an item's, a key's and a value's Issues and every Constraint keep their own. `pvl.any()` has no check of its own and takes none. `pvl compile` writes a literal `{ message }` into the check and passes any other as a Runtime Argument, evaluated once where it is written.
