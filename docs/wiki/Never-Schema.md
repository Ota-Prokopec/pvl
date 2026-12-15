# Never schema

`pvl.never()` accepts no value. Its [Shared Modifiers](./Concepts.md#shared-modifier-and-local-modifier) are what make it useful: `.optional()` makes it the schema of `undefined` alone, `.nullable()` the schema of `null` alone, and both chained accept either ([ADR-0055](../adr/0055-never-with-modifiers-replaces-dedicated-null-and-undefined-schemas.md)). There is no `pvl.null()` or `pvl.undefined()`. It has no [Constraints](./Concepts.md#constraint) and no `.coerce()`.

```ts
pvl.never().validate('x'); // { issues: [{ code: 'INVALID_TYPE', message: 'Expected never' }] }
pvl.never().optional().validate(undefined); // { value: undefined }
pvl.never().nullable().validate(null); // { value: null }

// A key that must be absent:
pvl.object({ id: pvl.string(), legacy: pvl.never().optional() });
```

Its Output is `never`, so `pvl.never().optional()` types as `undefined` and `pvl.never().nullable()` as `null`. A [`.default()`](./Default.md) always fails, since the default is validated like any value, and a [`.refine()`](./Refine.md) never runs.

## At a glance

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["NeverInterpretedSchema<br/>no Local Modifier"] --> I2["_checkType:<br/>always INVALID_TYPE"]
    end
    subgraph Compiled
        direction TB
        C1["one _validate"] --> C2["if (true) push"]
    end
```

## Interpreted

`NeverInterpretedSchema` runs the [interpreted pipeline](./Interpreted-Pipeline.md). Its own part:

- **`_checkType`**: reports `INVALID_TYPE`, `"Expected never"`, for every value that reaches it; a `{ message }` passed to the factory replaces that message and keeps the code ([ADR-0059](../adr/0059-a-factory-takes-a-trailing-message-for-its-own-check.md)). Only a short-circuiting `.optional()` or `.nullable()` lets a value through, before it runs.

```mermaid
flowchart TD
    V["_validate(value, path)"] --> PRE{"pre-modifiers:<br/>.optional() .nullable() accept?"}
    PRE -- yes --> T["only .transform() runs"] --> RV["{ value }"]
    PRE -- no --> TC["_checkType"]
    TC --> F["return { issues: [INVALID_TYPE 'Expected never'] }"]
```

## Compiled

### What the compiler does

`readSchema` reads `pvl.never()` into a `NeverSchema`. `NeverSchemaEmitter` has no method tables of its own, only the ones it inherits from `ChainableSchemaEmitter` (the Shared Modifiers).

```mermaid
flowchart TD
    R["readSchema: pvl.never()"] --> S["NeverSchema<br/>calls: []"]
    S --> E["NeverSchemaEmitter"]
    E --> BC["_emitBaseCheck:<br/>true"]
    BC --> FR["Frame.composeChecks"]
```

### What the emitted code does

`pvl.compile(pvl.never().optional())` compiles to:

<!-- prettier-ignore -->
```ts
_validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {
  const issues: PvlIssue[] = [];
  if (!((value === undefined))) {
    if (true) {
      issues.push({ code: "INVALID_TYPE", message: "Expected never", path: path.length > 0 ? path : undefined });
    }
  }
  return issues.length > 0 ? { issues } : { value };
}
```

The base check always fails, so only the `.optional()` guard around it lets a value through.

```mermaid
flowchart TD
    S["issues = []"] --> O{"value === undefined?"}
    O -- yes --> RET
    O -- no --> P1["push INVALID_TYPE"] --> RET["return { issues } or { value }"]
```

## Local Modifiers

None.

## Source

- [`neverInterpretedSchema.ts`](../../packages/schema/src/schemas/neverInterpretedSchema.ts): `NeverInterpretedSchema`
- [`defaultMessages.json`](../../packages/schema/src/defaultMessages.json): `neverSchema`, its default message
- [`schemas/neverSchema.ts`](../../packages/compiler/src/schemas/neverSchema.ts): `NeverSchema`
- [`emitters/neverSchemaEmitter.ts`](../../packages/compiler/src/emitters/neverSchemaEmitter.ts): `NeverSchemaEmitter`

Further reading: [schema-types.md](../specification/schema/schema-types.md).
