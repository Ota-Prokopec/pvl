import { pvl } from '@pcvl/schema';
import type { FieldValues, Resolver, ResolverOptions, ResolverResult } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { pvlResolver } from './pvlResolver.js';

/** What `resolver` returns for `values`, called as React Hook Form calls it, in `firstError` mode unless `resolverOptions` say otherwise. */
const resolve = <Input extends FieldValues, Output>(
  resolver: Resolver<Input, unknown, Output>,
  values: Input,
  resolverOptions: Partial<ResolverOptions<Input>> = {},
): Promise<ResolverResult<Input, Output>> | ResolverResult<Input, Output> =>
  resolver(values, undefined, { fields: {}, shouldUseNativeValidation: false, ...resolverOptions });

describe('pvlResolver', () => {
  // N/A: numbers, empty strings and collections, object keys, non-ASCII and long strings, because validate() owns those and `fieldErrors.ts` maps their Issues; the cases below cover the values crossing the untyped boundary.
  const signup = pvl.object({
    name: pvl
      .string()
      .min(3, { message: 'name.tooShort' })
      .refine((value) => !value.includes(' '), { message: 'name.hasSpace' })
      .transform((value) => value.toUpperCase()),
    address: pvl.object({ city: pvl.string().min(2, { message: 'city.tooShort' }) }),
  });
  const validSignup = { name: 'ada', address: { city: 'London' } };

  it("resolves a valid form to the Schema's Output", () => {
    expect(resolve(pvlResolver(signup), validSignup)).toStrictEqual({
      values: { name: 'ADA', address: { city: 'London' } },
      errors: {},
    });
  });

  it('resolves a valid form to a copy of the values as entered with `raw: true`', () => {
    const result = resolve(pvlResolver(signup, { raw: true }), validSignup);

    expect(result).toStrictEqual({ values: validSignup, errors: {} });
    expect((result as ResolverResult<typeof validSignup>).values).not.toBe(validSignup);
  });

  it('resolves an invalid form to its nested field errors, the first Issue of each field', () => {
    expect(resolve(pvlResolver(signup), { name: ' a', address: { city: 'L' } })).toStrictEqual({
      values: {},
      errors: {
        name: { type: 'TOO_SMALL', message: 'name.tooShort', ref: undefined },
        address: { city: { type: 'TOO_SMALL', message: 'city.tooShort', ref: undefined } },
      },
    });
  });

  it("collects every Issue of a field with `criteriaMode: 'all'`", () => {
    expect(
      resolve(pvlResolver(signup), { ...validSignup, name: ' a' }, { criteriaMode: 'all' }),
    ).toStrictEqual({
      values: {},
      errors: {
        name: {
          type: 'TOO_SMALL',
          message: 'name.tooShort',
          types: { TOO_SMALL: 'name.tooShort', CUSTOM: 'name.hasSpace' },
          ref: undefined,
        },
      },
    });
  });

  it("collects only the first Issue with `criteriaMode: 'all'` and `shouldUseNativeValidation`", () => {
    expect(
      resolve(
        pvlResolver(signup),
        { ...validSignup, name: ' a' },
        { criteriaMode: 'all', shouldUseNativeValidation: true },
      ),
    ).toStrictEqual({
      values: {},
      errors: { name: { type: 'TOO_SMALL', message: 'name.tooShort', ref: undefined } },
    });
  });

  it("clears every field's browser validation message once the form is valid with `shouldUseNativeValidation`", () => {
    const nameInput = { name: 'name', setCustomValidity: vi.fn(), reportValidity: vi.fn() };

    resolve(pvlResolver(signup), validSignup, {
      fields: { name: { ref: nameInput, name: 'name' } },
      shouldUseNativeValidation: true,
    });

    expect(nameInput.setCustomValidity).toHaveBeenLastCalledWith('');
  });

  it('resolves values of the wrong type, undefined and null to an Issue at `root`', () => {
    const resolver = pvlResolver(pvl.object({ name: pvl.string() }, { message: 'form.notObject' }));
    const rootError = { root: { type: 'INVALID_TYPE', message: 'form.notObject', ref: undefined } };

    for (const values of ['ada', undefined, null, []]) {
      expect(resolve(resolver, values as unknown as { name: string })).toStrictEqual({
        values: {},
        errors: rootError,
      });
    }
  });

  it('resolves a frozen form and a cyclic one like any other', () => {
    type Node = { name: string; next?: Node };
    const cyclic: Node = { name: 'ada' };
    cyclic.next = cyclic;

    expect(resolve(pvlResolver(signup), Object.freeze({ ...validSignup }))).toStrictEqual({
      values: { name: 'ADA', address: { city: 'London' } },
      errors: {},
    });
    expect(resolve(pvlResolver(pvl.object({ name: pvl.string() })), cyclic)).toStrictEqual({
      values: { name: 'ada' },
      errors: {},
    });
  });

  it('resolves a class instance where a plain object is expected to an Issue at `root`', () => {
    class Form {
      name = 'ada';
    }
    const resolver = pvlResolver(pvl.object({ name: pvl.string() }, { message: 'form.notPlain' }));

    expect(resolve(resolver, new Form())).toStrictEqual({
      values: {},
      errors: { root: { type: 'INVALID_TYPE', message: 'form.notPlain', ref: undefined } },
    });
  });
});
