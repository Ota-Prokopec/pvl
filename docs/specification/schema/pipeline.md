# The Modifier pipeline

How a `@pcvl/schema` schema is built and how it runs. Read this before you add or change a Modifier, or touch `src/schemas/interpretedSchema.ts` or `src/schemas/chainableInterpretedSchema.ts`. [`GLOSSARY.md`](../../../GLOSSARY.md) defines the terms.

## `InterpretedSchema` and `ChainableInterpretedSchema`: two abstract classes, one per file

[ADR-0020](../../adr/0020-schema-class-owns-the-pipeline-and-compile-returns-a-plain-schema.md) splits the base into two classes. Both implement the `Schema` type (`src/schemas/schema.ts`), which fields, elements, union members and `pvl.compile()`'s argument are typed as, and which `.transform()` and `pvl.compile()` return. A Compiled Schema implements that type too, without either class ([ADR-0029](../../adr/0029-a-compiled-schema-is-a-class-expression-implementing-the-schema-type.md)).

- **`InterpretedSchema<Input, Output>`** (`src/schemas/interpretedSchema.ts`) is everything a schema needs to validate, with no Modifier on it: the two ordered `Modifier` arrays and the constructor that starts them empty, `validate()`, `"~standard"`, `_validate` with the runners that execute both arrays, the abstract `_checkType` and `_pickBaseCheckMessage`, which every `_checkType` takes its Issue's message from, so its factory's `{ message }` replaces the default in one place ([ADR-0060](../../adr/0060-a-factory-takes-a-trailing-message-for-its-own-check.md)), and every internal method a Modifier is built with (`_clone`, `_withPreModifier`, `_withPostModifier`, `_withoutModifier`). It `declare`s the `Schema` type's brand, which a Standard Schema from another library lacks ([ADR-0018](../../adr/0018-composite-fields-are-pvl-schemas-only.md)).
- **`ChainableInterpretedSchema<Input, Output>`** (`src/schemas/chainableInterpretedSchema.ts`) extends `InterpretedSchema` with the five Shared Modifiers and nothing else: `.optional()`, `.nullable()`, `.default(value)`, `.refine(predicate, options?)`, `.transform(fn)`. Anything that is not a Shared Modifier goes into `InterpretedSchema`.

Every primitive and composite class (`StringInterpretedSchema`, `NumberInterpretedSchema`, `BooleanInterpretedSchema`, `BigintInterpretedSchema`, `SymbolInterpretedSchema`, `DateInterpretedSchema`, `FunctionInterpretedSchema`, `RegexpInterpretedSchema`, `InstanceInterpretedSchema`, `NeverInterpretedSchema`, `AnyInterpretedSchema`, `ObjectInterpretedSchema`, `ArrayInterpretedSchema`, `UnionInterpretedSchema`, `LiteralInterpretedSchema`, `EnumInterpretedSchema`) extends `ChainableInterpretedSchema`. A concrete subclass adds only its constructor, its `_checkType` (the type guard, plus every child on a composite; `pvl.any()`'s hands every value back), and its Local Modifiers, `.coerce()` included on the four primitives, `literal` and `date` ([ADR-0041](../../adr/0041-coerce-is-a-local-modifier-of-the-primitives-and-literal.md)), built on the inherited `protected` helpers. It never adds a second copy of `"~standard"`, of a Shared Modifier or of the pipeline.

## Chained-instance-method API and the pipeline

Every Modifier is a method on the instance returning a schema, not a wrapping function or static combinator — `pvl.string().min(3).optional()`, not `pvl.optional(pvl.string().min(3))` ([ADR-0006](../../adr/0006-chained-instance-method-api-via-shared-base-schema-class.md)). Every class keeps its own type through every Modifier, primitives included, via its type-only `'~kind'` and `RetypedSchema<this, Input, Output>`; `.transform()` is the one exception (see [Transformation](#transformation)).

Each Modifier method builds one `Modifier` value (`src/modifiers/modifiers.ts`) and appends it, on a clone, to one of two arrays through `_withPreModifier`/`_withPostModifier`:

| Modifier                                                             | Array                  | Tags                                              |
| -------------------------------------------------------------------- | ---------------------- | ------------------------------------------------- |
| `.optional()`, `.nullable()`                                         | pre                    | `SHORT_CIRCUIT`                                   |
| `.coerce()`                                                          | pre                    | none                                              |
| `.default()`                                                         | pre                    | none                                              |
| Constraints (`.min()`, `.max()`, `.length()`, `.int()`), `.refine()` | post                   | none                                              |
| `object`'s `.strict()`                                               | post                   | none                                              |
| `.transform()`                                                       | post (always the last) | `REQUIRES_ALL_PASSED`, `RUNS_AFTER_SHORT_CIRCUIT` |

`_validate(value, path)` runs the pre-modifiers in chain order, then `_checkType`, then the post-modifiers in chain order, collecting every `Issue` ([ADR-0010](../../adr/0010-modifiers-run-in-chain-order-around-the-type-check.md) holds the six exact steps). An untagged `fn` result reads as: `null` continue, `{ issues }` collect and continue, `{ value }` replace and continue. The tags are the only departures: `SHORT_CIRCUIT` accepts the value and skips everything but `RUNS_AFTER_SHORT_CIRCUIT` steps; `REQUIRES_ALL_PASSED` skips a step once anything failed. A failed `_checkType` returns at once, so no post-modifier ever sees a wrongly typed value. A `fn` gets only `(value, path)`: a schema type whose post-modifier needs more than the current value keeps it itself (`object`, in [schema-types.md](./schema-types.md)).

```ts
pvl.string().min(1).max(100).optional();
pvl.number().int().nullable();
pvl.object({ name: pvl.string() }).strict();
pvl.object({ extra: pvl.string() }).passthrough();
```

- **One `Modifier` type for every Modifier.** A Modifier is a method that builds a `Modifier` literal and calls `_withPreModifier` (before the type check) or `_withPostModifier` (after it). Tag it with `MODIFIER_TAG` only where its behaviour departs from the default reading of its result, and give it a `shape` (the factory that built it) only where a later Modifier must remove it through `_withoutModifier`.

## Custom messages on every check that reports an `Issue`

A trailing `{ message }` (`CheckOptions`) replaces the default message of one check: a factory's own check, after the factory's static arguments ([ADR-0060](../../adr/0060-a-factory-takes-a-trailing-message-for-its-own-check.md)), or a Modifier that reports an `Issue` of its own — the Constraints, `.refine()` and `object`'s `.strict()`. It replaces only that check's message, the Issue keeps its code, and an empty one falls back to `common.empty`. It is the only custom-message mechanism; there is no global error map in v1. Every factory but `pvl.any()`, which has no check of its own, takes one; `pvl.date()`'s replaces both its own checks' messages. A composite's replaces only its own check's message, never a field's, an element's, an item's, a key's, a value's or a member's: a failing union with a message still reports `INVALID_UNION`, now with that message, then every member's rejection ([ADR-0012](../../adr/0012-composite-schemas-collect-every-issue.md)). Every default message is a fixed text naming no configured value: `.min(3)` reports "String is too short" ([ADR-0058](../../adr/0058-default-messages-name-no-configured-value-and-compile-to-plain-literals.md)).

```ts
pvl.string({ message: 'must be text' }).min(3, { message: 'must be at least 3 characters' });
pvl.enum(['ADMIN', 'USER'], { message: i18n.t('form.role.invalid') }); // any string, a translation included
pvl.number().refine((value) => value % 2 === 0, { message: 'must be even' });
pvl.object({ name: pvl.string() }).strict({ message: 'no extra keys' });
```

## Refinements, Transforms, Coercion

All three are supported in v1 (`GLOSSARY.md` has the precise distinction), and each runs where it is chained:

- **Refinement**: predicates, `(data) => boolean` or a type predicate `(data) => data is T`, attached via `.refine(predicate, options?)`, a post-modifier. Never change the value; a failing Refinement produces a `CUSTOM` `Issue`, never throws, and does not stop the post-modifiers after it. Skipped for a value `.optional()`/`.nullable()` short-circuited. A type predicate, written out or inferred by TypeScript, narrows the Output (not the Input) to its type, plus the `null`/`undefined` a short-circuit lets past it ([ADR-0051](../../adr/0051-refine-narrows-the-output-to-its-type-predicates-type.md)).
- **Coercion**: opt-in conversion of the raw input via `.coerce()`, a pre-modifier replacing the value **before** the type check, so a coerced value is checked like any other and a coercion never produces an `Issue` of its own. Its position against `.optional()`/`.nullable()` matters: `pvl.string().coerce().optional()` turns `undefined` into `'undefined'`, `pvl.string().optional().coerce()` keeps it. A Local Modifier of the four primitives and `literal`, each calling `_withPreModifier` with its own conversion from `src/coercions.ts`: `object`, `array`, `union` and `enum` have no single target type, so they have no `.coerce()`.
- **Transform**: see [Transformation](#transformation) below.

`.default(value)` is shaped like a Coercion: an untagged pre-modifier replacing `undefined`, an omitted object key included, with `value`, which is then validated like any input, by every post-modifier wherever it was chained ([ADR-0053](../../adr/0053-default-is-a-pre-modifier-that-replaces-undefined-and-the-value-is-then-validated.md)). It makes the Input `Input | undefined` and leaves the Output as it was, so a defaulted object field is an optional input key and a required output key. Chain order decides how it combines with `.optional()`, `.nullable()` and `.coerce()`: `pvl.string().optional().default('x')` accepts `undefined` before the default sees it.

## Transformation

`.transform(fn)` converts an accepted value into a different `Output`. It ends the chain: it returns a plain `Schema<Input, ReturnType<fn>>` (`validate()`, `~standard` and `.standalone()`, without an object's `shape` or an array's `element`), so every other Modifier is chained before it ([ADR-0016](../../adr/0016-transform-and-compile-end-the-modifier-chain.md), [ADR-0036](../../adr/0036-standalone-keys-are-reinstated-and-shape-and-element-survive-every-call-but-transform.md)). It is therefore always the last post-modifier, and the last thing to run: tagged `REQUIRES_ALL_PASSED`, it runs only if nothing failed, and tagged `RUNS_AFTER_SHORT_CIRCUIT`, it still runs after `.optional()`/`.nullable()` accepted the value — so `fn`'s parameter type includes `undefined`/`null` once those are chained.
