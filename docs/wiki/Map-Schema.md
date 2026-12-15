# Map schema

`pvl.map(key, value)` accepts a `Map` whose every key matches the `key` [Schema](./Concepts.md#schema) and every value the `value` Schema. It is a composite modelled on the [Set](./Set-Schema.md): the key and the value can themselves be objects, arrays, Sets or Maps, at any depth.

```ts
const scores = pvl.map(pvl.string().min(1), pvl.number());

scores.validate(new Map([['ada', 1]])); // { value: Map { 'ada' => 1 } }
scores.validate(new Map([['', 'x']])); // { issues: [TOO_SMALL at [0, 'key'], INVALID_TYPE at [0, 'value']] }
scores.validate({ ada: 1 }); // { issues: [INVALID_TYPE 'Expected map'] }
```

Every key and every value is checked, even after an earlier one failed. A valid Map comes out as a **new** `Map` of each entry's key output and value output, so a key's or a value's `.transform()`, or a stripped object, shows in it.

A Map has no `.coerce()` and no size Constraint. Use `.refine((map) => map.size > 0)` for one.

## What counts as a Map

A value is a Map when it has the internal `[[MapData]]` slot: `Map.prototype.has.call(value)` doesn't throw. Not `instanceof Map`, and not `Symbol.toStringTag`. So:

| Value                                        | Result         |
| -------------------------------------------- | -------------- |
| `new Map()`, a subclass of `Map`             | accepted       |
| a `Map` from another realm (an iframe, `vm`) | accepted       |
| a `Proxy` of a `Map`                         | `INVALID_TYPE` |
| `Object.create(Map.prototype)`, a `WeakMap`  | `INVALID_TYPE` |
| a plain object, a `Set`, anything else       | `INVALID_TYPE` |

## Issue paths

A key needn't be a property key, so a failure inside an entry is pathed by the entry's **position in iteration order**, which is insertion order, then `'key'` or `'value'`, which tells a key failure from a value failure at the same entry ([ADR-0054](../adr/0054-set-and-map-issue-paths-address-an-entry-by-its-iteration-index.md)):

```ts
pvl.object({ scores: pvl.map(pvl.string(), pvl.number()) }).validate({
  scores: new Map<unknown, unknown>([
    ['ada', 1],
    [{}, 'x'],
  ]),
});
// { issues: [
//   { code: 'INVALID_TYPE', message: 'Expected string', path: ['scores', 1, 'key'] },
//   { code: 'INVALID_TYPE', message: 'Expected number', path: ['scores', 1, 'value'] },
// ] }
```

## At a glance

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["MapInterpretedSchema<br/>keySchema, valueSchema"] --> I2["_checkType: a [[MapData]] slot?<br/>then keySchema._validate and<br/>valueSchema._validate per entry"]
        I2 --> I3["output: a new Map"]
    end
    subgraph Compiled
        direction TB
        C1["one _validate"] --> C2["if (Map.prototype.has throws) push else {<br/>input1 = Array.from(value);<br/>for (index1…) { the key's and the value's checks, inlined }"]
        C2 --> C3["value = output1"]
    end
```

## Interpreted

`MapInterpretedSchema` holds the key Schema and the value Schema. `_checkType` checks the slot, reporting `INVALID_TYPE`, `"Expected map"`, or the `{ message }` passed to `pvl.map(key, value, { message })` ([ADR-0060](../adr/0060-a-factory-takes-a-trailing-message-for-its-own-check.md)), which never reaches a key's or a value's Issues, then, for every entry in iteration order, calls the key Schema's own `_validate` with `index, 'key'` added to the path and the value Schema's with `index, 'value'`. Each runs its whole [pipeline](./Interpreted-Pipeline.md).

```mermaid
flowchart TD
    V["_validate(value, path)"] --> PRE["the Map's pre-modifiers:<br/>.optional() .nullable() .default()"]
    PRE --> TC{"_checkType:<br/>Map.prototype.has.call(value)<br/>doesn't throw?"}
    TC -- no --> F["return { issues: [INVALID_TYPE 'Expected map'] }"]
    TC -- yes --> LOOP["for each entry, index counting up"]
    LOOP --> CHILD["keyResult = keySchema._validate(key, [...path, index, 'key'])<br/>valueResult = valueSchema._validate(value, [...path, index, 'value'])"]
    CHILD --> CR{"either failed?"}
    CR -- yes --> COL["collect their issues, go on"] --> LOOP
    CR -- no --> ADD["output.set(keyResult.value, valueResult.value)"] --> LOOP
    LOOP -- "every entry done" --> ANY{"any entry failed?"}
    ANY -- yes --> FI["return { issues }<br/>no post-modifier runs"]
    ANY -- no --> POST["post-modifiers, in chain order,<br/>reading the output Map:<br/>.refine() .transform()"]
    POST --> RV["{ value } or { issues }"]
```

## Compiled

`MapSchemaEmitter` writes the slot check inlined, as the emitted code imports nothing at runtime, reads the entries into an array, then writes one loop over them, checking each entry's key and value in a field local of its own and setting both on a new Map.

`pvl.compile(pvl.object({ scores: pvl.map(pvl.string(), pvl.number()) }))` compiles the `scores` field to:

<!-- prettier-ignore -->
```ts
let field0 = input1["scores"];
let probe0: boolean | undefined;
try {
  probe0 = Map.prototype.has.call(field0, undefined);
} catch {
  // No [[MapData]] slot.
}
if (probe0 === undefined) {
  issues.push({ code: "INVALID_TYPE", message: "Expected map", path: [...path1, "scores"] });
} else {
  const path2 = [...path1, "scores"];
  const input2 = Array.from(field0 as ReadonlyMap<unknown, unknown>);
  const output2 = new Map<unknown, unknown>();
  for (let index2 = 0; index2 < input2.length; index2++) {
    const element2 = input2[index2] as [unknown, unknown];
    const field1: unknown = element2[0];
    if (typeof field1 !== "string") {
      issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path2, index2, "key"] });
    }
    const field2: unknown = element2[1];
    if (typeof field2 !== "number" || Number.isNaN(field2)) {
      issues.push({ code: "INVALID_TYPE", message: "Expected number", path: [...path2, index2, "value"] });
    }
    output2.set(field1, field2);
  }
  field0 = output2;
}
```

## The `key` and `value` properties

As an [array's `element`](./Array-Schema.md#the-element-property), a Map's `key` holds its key Schema only when the key is marked `.standalone()`, and is `undefined` otherwise, and its `value` likewise the value Schema ([ADR-0039](../adr/0039-an-arrays-element-is-opt-in-as-shapes-keys-are.md)). A compiled Map builds each marked one's own Compiled Schema into its property. Both survive every Modifier, `.standalone()` and `pvl.compile()`, but not `.transform()`.

```ts
const scores = pvl.map(pvl.string().min(1).standalone(), pvl.number().int().standalone());

scores.key.validate(''); // { issues: [TOO_SMALL] }
scores.value.validate(1.5); // { issues: [NOT_INTEGER] }
pvl.map(pvl.string(), pvl.number()).key; // undefined
```

## Source

- [`mapInterpretedSchema.ts`](../../packages/schema/src/schemas/mapInterpretedSchema.ts): `MapInterpretedSchema`
- [`defaultMessages.json`](../../packages/schema/src/defaultMessages.json): `mapSchema`, its default message
- [`schemas/mapSchema.ts`](../../packages/compiler/src/schemas/mapSchema.ts): `MapSchema`
- [`emitters/mapSchemaEmitter.ts`](../../packages/compiler/src/emitters/mapSchemaEmitter.ts): `MapSchemaEmitter`
- [`emitters/utils/elements.ts`](../../packages/compiler/src/emitters/utils/elements.ts): `emitElementLoop` and `emitElementProperties`, shared with the array and the Set

Further reading: [schema-types.md](../specification/schema/schema-types.md), [ADR-0012](../adr/0012-composite-schemas-collect-every-issue.md), [ADR-0054](../adr/0054-set-and-map-issue-paths-address-an-entry-by-its-iteration-index.md).
