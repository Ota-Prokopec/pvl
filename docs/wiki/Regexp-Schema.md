# Regexp schema

`pvl.regexp()` accepts a `RegExp` from any realm (an iframe, `node:vm`) and hands back the same instance. It has no [Constraints](./Concepts.md#constraint) and no `.coerce()`, only the [Shared Modifiers](./Concepts.md#shared-modifier-and-local-modifier).

```ts
const pattern = pvl.regexp();

pattern.validate(/\d+/u); // { value: /\d+/u }
pattern.validate('\\d+'); // { issues: [{ code: 'INVALID_TYPE', message: 'Expected regexp' }] }
```

A RegExp is recognised by its internal `[[OriginalSource]]` slot: the `RegExp.prototype.source` getter is called on the value, and throws when the slot is missing. It never reads the prototype or `Symbol.match`, so:

- a RegExp from another realm and an instance of a `RegExp` subclass pass;
- a duck-typed object with a truthy `Symbol.match`, an object inheriting from `RegExp.prototype` and a Proxy of a RegExp fail `INVALID_TYPE`;
- `RegExp.prototype` itself passes, as the getter special-cases it. Reject it with `.refine((value) => value !== RegExp.prototype)` if that matters.

Validation says nothing about the pattern's safety: a RegExp that backtracks catastrophically (ReDoS) passes like any other. Check untrusted patterns before you run them.

## At a glance

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["RegexpInterpretedSchema<br/>no Local Modifier"] --> I2["_checkType:<br/>source getter throws?"]
    end
    subgraph Compiled
        direction TB
        C1["one _validate"] --> C2["if (source getter throws) push"]
    end
```

## Interpreted

`RegexpInterpretedSchema` runs the [interpreted pipeline](./Interpreted-Pipeline.md). Its own part:

- **`_checkType`**: `Reflect.get(RegExp.prototype, 'source', value)` inside a `try`. A throw reports `INVALID_TYPE`, `"Expected regexp"`; a `{ message }` passed to the factory replaces that message and keeps the code ([ADR-0059](../adr/0059-a-factory-takes-a-trailing-message-for-its-own-check.md)). A valid RegExp comes out as itself.

```mermaid
flowchart TD
    V["_validate(value, path)"] --> PRE["pre-modifiers:<br/>.optional() .nullable() .default()"]
    PRE --> TC{"_checkType:<br/>source getter throws on value?"}
    TC -- yes --> F["return { issues: [INVALID_TYPE 'Expected regexp'] }"]
    TC -- no --> POST["post-modifiers: .refine(), .transform()"]
    POST --> END{"any Issue?"}
    END -- yes --> RI["{ issues }"]
    END -- no --> RV["{ value }"]
```

## Compiled

### What the compiler does

`readSchema` reads `pvl.regexp()` into a `RegexpSchema`. `RegexpSchemaEmitter` has no method tables of its own, only the ones it inherits from `ChainableSchemaEmitter` (the Shared Modifiers). The emitted code imports nothing at runtime, so the slot check is inlined.

```mermaid
flowchart TD
    R["readSchema: pvl.regexp()"] --> S["RegexpSchema<br/>calls: []"]
    S --> E["RegexpSchemaEmitter"]
    E --> BC["_emitBaseCheck:<br/>source getter in a try"]
    BC --> FR["Frame.composeChecks"]
```

### What the emitted code does

`pvl.compile(pvl.regexp())` compiles to:

<!-- prettier-ignore -->
```ts
_validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {
  const issues: PvlIssue[] = [];
  let probe0: string | undefined;
  try {
    probe0 = Reflect.get(RegExp.prototype, "source", value);
  } catch {
    // No [[OriginalSource]] slot.
  }
  if (probe0 === undefined) {
    issues.push({ code: "INVALID_TYPE", message: "Expected regexp", path: path.length > 0 ? path : undefined });
  }
  return issues.length > 0 ? { issues } : { value };
}
```

The getter's result is read into a local `Scope` names, in a `try` rather than an IIFE, so a check allocates no closure (`emitSlotCheck`). With no post-modifier, the base check has no `else`.

```mermaid
flowchart TD
    S["issues = []"] --> T{"source getter throws?"}
    T -- yes --> P1["push INVALID_TYPE"] --> RET
    T -- no --> RET["return { issues } or { value }"]
```

## Local Modifiers

None.

## Source

- [`regexpInterpretedSchema.ts`](../../packages/schema/src/schemas/regexpInterpretedSchema.ts): `RegexpInterpretedSchema`
- [`defaultMessages.json`](../../packages/schema/src/defaultMessages.json): `regexpSchema`, its default message
- [`schemas/regexpSchema.ts`](../../packages/compiler/src/schemas/regexpSchema.ts): `RegexpSchema`
- [`emitters/regexpSchemaEmitter.ts`](../../packages/compiler/src/emitters/regexpSchemaEmitter.ts): `RegexpSchemaEmitter`

Further reading: [schema-types.md](../specification/schema/schema-types.md).
