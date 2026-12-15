# Function schema

`pvl.function()` accepts any callable value, `typeof value === "function"`: an arrow, a bound, an async or a generator function, a class, a Proxy of a function, and a function from another realm. It hands back the same function. Anything else fails `INVALID_TYPE` "Expected function". Its arguments and return value aren't validated, so its Input and Output are `(...args: unknown[]) => unknown`: you can call the validated value, and TypeScript makes you check what it returns.

```ts
const onChange = pvl.function();

onChange.validate((value: string) => value); // { value: <the same function> }
onChange.validate('handler'); // { issues: [{ code: 'INVALID_TYPE', message: 'Expected function' }] }
```

Bound the number of parameters it declares with `.min()`, `.max()` and `.length()`:

```ts
const reducer = pvl.function().min(2);

reducer.validate((sum: number, item: number) => sum + item); // { value: <the same function> }
reducer.validate(() => 0);
// { issues: [{ code: 'TOO_SMALL', message: 'Function declares too few parameters' }] }
```

## What the parameter count is

The Constraints read `fn.length`, the count JavaScript itself declares, which isn't always the number of parameters you wrote:

- A rest parameter isn't counted: `((...args) => {}).length` is `0`.
- Nothing from the first parameter with a default onwards is counted: `((a, b = 1, c) => {}).length` is `1`.
- A function can override it, as `length` is a configurable property: `Object.defineProperty(fn, 'length', { value: 3 })`.
- A bound function's count is its target's, less the arguments bound.

So `((a, b = 1, ...rest) => {})` counts as 1, and `pvl.function().length(1)` accepts it.

## At a glance

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["FunctionInterpretedSchema<br/>.min() .max() .length()"] --> I2["_checkType:<br/>typeof value === 'function'"]
    end
    subgraph Compiled
        direction TB
        C1["one _validate"] --> C2["if (typeof value !== 'function') push<br/>else { value.length checks }"]
    end
```

## Interpreted

`FunctionInterpretedSchema` runs the [interpreted pipeline](./Interpreted-Pipeline.md). Its own part:

- **`_checkType`**: `typeof value !== 'function'` reports `INVALID_TYPE`, `"Expected function"`; a `{ message }` passed to the factory replaces that message and keeps the code ([ADR-0059](../adr/0059-a-factory-takes-a-trailing-message-for-its-own-check.md)), and a Constraint keeps its own. A function comes out as itself.
- **`.min()`, `.max()`, `.length()`**, post-modifiers, compare `value.length` with their count, inclusively for the bounds, each reporting its own Issue, in chain order.

It has no `.coerce()`: nothing converts to a function.

```mermaid
flowchart TD
    V["_validate(value, path)"] --> PRE["pre-modifiers:<br/>.optional() .nullable() .default()"]
    PRE --> TC{"_checkType:<br/>typeof value === 'function'?"}
    TC -- no --> F["return { issues: [INVALID_TYPE 'Expected function'] }"]
    TC -- yes --> POST["post-modifiers: .min() .max() .length() .refine() .transform()"]
    POST --> END{"any Issue?"}
    END -- yes --> RI["{ issues }"]
    END -- no --> RV["{ value }"]
```

## Compiled

### What the compiler does

`readSchema` reads `pvl.function()` into a `FunctionSchema`. `FunctionSchemaEmitter` holds `.min()`, `.max()` and `.length()` in its `postModifierSteps` table, beside the Shared Modifiers it inherits. A count that isn't a literal written in place is a [Runtime Argument](./Concepts.md#runtime-argument), passed to the Compiled Schema's constructor and read off the instance (`this.arg0`), its default message built once there.

```mermaid
flowchart TD
    R["readSchema: pvl.function().min(1).max(2)"] --> S["FunctionSchema<br/>calls: [min, max]"]
    S --> E["FunctionSchemaEmitter"]
    E --> BC["_emitBaseCheck:<br/>typeof value !== 'function'"]
    E --> PMC["postModifierSteps.min / .max:<br/>value.length < 1, value.length > 2"]
    BC --> FR["Frame.composeChecks"]
    PMC --> FR
```

### What the emitted code does

`pvl.compile(pvl.function().min(1).max(2, { message: 'too many' }))` compiles to:

<!-- prettier-ignore -->
```ts
_validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {
  const issues: PvlIssue[] = [];
  if (typeof value !== "function") {
    issues.push({ code: "INVALID_TYPE", message: "Expected function", path: path.length > 0 ? path : undefined });
  } else {
    if (value.length < 1) {
      issues.push({ code: "TOO_SMALL", message: "Function declares too few parameters", path: path.length > 0 ? path : undefined });
    }
    if (value.length > 2) {
      issues.push({ code: "TOO_BIG", message: "too many", path: path.length > 0 ? path : undefined });
    }
  }
  return issues.length > 0 ? { issues } : { value };
}
```

Its Input and Output are spelled `((...args: unknown[]) => unknown)`, parenthesised, so a Modifier widening them adds `| undefined` to the function type rather than to its return type.

```mermaid
flowchart TD
    S["issues = []"] --> T{"typeof value !== 'function'?"}
    T -- yes --> P1["push INVALID_TYPE"] --> RET
    T -- "no (else)" --> A{"value.length < 1?"}
    A -- yes --> P2["push TOO_SMALL"] --> B
    A -- no --> B{"value.length > 2?"}
    B -- yes --> P3["push TOO_BIG 'too many'"] --> RET
    B -- no --> RET["return { issues } or { value }"]
```

## Local Modifiers

| Method                     | Issue code       | Default message                                    | Interpreted passes when | Compiled fails when  |
| -------------------------- | ---------------- | -------------------------------------------------- | ----------------------- | -------------------- |
| `.min(n, { message }?)`    | `TOO_SMALL`      | `Function declares too few parameters`             | `value.length >= n`     | `value.length < n`   |
| `.max(n, { message }?)`    | `TOO_BIG`        | `Function declares too many parameters`            | `value.length <= n`     | `value.length > n`   |
| `.length(n, { message }?)` | `INVALID_LENGTH` | `Function declares the wrong number of parameters` | `value.length === n`    | `value.length !== n` |

## Source

- [`functionInterpretedSchema.ts`](../../packages/schema/src/schemas/functionInterpretedSchema.ts): `FunctionInterpretedSchema`
- [`defaultMessages.json`](../../packages/schema/src/defaultMessages.json): `functionSchema`, its default messages
- [`schemas/functionSchema.ts`](../../packages/compiler/src/schemas/functionSchema.ts): `FunctionSchema`
- [`emitters/functionSchemaEmitter.ts`](../../packages/compiler/src/emitters/functionSchemaEmitter.ts): `FunctionSchemaEmitter`

Further reading: [schema-types.md](../specification/schema/schema-types.md).
