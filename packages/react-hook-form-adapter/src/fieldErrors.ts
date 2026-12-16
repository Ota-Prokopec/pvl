// How `pvlResolver` turns a Schema's Issues into React Hook Form field errors
// (ADR-0059). The barrel leaves it out: none of it is public API.
import { ISSUE_CODE, type Issue } from '@pcvl/schema';
import type { FieldError, ValidateResult } from 'react-hook-form';
import { ROOT_FIELD_NAME } from './consts.js';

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
export const spellFieldNameOfIssue = (issue: Issue): string => {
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
export const addReportedMessage = (
  reportedMessages: ValidateResult,
  message: string,
): ValidateResult => {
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
export const mapIssuesToFieldErrors = ({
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
