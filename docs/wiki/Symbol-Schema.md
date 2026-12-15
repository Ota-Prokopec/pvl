# Symbol schema

`pvl.symbol()` accepts any `symbol`: a unique one (`Symbol('id')`), a registered one (`Symbol.for('id')`) or a well-known one (`Symbol.iterator`). It has no [Constraints](./Concepts.md#constraint) and no `.coerce()`, only the [Shared Modifiers](./Concepts.md#shared-modifier-and-local-modifier). A boxed symbol (`Object(Symbol())`) is an object, so it is rejected.

```ts
const tag = pvl.symbol();

tag.validate(Symbol('id')); // { value: Symbol(id) }
tag.validate('id'); // { issues: [{ code: 'INVALID_TYPE', message: 'Expected symbol' }] }
```

To accept one symbol only, narrow it with [`.refine()`](./Refine.md):

```ts
const iterator = pvl.symbol().refine((value) => value === Symbol.iterator);
```

## At a glance

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["SymbolInterpretedSchema<br/>no Local Modifier"] --> I2["_checkType:<br/>typeof value !== 'symbol'?"]
    end
    subgraph Compiled
        direction TB
        C1["one _validate"] --> C2["if (typeof value !== 'symbol') push"]
    end
```

## Interpreted

`SymbolInterpretedSchema` runs the [interpreted pipeline](./Interpreted-Pipeline.md). Its own part:

- **`_checkType`**: `typeof value !== 'symbol'` reports `INVALID_TYPE`, `"Expected symbol"`; a `{ message }` passed to the factory replaces that message and keeps the code ([ADR-0060](../adr/0060-a-factory-takes-a-trailing-message-for-its-own-check.md)). A valid symbol comes out as itself.

```mermaid
flowchart TD
    V["_validate(value, path)"] --> PRE["pre-modifiers:<br/>.optional() .nullable() .default()"]
    PRE --> TC{"_checkType:<br/>typeof value === 'symbol'?"}
    TC -- no --> F["return { issues: [INVALID_TYPE 'Expected symbol'] }"]
    TC -- yes --> POST["post-modifiers: .refine(), .transform()"]
    POST --> END{"any Issue?"}
    END -- yes --> RI["{ issues }"]
    END -- no --> RV["{ value }"]
```

## Compiled

### What the compiler does

`readSchema` reads `pvl.symbol()` into a `SymbolSchema`. `SymbolSchemaEmitter` has no method tables of its own, only the ones it inherits from `ChainableSchemaEmitter` (the Shared Modifiers).

```mermaid
flowchart TD
    R["readSchema: pvl.symbol()"] --> S["SymbolSchema<br/>calls: []"]
    S --> E["SymbolSchemaEmitter"]
    E --> BC["_emitBaseCheck:<br/>typeof value !== 'symbol'"]
    BC --> FR["Frame.composeChecks"]
```

### What the emitted code does

`pvl.compile(pvl.symbol())` compiles to:

<!-- prettier-ignore -->
```ts
_validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {
  const issues: PvlIssue[] = [];
  if (typeof value !== "symbol") {
    issues.push({ code: "INVALID_TYPE", message: "Expected symbol", path: path.length > 0 ? path : undefined });
  }
  return issues.length > 0 ? { issues } : { value };
}
```

With no post-modifier, the base check has no `else`.

```mermaid
flowchart TD
    S["issues = []"] --> T{"typeof value !== 'symbol'?"}
    T -- yes --> P1["push INVALID_TYPE"] --> RET
    T -- no --> RET["return { issues } or { value }"]
```

## Local Modifiers

None.

## Source

- [`symbolInterpretedSchema.ts`](../../packages/schema/src/schemas/symbolInterpretedSchema.ts): `SymbolInterpretedSchema`
- [`defaultMessages.json`](../../packages/schema/src/defaultMessages.json): `symbolSchema`, its default message
- [`schemas/symbolSchema.ts`](../../packages/compiler/src/schemas/symbolSchema.ts): `SymbolSchema`
- [`emitters/symbolSchemaEmitter.ts`](../../packages/compiler/src/emitters/symbolSchemaEmitter.ts): `SymbolSchemaEmitter`

Further reading: [schema-types.md](../specification/schema/schema-types.md).
