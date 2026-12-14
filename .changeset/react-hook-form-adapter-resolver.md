---
'@pcvl/react-hook-form-adapter': minor
---

Add `@pcvl/react-hook-form-adapter`, whose `pvlResolver(schema)` validates a React Hook Form form with a pvl Schema, interpreted or compiled. It validates synchronously, `useForm` infers its field values from the Schema's `Input` and `handleSubmit`'s data from its `Output`, and each field's error is the first Issue reported for its path as `{ type: <IssueCode>, message }`, at React Hook Form's dotted field name.
