// `pvlResolver`, the React Hook Form resolver that validates a form with a
// pvl Schema, interpreted or compiled, and maps each Issue to a field error
// (ADR-0059).
import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers';
import { ISSUE_CODE, type Issue, type Schema } from '@pcvl/schema';
import type { FieldError, FieldValues, Resolver, ValidateResult } from 'react-hook-form';
import { ROOT_FIELD_NAME } from './consts.js';
import type { PvlResolverOptions } from './types.js';

/**
 * The React Hook Form name of the field an Issue is about: its `path` joined
 * with dots, `symbol` segments left out. An Issue about no single field, one
 * with no `path` or `.strict()`'s `UNRECOGNIZED_KEY`, is about `root`.
 *
 * ```ts
 * ['tags', 0, 'label']            // 'tags.0.label'
 * ['address', Symbol('m'), 'city'] // 'address.city'
 * undefined                       // 'root'
 * ['nickname'] (UNRECOGNIZED_KEY) // 'root'
 * ```
 */
const spellFieldNameOfIssue = (issue: Issue): string => {
  if (issue.code === ISSUE_CODE.UNRECOGNIZED_KEY) {
    return ROOT_FIELD_NAME;
  }
  const fieldName = (issue.path ?? [])
    .filter((segment) => typeof segment !== 'symbol')
    .map(String)
    .join('.');
  return fieldName || ROOT_FIELD_NAME;
};

/**
 * `message` added to the messages a field error's `types` already holds for
 * its code: `message` alone for the first, else the list of all of them.
 *
 * ```ts
 * addReportedMessage(undefined, 'b')  // 'b'
 * addReportedMessage('a', 'b')        // ['a', 'b']
 * addReportedMessage(['a', 'b'], 'c') // ['a', 'b', 'c']
 * ```
 */
const addReportedMessage = (reportedMessages: ValidateResult, message: string): ValidateResult => {
  if (Array.isArray(reportedMessages)) {
    return [...reportedMessages, message];
  }
  if (typeof reportedMessages === 'string') {
    return [reportedMessages, message];
  }
  return message;
};

/** What {@link mapIssuesToFieldErrors} maps: the Issues, and whether each field error collects every one of its Issues (`criteriaMode: 'all'`). */
type MapIssuesToFieldErrorsArgs = {
  issues: ReadonlyArray<Issue>;
  collectsEveryIssue: boolean;
};

/**
 * Each field's error, keyed by its React Hook Form name: the first Issue
 * reported for it, its `code` as the error's `type`. With
 * `collectsEveryIssue`, it also carries every Issue's message in `types`
 * keyed by code, a repeated code as the list of its messages.
 *
 * ```ts
 * // [{ code: 'TOO_SMALL', message: 'a', path: ['name'] },
 * //  { code: 'CUSTOM',    message: 'b', path: ['name'] },
 * //  { code: 'CUSTOM',    message: 'c', path: ['name'] }]
 * { name: { type: 'TOO_SMALL', message: 'a' } }
 * // collectsEveryIssue:
 * { name: { type: 'TOO_SMALL', message: 'a', types: { TOO_SMALL: 'a', CUSTOM: ['b', 'c'] } } }
 * ```
 */
const mapIssuesToFieldErrors = ({
  issues,
  collectsEveryIssue,
}: MapIssuesToFieldErrorsArgs): Record<string, FieldError> => {
  const fieldErrorByName: Record<string, FieldError> = {};
  for (const issue of issues) {
    const fieldError = (fieldErrorByName[spellFieldNameOfIssue(issue)] ??= {
      type: issue.code,
      message: issue.message,
    });
    if (collectsEveryIssue) {
      const messagesByCode = (fieldError.types ??= {});
      messagesByCode[issue.code] = addReportedMessage(messagesByCode[issue.code], issue.message);
    }
  }
  return fieldErrorByName;
};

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
