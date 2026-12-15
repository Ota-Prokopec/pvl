---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

`pvl.string()`, `pvl.number()`, `pvl.boolean()`, `pvl.bigint()`, `pvl.literal(value, …)` and `pvl.enum(source, …)` take an optional trailing `{ message }`, which replaces the message of the factory's own check (`INVALID_TYPE`, or `INVALID_VALUE` for a literal and an enum). The Issue keeps its code, a Constraint chained after it keeps its own message, and an empty message falls back to the generic default. `pvl compile` writes a literal `{ message }` into the check and passes any other as a Runtime Argument, evaluated once where it is written; the factory's other arguments are still read statically.
