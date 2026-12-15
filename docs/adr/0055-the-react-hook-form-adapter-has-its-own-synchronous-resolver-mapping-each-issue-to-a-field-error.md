# The React Hook Form adapter has its own synchronous resolver mapping each Issue to a field error

**`@pcvl/react-hook-form-adapter` exports its own resolver, `pvlResolver(schema, options?)`, rather than wrapping `@hookform/resolvers`' generic Standard Schema resolver ([#186](https://github.com/Ota-Prokopec/pvl/issues/186)).** A pvl Schema already plugs into React Hook Form through that generic resolver, since every Schema is a Standard Schema ([ADR-0001](./0001-adopt-standard-schema.md)), but it costs a form three things:

- **It is asynchronous.** It awaits whatever `~standard.validate` returns, so every validation, one per keystroke in `onChange` mode, creates a Promise. `validate()` is synchronous only ([public-contract.md](../specification/schema/public-contract.md)), so `pvlResolver` calls it and returns the resolver result directly, which React Hook Form's `Resolver` type allows.
- **It drops the Issue's `code`.** Its field errors carry an empty `type`, so a form can't tell a `TOO_SMALL` from a `TOO_BIG` without parsing the message. `pvlResolver` puts the Issue's `IssueCode` in `type`.
- **It isn't typed from a pvl Schema.** `pvlResolver` takes anything satisfying `@pcvl/schema`'s `Schema` type, an Interpreted Schema and a Compiled Schema alike, and returns `Resolver<Input, Context, Output>`, so `useForm` infers its field values from `Input` and `handleSubmit`'s data from `Output` with no explicit generics.

## The mapping

- **A field's name is the Issue's `path` joined with dots**, an array index as its digits (`['tags', 0, 'label']` → `tags.0.label`), which is React Hook Form's own field-name syntax. A `symbol` segment is left out, as React Hook Form's names are strings.
- **An Issue about no single field goes to `errors.root`**: one with no `path` (a `.refine()` on the whole object), and every `.strict()` `UNRECOGNIZED_KEY` Issue, whose path names a key no input renders. A path of `symbol` segments only goes there too. React Hook Form's resolver-driven submit keeps `root` errors, so they still block `handleSubmit`.
- **A field's error is the first Issue reported at its path**, as `{ type: <IssueCode>, message: <Issue message> }`. A Schema reports Issues in chain order ([ADR-0010](./0010-modifiers-run-in-chain-order-around-the-type-check.md)), so the order the checks are chained in decides which message a field shows. That matches React Hook Form's default `firstError` criteria mode.
- **With `criteriaMode: 'all'` the error also carries `types`**, each `IssueCode` mapped to its message, and a code reported more than once on the field (two `.refine()`s) to the list of its messages, so none is lost. React Hook Form's `MultipleFieldErrors` allows a list. As with `@hookform/resolvers`' resolvers, `types` is left out under `shouldUseNativeValidation`, which shows one message per input.
- **Nesting, field arrays and native validation go through `@hookform/resolvers`' `toNestErrors` and `validateFieldsNatively`**, the helpers every resolver of that package uses, so the adapter depends on `@hookform/resolvers` for its helpers only, not for a resolver. An array's own Issue lands at the array's `root` when React Hook Form validates its element fields, and a valid form clears every input's native message.

## The submitted values

A valid form submits the Schema's `Output`. `{ raw: true }` submits the form values as entered instead, as `@hookform/resolvers`' resolvers' `raw` option does, and the resolver's type follows it: `Resolver<Input, Context, Input>`, so `handleSubmit`'s data is typed as the `Input`. The options type is exported as `PvlResolverOptions`.

## Consequences

- The adapter follows React Hook Form's `Resolver` contract itself, so a change to that contract in a later React Hook Form 7 release is the adapter's to follow; `react-hook-form` is a peer at `^7.55.0`, the release `@hookform/resolvers` 5 requires.
- An Interpreted Schema and its Compiled Schema produce the same field errors, as both report the same Issues, which `@pcvl/compiler`'s differential test holds them to ([testing.md](../specification/compiler/testing.md)); the adapter's tests run every case against both.
- The adapter joins `@pcvl/schema` and `@pcvl/compiler` in Changesets' `fixed` group ([ADR-0049](./0049-releases-are-fixed-changesets-prereleases-published-from-the-release-branch-by-trusted-publishing.md)), so one `vX.Y.Z` tag and one GitHub Release cover every published package, and `.github/release/github-release.sh` finds a section for that version in each changelog. Its peer on `@pcvl/schema` is `workspace:^`, not the compiler's exact `workspace:*`: the code the compiler generates imports its types from the schema package, so the two must match exactly, while the adapter reads only the public `Schema` type, `validate()` and the Issue shape, so any schema release in the same caret range works with it.
