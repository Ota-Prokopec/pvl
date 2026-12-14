# Default

`.default(value)` replaces `undefined` with `value`, an omitted object key included, and the replaced value is then validated like any input. It is a [Shared Modifier](./Concepts.md#shared-modifier-and-local-modifier), so every Schema has it, and the chain goes on after it.

```ts
const user = pvl.object({ name: pvl.string(), role: pvl.string().default('guest') });

user.validate({ name: 'Ada' }); // { value: { name: 'Ada', role: 'guest' } }
user.validate({ name: 'Ada', role: null }); // { issues: [{ code: 'INVALID_TYPE', path: ['role'], … }] }

pvl.string().min(5).default('').validate(undefined); // { issues: [{ code: 'TOO_SMALL', … }] }
```

It accepts `undefined` on its own, so no [`.optional()`](./Optional.md) is needed: the Input gains `| undefined` and the Output stays as it was. As an object field, the key may be left out of the input and is always there in the output. `null` is not defaulted.

## The short version

`undefined` becomes the default, and from there on nothing tells the two apart: the type check, every [Constraint](./Concepts.md#constraint) and `.refine()`, wherever they were chained, and `.transform()` all see the default. A default breaking the Schema's own rules is reported as an ordinary Issue.

```mermaid
flowchart LR
    V["value"] --> Q{"value === undefined?"}
    Q -- yes --> D["value = the default"]
    Q -- no --> REST
    D --> REST["the next pre-modifier, the type check<br/>and every post-modifier"]
```

## Interpreted

`.default()` appends an untagged [pre-modifier](./Concepts.md#pre-modifier-and-post-modifier), shaped like [`.coerce()`](./Coerce.md)'s: its function returns `{ value }` for `undefined` and `null` (no opinion) otherwise. With no `SHORT_CIRCUIT` tag, the pipeline goes on with the replaced value.

```mermaid
flowchart TD
    CALL[".default(value)"] --> ADD["_withPreModifier({ fn })<br/>no tag"]
    ADD --> RUN["_runPreModifiers reaches it, in chain order"]
    RUN --> FN{"fn(current): current === undefined?"}
    FN -- "no → null" --> NEXT["the next pre-modifier,<br/>then _checkType, then post-modifiers"]
    FN -- "yes → { value }" --> REPLACE["current = value"]
    REPLACE --> NEXT
```

The value is evaluated once, where it is written. An object or array Schema's type check builds its output afresh, so each result holds a copy of an object or array default.

## Compiled

`ChainableSchemaEmitter.preModifierSteps.default` writes a coercion step, so the [Frame](./Concepts.md#frame) places it in chain order among the other pre-modifiers, as it does a `.coerce()`. The value is always a Runtime Argument, even written as a literal: the Compiled Schema's constructor takes it, evaluated once where it is written, and the step reads it off the instance.

```mermaid
flowchart TD
    CALL[".default(value) in schema.preModifierCalls"] --> RA["its value is read as a Runtime Argument<br/>→ constructor(readonly arg0: …)"]
    CALL --> TAB["_emitPreModifierSteps finds 'default'<br/>in preModifierSteps"]
    TAB --> STEP["a coercion step:<br/>if (value === undefined) { value = this.arg0; }"]
    STEP --> FRAME["Frame.composeChecks writes it<br/>before what follows it"]
    FRAME --> LET["Frame.replacesValue: a nested value<br/>is declared let, as it is reassigned"]
```

`pvl.compile(pvl.string().min(3).default('guest'))` compiles to:

<!-- prettier-ignore -->
```ts
constructor(readonly arg0: NoInfer<string>) {}

_validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {
  const issues: PvlIssue[] = [];
  if (value === undefined) {
    value = this.arg0;
  }
  if (typeof value !== "string") {
    issues.push({ code: "INVALID_TYPE", message: "Expected string", path: path.length > 0 ? path : undefined });
  } else {
    if (value.length < 3) {
      issues.push({ code: "TOO_SMALL", message: "String must contain at least 3 character(s)", path: path.length > 0 ? path : undefined });
    }
  }
  return issues.length > 0 ? { issues } : { value };
}
```

and the call passes `'guest'` to the constructor. Its Input type is `string | undefined` and its Output `string`, interpreted and compiled. Being a Runtime Argument, a `.default()` in a Schema imported from another file is a `RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA` error, as a `.refine()` there is.

## Order matters against `.optional()`, `.nullable()` and `.coerce()`

All four are pre-modifiers, so they run in chain order:

| Schema                                 | `validate(undefined)`                                  |
| -------------------------------------- | ------------------------------------------------------ |
| `pvl.string().default('x').optional()` | `{ value: 'x' }`: the default runs first               |
| `pvl.string().optional().default('x')` | `{ value: undefined }`: `.optional()` accepts it first |
| `pvl.string().coerce().default('x')`   | `{ value: 'undefined' }`: `.coerce()` converts first   |

## Source

- [`chainableInterpretedSchema.ts`](../../packages/schema/src/schemas/chainableInterpretedSchema.ts): `default()`
- [`emitters/utils/sharedModifiers.ts`](../../packages/compiler/src/emitters/utils/sharedModifiers.ts): `defaultModifier`
- [`emitters/chainableSchemaEmitter.ts`](../../packages/compiler/src/emitters/chainableSchemaEmitter.ts): `preModifierSteps`, and its parameter and Input types
- [`schemas/readSchema.ts`](../../packages/compiler/src/schemas/readSchema.ts): `readMethodArguments`, which reads its value as a Runtime Argument

Further reading: [pipeline.md](../specification/schema/pipeline.md#refinements-transforms-coercion), [ADR-0053](../adr/0053-default-is-a-pre-modifier-that-replaces-undefined-and-the-value-is-then-validated.md).
