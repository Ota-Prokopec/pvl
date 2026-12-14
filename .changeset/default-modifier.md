---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Add `.default(value)`, a Shared Modifier on every Chainable Schema: `undefined`, an omitted object key included, becomes `value`, which is then validated like any input, by the type check, every Constraint and `.refine()`, and `.transform()`. The Input gains `| undefined` and the Output stays as it was, so a defaulted object field is optional going in and present coming out. `@pcvl/compiler` compiles it, evaluating the value once where it is written.
