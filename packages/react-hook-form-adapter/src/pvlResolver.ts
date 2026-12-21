// `pvlResolver`, the React Hook Form resolver that validates a form with a
// pvl Schema, interpreted or compiled, and maps each Issue to a field error
// (ADR-0059).
import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import type { Schema } from '@pcvl/schema';
import type { FieldValues, Resolver } from 'react-hook-form';
import { mapIssuesToFieldErrors } from './fieldErrors.js';
import type { PvlResolverOptions } from './types.js';

/**
 * A React Hook Form resolver validating the form with `schema`, an
 * Interpreted or a Compiled Schema. `useForm` infers its field values from
 * the Schema's `Input` and `handleSubmit`'s data from its `Output`, or from
 * its `Input` with `raw: true`. A valid form submits the Schema's `Output`,
 * or the values as entered with `raw: true`; an invalid one gets, for each
 * field, the first Issue reported at its path as `{ type: <IssueCode>, message }`,
 * and every one of them in `types` with `criteriaMode: 'all'`. An Issue
 * about no single field goes to `errors.root`. It validates synchronously.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 * import { pvlResolver } from '@pcvl/react-hook-form-adapter';
 * import { useForm } from 'react-hook-form';
 *
 * const signup = pvl.object({ name: pvl.string().min(3, { message: 'Too short' }) });
 *
 * const form = useForm({ resolver: pvlResolver(signup) });
 * // Submitting { name: 'Al' }: form.formState.errors.name is { type: 'TOO_SMALL', message: 'Too short' }
 * ```
 */
export const pvlResolver = <
  Input extends FieldValues,
  Output,
  Context = unknown,
  Raw extends boolean = false,
>(
  schema: Schema<Input, Output>,
  options: PvlResolverOptions<Raw> = {},
): Resolver<Input, Context, Raw extends true ? Input : Output> => {
  return (values, _context, resolverOptions) => {
    const result = schema.validate(values);
    if (result.issues) {
      const collectsEveryIssue =
        !resolverOptions.shouldUseNativeValidation && resolverOptions.criteriaMode === 'all';
      return {
        values: {},
        errors: toNestErrors(
          mapIssuesToFieldErrors({ issues: result.issues, collectsEveryIssue }),
          resolverOptions,
        ),
      };
    }
    if (resolverOptions.shouldUseNativeValidation) {
      validateFieldsNatively({}, resolverOptions);
    }
    // TypeScript can't narrow the conditional return type by the runtime `raw`.
    const submittedValues = (options.raw ? { ...values } : result.value) as Raw extends true
      ? Input
      : Output;
    return { values: submittedValues, errors: {} };
  };
};
