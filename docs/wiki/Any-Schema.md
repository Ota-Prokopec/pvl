# Any schema

`pvl.any()` accepts every value. It has no type check, no [Constraints](./Concepts.md#constraint) and no `.coerce()`, only the [Shared Modifiers](./Concepts.md#shared-modifier-and-local-modifier). It is the escape hatch for a part of your data you don't validate, and the base of a validation you write yourself with [`.refine()`](./Refine.md).

```ts
pvl.any().validate(Symbol('id')); // { value: Symbol(id) }
pvl.any().validate(undefined); // { value: undefined }

// A type predicate narrows the Output, keeping the null or undefined an .optional() or .nullable() lets past:
const user = pvl.any().refine((value): value is User => isUser(value)); // Output: User
const maybeUser = pvl
  .any()
  .optional()
  .refine((value): value is User => isUser(value)); // Output: User | undefined

// A field left unvalidated, the others still checked:
pvl.object({ id: pvl.number(), payload: pvl.any() });
```

Despite the name, its Input and Output are `unknown`, never TypeScript's `any`, so the value stays type-checked until you narrow it ([ADR-0056](../adr/0056-pvl-any-is-typed-unknown-despite-its-name-and-has-no-base-check.md)). With no type check before it, a `.refine()` sees every value, `null` and `undefined` included, unless `.optional()` or `.nullable()` short-circuited it. An `unknown` Output can't show whether one did, so `.optional()` and `.nullable()` leave a type-only marker on the Schema, and a narrowing `.refine()` keeps the `undefined` or `null` it names in the Output.

## At a glance

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["AnyInterpretedSchema<br/>no Local Modifier"] --> I2["_checkType:<br/>hands the value back"]
    end
    subgraph Compiled
        direction TB
        C1["one _validate"] --> C2["no base check"]
    end
```

## Interpreted

`AnyInterpretedSchema` runs the [interpreted pipeline](./Interpreted-Pipeline.md). Its own part:

- **`_checkType`**: hands every value back, so the post-modifiers always run unless a pre-modifier short-circuited.

```mermaid
flowchart TD
    V["_validate(value, path)"] --> PRE["pre-modifiers:<br/>.optional() .nullable() .default()"]
    PRE --> TC["_checkType: { value }"]
    TC --> POST["post-modifiers: .refine(), .transform()"]
    POST --> END{"any Issue?"}
    END -- yes --> RI["{ issues }"]
    END -- no --> RV["{ value }"]
```

## Compiled

### What the compiler does

`readSchema` reads `pvl.any()` into an `AnySchema`. `AnySchemaEmitter` has no method tables of its own, only the ones it inherits from `ChainableSchemaEmitter` (the Shared Modifiers). Its `_emitBaseCheck` returns `undefined`, so the Frame writes the post-modifiers' checks on their own rather than in a base check's `else`, and its `_spellFactoryTypes` spells `unknown`.

```mermaid
flowchart TD
    R["readSchema: pvl.any()"] --> S["AnySchema<br/>calls: []"]
    S --> E["AnySchemaEmitter"]
    E --> BC["_emitBaseCheck:<br/>undefined"]
    BC --> FR["Frame.composeChecks:<br/>post-modifiers on their own"]
```

### What the emitted code does

`pvl.compile(pvl.any())` compiles to a `_validate` with no check at all:

<!-- prettier-ignore -->
```ts
_validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {
  const issues: PvlIssue[] = [];
  return issues.length > 0 ? { issues } : { value };
}
```

As the field `data: pvl.any().optional().refine((value) => value !== null, { message: 'null' })` of an object, the `.optional()` guard wraps the `.refine()` directly:

<!-- prettier-ignore -->
```ts
// data
const field0 = input1["data"];
if (!((field0 === undefined))) {
  if (!this.arg0.call(undefined, field0 as never)) {
    issues.push({ code: "CUSTOM", message: "null", path: [...path1, "data"] });
  }
}
```

```mermaid
flowchart TD
    S["field0 = input1['data']"] --> O{"field0 === undefined?"}
    O -- yes --> RET["output1['data'] = field0"]
    O -- no --> R{"predicate passes?"}
    R -- no --> P1["push CUSTOM"] --> RET
    R -- yes --> RET
```

## Local Modifiers

None.

## Source

- [`anyInterpretedSchema.ts`](../../packages/schema/src/schemas/anyInterpretedSchema.ts): `AnyInterpretedSchema`
- [`schemas/anySchema.ts`](../../packages/compiler/src/schemas/anySchema.ts): `AnySchema`
- [`emitters/anySchemaEmitter.ts`](../../packages/compiler/src/emitters/anySchemaEmitter.ts): `AnySchemaEmitter`
- [`frame/utils.ts`](../../packages/compiler/src/frame/utils.ts): `composeBaseCheckElse`, the base check's `else`, or the checks on their own

Further reading: [schema-types.md](../specification/schema/schema-types.md).
