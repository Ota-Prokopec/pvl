# @pcvl/react-hook-form-adapter

A [React Hook Form](https://react-hook-form.com) resolver for [`@pcvl/schema`](https://www.npmjs.com/package/@pcvl/schema) Schemas, interpreted or compiled.

## Install

```sh
npm install @pcvl/react-hook-form-adapter@next @pcvl/schema@next react-hook-form
```

## Example

```ts
import { pvl } from '@pcvl/schema';
import { pvlResolver } from '@pcvl/react-hook-form-adapter';
import { useForm } from 'react-hook-form';

const signup = pvl.object({
  name: pvl.string().min(3, { message: 'Name is too short' }),
});

const form = useForm({ resolver: pvlResolver(signup) });
```

The form's field values are typed from the Schema's `Input` and `handleSubmit`'s data from its `Output`. The resolver validates synchronously, and takes an Interpreted Schema or a Compiled Schema alike.

## The `raw` option

By default a valid form hands [`handleSubmit`](https://react-hook-form.com/docs/useform/handlesubmit) the Schema's `Output`: the value `validate()` returns, with every `.transform()` and Coercion applied. `pvlResolver(schema, { raw: true })` hands it the form values as entered instead, typed as the Schema's `Input`, the way `@hookform/resolvers`' own [`raw` option](https://github.com/react-hook-form/resolvers#api) does. Validation is the same either way; only the submitted values differ.

```ts
const signup = pvl.object({ age: pvl.number().coerce() });

useForm({ resolver: pvlResolver(signup) }); // handleSubmit receives { age: 36 }
useForm({ resolver: pvlResolver(signup, { raw: true }) }); // handleSubmit receives { age: '36' }
```

The options type is exported as `PvlResolverOptions`.

## How an Issue becomes a field error

A failing form resolves to [`formState.errors`](https://react-hook-form.com/docs/useform/formstate) built from the Schema's Issues:

- **Field name:** the Issue's `path` joined with dots, an array index as its digits: `['tags', 0, 'label']` becomes `tags.0.label`, React Hook Form's own [field-name syntax](https://react-hook-form.com/docs/useform/register). A `symbol` path segment is left out of the name.
- **`errors.root`:** an Issue with no `path` (a `.refine()` on the whole object, say) and every `.strict()` `UNRECOGNIZED_KEY` Issue, since no input renders an unknown key. React Hook Form [keeps `root` errors](https://react-hook-form.com/docs/useform/seterror) for failures that belong to no single field.
- **Error:** `{ type: <IssueCode>, message: <Issue message> }`, so a form can tell a `TOO_SMALL` from a `TOO_BIG` without reading the message.
- **[`criteriaMode`](https://react-hook-form.com/docs/useform#criteriaMode) `'firstError'`** (the default): a field's error is the first Issue reported for it. A Schema reports its Issues in chain order, so the order the checks are chained in decides the message shown.
- **`criteriaMode: 'all'`:** the error also carries `types`, mapping each code to its message; a code reported more than once on the field (two `.refine()`s, say) maps to the list of its messages.

```ts
const signup = pvl.object({
  name: pvl
    .string()
    .min(3, { message: 'Too short' })
    .refine((name) => !name.includes(' '), { message: 'No spaces' })
    .refine((name) => !/\d/.test(name), { message: 'No digits' }),
});

// criteriaMode: 'all', submitting { name: ' 1' }:
// errors.name: {
//   type: 'TOO_SMALL',
//   message: 'Too short',
//   types: { TOO_SMALL: 'Too short', CUSTOM: ['No spaces', 'No digits'] },
// }
```

Nesting, [field arrays](https://react-hook-form.com/docs/usefieldarray) (an array's own Issue lands at its `root`) and [`shouldUseNativeValidation`](https://react-hook-form.com/docs/useform#shouldUseNativeValidation) go through `@hookform/resolvers`' helpers, so they behave as with React Hook Form's other resolvers.

## Links

- Documentation: [pvl-docs.vercel.app](https://pvl-docs.vercel.app)
- Wiki: [github.com/Ota-Prokopec/pvl/wiki](https://github.com/Ota-Prokopec/pvl/wiki)
