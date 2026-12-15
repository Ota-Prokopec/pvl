// The one Schema the playground's form validates. `pvl compile` mirrors it
// into `.pvl/schemas/signup.ts` with the Schema compiled, so the form can
// switch between the Interpreted Schema imported from here and the Compiled
// one imported from there.
import { pvl } from '@pcvl/schema';

export const signup = pvl.compile(
  pvl
    .object({
      name: pvl.string().min(2, { message: 'Name needs at least 2 characters' }),
      email: pvl.string().refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), {
        message: 'Email is not valid',
      }),
      birthDate: pvl
        .date()
        .coerce()
        .refine((value) => value.getTime() <= Date.now(), {
          message: 'Birth date cannot be in the future',
        }),
      password: pvl
        .string()
        .min(8, { message: 'Password needs at least 8 characters' })
        .refine((value) => /\d/.test(value), { message: 'Password needs a digit' }),
      confirmation: pvl.string(),
      sex: pvl.enum(['female', 'male'], { message: 'Choose female or male' }),
    })
    .refine((value) => value.password === value.confirmation, {
      message: 'Password and confirmation differ',
    }),
);
