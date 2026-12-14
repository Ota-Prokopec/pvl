# `pvl.object()` accepts only plain objects

**`pvl.object()` accepts only a Plain Object: a non-null, non-array object whose prototype is `Object.prototype` or `null` ([#241](https://github.com/Ota-Prokopec/pvl/issues/241)).** Anything else fails the type check with the Issue it failed with before, `INVALID_TYPE` "Expected object", in the Interpreted Schema and the Compiled Schema alike. Before, both checked only `typeof value === "object"`, not `null` and not an array, so a class instance, a `Date`, a `Map` or an `Object.create(proto)` object passed, had its own enumerable fields validated, and came out as a bare object, silently losing what made it that class. The PRJ5 document (`prj5/dokument.tex`) and [the research note on JavaScript types to validate](../research/javascript-types-to-validate.md) define a plain object this way, and leave class instances to a future `pvl.instance(Class)`.

- **The prototype is read once**, so a Proxy's `getPrototypeOf` trap runs once per check and can't answer two different ways inside it. The interpreted check reads it into a local; the compiled check is one expression with no local, `typeof v !== "object" || v === null || Array.isArray(v) || (Object.getPrototypeOf(v) ?? Object.prototype) !== Object.prototype`, where `??` folds a `null` prototype into `Object.prototype`.
- **`Array.isArray` stays in the check**: `Object.setPrototypeOf([], Object.prototype)` is an array whose prototype is `Object.prototype`.
- **The `typeof`/`null` guard comes first**, since `Object.getPrototypeOf(null)` throws.
- **No new Issue code or message**, so error handling written against `pvl.object()` keeps working.

## Consequences

- A breaking change: inputs that passed before, such as a class instance, can now fail.
- A plain object from another realm (an iframe, `node:vm`) fails, as its `Object.prototype` is a different object. The PRJ5 document accepts this, so there is no lodash-style "the prototype's own prototype is `null`" workaround.
- A Proxy whose `getPrototypeOf` trap throws makes the check throw, in both paths alike.
- An object with a `null` prototype (`Object.create(null)`, `querystring` output) passes, and its output is an ordinary object built from its declared fields.
