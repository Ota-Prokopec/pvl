// `useForm({ resolver: pvlResolver(schema) })` with no explicit generics
// types the form from the Schema: its field values from `Input` and
// `handleSubmit`'s data from `Output`, for an Interpreted Schema and its
// Compiled Schema alike. `tsc` checks the assertions; `useForm` is never
// called, as a hook runs only inside a React component.
import { describe, expectTypeOf, it } from 'vitest';
import type { InferInput, InferOutput } from '@pcvl/schema';
import { useForm, type UseFormReturn } from 'react-hook-form';
import * as compiledForms from '../../.pvl/adapter/forms.js';
import { pvlResolver } from '@pcvl/react-hook-form-adapter';
import * as interpretedForms from './forms.js';

// A form typed by hand from the Schema: field values `Input`, submitted data `Output`.
type SignupForm = UseFormReturn<
  InferInput<typeof interpretedForms.signup>,
  unknown,
  InferOutput<typeof interpretedForms.signup>
>;

// The same form submitting the values as entered: field values and submitted data both `Input`.
type RawSignupForm = UseFormReturn<
  InferInput<typeof interpretedForms.signup>,
  unknown,
  InferInput<typeof interpretedForms.signup>
>;

describe('useForm with pvlResolver', () => {
  it("types an Interpreted Schema's form by its Input and Output", () => {
    expectTypeOf(() =>
      useForm({ resolver: pvlResolver(interpretedForms.signup) }),
    ).returns.toEqualTypeOf<SignupForm>();
  });

  it("types a Compiled Schema's form by its Input and Output", () => {
    expectTypeOf(() =>
      useForm({ resolver: pvlResolver(compiledForms.signup) }),
    ).returns.toEqualTypeOf<SignupForm>();
  });

  it('types the submitted data by the Input with `raw: true`, for an Interpreted Schema', () => {
    expectTypeOf(() =>
      useForm({ resolver: pvlResolver(interpretedForms.signup, { raw: true }) }),
    ).returns.toEqualTypeOf<RawSignupForm>();
  });

  it('types the submitted data by the Input with `raw: true`, for a Compiled Schema', () => {
    expectTypeOf(() =>
      useForm({ resolver: pvlResolver(compiledForms.signup, { raw: true }) }),
    ).returns.toEqualTypeOf<RawSignupForm>();
  });
});
