# Default messages name no configured value and compile to plain literals

**Every default message a Schema reports is a fixed text that names no configured value** ([#187](https://github.com/Ota-Prokopec/pvl/issues/187)): no length, bound, expected literal, enum option or unrecognized key. `.min(3)` reports "String is too short", not "String must contain at least 3 character(s)"; `pvl.literal('user')` reports "Value does not match the literal"; `.strict()` reports "Unrecognized key", and the key stays in the Issue's `path`. Each default is a string rather than a function of the value, and the `Issue` code still tells the failures apart.

**Every default lives in one internal JSON file**, `packages/schema/src/defaultMessages.json` ([#188](https://github.com/Ota-Prokopec/pvl/issues/188)), the only place one is written. It is keyed by Schema (`stringSchema`, `numberSchema`, …), then by the method that reports the Issue (`min`, `max`, `strict`, …), with each Schema's type check under `type`. A `common` section holds the defaults no single Schema owns: `refine` (`.refine()`'s `CUSTOM` default) and `empty` (the fallback for an empty custom message). `@pcvl/schema` exports it as the `@internal` `DEFAULT_MESSAGES`, which the Interpreted Schemas report and `@pcvl/compiler` reads, so the two can't drift. The build inlines it, so neither bundle reads a JSON file at runtime. It isn't a template for users, and nothing overrides it globally.

**A Compiled Schema writes every default into its checks as a plain literal**, whether its Constraint's value is a literal or a Runtime Argument. This supersedes [ADR-0030](./0030-a-method-argument-the-compiler-cant-read-is-a-runtime-argument-evaluated-once-where-it-is-written.md)'s section on a default message that names a Runtime Argument. With no default naming a value, the compiler drops what built one:

- the per-argument message fields (`arg0Message`) a Compiled Schema's constructor built
- each Emitter's `argumentMessages`, the list of messages naming a method's first argument
- the template literal built around a default message's text, with the placeholder it was split on
- the per-Issue template literal for `.strict()`'s message

Issue options passed as a Runtime Argument are still read when the Issue is built: `(this.arg1?.message ?? "String is too long") || "Invalid type"`.

> Amended when the Schemas added alongside this decision (`pvl.date()`, `pvl.instance()`, `pvl.set()`, …) were ported to it: their defaults name no configured value either. A date Constraint's default no longer names its bound in ISO form ("Date is too early", not "Date must be greater than or equal to 2027-01-01T00:00:00.000Z"), and `pvl.instance(Class)`'s no longer names the class ("Expected an instance of the expected class", not "Expected instance of User"). Each was a value interpolated into a default, which this decision drops for the same reasons: a form replaces it anyway, and the date's cost the compiler a message built per Issue around `this.arg0.toISOString()`, as a Date can change after the Schema is built.

The reason is the messages a form shows ([#186](https://github.com/Ota-Prokopec/pvl/issues/186)). A developer replaces a default with their own text, translated or not, so a default that interpolates is one more thing to rebuild in every language, and it made the defaults hard to read as one list. On the compiler's side it cost the machinery above, which existed only to write a value into a message the same way the interpreted path did.

## Consequences

- A breaking change for anyone matching on the default text. Matching on the Issue's `code` keeps working.
- A Compiled Schema with Runtime Arguments builds nothing in its constructor for them, and a failing check reads one string literal instead of a field.
- A message can't drift between the two paths by formatting a value differently, which the differential test had to guard against.
- The defaults say less: the bound or the expected values are no longer in the text. The Schema that reported the Issue still knows them.

## Considered options

- **Keep a `<SCHEMA>_SCHEMA_ISSUE_MESSAGE` object beside each Schema class.** Rejected: the defaults are then spread over nine files and can't be read as one list.

- **Keep the interpolated defaults.** Rejected: they don't read well as one list, every translation would rebuild them, and the compiler needed dedicated code to mirror them around a Runtime Argument.
- **Keep the values in a separate field of the Issue.** Rejected: it changes the Issue's shape, which is structurally a Standard Schema Issue, for something the Schema already holds.
