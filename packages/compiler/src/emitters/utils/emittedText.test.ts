import { ISSUE_CODE } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { readRuntimeArguments } from '../../testing/schema.js';
import type { EmittedCheck, EmittedIssue } from '../types/emittedText.js';
import {
  emitCheck,
  emitCoercion,
  emitOutputStatement,
  emitShortCircuitCondition,
  emitSlotCheck,
  emitTransform,
  emitTypeCheck,
  emitVariableDeclaration,
} from './emittedText.js';

const ISSUE = '{ code: "CUSTOM", message: "m", path: p }' as EmittedIssue;
const LONG = 'é'.repeat(10_000);

describe('emitCheck', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because every argument is a typed string the compiler writes; an absent `loopHead` is covered below.
  // N/A: an empty `loopHead`, because `.strict()` passes its `for` head or none.

  it('pushes its Issue when the condition holds', () => {
    expect(emitCheck({ failsWhen: 'x < 3', issue: ISSUE })).toBe(
      `if (x < 3) {\n  issues.push(${ISSUE});\n}`,
    );
  });

  it('runs the check once per iteration of the loop it is given', () => {
    expect(
      emitCheck({
        failsWhen: 'key !== "a"',
        issue: ISSUE,
        loopHead: 'for (const key of Object.keys(input1))',
      }),
    ).toBe(
      `for (const key of Object.keys(input1)) {\n  if (key !== "a") {\n    issues.push(${ISSUE});\n  }\n}`,
    );
  });

  it('keeps an empty, a non-ASCII and a very long condition as written', () => {
    expect(emitCheck({ failsWhen: '', issue: ISSUE })).toBe(`if () {\n  issues.push(${ISSUE});\n}`);
    expect(emitCheck({ failsWhen: `x !== "${LONG}"`, issue: ISSUE })).toBe(
      `if (x !== "${LONG}") {\n  issues.push(${ISSUE});\n}`,
    );
  });
});

describe('emitTypeCheck', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because every argument is typed and written by the compiler; an absent `options` and `issueCode` are covered below.

  it('reports INVALID_TYPE with the default message when its factory has no { message }', () => {
    expect(
      emitTypeCheck({
        failsWhen: 'typeof field0 !== "string"',
        options: undefined,
        defaultMessage: 'Expected string',
        issuePath: '[...path1, "name"]',
      }),
    ).toBe(
      'if (typeof field0 !== "string") {\n  issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path1, "name"] });\n}',
    );
  });

  it('reports the code it is given, as a literal or an enum reports INVALID_VALUE', () => {
    expect(
      emitTypeCheck({
        failsWhen: 'value !== "a"',
        options: undefined,
        defaultMessage: 'Value does not match the literal',
        issuePath: 'path',
        issueCode: ISSUE_CODE.INVALID_VALUE,
      }),
    ).toBe(
      'if (value !== "a") {\n  issues.push({ code: "INVALID_VALUE", message: "Value does not match the literal", path: path });\n}',
    );
  });

  it('reports its factory’s static message instead of the default one', () => {
    expect(
      emitTypeCheck({
        failsWhen: 'x',
        options: { message: 'Name, please 😀' },
        defaultMessage: 'Expected string',
        issuePath: 'path',
      }),
    ).toBe(
      'if (x) {\n  issues.push({ code: "INVALID_TYPE", message: "Name, please 😀", path: path });\n}',
    );
  });

  it('reads its factory’s message off a Runtime Argument when it was passed one', () => {
    const [options] = readRuntimeArguments();

    expect(
      emitTypeCheck({
        failsWhen: 'x',
        options,
        defaultMessage: 'Expected string',
        issuePath: 'path',
      }),
    ).toBe(
      'if (x) {\n  issues.push({ code: "INVALID_TYPE", message: (this.arg0?.message ?? "Expected string") || "Invalid type", path: path });\n}',
    );
  });

  it('escapes the quotes and line breaks of a message', () => {
    expect(
      emitTypeCheck({
        failsWhen: 'x',
        options: undefined,
        defaultMessage: 'a "b"\n',
        issuePath: 'p',
      }),
    ).toBe(
      String.raw`if (x) {
  issues.push({ code: "INVALID_TYPE", message: "a \"b\"\n", path: p });
}`,
    );
  });
});

describe('emitSlotCheck', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because every argument is typed and written by the compiler; an absent `elseCheck` is covered below.

  const SLOT_ARGS = {
    local: 'probe0',
    localType: 'boolean',
    probe: 'Set.prototype.has.call(field0, undefined)',
    slot: '[[SetData]]',
    options: undefined,
    defaultMessage: 'Expected set',
    issuePath: '[...path1, "tags"]',
  };

  const SLOT_CHECK = [
    'let probe0: boolean | undefined;',
    'try {',
    '  probe0 = Set.prototype.has.call(field0, undefined);',
    '} catch {',
    '  // No [[SetData]] slot.',
    '}',
    'if (probe0 === undefined) {',
    '  issues.push({ code: "INVALID_TYPE", message: "Expected set", path: [...path1, "tags"] });',
    '}',
  ].join('\n');

  it('probes the slot into its local, then reports INVALID_TYPE when the probe threw', () => {
    expect(emitSlotCheck(SLOT_ARGS)).toBe(SLOT_CHECK);
  });

  it('runs its else check only once the slot is there', () => {
    expect(
      emitSlotCheck({
        ...SLOT_ARGS,
        elseCheck: 'if (Number.isNaN(probe0)) {\n  issues.push(x);\n}' as EmittedCheck,
      }),
    ).toBe(`${SLOT_CHECK} else if (Number.isNaN(probe0)) {\n  issues.push(x);\n}`);
  });

  it('reports its factory’s message, a Runtime Argument’s included', () => {
    const [options] = readRuntimeArguments();

    expect(emitSlotCheck({ ...SLOT_ARGS, options })).toContain(
      'message: (this.arg0?.message ?? "Expected set") || "Invalid type"',
    );
  });
});

describe('emitShortCircuitCondition', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the condition is a typed string the compiler writes.

  it('is the condition as written', () => {
    expect(emitShortCircuitCondition({ acceptsWhen: 'field0 === undefined' })).toBe(
      'field0 === undefined',
    );
    expect(emitShortCircuitCondition({ acceptsWhen: '' })).toBe('');
    expect(emitShortCircuitCondition({ acceptsWhen: `x === "${LONG}"` })).toBe(`x === "${LONG}"`);
  });
});

describe('emitCoercion', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the statement is a typed string the compiler writes.

  it('is the statement as written, on one line or several', () => {
    expect(emitCoercion({ statement: 'field0 = String(field0);' })).toBe(
      'field0 = String(field0);',
    );
    expect(emitCoercion({ statement: 'if (a) {\n  b();\n}' })).toBe('if (a) {\n  b();\n}');
    expect(emitCoercion({ statement: '' })).toBe('');
  });
});

describe('emitTransform', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the statement is a typed string the compiler writes.

  it('is the statement as written', () => {
    const statement = 'field0 = this.arg0.call(undefined, field0 as never);';
    expect(emitTransform({ statement })).toBe(statement);
    expect(emitTransform({ statement: '' })).toBe('');
  });
});

describe('emitOutputStatement', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the statement is a typed string the compiler writes.

  it('is the statement as written, a special key’s included', () => {
    expect(emitOutputStatement({ statement: 'output1["name"] = field0;' })).toBe(
      'output1["name"] = field0;',
    );
    expect(emitOutputStatement({ statement: 'output1["__proto__"] = field0;' })).toBe(
      'output1["__proto__"] = field0;',
    );
    expect(emitOutputStatement({ statement: '' })).toBe('');
  });
});

describe('emitVariableDeclaration', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because every argument is a typed string the compiler writes; an absent `type` is covered below.
  // N/A: a multi-line initializer, because every composite passes a one-line expression, which `js` keeps.

  it('declares a const of the type it is given', () => {
    expect(emitVariableDeclaration({ name: 'output2', type: 'unknown[]', initializer: '[]' })).toBe(
      'const output2: unknown[] = [];',
    );
  });

  it('leaves the type inferred without one', () => {
    expect(
      emitVariableDeclaration({ name: 'input1', initializer: 'value as Record<string, unknown>' }),
    ).toBe('const input1 = value as Record<string, unknown>;');
  });

  it('writes an empty type annotation as given', () => {
    expect(emitVariableDeclaration({ name: 'a', type: '', initializer: '1' })).toBe(
      'const a:  = 1;',
    );
  });

  it('keeps a non-ASCII and a very long initializer whole', () => {
    expect(emitVariableDeclaration({ name: 'a', initializer: `"${LONG}"` })).toBe(
      `const a = "${LONG}";`,
    );
  });
});
