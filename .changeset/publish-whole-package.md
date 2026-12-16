---
'@pcvl/schema': patch
'@pcvl/compiler': patch
'@pcvl/react-hook-form-adapter': patch
---

Each package now ships its whole package directory, source and tests included, and its ESM types are per-file declarations with declaration maps, so go-to-definition from ESM code opens the shipped `.ts` source. CJS types are unchanged.
