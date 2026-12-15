// How the emitted code reports an Issue: the Issue literal a failed check
// pushes onto `issues`, its message as a literal, the Issue path of an Issue
// at the root, and the Gates a `Frame` places: the names of the Issue counts
// they compare with, and their condition.
import { upperFirst } from 'lodash-es';
import {
  DEFAULT_MESSAGES,
  replaceEmptyIssueMessage,
  type CheckOptions,
  type IssueCode,
  type IssueProps,
} from '@pcvl/schema';
import type { EmittedIssue } from '../emitters/types/emittedText.js';
import { js } from '../emitters/utils/js.js';
import { RuntimeArgument } from '../runtimeArgument/runtimeArgument.js';

/** What {@link emitIssueLiteral} writes an Issue literal from: its code, and its message and path, each as an expression. */
export type EmitIssueLiteralArgs = {
  code: IssueCode;
  message: string;
  path: string;
};

/**
 * An Issue literal, which a failed check pushes onto `issues`: the one place
 * an `EmittedIssue` is written.
 *
 * ```ts
 * emitIssueLiteral({ code: 'TOO_SMALL', message: '"too short"', path: '[...path1, "name"]' })
 * // '{ code: "TOO_SMALL", message: "too short", path: [...path1, "name"] }'
 * ```
 */
const emitIssueLiteral = ({ code, message, path }: EmitIssueLiteralArgs): EmittedIssue => {
  return js`{ code: ${JSON.stringify(code)}, message: ${message}, path: ${path} }` as EmittedIssue;
};

/**
 * What {@link emitIssue} writes an Issue literal from: the props of
 * `@pcvl/schema`'s own Issue, its `path` as an expression.
 */
export type EmitIssueArgs = Omit<IssueProps, 'path'> & {
  /** The Issue's path, as an expression. */
  path: string;
};

/**
 * An Issue as a plain object literal, importing nothing, its message written
 * as a literal. The message goes through `@pcvl/schema`'s own
 * `replaceEmptyIssueMessage`, so an empty custom message falls back exactly
 * as the interpreted path's does.
 *
 * ```ts
 * emitIssue({ code: 'TOO_SMALL', message: 'too short', path: '[...path1, "name"]' })
 * // '{ code: "TOO_SMALL", message: "too short", path: [...path1, "name"] }'
 * emitIssue({ code: 'TOO_SMALL', message: '', path: '[...path1, "name"]' })
 * // '{ code: "TOO_SMALL", message: "Invalid type", path: [...path1, "name"] }'
 * ```
 */
export const emitIssue = ({ code, message, path }: EmitIssueArgs): EmittedIssue => {
  return emitIssueLiteral({
    code,
    message: JSON.stringify(replaceEmptyIssueMessage(message)),
    path,
  });
};

/** What {@link emitConstraintIssue} writes an Issue literal from. */
export type EmitConstraintIssueArgs = {
  code: IssueCode;
  /** The Issue's path, as an expression. */
  path: string;
  /** The options of the check that reports it: as written, a Runtime Argument, or none. */
  options: CheckOptions | RuntimeArgument | undefined;
  /** Its default message, read from `DEFAULT_MESSAGES`. */
  defaultMessage: string;
};

/**
 * The Issue a check taking options reports when it fails (a Constraint, or a
 * base check given its factory's `{ message }`), as an object literal, with
 * its message decided as the interpreted path decides it: the options'
 * `message` when there is one, else the default, and `@pcvl/schema`'s own
 * `replaceEmptyIssueMessage` for an empty one. A message written as a literal
 * is the literal; one a Runtime Argument decides is an expression the check
 * evaluates.
 *
 * ```ts
 * emitConstraintIssue({ code: 'TOO_SMALL', path: '[...path, "name"]', options: { message: 'short' }, defaultMessage })
 * // '{ code: "TOO_SMALL", message: "short", path: [...path, "name"] }'
 * emitConstraintIssue({ code: 'TOO_SMALL', path, options: undefined, defaultMessage: 'String is too short' })
 * // '{ code: "TOO_SMALL", message: "String is too short", path: … }'
 * emitConstraintIssue({ code: 'TOO_SMALL', path, options: <the 2nd Runtime Argument>, defaultMessage: 'String is too short' })
 * // '{ code: "TOO_SMALL", message: (this.arg1?.message ?? "String is too short") || "Invalid type", path: … }'
 * ```
 */
export const emitConstraintIssue = ({
  code,
  path,
  options,
  defaultMessage,
}: EmitConstraintIssueArgs): EmittedIssue => {
  if (options instanceof RuntimeArgument) {
    // A message a Runtime Argument decides is only known when the check runs,
    // and the emitted code imports nothing, so `||` mirrors
    // `replaceEmptyIssueMessage` there, with the text it replaces an empty one
    // with. The differential test's empty Runtime Argument message keeps the
    // two in step.
    const message = `(${options.emitReading()}?.message ?? ${JSON.stringify(defaultMessage)}) || ${JSON.stringify(DEFAULT_MESSAGES.common.empty)}`;
    return emitIssueLiteral({ code, message, path });
  }
  return emitIssue({ code, message: options?.message ?? defaultMessage, path });
};

/**
 * The Issue path of an Issue about a Compiled Schema's root value, at
 * `_validate`'s `path` parameter: `undefined` when it is empty, as
 * `@pcvl/schema`'s own `Issue` makes it.
 *
 * ```ts
 * getRootIssuePathInitialization('path') // 'path.length > 0 ? path : undefined'
 * ```
 */
export const getRootIssuePathInitialization = (pathVariableName: string): string => {
  return js`${pathVariableName}.length > 0 ? ${pathVariableName} : undefined`;
};

/**
 * The name of the local holding the count of Issues taken before `value`'s
 * validation, which its transform's Gate compares with. It is named after
 * the value, which is unique in its Compiled Schema, so no two clash.
 *
 * ```ts
 * emitIssueCountBeforeValueValidationName('field0') // 'issueCountBeforeField0Validation'
 * ```
 */
export const emitIssueCountBeforeValueValidationName = (value: string): string => {
  return js`issueCountBefore${upperFirst(value)}Validation`;
};

/**
 * The name of the local holding the count of Issues taken before the
 * validation of `value`'s children, which its post-modifiers' Gate compares
 * with. It is named after the composite's value, as its transform's is,
 * with a suffix of its own, so the two never clash.
 *
 * ```ts
 * emitIssueCountBeforeValueChildrenValidationName('field0') // 'issueCountBeforeField0ChildrenValidation'
 * ```
 */
export const emitIssueCountBeforeValueChildrenValidationName = (value: string): string => {
  return js`issueCountBefore${upperFirst(value)}ChildrenValidation`;
};

/**
 * A Gate's condition: no Issue was added since the count of Issues held in
 * `issueCountVariableName` was taken.
 *
 * ```ts
 * emitNoNewIssuesCondition('issueCountBeforeField0Validation') // 'issues.length === issueCountBeforeField0Validation'
 * ```
 */
export const emitNoNewIssuesCondition = (issueCountVariableName: string): string => {
  return js`issues.length === ${issueCountVariableName}`;
};
