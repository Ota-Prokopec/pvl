---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

Breaking: every default message names no configured value any more. `.min(3)` reports "String is too short" instead of "String must contain at least 3 character(s)", `pvl.literal()` "Value does not match the literal", `pvl.enum()` "Value matches no enum option", and `.strict()` "Unrecognized key", with the key still in the Issue's `path`. Match on the Issue's `code` rather than its default text. `@pcvl/compiler` writes every default into the checks as a plain literal, so a Compiled Schema's constructor no longer builds a message field for a Runtime Argument.
