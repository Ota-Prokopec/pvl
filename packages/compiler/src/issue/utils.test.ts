import * as vm from 'node:vm';
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { readRuntimeArguments } from '../testing/schema.js';
import {
  emitConstraintIssue,
  emitIssue,
  emitIssueCountBeforeValueChildrenValidationName,
  emitIssueCountBeforeValueValidationName,
  emitIssueLiteral,
  emitNoNewIssuesCondition,
  getRootIssuePathInitialization,
} from './utils.js';

const TOO_SHORT = DEFAULT_MESSAGES.stringSchema.min;

/** What the emitted `expression` evaluates to in this realm, with `path` in scope and `this.argN` reading `runtimeArguments[N]`. */
const evaluate = (
  expression: string,
  {
    path = [],
    runtimeArguments = [],
  }: { path?: unknown; runtimeArguments?: ReadonlyArray<unknown> } = {},
): unknown => {
  const run = vm.runInThisContext(`(function (path) { return (${expression}); })`) as (
    this: Record<string, unknown>,
    path: unknown,
  ) => unknown;
  return run.call(
    Object.fromEntries(
      runtimeArguments.map((argument, index) => [`arg${String(index)}`, argument]),
    ),
    path,
  );
};

/** The message `pvl.string().min(3, options)` reports for `'a'`, the interpreted reference. */
const interpretedMinMessage = (options: unknown): unknown => {
  const result = pvl
    .string()
    .min(3, options as never)
    .validate('a');
  return result.issues?.[0]?.message;
};

describe('emitIssueLiteral', () => {
  // N/A: wrong types, `undefined` and `null`, because every field is typed and written by an Emitter.
  // N/A: numbers, collections, special keys and objects, because the message and path are expressions placed as written.

  it('writes an Issue literal of its code, message and path expressions', () => {
    expect(
      emitIssueLiteral({ code: 'TOO_SMALL', message: '"too short"', path: '[...path1, "name"]' }),
    ).toBe('{ code: "TOO_SMALL", message: "too short", path: [...path1, "name"] }');
  });

  it('places the message and path expressions as written, unquoted', () => {
    expect(
      emitIssueLiteral({ code: 'INVALID_TYPE', message: 'this.arg0', path: 'undefined' }),
    ).toBe('{ code: "INVALID_TYPE", message: this.arg0, path: undefined }');
  });

  it('places empty expressions as they are', () => {
    expect(emitIssueLiteral({ code: 'INVALID_TYPE', message: '', path: '' })).toBe(
      '{ code: "INVALID_TYPE", message: , path:  }',
    );
  });
});

describe('emitIssue', () => {
  // N/A: wrong types, `undefined` and `null`, because every field is typed and written by an Emitter.
  // N/A: numbers, collections and objects, because the message is a string and the path an expression.

  it('writes the message as a literal', () => {
    expect(emitIssue({ code: 'TOO_SMALL', message: 'too short', path: '[...path1, "name"]' })).toBe(
      '{ code: "TOO_SMALL", message: "too short", path: [...path1, "name"] }',
    );
  });

  it('falls back on an empty message as `@pcvl/schema` does', () => {
    expect(emitIssue({ code: 'TOO_SMALL', message: '', path: 'path' })).toBe(
      `{ code: "TOO_SMALL", message: ${JSON.stringify(DEFAULT_MESSAGES.common.empty)}, path: path }`,
    );
  });

  it.each([
    ['quotes and a backslash', 'say "hi" \\ there'],
    ['a newline', 'line\nbreak'],
    ['non-ASCII text', 'příliš 😀 שלום'],
    ['a very long message', 'a'.repeat(10_000)],
    ['`__proto__`', '__proto__'],
    ['a closing script tag', '</script>'],
  ])('writes %s so it evaluates back to the message', (_label, message) => {
    expect(
      evaluate(emitIssue({ code: 'TOO_SMALL', message, path: 'path' }), { path: ['a'] }),
    ).toStrictEqual({
      code: 'TOO_SMALL',
      message,
      path: ['a'],
    });
  });
});

describe('emitConstraintIssue', () => {
  // N/A: wrong types, because the options are typed as Check Options, a Runtime Argument or none; what a Runtime Argument holds at runtime is a case below.
  // N/A: numbers, collections and special keys, because the message is a string and the path an expression.

  it('writes the options’ message', () => {
    expect(
      emitConstraintIssue({
        code: 'TOO_SMALL',
        path: '[...path, "name"]',
        options: { message: 'short' },
        defaultMessage: TOO_SHORT,
      }),
    ).toBe('{ code: "TOO_SMALL", message: "short", path: [...path, "name"] }');
  });

  it.each<[string, { message?: string } | undefined]>([
    ['no options', undefined],
    ['options with no message', {}],
  ])('writes the default message for %s', (_label, options) => {
    expect(
      emitConstraintIssue({ code: 'TOO_SMALL', path: 'path', options, defaultMessage: TOO_SHORT }),
    ).toBe(`{ code: "TOO_SMALL", message: ${JSON.stringify(TOO_SHORT)}, path: path }`);
  });

  it('falls back on an empty message as `@pcvl/schema` does', () => {
    expect(
      evaluate(
        emitConstraintIssue({
          code: 'TOO_SMALL',
          path: 'path',
          options: { message: '' },
          defaultMessage: TOO_SHORT,
        }),
      ),
    ).toStrictEqual({
      code: 'TOO_SMALL',
      message: interpretedMinMessage({ message: '' }),
      path: [],
    });
  });

  it('writes a Runtime Argument’s message as an expression read off the instance', () => {
    const [, second] = readRuntimeArguments();
    expect(
      emitConstraintIssue({
        code: 'TOO_SMALL',
        path: 'path',
        options: second,
        defaultMessage: TOO_SHORT,
      }),
    ).toBe(
      `{ code: "TOO_SMALL", message: (this.arg1?.message ?? ${JSON.stringify(TOO_SHORT)}) || ${JSON.stringify(DEFAULT_MESSAGES.common.empty)}, path: path }`,
    );
  });

  it.each<[string, unknown]>([
    ['a message', { message: 'short' }],
    ['an empty message', { message: '' }],
    ['no message', {}],
    ['`undefined`', undefined],
    ['`null`', null],
    ['an undefined message', { message: undefined }],
    ['a non-ASCII message', { message: 'příliš 😀' }],
    ['a frozen object', Object.freeze({ message: 'frozen' })],
  ])(
    'reports, for a Runtime Argument holding %s, the message `@pcvl/schema` reports',
    (_label, options) => {
      const [first] = readRuntimeArguments();
      const issue = evaluate(
        emitConstraintIssue({
          code: 'TOO_SMALL',
          path: 'path',
          options: first,
          defaultMessage: TOO_SHORT,
        }),
        { runtimeArguments: [options] },
      );
      expect(issue).toStrictEqual({
        code: 'TOO_SMALL',
        message: interpretedMinMessage(options),
        path: [],
      });
    },
  );
});

describe('getRootIssuePathInitialization', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the name is a parameter name the Frame writes.

  it('writes the path when it is non-empty, else `undefined`', () => {
    expect(getRootIssuePathInitialization('path')).toBe('path.length > 0 ? path : undefined');
  });

  it.each<[string, ReadonlyArray<PropertyKey>, unknown]>([
    ['an empty path', [], undefined],
    ['a path of one key', ['name'], ['name']],
    ['a path of an index', [0], [0]],
  ])('evaluates, for %s, as `@pcvl/schema`’s Issue does', (_label, path, expected) => {
    expect(evaluate(getRootIssuePathInitialization('path'), { path })).toStrictEqual(expected);
  });
});

describe('emitIssueCountBeforeValueValidationName', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the value is a local name the Scope numbers.

  it.each([
    ['field0', 'issueCountBeforeField0Validation'],
    ['value', 'issueCountBeforeValueValidation'],
    ['', 'issueCountBeforeValidation'],
    ['Field0', 'issueCountBeforeField0Validation'],
  ])('names the count before %j', (value, expected) => {
    expect(emitIssueCountBeforeValueValidationName(value)).toBe(expected);
  });
});

describe('emitIssueCountBeforeValueChildrenValidationName', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the value is a local name the Scope numbers.

  it.each([
    ['field0', 'issueCountBeforeField0ChildrenValidation'],
    ['value', 'issueCountBeforeValueChildrenValidation'],
    ['', 'issueCountBeforeChildrenValidation'],
  ])('names the count before the children of %j', (value, expected) => {
    expect(emitIssueCountBeforeValueChildrenValidationName(value)).toBe(expected);
  });

  it('never names the same local as the value’s own count', () => {
    expect(emitIssueCountBeforeValueChildrenValidationName('field0')).not.toBe(
      emitIssueCountBeforeValueValidationName('field0'),
    );
  });
});

describe('emitNoNewIssuesCondition', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the name is a local the Frame declares.

  it('compares the Issue count with the count held', () => {
    expect(emitNoNewIssuesCondition('issueCountBeforeField0Validation')).toBe(
      'issues.length === issueCountBeforeField0Validation',
    );
  });

  it.each<[number, unknown[], boolean]>([
    [0, [], true],
    [1, [{}], true],
    [0, [{}], false],
  ])('holds, for a count of %d and %j, when no Issue was added', (count, issues, expected) => {
    expect(vm.runInNewContext(emitNoNewIssuesCondition('count'), { count, issues })).toBe(expected);
  });
});
