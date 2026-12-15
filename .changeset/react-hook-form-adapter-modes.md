---
'@pcvl/react-hook-form-adapter': minor
---

`pvlResolver(schema, options?)` covers the rest of React Hook Form's resolver contract. With `criteriaMode: 'all'`, a field error carries every Issue in `types`, keyed by its code, a repeated code as the list of its messages. An Issue with no `path` and every `UNRECOGNIZED_KEY` Issue go to `errors.root`, and a `symbol` path segment is left out of the field name. `{ raw: true }` submits the values as entered, typed as the Schema's `Input`; the options type is exported as `PvlResolverOptions`. `shouldUseNativeValidation` reports the messages through the browser's validation UI and clears them once the form is valid.
