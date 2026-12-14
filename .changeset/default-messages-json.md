---
'@pcvl/schema': patch
'@pcvl/compiler': patch
---

Every default message now lives in one internal JSON file inside `@pcvl/schema`, keyed by Schema and then by method, which the Interpreted Schemas and `@pcvl/compiler` both read. The internal `<SCHEMA>_SCHEMA_ISSUE_MESSAGE` exports are replaced by an internal `DEFAULT_MESSAGES`. No message changes.
