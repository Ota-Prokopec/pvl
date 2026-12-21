import { describe, expect, it } from 'vitest';
import type {
  EmittedCheck,
  EmittedCoercion,
  EmittedOutputStatement,
  EmittedShortCircuitCondition,
  EmittedVariableDeclaration,
} from '../emitters/types/emittedText.js';
import type {
  CompositeLocalVariableNames,
  SchemaCompositeParts,
} from '../emitters/types/schemaParts.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import type { SchemaTypes } from '../spelledType/types.js';
import { Frame } from './frame.js';
import {
  composeBaseCheckElse,
  composeCompositeStatements,
  groupPreModifierSteps,
  spellCompiledSchemaType,
} from './utils.js';

const NULL_CONDITION = 'field0 === null' as EmittedShortCircuitCondition;
const UNDEFINED_CONDITION = 'field0 === undefined' as EmittedShortCircuitCondition;
const COERCION = 'field0 = String(field0);' as EmittedCoercion;
const BASE_CHECK = 'if (typeof field0 !== "string") {\n  issues.push(1);\n}' as EmittedCheck;
const MIN_CHECK = 'if (field0.length < 3) {\n  issues.push(2);\n}' as EmittedCheck;

/** The locals of a composite, each ending in `number`. */
const localsEndingIn = (number: number): CompositeLocalVariableNames => ({
  input: `input${String(number)}`,
  output: `output${String(number)}`,
  index: `index${String(number)}`,
  element: `element${String(number)}`,
  path: `path${String(number)}`,
});

/** A composite's parts, with no declaration, child check or output statement unless given. */
const compositeOf = (parts: Partial<SchemaCompositeParts> = {}): SchemaCompositeParts => ({
  locals: localsEndingIn(2),
  declarations: [],
  childChecks: [],
  setsChildrenApart: false,
  outputStatements: [],
  ...parts,
});

/** Spelled types of `input` and `output` that never admit `undefined`. */
const typesOf = (input: string, output = input): SchemaTypes => ({
  input: { text: input, undefinedness: UNDEFINEDNESS.NEVER },
  output: { text: output, undefinedness: UNDEFINEDNESS.NEVER },
});

describe('groupPreModifierSteps', () => {
  // N/A: wrong types, `undefined` and `null`, because the steps are typed and emitted by an Emitter.
  // N/A: numbers, strings, special keys and objects, because the steps' text is placed as written.

  it('groups conditions chained one after another', () => {
    expect(
      groupPreModifierSteps({
        steps: [
          { shortCircuitCondition: NULL_CONDITION },
          { shortCircuitCondition: UNDEFINED_CONDITION },
        ],
      }),
    ).toStrictEqual([{ conditions: [NULL_CONDITION, UNDEFINED_CONDITION] }]);
  });

  it('keeps a conversion apart, splitting the conditions around it', () => {
    expect(
      groupPreModifierSteps({
        steps: [
          { shortCircuitCondition: NULL_CONDITION },
          { coercion: COERCION },
          { shortCircuitCondition: UNDEFINED_CONDITION },
        ],
      }),
    ).toStrictEqual([
      { conditions: [NULL_CONDITION] },
      { coercion: COERCION },
      { conditions: [UNDEFINED_CONDITION] },
    ]);
  });

  it('keeps two conversions in a row apart', () => {
    expect(
      groupPreModifierSteps({ steps: [{ coercion: COERCION }, { coercion: COERCION }] }),
    ).toStrictEqual([{ coercion: COERCION }, { coercion: COERCION }]);
  });

  it('groups nothing for no steps', () => {
    expect(groupPreModifierSteps({ steps: [] })).toStrictEqual([]);
  });

  it('keeps a condition written twice twice', () => {
    expect(
      groupPreModifierSteps({
        steps: [
          { shortCircuitCondition: NULL_CONDITION },
          { shortCircuitCondition: NULL_CONDITION },
        ],
      }),
    ).toStrictEqual([{ conditions: [NULL_CONDITION, NULL_CONDITION] }]);
  });

  it('leaves its argument as it was', () => {
    const steps = Object.freeze([
      Object.freeze({ shortCircuitCondition: NULL_CONDITION }),
      Object.freeze({ shortCircuitCondition: UNDEFINED_CONDITION }),
    ]);
    expect(() => groupPreModifierSteps({ steps })).not.toThrow();
    expect(steps).toHaveLength(2);
  });
});

describe('composeBaseCheckElse', () => {
  // N/A: wrong types, `undefined` and `null` beyond a missing base check, because both are typed and emitted by an Emitter.
  // N/A: numbers, strings, special keys and objects, because the statements' text is placed as written.

  it('places the statements in the base check’s `else`', () => {
    expect(
      composeBaseCheckElse({ baseCheck: BASE_CHECK, statements: [MIN_CHECK, 'next();'] }),
    ).toStrictEqual([
      'if (typeof field0 !== "string") {\n  issues.push(1);\n} else {\n  if (field0.length < 3) {\n    issues.push(2);\n  }\n  next();\n}',
    ]);
  });

  it('is the base check alone when nothing runs after it', () => {
    expect(composeBaseCheckElse({ baseCheck: BASE_CHECK, statements: [] })).toStrictEqual([
      BASE_CHECK,
    ]);
  });

  it('is the statements on their own with no base check', () => {
    expect(composeBaseCheckElse({ baseCheck: undefined, statements: [MIN_CHECK] })).toStrictEqual([
      MIN_CHECK,
    ]);
  });

  it('is empty with neither', () => {
    expect(composeBaseCheckElse({ baseCheck: undefined, statements: [] })).toStrictEqual([]);
  });

  it('keeps an empty statement as an empty line', () => {
    expect(
      composeBaseCheckElse({ baseCheck: 'if (a) {}' as EmittedCheck, statements: [''] }),
    ).toStrictEqual(['if (a) {} else {\n\n}']);
  });
});

describe('composeCompositeStatements', () => {
  // N/A: wrong types, `undefined` and `null`, because the target and parts are typed and emitted by an Emitter.
  // N/A: numbers, special keys and objects, because the parts' text is placed as written.

  const TARGET = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "tags"]' });

  it('declares the path and the Issue count, then gates the post-modifiers on the children', () => {
    expect(
      composeCompositeStatements({
        target: TARGET,
        postModifierChecks: ['if (output2.length < 1) { issues.push(3); }' as EmittedCheck],
        composite: compositeOf({
          declarations: ['const output2: unknown[] = [];' as EmittedVariableDeclaration],
          childChecks: ['for (;;) {}'],
        }),
      }),
    ).toStrictEqual([
      'const path2 = [...path1, "tags"];',
      'const issueCountBeforeField0ChildrenValidation = issues.length;',
      'const output2: unknown[] = [];',
      'for (;;) {}',
      'if (issues.length === issueCountBeforeField0ChildrenValidation) {\n  if (output2.length < 1) { issues.push(3); }\n}',
      'field0 = output2;',
    ]);
  });

  it('declares no path and no count with neither children nor post-modifiers', () => {
    expect(
      composeCompositeStatements({
        target: Frame.rootCheckingTarget,
        postModifierChecks: [],
        composite: compositeOf({
          locals: localsEndingIn(1),
          declarations: [
            'const input1 = value as Record<string, unknown>;' as EmittedVariableDeclaration,
            'const output1: Record<string, unknown> = {};' as EmittedVariableDeclaration,
          ],
          setsChildrenApart: true,
        }),
      }),
    ).toStrictEqual([
      'const input1 = value as Record<string, unknown>;',
      'const output1: Record<string, unknown> = {};',
      '',
      'value = output1;',
    ]);
  });

  it('declares the path for post-modifiers alone, as `.strict()` reports under it', () => {
    expect(
      composeCompositeStatements({
        target: TARGET,
        postModifierChecks: [MIN_CHECK],
        composite: compositeOf(),
      }).slice(0, 2),
    ).toStrictEqual([
      'const path2 = [...path1, "tags"];',
      'const issueCountBeforeField0ChildrenValidation = issues.length;',
    ]);
  });

  it('declares the path but no count for children alone', () => {
    expect(
      composeCompositeStatements({
        target: TARGET,
        postModifierChecks: [],
        composite: compositeOf({ childChecks: ['check();'] }),
      }),
    ).toStrictEqual(['const path2 = [...path1, "tags"];', 'check();', 'field0 = output2;']);
  });

  it('sets children apart by a blank line before, between and after them when asked', () => {
    expect(
      composeCompositeStatements({
        target: TARGET,
        postModifierChecks: [],
        composite: compositeOf({
          childChecks: ['first();', 'second();'],
          setsChildrenApart: true,
          outputStatements: ['output2.a = 1;' as EmittedOutputStatement],
        }),
      }),
    ).toStrictEqual([
      'const path2 = [...path1, "tags"];',
      '',
      'first();',
      '',
      'second();',
      '',
      'output2.a = 1;',
      'field0 = output2;',
    ]);
  });
});

describe('spellCompiledSchemaType', () => {
  // N/A: wrong types, `undefined` and `null` beyond a missing shape type, because every argument is typed and spelled by an Emitter.
  // N/A: numbers, special keys and objects, because the types' text is placed as written.

  it('spells `PvlSchema` of its types alone', () => {
    expect(
      spellCompiledSchemaType({
        types: typesOf('string'),
        isStandalone: false,
        shapeOrElementType: undefined,
      }),
    ).toBe('PvlSchema<string, string>');
  });

  it('adds the Standalone marker when marked', () => {
    expect(
      spellCompiledSchemaType({
        types: typesOf('string'),
        isStandalone: true,
        shapeOrElementType: undefined,
      }),
    ).toBe('PvlSchema<string, string> & PvlStandaloneMarker');
  });

  it('adds its shape type', () => {
    expect(
      spellCompiledSchemaType({
        types: typesOf('{ name: string }'),
        isStandalone: false,
        shapeOrElementType: '{ readonly shape: {} }',
      }),
    ).toBe('PvlSchema<{ name: string }, { name: string }> & { readonly shape: {} }');
  });

  it('adds both, the marker first', () => {
    expect(
      spellCompiledSchemaType({
        types: typesOf('string[]', 'number'),
        isStandalone: true,
        shapeOrElementType: 'E',
      }),
    ).toBe('PvlSchema<string[], number> & PvlStandaloneMarker & E');
  });

  it('keeps an empty shape type as an empty member', () => {
    expect(
      spellCompiledSchemaType({
        types: typesOf('string'),
        isStandalone: false,
        shapeOrElementType: '',
      }),
    ).toBe('PvlSchema<string, string> & ');
  });
});
