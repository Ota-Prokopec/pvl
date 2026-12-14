# `pvl.any()` is typed `unknown` despite its name, and has no base check

**`pvl.any()` accepts every value: it has no base check, so its `_checkType` hands the value back and its Emitter's `_emitBaseCheck` returns `undefined`. Its Input and Output are `unknown`, never TypeScript's `any`. A `.refine()` whose predicate is a type predicate narrows the Output to its type ([ADR-0051](./0051-refine-narrows-the-output-to-its-type-predicates-type.md)) plus `null | undefined`, so `pvl.any().refine((value): value is User => …)` outputs `User | null | undefined`.** Spec: #244.

```ts
pvl.any().validate(Symbol('id')); // { value: Symbol(id) }, typed unknown
const user = pvl.any().refine((value): value is User => isUser(value)); // Output: User | null | undefined
pvl.object({ id: pvl.number(), payload: pvl.any() }); // payload is left unvalidated
```

## Why

The name says what the Schema accepts, not what it types. An Output of `any` would switch off the type checking of everything the validated value reaches, the opposite of what a validation library is for. `unknown` makes a user narrow the value before using it, which `.refine()` with a type predicate already does, so the escape hatch stays typed end to end. Zod and Valibot type their `any()` as `any` and add a separate `unknown()`; one Schema typed `unknown` covers both without a second Pvl Factory.

With no base check there is nothing for `.coerce()` to convert to, so it has none ([ADR-0041](./0041-coerce-is-a-local-modifier-of-the-primitives-and-literal.md)), and no Constraint.

## Consequences

- `SchemaParts.baseCheck` and `SchemaEmitter._emitBaseCheck`'s return admit `undefined`. The Frame then writes the post-modifiers' checks on their own instead of in an `else`, leaves out a pre-modifier's guard around nothing, and drops the empty line, so `pvl.compile(pvl.any())`'s `_validate` holds no check at all.
- A `.refine()` runs on every value that no pre-modifier short-circuited, `null` and `undefined` included, since there is no type check before it.
- `.optional()` and `.nullable()` change no type (`unknown | undefined` is `unknown`) and accept nothing new, but they still short-circuit, so a later `.refine()` skips `undefined` or `null` and the short-circuited value comes out. An `unknown` Output can't show that they were chained, so a narrowing `.refine()` on it keeps both: `RefinedOutput` adds `null | undefined` whenever `unknown extends Output`, and the compiler spells `TArg0Refined | null | undefined` for a Schema whose factory spells `unknown`. Without a short-circuit the predicate rejects `null` and `undefined` itself, so the Output is then wider than the truth, never narrower. A second `.refine()` sees `null | undefined` too, so its predicate must accept them.
- `AnySchemaEmitter` spells its factory's types `unknown`, not the factory's name.

## Considered options

- **Narrow a `.refine()` on an `unknown` Output to the predicate's type alone.** Rejected: `pvl.any().optional().refine(isUser)` would type its Output `User` and hand back `undefined`.
- **Carry the short-circuited `null`/`undefined` in a third type parameter of `AnyInterpretedSchema`.** Rejected: every Retyped Schema and the compiler's spelled types would have to carry it too, for a Schema meant as an escape hatch.

- **Type it `any`, as Zod and Valibot do.** Rejected: an untyped Output leaks into every use of the value, and the spec asks that the user is never handed an `any`.
- **Name it `pvl.unknown()`.** Rejected: the spec names it `any` after what it accepts, the name users look for, and records the typing here instead.
- **A base check that always passes (`if (false) { … }`).** Rejected: it would emit dead code into every Compiled Schema using it, where an absent base check emits none.
