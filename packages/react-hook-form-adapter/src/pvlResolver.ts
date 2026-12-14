// `pvlResolver`, the React Hook Form resolver that validates a form with a
// pvl Schema, interpreted or compiled, and maps each Issue to a field error
// (ADR-0055).
import { toNestErrors } from '@hookform/resolvers';
import type { Issue, Schema } from '@pcvl/schema';
import type { FieldError, FieldValues, Resolver } from 'react-hook-form';

/**
 * Each field's error, keyed by its dotted React Hook Form name: the first
 * Issue reported at that path, its `code` as the error's `type`.
 *
 * ```ts
 * // [{ code: 'TOO_SMALL', message: 'a', path: ['tags', 0, 'label'] },
 * //  { code: 'CUSTOM',    message: 'b', path: ['tags', 0, 'label'] }]
 * { 'tags.0.label': { type: 'TOO_SMALL', message: 'a' } }
 * ```
 */
const mapIssuesToFieldErrors = (issues: ReadonlyArray<Issue>): Record<string, FieldError> => {
  const fieldErrorByName: Record<string, FieldError> = {};
  for (const issue of issues) {
    // shortcut: a root Issue (no `path`) and a `symbol` segment aren't
    // mapped yet; #192 sends the first to `errors.root` and drops the second.
    const fieldName = (issue.path ?? []).map(String).join('.');
    fieldErrorByName[fieldName] ??= { type: issue.code, message: issue.message };
  }
  return fieldErrorByName;
};

/**
 * A React Hook Form resolver validating the form with `schema`, an
 * Interpreted or a Compiled Schema. `useForm` infers its field values from
 * the Schema's `Input` and `handleSubmit`'s data from its `Output`. A valid
 * form submits the Schema's `Output`; an invalid one gets, for each field,
 * the first Issue reported at its path as `{ type: <IssueCode>, message }`.
 * It validates synchronously.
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
export const pvlResolver = <Input extends FieldValues, Output, Context = unknown>(
  schema: Schema<Input, Output>,
): Resolver<Input, Context, Output> => {
  return (values, _context, resolverOptions) => {
    const result = schema.validate(values);
    if (result.issues) {
      return {
        values: {},
        errors: toNestErrors(mapIssuesToFieldErrors(result.issues), resolverOptions),
      };
    }
    return { values: result.value, errors: {} };
  };
};
