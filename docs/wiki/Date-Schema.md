# Date schema

`pvl.date()` accepts a valid `Date`, from any realm (an iframe, `vm`), and hands back the same instance, never a clone. A Date is recognised by its internal time value (its `[[DateValue]]` slot), read with `Date.prototype.getTime` called on the value, never by its prototype or `Symbol.toStringTag`. So a Proxy of a Date, a duck-typed object and an object inheriting from `Date.prototype` all fail `INVALID_TYPE` "Expected date". An invalid Date (`new Date('x')`, whose time value is `NaN`) fails `INVALID_VALUE` "Invalid date", so you can tell "not a Date" from "a broken Date".

```ts
const createdAt = pvl.date();

createdAt.validate(new Date(0)); // { value: <the same Date> }
createdAt.validate('1970-01-01'); // { issues: [{ code: 'INVALID_TYPE', message: 'Expected date' }] }
createdAt.validate(new Date('x')); // { issues: [{ code: 'INVALID_VALUE', message: 'Invalid date' }] }
```

Bound it with `.min()`, `.max()` and `.exact()`. Each takes a `Date`, compares time values inclusively, and names its bound with `toISOString()` in its default message. Accept a JSON timestamp with `.coerce()`:

```ts
const booking = pvl.date().coerce().min(new Date('2027-01-01'));

booking.validate('2027-03-01T10:00:00.000Z'); // { value: 2027-03-01T10:00:00.000Z }
booking.validate('2026-12-14T00:00:00.000Z');
// { issues: [{ code: 'TOO_SMALL', message: 'Date must be greater than or equal to 2027-01-01T00:00:00.000Z' }] }
```

## At a glance

```mermaid
flowchart LR
    subgraph Interpreted
        direction TB
        I1["DateInterpretedSchema<br/>.min() .max() .exact() .coerce()"] --> I2["_checkType:<br/>Date.prototype.getTime.call(value)<br/>throws? NaN?"]
    end
    subgraph Compiled
        direction TB
        C1["one _validate"] --> C2["try { time = getTime.call(value) }<br/>if (time === undefined) push<br/>else if (Number.isNaN(time)) push<br/>else { Constraints }"]
    end
```

## Interpreted

`DateInterpretedSchema` runs the [interpreted pipeline](./Interpreted-Pipeline.md). Its own part:

- **`_checkType`**: calls `Date.prototype.getTime` on the value inside a `try`. A throw (no `[[DateValue]]` slot) reports `INVALID_TYPE`, `"Expected date"`. A `NaN` time value reports `INVALID_VALUE`, `"Invalid date"`. A valid Date comes out as itself.
- **`.coerce()`**, a pre-modifier, turns a `string` or a `number` into `new Date(value)` and leaves every other value alone, a Date included. An unparseable string becomes an invalid Date, which `_checkType` rejects with `INVALID_VALUE`.
- **`.min()`, `.max()`, `.exact()`**, post-modifiers, compare `value.getTime()` with the bound's `getTime()`. Each reads its bound when it validates, and builds its default message from the bound's `toISOString()` only when it reports an Issue.

```mermaid
flowchart TD
    V["_validate(value, path)"] --> PRE["pre-modifiers:<br/>.optional() .nullable() .default() .coerce()"]
    PRE --> TC{"_checkType:<br/>Date.prototype.getTime.call(value)"}
    TC -- throws --> F1["return { issues: [INVALID_TYPE 'Expected date'] }"]
    TC -- NaN --> F2["return { issues: [INVALID_VALUE 'Invalid date'] }"]
    TC -- "a time value" --> POST["post-modifiers: .min() .max() .exact() .refine() .transform()"]
    POST --> END{"any Issue?"}
    END -- yes --> RI["{ issues }"]
    END -- no --> RV["{ value }"]
```

## Compiled

### What the compiler does

`readSchema` reads `pvl.date()` into a `DateSchema`. `DateSchemaEmitter` holds `.coerce()` in its `preModifierSteps` table and `.min()`, `.max()` and `.exact()` in its `postModifierSteps` table, beside the Shared Modifiers it inherits. A Date argument is never a literal, so every bound is a [Runtime Argument](./Concepts.md#runtime-argument), passed to the Compiled Schema's constructor and read off the instance (`this.arg0`).

```mermaid
flowchart TD
    R["readSchema: pvl.date().coerce().min(new Date(0))"] --> S["DateSchema<br/>calls: [coerce, min]"]
    S --> E["DateSchemaEmitter"]
    E --> CO["preModifierSteps.coerce:<br/>if (typeof value === 'string' || typeof value === 'number')<br/>value = new Date(value)"]
    E --> BC["_emitBaseCheck:<br/>let time0; try { time0 = getTime.call(value) } catch {}"]
    E --> PMC["postModifierSteps.min:<br/>if (!((value as Date).getTime() >= this.arg0.getTime()))"]
    CO --> FR["Frame.composeChecks"]
    BC --> FR
    PMC --> FR
```

### What the emitted code does

`pvl.compile(pvl.date().coerce().min(new Date(0)).exact(new Date(1), { message: 'not then' }))` compiles to:

<!-- prettier-ignore -->
```ts
_validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {
  const issues: PvlIssue[] = [];
  if (typeof value === "string" || typeof value === "number") {
    value = new Date(value);
  }
  let time0: number | undefined;
  try {
    time0 = Date.prototype.getTime.call(value);
  } catch {
    // No [[DateValue]] slot.
  }
  if (time0 === undefined) {
    issues.push({ code: "INVALID_TYPE", message: "Expected date", path: path.length > 0 ? path : undefined });
  } else if (Number.isNaN(time0)) {
    issues.push({ code: "INVALID_VALUE", message: "Invalid date", path: path.length > 0 ? path : undefined });
  } else {
    if (!((value as Date).getTime() >= this.arg0.getTime())) {
      issues.push({ code: "TOO_SMALL", message: `Date must be greater than or equal to ${this.arg0.toISOString()}`, path: path.length > 0 ? path : undefined });
    }
    if (!((value as Date).getTime() === this.arg1.getTime())) {
      issues.push({ code: "INVALID_VALUE", message: "not then", path: path.length > 0 ? path : undefined });
    }
  }
  return issues.length > 0 ? { issues } : { value };
}
```

The slot check is inlined, as the emitted code imports nothing at runtime. Its time value is read into a local `Scope` names (`time0`, `time1`), unique in its Compiled Schema, in a `try` rather than an IIFE, so a check allocates no closure (`emitSlotCheck`). A Constraint's default message is a template literal around the bound's `toISOString()`, built when the Issue is reported, as the interpreted path builds it, rather than once in the constructor as a number's is: a Date is mutable, so a bound moved after the Schema was built is named as it now is.

```mermaid
flowchart TD
    S["issues = []"] --> C["string or number? value = new Date(value)"]
    C --> T{"getTime.call(value) threw?"}
    T -- yes --> P1["push INVALID_TYPE"]
    T -- no --> N{"NaN?"}
    N -- yes --> P2["push INVALID_VALUE 'Invalid date'"]
    N -- "no (else)" --> A{"not time >= this.arg0.getTime()?"}
    A -- yes --> P3["push TOO_SMALL"] --> B
    A -- no --> B{"not time === this.arg1.getTime()?"}
    B -- yes --> P4["push INVALID_VALUE 'not then'"] --> RET
    B -- no --> RET
    P1 --> RET["return { issues } or { value }"]
    P2 --> RET
```

## Local Modifiers

| Method                    | Issue code      | Default message                                    | Interpreted passes when             | Compiled fails when                  |
| ------------------------- | --------------- | -------------------------------------------------- | ----------------------------------- | ------------------------------------ |
| `.min(d, { message }?)`   | `TOO_SMALL`     | `Date must be greater than or equal to <d in ISO>` | `value.getTime() >= d.getTime()`    | `!(value.getTime() >= d.getTime())`  |
| `.max(d, { message }?)`   | `TOO_BIG`       | `Date must be less than or equal to <d in ISO>`    | `value.getTime() <= d.getTime()`    | `!(value.getTime() <= d.getTime())`  |
| `.exact(d, { message }?)` | `INVALID_VALUE` | `Date must be exactly <d in ISO>`                  | `value.getTime() === d.getTime()`   | `!(value.getTime() === d.getTime())` |
| `.coerce()`               | none            | none                                               | converts a string or a number first | converts a string or a number first  |

A bound must be a valid Date. The compiled check negates the interpreted comparison rather than inverting it, so an invalid bound's `NaN` fails every Date on both paths, and its `toISOString()` then throws a `RangeError` when the Issue is reported, interpreted and compiled alike.

## Source

- [`dateInterpretedSchema.ts`](../../packages/schema/src/schemas/dateInterpretedSchema.ts): `DateInterpretedSchema`, `DATE_SCHEMA_ISSUE_MESSAGE`
- [`coercions.ts`](../../packages/schema/src/coercions.ts): `coerceToDate`
- [`schemas/dateSchema.ts`](../../packages/compiler/src/schemas/dateSchema.ts): `DateSchema`
- [`emitters/dateSchemaEmitter.ts`](../../packages/compiler/src/emitters/dateSchemaEmitter.ts): `DateSchemaEmitter`
- [`emitters/utils/coercions.ts`](../../packages/compiler/src/emitters/utils/coercions.ts): `emitCoerceToDate`

Further reading: [schema-types.md](../specification/schema/schema-types.md), [ADR-0041](../adr/0041-coerce-is-a-local-modifier-of-the-primitives-and-literal.md).
