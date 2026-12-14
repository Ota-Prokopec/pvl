# `.default()` is a pre-modifier that replaces `undefined`, and the value is then validated

**`.default(value)` is a Shared Modifier built as an untagged pre-modifier, shaped like `.coerce()`: its function returns `{ value }` when the current value is `undefined`, an omitted object key included, and `null` otherwise. The replaced value then runs through the rest of the pipeline like any input: the remaining pre-modifiers, the type check, every post-modifier wherever it was chained, and `.transform()`.** It adds a row to [ADR-0010](./0010-modifiers-run-in-chain-order-around-the-type-check.md)'s table, and neither a tag nor a change to `_validate`. Spec: #237.

```ts
pvl.string().default('guest').validate(undefined); // { value: 'guest' }
pvl.string().min(5).default('').validate(undefined); // TOO_SMALL: the default is checked
pvl.string().optional().default('x').validate(undefined); // { value: undefined }: .optional() ran first
pvl.object({ role: pvl.string().default('guest') }).validate({}); // { value: { role: 'guest' } }
```

- **Types.** The Input becomes `Input | undefined`, and the Output stays as it was. The value is typed as the Output at the Modifier's place in the chain, so a narrowing `.refine()` before it narrows it too ([ADR-0051](./0051-refine-narrows-the-output-to-its-type-predicates-type.md)). An object's existing optional-key mapping then makes a defaulted field optional in the input and required in the output.
- **Only `undefined` triggers it.** `null` keeps meaning what `.nullable()` says.
- **Chain order decides** every combination with `.optional()`, `.nullable()` and `.coerce()`. A dead `.optional().default(x)` is neither banned nor diagnosed.
- **The value is held, not rebuilt.** It is evaluated once, where it is written. An object or array Schema's type check builds its output afresh, so a result holds a copy of an object or array default, not the value itself.

## Compiled

- **The existing coercion step.** `ChainableSchemaEmitter`'s `preModifierSteps` holds `default`, which writes a coercion step, `if (value === undefined) { value = this.arg0; }`, so the Frame gains no new kind of step ([ADR-0040](./0040-a-chained-method-compiles-exactly-when-its-emitters-pre-or-post-modifier-table-holds-it.md)).
- **Always a Runtime Argument.** The value is never read as a literal, the way `.refine()`'s and `.transform()`'s functions never are ([ADR-0035](./0035-modifiers-compile-to-calls-to-the-users-own-functions-typed-at-their-place-in-the-chain.md)). The constructor takes it, evaluated once where it is written ([ADR-0030](./0030-a-method-argument-the-compiler-cant-read-is-a-runtime-argument-evaluated-once-where-it-is-written.md)), as the interpreted path holds it, so one rule covers a literal, a name and a call alike. The consequence: a `.default()` in a Schema written in another file is a `RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA` error, as a `.refine()` there is ([ADR-0043](./0043-the-compiler-follows-a-const-into-another-file-and-a-runtime-argument-there-is-an-error.md)), even where `.min(3)` beside it compiles.
- **Type spelling.** The Input gains `| undefined` and the Output doesn't, so `widenType` widens on `.default()` for the Input only. The constructor parameter is spelled as the Output before the call, wrapped in `NoInfer<…>` when a `.refine()` precedes it: the root's arrow is generic in that `.refine()`'s `TArg<n>Refined`, and a literal default such as `'guest'` would otherwise infer it, narrowing the Output to `'guest'`.

## Considered options

- **Zod's short-circuit: accept the default as valid and skip every check.** Rejected: a default breaking the Schema's own Constraints would be returned silently, and `.transform()` would need a special case to still see it. A validated default needs no new tag, so `_validate` doesn't change.
- **A factory overload, `.default(() => value)`, for a fresh value per validation.** Left out for now. It can be added later without breaking the value form.
- **Read a primitive literal default statically and inline it**, so `.default('guest')` in an imported Schema compiles. Considered after the reference argument for inlining fell away: an object or array Schema's type check copies its default, so a literal written in place can't be told from its inlined copy. Rejected for now, to keep one rule for every `.default()` value, as the spec chose. It can be added later without breaking a Schema that compiles today.
