# A factory takes a trailing `{ message }` for its own check

**Every factory but `pvl.any()` takes an optional trailing options object, `CheckOptions`, after its static arguments, whose `message` replaces the default of the factory's own check** ([#189](https://github.com/Ota-Prokopec/pvl/issues/189), [#190](https://github.com/Ota-Prokopec/pvl/issues/190)). This supersedes [ADR-0019](./0019-factories-take-no-options.md). `pvl.string({ message: 'name must be text' })` reports that message instead of "Expected string", and `pvl.literal('user', { message })` and `pvl.enum(source, { message })` replace their `INVALID_VALUE` default the same way. The Issue keeps its code, and an empty message falls back to `common.empty`, as a Modifier's does. The message replaces only the factory's own check: a Constraint chained after it keeps its own message.

**A composite's `{ message }` replaces only its own check's message, never a nested Schema's.** `pvl.object(shape, { message })` and `pvl.array(element, { message })` replace the "not an object" or "not an array" `INVALID_TYPE` message: a field's Issues, an element's Issues and `.strict()`'s `UNRECOGNIZED_KEY` Issues keep their own, as each is another check with its own `{ message }`. `pvl.union(members, { message })` replaces only the `INVALID_UNION` message. The union still reports every member's rejection after it ([ADR-0012](./0012-composite-schemas-collect-every-issue.md)): the message says the value matched nothing, the rejections still say why each member refused it.

**The factories of the Schemas added after #189 and #190 take one the same way.** `pvl.symbol({ message })`, `pvl.never({ message })`, `pvl.function({ message })`, `pvl.regexp({ message })` and `pvl.instance(Class, { message })` replace their `INVALID_TYPE` message, and `pvl.set(item, { message })` and `pvl.map(key, value, { message })` theirs only, as a composite does: an item's, a key's and a value's Issues keep their own. `pvl.date({ message })` replaces the messages of both its own checks, the `INVALID_TYPE` of a non-Date and the `INVALID_VALUE` "Invalid date" of an invalid one, which keep their codes: both say the value isn't a usable date. `pvl.any()` takes none, as it has no check of its own ([ADR-0056](./0056-pvl-any-is-typed-unknown-despite-its-name-and-has-no-base-check.md)).

The reason is a form shown in the user's language ([#186](https://github.com/Ota-Prokopec/pvl/issues/186)). ADR-0019 had a consumer map a type-check failure by `code` where it is displayed. A form library shows the Issue's `message` as it is, so every type check would still read "Expected string" in English, and mapping by code there means a second table of messages beside the Schema. A trailing `{ message }` is how every Modifier that reports an Issue already takes one, so one mechanism now covers every Issue a Schema can report.

**The interpreted Schema holds the options and reads `message` when the Issue is built**, as a Modifier reads its own options. A passing value reads nothing, so the primitives' type check stays on the hot path unchanged.

**The compiler reads a factory's `{ message }` as it reads a method's Issue options.** This is the carve-out from [ADR-0030](./0030-a-method-argument-the-compiler-cant-read-is-a-runtime-argument-evaluated-once-where-it-is-written.md)'s rule that only a method's arguments can be Runtime Arguments:

- One written as a literal in place is compiled into the base check as a literal: `message: "not text"`.
- Anything else is a Runtime Argument, evaluated once where it is written and passed to the constructor, as a method's is. The check reads it when it fails: `(this.arg0?.message ?? "Expected string") || "Invalid type"`.
- Every argument before it (a literal's value, an enum's source, an object's shape, an array's element, a union's members, a Set's item and a Map's key and value) is still read statically, as it decides the Compiled Schema's structure and types. `pvl.instance(Class)`'s class is the exception: it is always a Runtime Argument, numbered before the `{ message }` ([ADR-0030](./0030-a-method-argument-the-compiler-cant-read-is-a-runtime-argument-evaluated-once-where-it-is-written.md)).

A factory's Runtime Argument is numbered where it is written: after the Schemas nested in the factory's own arguments, before the methods chained onto it. Each Schema subclass names the position of its `{ message }` among its factory's arguments (`factoryOptionsPosition`), `0` unless its factory takes an argument before it. A spread one has no fixed position and can't be read (COMPILE_ARGUMENT_UNRESOLVABLE), and one written in an Imported Schema's file is RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA ([ADR-0043](./0043-the-compiler-follows-a-const-into-another-file-and-a-runtime-argument-there-is-an-error.md)).

## Consequences

- Every Schema class takes its factory's options through its constructor, and a Compiled Schema's base check may read a constructor parameter, as a Constraint's check already could.
- The message is any string the developer computes, a translation included. The library never knows where it came from, and there is still no global error map.
- ADR-0019's other two reasons lapse: the constructor parameter is one the base class carries for every Schema, and the compiler reuses what it writes for a Modifier's Issue options.

## Considered options

- **Keep ADR-0019 and map by `code` where the message is displayed.** Rejected: a form library shows the message, so every form would need its own table of type-check messages.
- **Decide the message once, when the Schema is built.** Rejected: a Modifier reads its options when the Issue is built, so a Compiled Schema reads a Runtime Argument's `message` then too ([ADR-0030](./0030-a-method-argument-the-compiler-cant-read-is-a-runtime-argument-evaluated-once-where-it-is-written.md)). Deciding it earlier on the interpreted path alone would make the two disagree once the options object is changed.
- **A global error map or a locale-wide override.** Rejected, as in [#186](https://github.com/Ota-Prokopec/pvl/issues/186): it is out of scope, and a per-Schema message already reaches every Issue.
