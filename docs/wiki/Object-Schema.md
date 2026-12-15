# Object schema

`pvl.object(shape)` accepts a plain object whose fields match the [Schemas](./Concepts.md#schema) in `shape`. It is a composite: it holds other Schemas, at any depth.

```ts
const user = pvl.object({
  email: pvl.string().standalone(),
  age: pvl.number().optional(),
});

user.validate({ email: 'ada@example.com', role: 'x' }); // { value: { email: 'ada@example.com' } }: role stripped
user.strict().validate({ email: 'a@b.c', role: 'x' }); // { issues: [UNRECOGNIZED_KEY at ['role']] }
user.validate({ email: 42, age: 'old' }); // { issues: [INVALID_TYPE at ['email'], INVALID_TYPE at ['age']] }
```

- Every field is checked, even after an earlier one failed, so every problem is reported at once.
- A key the shape doesn't declare is **stripped** from the output by default. `.strict()` reports it instead, and `.passthrough()` keeps it.
- An `.optional()` field's key may be left out, and stays left out of the output rather than becoming `key: undefined`.
- Only a **plain object** passes: not `null`, not an array, and its prototype is `Object.prototype` or `null` ([ADR-0053](../../docs/adr/0053-pvl-object-accepts-only-plain-objects.md)). A class instance, a `Date`, a `Map` or an `Object.create(proto)` object fails with `INVALID_TYPE`, and so does a plain object from another realm (an iframe, `node:vm`), whose `Object.prototype` is a different object.

## At a glance

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["ObjectInterpretedSchema<br/>_shape: { email, age }<br/>post-modifiers: [strict]"] --> I2["_checkType: an object?<br/>then each field's own _validate"]
        I2 --> I3["post-modifier strict:<br/>report undeclared keys"]
    end
    subgraph Compiled
        direction TB
        C1["one _validate"] --> C2["if (not an object) push else {<br/>email's checks, inlined<br/>age's checks, inlined"]
        C2 --> C3["build output1;<br/>if (no new Issue) loop over keys }"]
    end
```

## Interpreted

### Building it

The constructor does the per-shape work once, not on every validation:

```mermaid
flowchart TD
    NEW["new ObjectInterpretedSchema(shape)"] --> K["_shapeKeys = new Set(Object.keys(shape))"]
    NEW --> C["_shape = { ...shape }"]
    NEW --> SS["_standaloneShape = the fields<br/>whose _standalone flag is set"]
    K --> STRIP["super({ postModifiers:<br/>[unknownKeysStripModifier(_shapeKeys)] })<br/>stripping is the default first post-modifier"]
    STRIP --> STR[".strict(): _withoutModifiers(UNKNOWN_KEYS_MODIFIERS)<br/>then append unknownKeysStrictModifier"]
    STRIP --> PT[".passthrough(): _withoutModifiers(UNKNOWN_KEYS_MODIFIERS)<br/>and nothing else"]
```

Stripping, `.strict()` and `.passthrough()` each remove the other's step, found by the factory that built it, so the last one chained wins.

### Running it

`_checkType` checks that the value is a plain object, reading its prototype once, reporting `INVALID_TYPE`, `"Expected object"`, or the `{ message }` passed to `pvl.object(shape, { message })` ([ADR-0060](../adr/0060-a-factory-takes-a-trailing-message-for-its-own-check.md)), which no field's or `.strict()`'s Issue reads. Then it calls every field's own `_validate` with the field's key added to the path. Each field runs its whole [pipeline](./Interpreted-Pipeline.md) there: its pre-modifiers, its type check, its post-modifiers.

```mermaid
flowchart TD
    V["_validate(value, path)"] --> PRE["the object's pre-modifiers:<br/>.optional() .nullable()"]
    PRE --> TC{"_checkType: a non-null, non-array object<br/>whose prototype, read once,<br/>is Object.prototype or null?"}
    TC -- no --> F["return { issues: [INVALID_TYPE 'Expected object'] }"]
    TC -- yes --> LOOP["for each [key, fieldSchema] of _shape"]
    LOOP --> CHILD["result = fieldSchema._validate(input[key], [...path, key])"]
    CHILD --> CR{"result?"}
    CR -- "{ issues }" --> COL["collect them, go on<br/>with the next field"]
    CR -- "{ value: undefined } and<br/>the key isn't in the input" --> SKIP["leave the key out"]
    CR -- "{ value }" --> SET["output[key] = value"]
    COL --> LOOP
    SKIP --> LOOP
    SET --> LOOP
    LOOP -- "every field done" --> ANY{"any field failed?"}
    ANY -- yes --> FI["return { issues }<br/>no post-modifier runs"]
    ANY -- no --> UNK["copy every undeclared key<br/>onto the output too"]
    UNK --> POST["post-modifiers, in chain order"]
    POST --> UK{"unknown-keys step?"}
    UK -- "strip (default)" --> SKP["{ value: a copy with<br/>only the declared keys }"]
    UK -- ".strict()" --> SRT["an UNRECOGNIZED_KEY Issue per<br/>undeclared key, at [...path, key]"]
    UK -- ".passthrough()" --> NONE["no step: the undeclared keys stay"]
    SKP --> REST[".refine(), .transform(),<br/>reading the output"]
    SRT --> REST
    NONE --> REST
```

## Compiled

### What the compiler does

`pvl.object(shape)`'s shape is the factory's argument, so it must be an object literal written in place, or a top-level `const` of the same file holding one. `ObjectSchema.readFactoryArgument` reads each field through `readNested`, recursively, into the Schema of its own factory.

```mermaid
flowchart TD
    R["readSchema: pvl.object({ email: …, age: … }).strict()"] --> RFA["ObjectSchema.readFactoryArgument:<br/>each property → readNested"]
    RFA --> S["ObjectSchema<br/>shape: [email: StringSchema (isStandalone),<br/>age: NumberSchema (calls: [optional])]<br/>calls: [strict]"]
    S --> E["ObjectSchemaEmitter"]
    E --> BC["_emitBaseCheck:<br/>typeof value !== 'object' || value === null || Array.isArray(value)<br/>|| (Object.getPrototypeOf(value) ?? Object.prototype) !== Object.prototype"]
    E --> CP["_emitCompositeParts"]
    CP --> LOC["scope.nextCompositeLocals():<br/>input1, output1, path1"]
    CP --> DEC["declaration: const input1 = value"]
    CP --> FC["childChecks: per field,<br/>fieldSchema.emitter.emitNestedSchemaChecks<br/>reading input1['email'] at [...path1, 'email']"]
    CP --> OS["outputStatements: const output1 = {};<br/>output1['email'] = field0; …<br/>with .passthrough(): copy undeclared keys"]
    E --> PMC["_emitPostModifierChecks:<br/>keyChecks.strict (only the last unknown-keys call),<br/>.refine() from postModifierChecks"]
    E --> CS["_emitCompiledStructure:<br/>shape, with a Compiled Schema per Standalone Key"]
    BC --> FR["Frame.composeChecks"]
    LOC --> FR
    DEC --> FR
    FC --> FR
    OS --> FR
    PMC --> FR
```

There is no stripping step: the compiled output object is built from the declared fields only, so undeclared keys are never on it unless `.passthrough()` copies them.

### What the emitted code does

`pvl.compile(pvl.object({ email: pvl.string().standalone(), age: pvl.number().optional() }).strict())` compiles to this `_validate`:

<!-- prettier-ignore -->
```ts
_validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {
  const issues: PvlIssue[] = [];
  if (typeof value !== "object" || value === null || Array.isArray(value) || (Object.getPrototypeOf(value) ?? Object.prototype) !== Object.prototype) {
    issues.push({ code: "INVALID_TYPE", message: "Expected object", path: path.length > 0 ? path : undefined });
  } else {
    const path1 = path;
    const issueCountBeforeValueChildrenValidation = issues.length;
    const input1 = value as Record<string, unknown>;

    // email
    const field0 = input1["email"];
    if (typeof field0 !== "string") {
      issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path1, "email"] });
    }

    // age
    const field1 = input1["age"];
    if (!((field1 === undefined))) {
      if (typeof field1 !== "number" || Number.isNaN(field1)) {
        issues.push({ code: "INVALID_TYPE", message: "Expected number", path: [...path1, "age"] });
      }
    }

    const output1: Record<string, unknown> = {};
    output1["email"] = field0;
    if (field1 !== undefined || Object.hasOwn(input1, "age")) {
      output1["age"] = field1;
    }
    if (issues.length === issueCountBeforeValueChildrenValidation) {
      for (const key of Object.keys(input1)) {
        if (key !== "email" && key !== "age") {
          issues.push({ code: "UNRECOGNIZED_KEY", message: "Unrecognized key", path: [...path1, key] });
        }
      }
    }
    value = output1;
  }
  return issues.length > 0 ? { issues } : { value };
}
```

```mermaid
flowchart TD
    S["issues = []"] --> T{"not a plain object?"}
    T -- yes --> P1["push INVALID_TYPE"] --> RET
    T -- "no (else)" --> L["path1 = path; issueCountBeforeValueChildrenValidation = issues.length;<br/>input1 = value"]
    L --> E1{"field0 = input1.email:<br/>not a string?"}
    E1 -- yes --> PE["push INVALID_TYPE at [...path1, 'email']"] --> A1
    E1 -- no --> A1{"field1 = input1.age:<br/>=== undefined?"}
    A1 -- "yes: skip its checks" --> OUT
    A1 -- no --> A2{"not a number, or NaN?"}
    A2 -- yes --> PA["push INVALID_TYPE at [...path1, 'age']"] --> OUT
    A2 -- no --> OUT["output1 = { email: field0 };<br/>age only if defined or present"]
    OUT --> G{"issues.length === issueCountBeforeValueChildrenValidation?<br/>every field passed"}
    G -- yes --> STR["for each key of input1 not declared:<br/>push UNRECOGNIZED_KEY at [...path1, key]"]
    G -- no --> H
    STR --> H["value = output1"]
    H --> RET["return { issues } or { value }"]
```

A nested object or array field is inlined the same way, one level deeper, with its own numbered locals (`path2`, `input2`, `output2`); its value is declared with `let`, as its checks replace it with the output they built. [Compiled schema runtime](./Compiled-Schema-Runtime.md#nested-schemas) shows one.

## Undeclared keys

|                  | Interpreted                                                     | Compiled                                                                                             |
| ---------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| default (strip)  | `_checkType` keeps them, a strip post-modifier copies them away | the output is built from the declared fields only                                                    |
| `.strict()`      | a post-modifier reports each one, once every field passed       | a loop over `Object.keys(input1)` behind `issues.length === issueCountBeforeValueChildrenValidation` |
| `.passthrough()` | no step: `_checkType`'s output keeps them                       | an output statement copies each one onto `output1`                                                   |

A `.refine()` on a `.strict()` object sees the undeclared keys too, interpreted and compiled, so the compiled object copies them onto its output in that case as well.

## Standalone Keys

A field marked `.standalone()` is a [Standalone Key](./Concepts.md#standalone-key): it is in the object's `shape`, so it can be validated on its own (`user.shape.email.validate(…)`). Only Standalone Keys are in `shape`. Marking a field changes no check.

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["constructor: _standaloneShape =<br/>every field with _standalone set"] --> I2["get shape() returns it:<br/>the same field Schemas"]
    end
    subgraph Compiled
        direction TB
        C1["_emitCompiledStructure: per Standalone Key,<br/>emitStandaloneCompiledSchema"] --> C2["a class of its own, PvlCompiledSchema0_0,<br/>built once in the constructor into this.shape"]
    end
```

The compiled `user` above has, besides its `_validate`:

<!-- prettier-ignore -->
```ts
readonly shape: { readonly email: PvlSchema<string, string> & PvlStandaloneMarker };

constructor() {
  this.shape = {
    "email": (new (class PvlCompiledSchema0_0 implements PvlSchema<string, string> {
      declare readonly [PVL_SCHEMA_BRAND]: true;
      declare readonly [PVL_STANDALONE_BRAND]: true;
      readonly _standalone: boolean = true;
      …
    })() as PvlSchema<string, string> & PvlStandaloneMarker),
  };
}
```

The parent's own `_validate` still inlines the field's checks: it never calls `shape.email`. An object with no Standalone Key gets `readonly shape: {} = {};`, and a transformed object has no `shape` at all.

## Shape Methods

`.extend(shape)`, `.omit(mask)` and `.pick(mask)` build a new object schema from a changed shape, exactly as `pvl.object(newShape)` written by hand would. They are no [Modifier](./Concepts.md#modifier): they run once, where the schema is defined.

```ts
const user = pvl.object({ id: pvl.string(), name: pvl.string(), password: pvl.string() });

const publicUser = user.omit({ password: true }); // { id, name }
const summary = user.pick({ id: true }); // { id }
const admin = user.extend({ id: pvl.number(), role: pvl.literal('admin') }); // { id: number, name, password, role }
const strictAdmin = admin.strict(); // reports keys `admin`'s shape doesn't declare
```

- The new schema keeps the `{ message }` passed to `pvl.object(shape, { message })`.
- `.extend()` adds fields; a key it declares again takes the new schema and keeps its place, so the field order, the Issue order and the output's keys stay.
- `.omit()` and `.pick()` take `{ key: true }` and read the mask's keys only. A key the shape doesn't declare is a type error, and throws a `TypeError` naming the key and the method.
- They come first: once anything else is chained, a Modifier, `.strict()`, `.passthrough()` or `.standalone()`, they are gone, from the type and the schema alike, so `user.strict().extend(…)` is a type error and throws "is not a function". `pvl.object()` hands back a `ShapeableInterpretedObjectSchema`, whose `_clone` copies every later call onto `ObjectInterpretedSchema.prototype`.

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["pvl.object(shape): ShapeableInterpretedObjectSchema"] --> I2[".extend / .omit / .pick:<br/>new ShapeableInterpretedObjectSchema(newShape)"]
        I2 --> I3["any other call: a clone on<br/>ObjectInterpretedSchema.prototype"]
    end
    subgraph Compiled
        direction TB
        C1["readSchema: the Shape Methods<br/>chained first, the rest of the chain"] --> C2["ObjectSchema.readFactoryArgument:<br/>the shape, each Shape Method folded in"]
        C2 --> C3["ObjectSchemaEmitter sees the final shape only"]
    end
```

The compiler applies them to the shape it reads, so a derived schema compiles to exactly what `pvl.object(finalShape)` compiles to. Their argument must read statically as a factory's does: an object literal, or a `const` holding one, imported from another file too. `.extend(makeShape())` is `COMPILE_ARGUMENT_UNRESOLVABLE`, a mask key the shape doesn't declare `SHAPE_METHOD_UNKNOWN_KEY`, and a Shape Method after another call `UNSUPPORTED_SCHEMA`.

## Local Modifiers

| Method                  | Issue code         | Default message    | What it does                                     |
| ----------------------- | ------------------ | ------------------ | ------------------------------------------------ |
| `.strict({ message }?)` | `UNRECOGNIZED_KEY` | `Unrecognized key` | Reports each undeclared key, at `[...path, key]` |
| `.passthrough()`        | none               | none               | Keeps undeclared keys on the output              |

## Source

- [`objectInterpretedSchema.ts`](../../packages/schema/src/schemas/objectInterpretedSchema.ts): `ObjectInterpretedSchema`, the unknown-key modifiers
- [`shapeableInterpretedObjectSchema.ts`](../../packages/schema/src/schemas/shapeableInterpretedObjectSchema.ts): `ShapeableInterpretedObjectSchema`, the Shape Methods
- [`schemas/objectSchema.ts`](../../packages/compiler/src/schemas/objectSchema.ts): `ObjectSchema`
- [`emitters/objectSchemaEmitter.ts`](../../packages/compiler/src/emitters/objectSchemaEmitter.ts): `ObjectSchemaEmitter`
- [`emitters/frame.ts`](../../packages/compiler/src/emitters/frame.ts): `composeCompositeStatements`

Further reading: [schema-types.md](../specification/schema/schema-types.md), [standalone-keys.md](../specification/standalone-keys.md), [ADR-0007](../adr/0007-object-strips-unknown-keys-by-default.md), [ADR-0012](../adr/0012-composite-schemas-collect-every-issue.md), [ADR-0036](../adr/0036-standalone-keys-are-reinstated-and-shape-and-element-survive-every-call-but-transform.md), [ADR-0057](../adr/0057-shape-methods-build-a-new-object-schema-and-come-first-in-the-chain.md).
