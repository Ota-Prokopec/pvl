---
'@pcvl/schema': minor
'@pcvl/compiler': minor
---

`pvl.date()`, `pvl.function()` and `pvl.instance()` report default messages that name no configured value, as every other Schema's do: `.min()`, `.max()` and `.exact()` on a date report "Date is too early", "Date is too late" and "Date is not the expected date"; `.min()`, `.max()` and `.length()` on a function "Function declares too few parameters", "Function declares too many parameters" and "Function declares the wrong number of parameters"; and `pvl.instance(Class)` "Expected an instance of the expected class". `@pcvl/compiler` writes each one into the checks as a plain literal.
