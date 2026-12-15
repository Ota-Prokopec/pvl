# Set schema

`pvl.set(item)` accepts a `Set` whose every item matches the `item` [Schema](./Concepts.md#schema). It is a composite modelled on the [array](./Array-Schema.md): the item can itself be an object, an array or a Set, at any depth.

```ts
const tags = pvl.set(pvl.string().min(1));

tags.validate(new Set(['a', 'b'])); // { value: Set { 'a', 'b' } }
tags.validate(new Set(['a', '', 42])); // { issues: [TOO_SMALL at [1], INVALID_TYPE at [2]] }
tags.validate(['a']); // { issues: [INVALID_TYPE 'Expected set'] }
```

Every item is checked, even after an earlier one failed. A valid Set comes out as a **new** `Set` of each item's output, so an item's `.transform()` or a stripped object item shows in it.

A Set has no `.coerce()` and no size Constraint. Use `.refine((set) => set.size > 0)` for one.

## What counts as a Set

A value is a Set when it has the internal `[[SetData]]` slot: `Set.prototype.has.call(value)` doesn't throw. Not `instanceof Set`, and not `Symbol.toStringTag`. So:

| Value                                        | Result         |
| -------------------------------------------- | -------------- |
| `new Set()`, a subclass of `Set`             | accepted       |
| a `Set` from another realm (an iframe, `vm`) | accepted       |
| a `Proxy` of a `Set`                         | `INVALID_TYPE` |
| `Object.create(Set.prototype)`, a `WeakSet`  | `INVALID_TYPE` |
| an array, a `Map`, anything else             | `INVALID_TYPE` |

## Issue paths

An item needn't be a property key, so a failure inside one is pathed by the item's **position in iteration order**, which is insertion order ([ADR-0054](../adr/0054-set-and-map-issue-paths-address-an-entry-by-its-iteration-index.md)):

```ts
pvl.object({ tags: pvl.set(pvl.string()) }).validate({ tags: new Set(['a', 42]) });
// { issues: [{ code: 'INVALID_TYPE', message: 'Expected string', path: ['tags', 1] }] }
```

## At a glance

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["SetInterpretedSchema<br/>itemSchema: pvl.string().min(1)"] --> I2["_checkType: a [[SetData]] slot?<br/>then itemSchema._validate per item"]
        I2 --> I3["output: a new Set"]
    end
    subgraph Compiled
        direction TB
        C1["one _validate"] --> C2["if (Set.prototype.has throws) push else {<br/>input1 = Array.from(value);<br/>for (index1…) { the item's checks, inlined }"]
        C2 --> C3["value = output1"]
    end
```

## Interpreted

`SetInterpretedSchema` holds the item Schema. `_checkType` checks the slot, reporting `INVALID_TYPE`, `"Expected set"`, or the `{ message }` passed to `pvl.set(item, { message })` ([ADR-0059](../adr/0059-a-factory-takes-a-trailing-message-for-its-own-check.md)), which never reaches an item's Issues, then calls the item Schema's own `_validate` on every item, in iteration order, with the item's index added to the path. Each item runs the item's whole [pipeline](./Interpreted-Pipeline.md).

```mermaid
flowchart TD
    V["_validate(value, path)"] --> PRE["the Set's pre-modifiers:<br/>.optional() .nullable() .default()"]
    PRE --> TC{"_checkType:<br/>Set.prototype.has.call(value)<br/>doesn't throw?"}
    TC -- no --> F["return { issues: [INVALID_TYPE 'Expected set'] }"]
    TC -- yes --> LOOP["for each item, index counting up"]
    LOOP --> CHILD["result = itemSchema._validate(item, [...path, index])"]
    CHILD --> CR{"result?"}
    CR -- "{ issues }" --> COL["collect them, go on"] --> LOOP
    CR -- "{ value }" --> ADD["output.add(value)"] --> LOOP
    LOOP -- "every item done" --> ANY{"any item failed?"}
    ANY -- yes --> FI["return { issues }<br/>no post-modifier runs"]
    ANY -- no --> POST["post-modifiers, in chain order,<br/>reading the output Set:<br/>.refine() .transform()"]
    POST --> RV["{ value } or { issues }"]
```

## Compiled

`SetSchemaEmitter` writes the slot check inlined, as the emitted code imports nothing at runtime, reading `Set.prototype.has`'s result into a local in a `try` (`emitSlotCheck`), reads the items into an array, then writes the array's loop over them (`emitElementLoop`), adding each checked item to a new Set.

`pvl.compile(pvl.object({ ids: pvl.set(pvl.number()) }))` compiles the `ids` field to:

<!-- prettier-ignore -->
```ts
let field0 = input1["ids"];
let probe0: boolean | undefined;
try {
  probe0 = Set.prototype.has.call(field0, undefined);
} catch {
  // No [[SetData]] slot.
}
if (probe0 === undefined) {
  issues.push({ code: "INVALID_TYPE", message: "Expected set", path: [...path1, "ids"] });
} else {
  const path2 = [...path1, "ids"];
  const input2 = Array.from(field0 as ReadonlySet<unknown>);
  const output2 = new Set<unknown>();
  for (let index2 = 0; index2 < input2.length; index2++) {
    const element2: unknown = input2[index2];
    if (typeof element2 !== "number" || Number.isNaN(element2)) {
      issues.push({ code: "INVALID_TYPE", message: "Expected number", path: [...path2, index2] });
    }
    output2.add(element2);
  }
  field0 = output2;
}
```

## The `element` property

As an [array's](./Array-Schema.md#the-element-property), a Set's `element` holds its item Schema only when the item is marked `.standalone()`, and is `undefined` otherwise ([ADR-0039](../adr/0039-an-arrays-element-is-opt-in-as-shapes-keys-are.md)). A compiled Set with a marked item builds the item's own Compiled Schema into `element`. It survives every Modifier, `.standalone()` and `pvl.compile()`, but not `.transform()`.

```ts
const tags = pvl.set(pvl.string().min(1).standalone());

tags.element.validate(''); // { issues: [TOO_SMALL] }
pvl.set(pvl.string()).element; // undefined
```

## Source

- [`setInterpretedSchema.ts`](../../packages/schema/src/schemas/setInterpretedSchema.ts): `SetInterpretedSchema`
- [`defaultMessages.json`](../../packages/schema/src/defaultMessages.json): `setSchema`, its default message
- [`schemas/setSchema.ts`](../../packages/compiler/src/schemas/setSchema.ts): `SetSchema`
- [`emitters/setSchemaEmitter.ts`](../../packages/compiler/src/emitters/setSchemaEmitter.ts): `SetSchemaEmitter`
- [`emitters/utils/elements.ts`](../../packages/compiler/src/emitters/utils/elements.ts): `emitElementLoop` and `emitElementProperties`, shared with the array and the [Map](./Map-Schema.md)

Further reading: [schema-types.md](../specification/schema/schema-types.md), [ADR-0012](../adr/0012-composite-schemas-collect-every-issue.md), [ADR-0054](../adr/0054-set-and-map-issue-paths-address-an-entry-by-its-iteration-index.md).
