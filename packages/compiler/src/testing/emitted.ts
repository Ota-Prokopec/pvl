// Runs emitted checks as a Compiled Schema's `_validate` runs them, at its
// own parameters, so an Emitter's unit test can compare what they report
// and accept with the interpreted `@pcvl/schema` Schema's Result.
import * as vm from 'node:vm';
import { pvl } from '@pcvl/schema';
import { ts } from 'ts-morph';
import { expect } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import type { Schema } from '../schemas/schema.js';

/** A Result as plain data: its Issues as plain objects, or the value it accepted. */
export type PlainResult = { issues: ReadonlyArray<unknown> } | { value: unknown };

/** A Schema of `@pcvl/schema`, as far as these tests read it. */
export type InterpretedSchema = { validate: (value: unknown) => PlainResult };

/**
 * `result` as plain data, so a Result whose Issues are `@pcvl/schema`'s
 * `Issue` instances equals one whose Issues are emitted object literals.
 *
 * ```ts
 * toPlainResult(pvl.string().validate(1)) // { issues: [{ code: 'INVALID_TYPE', message: 'Expected string', path: undefined }] }
 * ```
 */
export const toPlainResult = (result: PlainResult): PlainResult =>
  'issues' in result && result.issues !== undefined
    ? { issues: result.issues.map((issue) => ({ ...(issue as object) })) }
    : { value: (result as { value: unknown }).value };

/** The Issues `result` reports, none when it accepted its value. */
export const issuesOf = (result: PlainResult): ReadonlyArray<unknown> => {
  const plain = toPlainResult(result);
  return 'issues' in plain ? plain.issues : [];
};

/**
 * What `statements`, emitted at `Frame.rootCheckingTarget`, give for
 * `input`, as a Result: the Issues they push, or the value they leave.
 * They are type-stripped and run in this realm, reading
 * `runtimeArguments[N]` as `this.argN`.
 *
 * ```ts
 * runEmitted(['if (typeof value !== "string") { issues.push({ … }); }'], 1) // { issues: [{ code: 'INVALID_TYPE', … }] }
 * ```
 */
export const runEmitted = (
  statements: ReadonlyArray<string>,
  input: unknown,
  runtimeArguments: ReadonlyArray<unknown> = [],
): PlainResult => {
  const source = `(function (value: unknown, path: ReadonlyArray<PropertyKey>) {\nconst issues: unknown[] = [];\n${statements.join('\n')}\nreturn issues.length > 0 ? { issues } : { value };\n})`;
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  });
  const validate = vm.runInThisContext(outputText) as (
    this: Record<string, unknown>,
    value: unknown,
    path: ReadonlyArray<PropertyKey>,
  ) => PlainResult;
  const thisArgument = Object.fromEntries(
    runtimeArguments.map((argument, index) => [`arg${String(index)}`, argument]),
  );
  return validate.call(thisArgument, input, []);
};

/**
 * What `schema`'s checks, emitted by its own Emitter at the root and
 * composed by its Frame, give for `input`, as a Result.
 *
 * ```ts
 * runSchema(readSchema('pvl.string().min(3)'), 'ab') // { issues: [{ code: 'TOO_SMALL', … }] }
 * ```
 */
export const runSchema = (
  schema: Schema,
  input: unknown,
  runtimeArguments: ReadonlyArray<unknown> = [],
): PlainResult => {
  const target = Frame.rootCheckingTarget;
  const parts = schema.emitter._emitSchemaParts({ schema, target, scope: new Scope() });
  return runEmitted(Frame.composeChecks({ target, parts }), input, runtimeArguments);
};

/**
 * The interpreted Schema `expression` builds, JavaScript reading `pvl`, the
 * reference a compiled one is compared with.
 *
 * ```ts
 * interpret('pvl.string().min(3)').validate('ab') // { issues: [<Issue TOO_SMALL>] }
 * ```
 */
export const interpret = (expression: string): InterpretedSchema =>
  (vm.runInThisContext(`(pvl) => ${expression}`) as (p: typeof pvl) => InterpretedSchema)(pvl);

/**
 * Expects `statements`, emitted at `Frame.rootCheckingTarget`, to report on
 * each of `inputs` the Issues the `interpreted` Schema reports, reading
 * `runtimeArguments` as `runEmitted` does.
 *
 * ```ts
 * expectIssuesAsInterpreted({ statements: [<.min(3)'s check at the root>], interpreted: pvl.string().min(3), inputs: ['ab', 'abc'] })
 * ```
 */
export const expectIssuesAsInterpreted = ({
  statements,
  interpreted,
  inputs,
  runtimeArguments = [],
}: {
  statements: ReadonlyArray<string>;
  interpreted: InterpretedSchema;
  inputs: ReadonlyArray<unknown>;
  runtimeArguments?: ReadonlyArray<unknown>;
}): void => {
  for (const input of inputs) {
    expect(issuesOf(runEmitted(statements, input, runtimeArguments))).toStrictEqual(
      issuesOf(interpreted.validate(input)),
    );
  }
};

/** What validating gave: its Result as plain data, or the name of the error it threw. */
const outcomeOf = (validate: () => PlainResult): PlainResult | { throws: string } => {
  try {
    return toPlainResult(validate());
  } catch (error) {
    return { throws: error instanceof Error ? error.name : String(error) };
  }
};

/**
 * Expects `schema`'s checks, emitted and composed at the root
 * (`runSchema`), to give on each of `inputs` the Result the `interpreted`
 * Schema gives, its Issues or the value it accepts, or to throw the same
 * error.
 *
 * ```ts
 * expectResultsAsInterpreted({ schema: readSchema('pvl.number().coerce()'), interpreted: pvl.number().coerce(), inputs: ['1', 'a'] })
 * ```
 */
export const expectResultsAsInterpreted = ({
  schema,
  interpreted,
  inputs,
  runtimeArguments = [],
}: {
  schema: Schema;
  interpreted: InterpretedSchema;
  inputs: ReadonlyArray<unknown>;
  runtimeArguments?: ReadonlyArray<unknown>;
}): void => {
  for (const input of inputs) {
    expect(outcomeOf(() => runSchema(schema, input, runtimeArguments))).toStrictEqual(
      outcomeOf(() => interpreted.validate(input)),
    );
  }
};
