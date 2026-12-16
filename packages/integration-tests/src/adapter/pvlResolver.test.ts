// `pvlResolver(schema)` called as React Hook Form calls it, with the form
// values, the context and the resolver options. Every case runs against the
// Interpreted Schema and its Compiled Schema, which must resolve alike.
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Resolver, ResolverOptions, ResolverResult } from 'react-hook-form';
import * as compiledForms from '../../.pvl/adapter/forms.js';
import { pvlResolver } from '@pcvl/react-hook-form-adapter';
import * as interpretedForms from './forms.js';

/**
 * What `resolver` returns for `values`, called as React Hook Form calls it:
 * in its default `firstError` mode unless `resolverOptions` say otherwise.
 */
const resolveForm = <Input extends FieldValues, Output>(
  resolver: Resolver<Input, unknown, Output>,
  values: NoInfer<Input>,
  resolverOptions: Partial<ResolverOptions<NoInfer<Input>>> = {},
): Promise<ResolverResult<Input, Output>> | ResolverResult<Input, Output> => {
  return resolver(values, undefined, {
    fields: {},
    shouldUseNativeValidation: false,
    ...resolverOptions,
  });
};

const VALID_ACCOUNT = { password: 'secret', confirmation: 'secret' };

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
    expect(resolveForm(pvlResolver(forms.signup), VALID_SIGNUP)).toEqual({
      values: { name: 'ADA', age: 36, address: { city: 'London' }, tags: [{ label: 'math' }] },
      errors: {},
    });
  });

  it("resolves an invalid field to a field error typed by the Issue's code, carrying its message", () => {
    expect(resolveForm(pvlResolver(forms.signup), { ...VALID_SIGNUP, age: '1.5' })).toEqual({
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

    expect(resolveForm(pvlResolver(forms.signup), invalidSignup)).toEqual({
      values: {},
      errors: {
        address: { city: { type: 'TOO_SMALL', message: 'address.city.tooShort' } },
        tags: [undefined, { label: { type: 'TOO_BIG', message: 'tags.label.tooLong' } }],
      },
    });
  });

  it('resolves a field failing several checks to the first Issue reported for it', () => {
    expect(resolveForm(pvlResolver(forms.signup), { ...VALID_SIGNUP, name: ' a' })).toEqual({
      values: {},
      errors: { name: { type: 'TOO_SMALL', message: 'name.tooShort' } },
    });
  });

  it('resolves synchronously, never with a Promise', () => {
    expect(resolveForm(pvlResolver(forms.signup), VALID_SIGNUP)).not.toBeInstanceOf(Promise);
    expect(
      resolveForm(pvlResolver(forms.signup), { ...VALID_SIGNUP, age: '1.5' }),
    ).not.toBeInstanceOf(Promise);
  });

  it("resolves a valid form to the values as entered with `raw: true`, not the Schema's Output", () => {
    expect(resolveForm(pvlResolver(forms.signup, { raw: true }), VALID_SIGNUP)).toEqual({
      values: VALID_SIGNUP,
      errors: {},
    });
  });

  it("collects every Issue of a field in `types` by its code with `criteriaMode: 'all'`, a repeated code as a list", () => {
    expect(
      resolveForm(
        pvlResolver(forms.signup),
        { ...VALID_SIGNUP, name: ' 1' },
        { criteriaMode: 'all' },
      ),
    ).toEqual({
      values: {},
      errors: {
        name: {
          type: 'TOO_SMALL',
          message: 'name.tooShort',
          types: { TOO_SMALL: 'name.tooShort', CUSTOM: ['name.hasSpace', 'name.hasDigit'] },
        },
      },
    });
  });

  it('resolves an Issue about the whole form to `errors.root`', () => {
    expect(
      resolveForm(pvlResolver(forms.account), { ...VALID_ACCOUNT, confirmation: 'other' }),
    ).toEqual({
      values: {},
      errors: { root: { type: 'CUSTOM', message: 'account.mismatch' } },
    });
  });

  it("resolves `.strict()`'s unrecognized keys to `errors.root`, never to a field named after the key", () => {
    const accountWithUnknownKeys = { ...VALID_ACCOUNT, nickname: 'ada', role: 'admin' };

    expect(
      resolveForm(pvlResolver(forms.account), accountWithUnknownKeys, { criteriaMode: 'all' }),
    ).toEqual({
      values: {},
      errors: {
        root: {
          type: 'UNRECOGNIZED_KEY',
          message: 'account.unknownKey',
          types: { UNRECOGNIZED_KEY: ['account.unknownKey', 'account.unknownKey'] },
        },
      },
    });
  });

  it('leaves a `symbol` path segment out of the field name', () => {
    // No pvl Schema reports a `symbol` segment today; a Schema of another kind may.
    const symbolPathedSignup = pvlResolver(forms.signup);
    const validateSpy = vi.spyOn(forms.signup, 'validate').mockReturnValueOnce({
      issues: [
        {
          code: 'CUSTOM',
          message: 'address.city.symbolPathed',
          path: ['address', Symbol('meta'), 'city'],
        },
      ],
    });

    expect(resolveForm(symbolPathedSignup, VALID_SIGNUP)).toEqual({
      values: {},
      errors: { address: { city: { type: 'CUSTOM', message: 'address.city.symbolPathed' } } },
    });
    validateSpy.mockRestore();
  });

  it("puts an array's own Issue at its `root` when React Hook Form validates the array's element fields", () => {
    expect(
      resolveForm(pvlResolver(forms.team), { members: [] }, { names: ['members.0.name'] }),
    ).toEqual({
      values: {},
      errors: { members: { root: { type: 'TOO_SMALL', message: 'members.empty' } } },
    });
  });

  it("reports each field error's message through the browser's validation UI with `shouldUseNativeValidation`", () => {
    const nameInput = { name: 'name', setCustomValidity: vi.fn(), reportValidity: vi.fn() };
    const fields = { name: { ref: nameInput, name: 'name' } };

    resolveForm(
      pvlResolver(forms.signup),
      { ...VALID_SIGNUP, name: 'al' },
      { fields, shouldUseNativeValidation: true },
    );

    expect(nameInput.setCustomValidity).toHaveBeenLastCalledWith('name.tooShort');
    expect(nameInput.reportValidity).toHaveBeenCalled();
  });

  it("clears the browser's validation message of every field once the form is valid with `shouldUseNativeValidation`", () => {
    const nameInput = { name: 'name', setCustomValidity: vi.fn(), reportValidity: vi.fn() };
    const fields = { name: { ref: nameInput, name: 'name' } };

    resolveForm(pvlResolver(forms.signup), VALID_SIGNUP, {
      fields,
      shouldUseNativeValidation: true,
    });

    expect(nameInput.setCustomValidity).toHaveBeenLastCalledWith('');
  });
});
