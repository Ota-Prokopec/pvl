# Instance schema

`pvl.instance(Class)` accepts a value whose prototype chain holds `Class.prototype`, `value instanceof Class`: an instance of your own class or a subclass, an `Error`, a typed array, an `ArrayBuffer`, a `URL`, a `Blob`. It hands back the same value. Anything else fails `INVALID_TYPE` "Expected an instance of the expected class". `Class` may be abstract, and the Input and Output are `InstanceType<Class>`.

```ts
class User {
  constructor(readonly name: string) {}
}

const owner = pvl.instance(User);

owner.validate(new User('ada')); // { value: <the same User> }
owner.validate({ name: 'ada' }); // { issues: [{ code: 'INVALID_TYPE', message: 'Expected an instance of the expected class' }] }
```

## What `instanceof` means

The check is JavaScript's own `instanceof`, with its limits:

- **It is realm-specific.** A value built in another realm (an iframe, a `node:vm` context) has that realm's prototypes, so `pvl.instance(Error)` rejects an `Error` from an iframe. `pvl.date()`, `pvl.set()`, `pvl.map()` and `pvl.regexp()` recognise their values from any realm; reach for them where they fit.
- **A class can change it.** A static `Symbol.hasInstance` method decides `instanceof` in place of the prototype chain, so `pvl.instance(Class)` accepts whatever it says.
- **A detached `ArrayBuffer` passes, and so does a typed array over one.** Transferring a buffer (`structuredClone(buffer, { transfer: [buffer] })`, `postMessage`) leaves it an `ArrayBuffer` of length 0. Reject one with a refinement: `pvl.instance(ArrayBuffer).refine((buffer) => !buffer.detached)`, or `pvl.instance(Uint8Array).refine((array) => !array.buffer.detached)` for a typed array. `.detached` needs TypeScript's `lib` set to `es2024` or later, and a runtime that has it, as Node 22, which this repo requires, does.

The default message names no class, as no default message names a configured value ([ADR-0057](../adr/0057-default-messages-name-no-configured-value-and-compile-to-plain-literals.md)).

## At a glance

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["InstanceInterpretedSchema<br/>holding Class"] --> I2["_checkType:<br/>value instanceof Class"]
    end
    subgraph Compiled
        direction TB
        C1["constructor(readonly arg0: Class)"] --> C2["if (!(value instanceof this.arg0)) push"]
    end
```

## Interpreted

`InstanceInterpretedSchema` runs the [interpreted pipeline](./Interpreted-Pipeline.md). Its own part:

- **`_checkType`**: `!(value instanceof Class)` reports `INVALID_TYPE`, `"Expected an instance of the expected class"`; a `{ message }` passed to the factory after the class replaces that message and keeps the code ([ADR-0059](../adr/0059-a-factory-takes-a-trailing-message-for-its-own-check.md)). An instance comes out as itself.

It has no Constraint and no `.coerce()`.

```mermaid
flowchart TD
    V["_validate(value, path)"] --> PRE["pre-modifiers:<br/>.optional() .nullable() .default()"]
    PRE --> TC{"_checkType:<br/>value instanceof Class?"}
    TC -- no --> F["return { issues: [INVALID_TYPE 'Expected an instance of the expected class'] }"]
    TC -- yes --> POST["post-modifiers: .refine() .transform()"]
    POST --> END{"any Issue?"}
    END -- yes --> RI["{ issues }"]
    END -- no --> RV["{ value }"]
```

## Compiled

### What the compiler does

`readSchema` reads `pvl.instance(Class)` into an `InstanceSchema`. A class is never a literal, so `Class` is a [Runtime Argument](./Concepts.md#runtime-argument), the one passed to a factory rather than a method: the Compiled Schema's constructor takes it, evaluated once where it is written, and the check reads it off the instance (`this.arg0`). Its type is a constructor of a type parameter the Compiled Schema is generic in, `abstract new (...args: never) => TArg0Instance`, so TypeScript infers the instance type from the class, an abstract one included. Written in an Imported Schema's file, it is `RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA`, as any Runtime Argument there is.

```mermaid
flowchart TD
    R["readSchema: pvl.instance(Error)"] --> S["InstanceSchema<br/>classArgument: Runtime Argument Error"]
    S --> E["InstanceSchemaEmitter"]
    E --> BC["_emitBaseCheck:<br/>!(value instanceof this.arg0)"]
    BC --> FR["Frame.composeChecks"]
```

### What the emitted code does

`pvl.compile(pvl.instance(Error))` compiles to:

<!-- prettier-ignore -->
```ts
export const failure = (<TArg0Instance = unknown,>(arg0: abstract new (...args: never) => TArg0Instance): PvlSchema<TArg0Instance, TArg0Instance> => new (class PvlCompiledSchema0 implements PvlSchema<TArg0Instance, TArg0Instance> {
  …
  constructor(readonly arg0: abstract new (...args: never) => TArg0Instance) {}
  …
  _validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {
    const issues: PvlIssue[] = [];
    if (!(value instanceof this.arg0)) {
      issues.push({ code: "INVALID_TYPE", message: "Expected an instance of the expected class", path: path.length > 0 ? path : undefined });
    }
    return issues.length > 0 ? { issues } : { value };
  }
  …
})(arg0))(Error);
```

Its message is the `DEFAULT_MESSAGES.instanceSchema.type` text the interpreted Schema reports, written in as text.

```mermaid
flowchart TD
    S["issues = []"] --> T{"!(value instanceof this.arg0)?"}
    T -- yes --> P1["push INVALID_TYPE<br/>'Expected an instance of the expected class'"] --> RET
    T -- no --> RET["return { issues } or { value }"]
```

## Source

- [`instanceInterpretedSchema.ts`](../../packages/schema/src/schemas/instanceInterpretedSchema.ts): `InstanceInterpretedSchema`
- [`defaultMessages.json`](../../packages/schema/src/defaultMessages.json): `instanceSchema`, its default message
- [`schemas/instanceSchema.ts`](../../packages/compiler/src/schemas/instanceSchema.ts): `InstanceSchema`
- [`emitters/instanceSchemaEmitter.ts`](../../packages/compiler/src/emitters/instanceSchemaEmitter.ts): `InstanceSchemaEmitter`

Further reading: [schema-types.md](../specification/schema/schema-types.md), [ADR-0030](../adr/0030-a-method-argument-the-compiler-cant-read-is-a-runtime-argument-evaluated-once-where-it-is-written.md).
