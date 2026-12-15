# React Hook Form

`@pcvl/react-hook-form-adapter` validates a [React Hook Form](https://react-hook-form.com) form with a pvl schema. `pvlResolver(schema)` is the form's `resolver`: it validates synchronously, types the form from the schema, and turns each `Issue` into a field error that keeps the issue's `code`.

The package's own documentation, the [README](https://github.com/Ota-Prokopec/pvl/tree/main/packages/react-hook-form-adapter#readme), covers the `raw` option and the error mapping in full, linking React Hook Form's documentation for each.

## Install

The adapter is a prerelease on the `next` dist-tag like `@pcvl/schema`, so install both with `@next`. `react-hook-form` `7.55` or newer is a peer dependency.

```sh
pnpm add @pcvl/react-hook-form-adapter@next @pcvl/schema@next react-hook-form
```

## A translated form

Every factory and every modifier that reports an issue takes a trailing `{ message }` ([Custom messages](./getting-started#custom-messages)). The message is any string you compute, so a translated form passes each one through its own translation function: i18next's `t`, react-intl's `formatMessage` or a plain lookup. pvl never sees the i18n library.

```ts
// profile.ts
import { pvl } from '@pcvl/schema';
import { t } from './i18n'; // any (key: string) => string

export const profile = pvl.object({
  name: pvl
    .string({ message: t('profile.name.type') })
    .min(3, { message: t('profile.name.tooShort') })
    .transform((name) => name.trim()),
  role: pvl.enum(['ADMIN', 'USER'], { message: t('profile.role.invalid') }),
});
```

Each `t(...)` call runs once, where it is written, when the schema is built: never on each validation.

Pass `pvlResolver(profile)` as `useForm`'s `resolver`. No generics are needed: the field values are typed from the schema's input and `handleSubmit`'s data from its output.

```tsx
// ProfileForm.tsx
import { pvlResolver } from '@pcvl/react-hook-form-adapter';
import { useForm } from 'react-hook-form';
import { profile } from './profile';

export const ProfileForm = () => {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: pvlResolver(profile) });

  return (
    <form onSubmit={handleSubmit((data) => console.log(data))}>
      <input {...register('name')} />
      {errors.name && <p>{errors.name.message}</p>}
      <select {...register('role')}>
        <option value="">Choose a role</option>
        <option value="ADMIN">Admin</option>
        <option value="USER">User</option>
      </select>
      {errors.role && <p>{errors.role.message}</p>}
      <button type="submit">Save</button>
    </form>
  );
};
```

Submitting `Al` with no role chosen shows both translated messages, and each field error's `type` is its issue's code:

```ts
// errors.name: { type: 'TOO_SMALL', message: t('profile.name.tooShort') }
// errors.role: { type: 'INVALID_VALUE', message: t('profile.role.invalid') }
```

Submitting `  Ada  ` as an admin calls the submit handler with the schema's output, the `.transform()` applied: `{ name: 'Ada', role: 'ADMIN' }`.

A Compiled Schema works the same: wrap the schema in `pvl.compile(...)` ([Compile it](./getting-started#compile-it)) and pass the one imported from `.pvl/` to `pvlResolver`. The form shows the same errors and submits the same data.

## The `raw` option

By default `handleSubmit` receives the schema's output, every `.transform()` and coercion applied. `pvlResolver(schema, { raw: true })` hands it the form values as entered instead, typed as the schema's input. Validation is the same either way.

```ts
useForm({ resolver: pvlResolver(profile) }); // handleSubmit receives { name: 'Ada', role: 'ADMIN' }
useForm({ resolver: pvlResolver(profile, { raw: true }) }); // handleSubmit receives { name: '  Ada  ', role: 'ADMIN' }
```

## How an issue becomes a field error

- **Field name:** the issue's `path` joined with dots, so `['tags', 0, 'label']` lands at `errors.tags[0].label`, React Hook Form's own `tags.0.label` name.
- **`errors.root`:** an issue with no `path`, such as a `.refine()` on the whole object, and every `.strict()` `UNRECOGNIZED_KEY` issue, since no input renders an unknown key.
- **Error:** `{ type: <IssueCode>, message: <issue message> }`. Match on `type`, never on the message.
- **`criteriaMode: 'firstError'`** (React Hook Form's default): a field's error is the first issue reported for it, so the order the checks are chained in decides the message shown.
- **`criteriaMode: 'all'`:** the error also carries `types`, mapping each code to its message, or to the list of its messages when a code is reported more than once on the field.

The [README](https://github.com/Ota-Prokopec/pvl/tree/main/packages/react-hook-form-adapter#how-an-issue-becomes-a-field-error) has the details: field arrays, `shouldUseNativeValidation` and a `criteriaMode: 'all'` example.

## What comes next

- [Schema types](./schemas) — every factory, constraint and modifier, with examples.
- [API reference](/api/) — generated from the source, one page per exported symbol.
