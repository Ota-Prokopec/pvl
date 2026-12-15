---
'@pcvl/react-hook-form-adapter': patch
'@pcvl/schema': patch
'@pcvl/compiler': patch
---

`@pcvl/react-hook-form-adapter`'s peer dependency on `@pcvl/schema` is a caret range (`^`) rather than the exact version, so any `@pcvl/schema` release in that range satisfies it. Internal refactors of how a factory's `{ message }` replaces its base check's default message; no behaviour change.
