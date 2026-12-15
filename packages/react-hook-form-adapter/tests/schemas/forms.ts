// The forms the resolver tests validate. `pvl compile` mirrors this file
// into `.pvl/schemas/forms.ts` with each Schema compiled, so every case runs
// against the Interpreted Schema imported from here and its Compiled Schema
// imported from there. Every check carries a custom message, so no test
// depends on the default wording.
import { pvl } from '@pcvl/schema';

export const signup = pvl.compile(
  pvl.object({
    name: pvl
      .string()
      .min(3, { message: 'name.tooShort' })
      .refine((value) => !value.includes(' '), { message: 'name.hasSpace' })
      .refine((value) => !/\d/.test(value), { message: 'name.hasDigit' })
      .transform((value) => value.toUpperCase()),
    age: pvl.number().coerce().int({ message: 'age.notInteger' }),
    address: pvl.object({
      city: pvl.string().min(2, { message: 'address.city.tooShort' }),
    }),
    tags: pvl.array(
      pvl.object({
        label: pvl.string().max(5, { message: 'tags.label.tooLong' }),
      }),
    ),
  }),
);

// A form with a field array, whose own Issue React Hook Form expects at the
// array's `root`.
export const team = pvl.compile(
  pvl.object({
    members: pvl.array(pvl.object({ name: pvl.string() })).min(1, { message: 'members.empty' }),
  }),
);

// A form whose Issues belong to no single field: `.strict()`'s unknown keys
// and `.refine()` on the whole object.
export const account = pvl.compile(
  pvl
    .object({
      password: pvl.string(),
      confirmation: pvl.string(),
    })
    .strict({ message: 'account.unknownKey' })
    .refine((value) => value.password === value.confirmation, { message: 'account.mismatch' }),
);

// A caller-supplied translation: any `(key) => string`, i18next's `t` or
// react-intl's `formatMessage` alike, here a plain Czech dictionary.
const czech: Record<string, string> = {
  'profile.name.type': 'Jméno musí být text',
  'profile.name.tooShort': 'Jméno je příliš krátké',
  'profile.role.invalid': 'Vyberte roli',
};
const t = (key: string): string => czech[key] ?? key;

// A form whose factory and Modifier messages are translated: each `t(...)`
// call is evaluated once, where it is written, on both paths.
export const profile = pvl.compile(
  pvl.object({
    name: pvl
      .string({ message: t('profile.name.type') })
      .min(3, { message: t('profile.name.tooShort') })
      .transform((value) => value.trim()),
    role: pvl.enum(['ADMIN', 'USER'], { message: t('profile.role.invalid') }),
  }),
);
