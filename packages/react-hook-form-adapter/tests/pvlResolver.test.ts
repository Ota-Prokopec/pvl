// `pvlResolver(schema)` called as React Hook Form calls it, with the form
// values, the context and the resolver options. Every case runs against the
// Interpreted Schema and its Compiled Schema, which must resolve alike.
import { describe, expect, it } from 'vitest';
import type { Schema } from '@pcvl/schema';
import type { FieldValues, ResolverResult } from 'react-hook-form';
import * as compiledForms from '../.pvl/schemas/forms.js';
import { pvlResolver } from '../src/index.js';
import * as interpretedForms from './schemas/forms.js';

/** What `pvlResolver(schema)` returns for `values`, called as React Hook Form calls it in its default `firstError` mode. */
const resolveForm = <Input extends FieldValues, Output>(
  schema: Schema<Input, Output>,
  values: Input,
): Promise<ResolverResult<Input, Output>> | ResolverResult<Input, Output> => {
  return pvlResolver(schema)(values, undefined, { fields: {}, shouldUseNativeValidation: false });
};

const VALID_SIGNUP = {
  name: 'ada',
  age: '36',
  address: { city: 'London' },
  tags: [{ label: 'math' }],
};

describe.each([
  { schemaKind: 'Interpreted Schema', forms: interpretedForms },
  { schemaKind: 'Compiled Schema', forms: compiledForms },
])('pvlResolver with an $schemaKind', ({ forms }) => {
  it("resolves a valid form to the Schema's Output, Transforms and Coercions applied", () => {
    expect(resolveForm(forms.signup, VALID_SIGNUP)).toEqual({
      values: { name: 'ADA', age: 36, address: { city: 'London' }, tags: [{ label: 'math' }] },
      errors: {},
    });
  });

  it("resolves an invalid field to a field error typed by the Issue's code, carrying its message", () => {
    expect(resolveForm(forms.signup, { ...VALID_SIGNUP, age: '1.5' })).toEqual({
      values: {},
      errors: { age: { type: 'NOT_INTEGER', message: 'age.notInteger' } },
    });
  });

  it("nests a nested object's and an array element's field errors at their dotted names", () => {
    const invalidSignup = {
      ...VALID_SIGNUP,
      address: { city: 'L' },
      tags: [{ label: 'math' }, { label: 'physics' }],
    };

    expect(resolveForm(forms.signup, invalidSignup)).toEqual({
      values: {},
      errors: {
        address: { city: { type: 'TOO_SMALL', message: 'address.city.tooShort' } },
        tags: [undefined, { label: { type: 'TOO_BIG', message: 'tags.label.tooLong' } }],
      },
    });
  });

  it('resolves a field failing several checks to the first Issue reported for it', () => {
    expect(resolveForm(forms.signup, { ...VALID_SIGNUP, name: ' a' })).toEqual({
      values: {},
      errors: { name: { type: 'TOO_SMALL', message: 'name.tooShort' } },
    });
  });

  it('resolves synchronously, never with a Promise', () => {
    expect(resolveForm(forms.signup, VALID_SIGNUP)).not.toBeInstanceOf(Promise);
    expect(resolveForm(forms.signup, { ...VALID_SIGNUP, age: '1.5' })).not.toBeInstanceOf(Promise);
  });
});
