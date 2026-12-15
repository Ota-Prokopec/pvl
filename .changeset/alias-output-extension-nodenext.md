---
'@pcvl/compiler': patch
---

`pvl compile` no longer writes a mirrored module that fails with TS2835 under `node16` or `nodenext` module resolution. An import through a tsconfig `paths` alias written without an extension (`import { max } from '@/lib/limits'`) is rewritten into a relative path, which those modes require to spell its extension, so the mirror now spells the one the file is imported by: `'../../src/lib/limits.js'` for a `.ts` file, `.mjs` for an `.mts` one, `.cjs` for a `.cts` one. Under any other module resolution the spelling is kept as written.
