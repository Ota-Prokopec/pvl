# `pvl.never()` with Modifiers replaces dedicated `null` and `undefined` Schemas

**There is no `pvl.null()` and no `pvl.undefined()`. `pvl.never()` is a Schema whose base check rejects every value with `INVALID_TYPE` "Expected never", and whose Input and Output are `never`. Its Shared Modifiers make it the other two: `pvl.never().nullable()` accepts `null` alone, `pvl.never().optional()` `undefined` alone, and both chained accept either.** Spec: #244.

```ts
pvl.never().validate('x'); // { issues: [{ code: 'INVALID_TYPE', message: 'Expected never' }] }
pvl.never().optional().validate(undefined); // { value: undefined }, typed undefined
pvl.never().nullable().validate(null); // { value: null }, typed null
pvl.object({ legacy: pvl.never().optional() }).validate({}); // { value: {} }: the key must be absent
```

## Why

`.optional()` and `.nullable()` already accept `undefined` and `null` before the type check, as short-circuiting pre-modifiers ([ADR-0010](./0010-modifiers-run-in-chain-order-around-the-type-check.md)). A Schema whose type check accepts nothing therefore accepts exactly what its Modifiers add, and its types follow for free: `never | undefined` is `undefined`. Dedicated `null` and `undefined` Schemas would repeat that pre-modifier as a base check, and their `.optional()` / `.nullable()` would be redundant or contradictory (`pvl.null().nullable()`). One Schema, one rule, no new code path, and it compiles through the Emitter's existing pre-modifier steps.

It also gives a branch the user declared impossible a Schema of its own, reported when it happens.

## Consequences

- `pvl.never().default(x)` always fails: the default is validated like any value ([ADR-0053](./0053-default-is-a-pre-modifier-that-replaces-undefined-and-the-value-is-then-validated.md)), and nothing passes the base check. It is neither banned nor diagnosed.
- A `.refine()` or Constraint on `pvl.never()` never runs, as no value passes the base check; on `pvl.never().nullable()` it is skipped by the short-circuit, so only `.transform()` sees the accepted `null` or `undefined`.
- It has no `.coerce()`: there is no target type to convert to ([ADR-0041](./0041-coerce-is-a-local-modifier-of-the-primitives-and-literal.md)).
- The Compiled Schema's base check is `if (true) { issues.push(…) }`, guarded by the pre-modifiers as every base check is.

## Considered options

- **`pvl.null()` and `pvl.undefined()` Schemas.** Rejected: they duplicate the two short-circuit pre-modifiers and add two Schemas, Emitters and wiki pages for what a Modifier already says.
- **Widening `pvl.literal()` to `null` and `undefined`.** Rejected: a literal's `.coerce()` converts to its value's primitive type, which `null` and `undefined` don't have, and a literal compares with `Object.is` after the type check, so it would special-case two values the pre-modifiers already handle.
