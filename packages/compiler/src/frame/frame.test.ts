import * as vm from 'node:vm';
import { pvl } from '@pcvl/schema';
import { ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import type {
  EmittedCheck,
  EmittedCoercion,
  EmittedShortCircuitCondition,
  EmittedTransform,
} from '../emitters/types/emittedText.js';
import type { SchemaParts } from '../emitters/types/schemaParts.js';
import { Scope } from '../scope.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import type { SchemaTypes } from '../spelledType/types.js';
import {
  expectResultsAsInterpreted,
  interpret,
  toPlainResult,
  type PlainResult,
} from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readSchema } from '../testing/schema.js';
import { Frame, type ComposeSchemaArgs } from './frame.js';

const DECLARATIONS =
  'declare const trim: (value: string) => string;\ndeclare const max: number;' as const;

const BASE_CHECK = 'if (typeof value !== "string") { issues.push(1); }' as EmittedCheck;
const MAX_CHECK = 'if (value.length > 2) { issues.push(2); }' as EmittedCheck;
const UNDEFINED_CONDITION = 'value === undefined' as EmittedShortCircuitCondition;
const NULL_CONDITION = 'value === null' as EmittedShortCircuitCondition;
const COERCION = 'value = String(value);' as EmittedCoercion;
const TRANSFORM = 'value = value.trim();' as EmittedTransform;

/** Parts with nothing but `parts`. */
const partsOf = (parts: Partial<SchemaParts>): SchemaParts => ({
  baseCheck: undefined,
  preModifierSteps: [],
  postModifierChecks: [],
  ...parts,
});

/** `expression`'s parts, emitted at the root by its own Emitter. */
const rootPartsOf = (expression: string): SchemaParts => {
  const schema = readSchema(expression, DECLARATIONS);
  return schema.emitter._emitSchemaParts({
    schema,
    target: Frame.rootCheckingTarget,
    scope: new Scope(),
  });
};

const STRING_TYPES: SchemaTypes = {
  input: { text: 'string', undefinedness: UNDEFINEDNESS.NEVER },
  output: { text: 'string', undefinedness: UNDEFINEDNESS.NEVER },
};

/** The arguments of `composeSchema` for `pvl.string()`, with `args` over them. */
const composeArgsOf = (args: Partial<ComposeSchemaArgs> = {}): ComposeSchemaArgs => ({
  className: 'PvlCompiledSchema0',
  types: STRING_TYPES,
  isStandalone: false,
  indentation: '',
  runtimeArguments: [],
  standaloneProperty: undefined,
  parts: rootPartsOf('pvl.string()'),
  ...args,
});

/** A Compiled Schema as the class expression `composeSchema` writes builds it, type-stripped and run in this realm, reading `scope`'s names. */
type BuiltSchema = {
  validate: (value: unknown) => PlainResult;
  standalone: () => BuiltSchema;
  _standalone: boolean;
  '~standard': { version: number; vendor: string; validate: (value: unknown) => PlainResult };
};

/** The Compiled Schema `expression` builds, with each of `scope`'s names in scope. */
const build = (expression: string, scope: Readonly<Record<string, unknown>> = {}): BuiltSchema => {
  const names = Object.keys(scope);
  const { outputText } = ts.transpileModule(
    `(function (${names.join(', ')}) {\nreturn ${expression};\n})`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
  );
  const run = vm.runInThisContext(outputText) as (...values: unknown[]) => BuiltSchema;
  return run(...names.map((name) => scope[name]));
};

describe('Frame.rootCheckingTarget', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, strings, collections, special keys and objects, because it is a constant computed once.

  it('checks the root at `_validate`’s parameters, its Issues at no path when the path is empty', () => {
    expect(Frame.rootCheckingTarget).toStrictEqual({
      value: 'value',
      path: 'path',
      issuePath: 'path.length > 0 ? path : undefined',
    });
  });
});

describe('Frame.createNestedCheckingTarget', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the value and path are expressions the Frame writes.

  it('reports an Issue about the value at its path', () => {
    expect(
      Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' }),
    ).toStrictEqual({
      value: 'field0',
      path: '[...path1, "name"]',
      issuePath: '[...path1, "name"]',
    });
  });

  it.each([
    ['an empty value and path', '', ''],
    ['a `__proto__` key', 'field1', '[...path1, "__proto__"]'],
    ['a non-ASCII key', 'field2', '[...path1, "příliš"]'],
  ])('keeps %s as written', (_label, value, path) => {
    expect(Frame.createNestedCheckingTarget({ value, path })).toStrictEqual({
      value,
      path,
      issuePath: path,
    });
  });
});

describe('Frame.composeChecks', () => {
  // N/A: wrong types, `undefined` and `null`, because the target and parts are typed and emitted by an Emitter; the wrong values a composed check is handed are SAMPLES, below.

  it('puts the post-modifiers in the base check’s `else`, behind the short-circuit guard', () => {
    expect(
      Frame.composeChecks({
        target: Frame.rootCheckingTarget,
        parts: partsOf({
          preModifierSteps: [{ shortCircuitCondition: UNDEFINED_CONDITION }],
          baseCheck: BASE_CHECK,
          postModifierChecks: [MAX_CHECK],
        }),
      }),
    ).toStrictEqual([
      'if (!((value === undefined))) {\n  if (typeof value !== "string") { issues.push(1); } else {\n    if (value.length > 2) { issues.push(2); }\n  }\n}',
    ]);
  });

  it('shares one guard between conditions in a row, negating any of them holding', () => {
    expect(
      Frame.composeChecks({
        target: Frame.rootCheckingTarget,
        parts: partsOf({
          preModifierSteps: [
            { shortCircuitCondition: NULL_CONDITION },
            { shortCircuitCondition: UNDEFINED_CONDITION },
          ],
          baseCheck: BASE_CHECK,
        }),
      }),
    ).toStrictEqual([
      'if (!((value === null) || (value === undefined))) {\n  if (typeof value !== "string") { issues.push(1); }\n}',
    ]);
  });

  it('places a conversion before what follows it, inside an earlier guard', () => {
    expect(
      Frame.composeChecks({
        target: Frame.rootCheckingTarget,
        parts: partsOf({
          preModifierSteps: [
            { shortCircuitCondition: UNDEFINED_CONDITION },
            { coercion: COERCION },
          ],
          baseCheck: BASE_CHECK,
        }),
      }),
    ).toStrictEqual([
      'if (!((value === undefined))) {\n  value = String(value);\n  if (typeof value !== "string") { issues.push(1); }\n}',
    ]);
  });

  it('gates a transform on no new Issue, after the short-circuit too', () => {
    expect(
      Frame.composeChecks({
        target: Frame.rootCheckingTarget,
        parts: partsOf({
          preModifierSteps: [{ shortCircuitCondition: UNDEFINED_CONDITION }],
          baseCheck: BASE_CHECK,
          transform: TRANSFORM,
        }),
      }),
    ).toStrictEqual([
      'const issueCountBeforeValueValidation = issues.length;',
      'if (!((value === undefined))) {\n  if (typeof value !== "string") { issues.push(1); }\n}',
      'if (issues.length === issueCountBeforeValueValidation) {\n  value = value.trim();\n}',
    ]);
  });

  it('is empty, guard and all, with nothing to check', () => {
    expect(
      Frame.composeChecks({
        target: Frame.rootCheckingTarget,
        parts: partsOf({ preModifierSteps: [{ shortCircuitCondition: UNDEFINED_CONDITION }] }),
      }),
    ).toStrictEqual([]);
  });

  it('keeps a conversion with nothing else to check', () => {
    expect(
      Frame.composeChecks({
        target: Frame.rootCheckingTarget,
        parts: partsOf({ preModifierSteps: [{ coercion: COERCION }] }),
      }),
    ).toStrictEqual([COERCION]);
  });

  it('composes a composite’s statements in its base check’s `else`', () => {
    const statements = Frame.composeChecks({
      target: Frame.rootCheckingTarget,
      parts: rootPartsOf('pvl.array(pvl.string()).min(1)'),
    });
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatch(/^if \(!Array\.isArray\(value\)\) \{/u);
    expect(statements[0]).toContain('} else {\n  const path1 = path;');
  });

  it.each([
    'pvl.string().optional().min(3).transform(trim)',
    'pvl.string().nullable().optional().max(2)',
    'pvl.number().optional().coerce()',
    'pvl.array(pvl.string().min(1)).min(1).optional()',
    'pvl.object({ name: pvl.string(), age: pvl.number().optional() }).strict()',
    'pvl.any().optional()',
  ])('composes %s to give the interpreted Result on every sample', (expression) => {
    expectResultsAsInterpreted({
      schema: readSchema(expression, DECLARATIONS),
      interpreted: interpret(expression.replace('trim', '((value) => value.trim())')),
      inputs: [
        ...SAMPLES.map(([, value]) => value),
        '  ab  ',
        'abcd',
        { name: 'a', age: 1 },
        ['', 'a'],
      ],
      runtimeArguments: [(value: string): string => value.trim()],
    });
  });
});

describe('Frame.replacesValue', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, strings, special keys and objects, because the parts are typed and emitted by an Emitter.

  it.each([
    ['pvl.string().min(3)', false],
    ['pvl.string().optional()', false],
    ['pvl.any()', false],
    ['pvl.string().coerce()', true],
    ['pvl.array(pvl.string())', true],
    ['pvl.object({})', true],
    ['pvl.string().transform(trim)', true],
  ])('answers for %s', (expression, expected) => {
    expect(Frame.replacesValue(rootPartsOf(expression))).toBe(expected);
  });

  it('is false for no parts', () => {
    expect(Frame.replacesValue(partsOf({}))).toBe(false);
  });
});

describe('Frame.composeSchema', () => {
  // N/A: wrong types, `undefined` and `null`, because every argument is typed and written by an Emitter.
  // N/A: special keys and objects, because every argument's text is placed as written.

  it('writes the class expression of a Compiled Schema with one Runtime Argument', () => {
    const { expression, type } = Frame.composeSchema(
      composeArgsOf({
        runtimeArguments: [
          { fieldName: 'arg0', type: 'number', passedExpression: 'max', typeParameter: undefined },
        ],
        parts: rootPartsOf('pvl.string().max(max)'),
      }),
    );
    expect(type).toBe('PvlSchema<string, string>');
    expect(expression).toBe(
      [
        '(new (class PvlCompiledSchema0 implements PvlSchema<string, string> {',
        '  declare readonly [PVL_SCHEMA_BRAND]: true;',
        '  readonly _standalone: boolean = false;',
        '',
        '  constructor(readonly arg0: number) {}',
        '',
        '  get "~standard"(): PvlStandardSchemaProps<string, string> {',
        '    return { version: 1, vendor: "@pcvl/schema", types: undefined, validate: (value: unknown) => this.validate(value) };',
        '  }',
        '',
        '  validate(value: unknown): PvlResult<string> {',
        '    return this._validate(value, []) as PvlResult<string>;',
        '  }',
        '',
        '  _validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {',
        '    const issues: PvlIssue[] = [];',
        '    if (typeof value !== "string") {',
        '      issues.push({ code: "INVALID_TYPE", message: "Expected string", path: path.length > 0 ? path : undefined });',
        '    } else {',
        '      if (value.length > this.arg0) {',
        '        issues.push({ code: "TOO_BIG", message: "String is too long", path: path.length > 0 ? path : undefined });',
        '      }',
        '    }',
        '    return issues.length > 0 ? { issues } : { value };',
        '  }',
        '',
        '  standalone(): this & PvlStandaloneMarker {',
        '    return Object.assign(Object.create(Object.getPrototypeOf(this) as object) as this, this, { _standalone: true }) as unknown as this & PvlStandaloneMarker;',
        '  }',
        '})(max) as PvlSchema<string, string>)',
      ].join('\n'),
    );
  });

  it('builds a Compiled Schema validating as its Interpreted Schema does', () => {
    const { expression } = Frame.composeSchema(
      composeArgsOf({
        runtimeArguments: [
          { fieldName: 'arg0', type: 'number', passedExpression: 'max', typeParameter: undefined },
        ],
        parts: rootPartsOf('pvl.string().max(max)'),
      }),
    );
    const compiled = build(expression, { max: 2 });
    const interpreted = pvl.string().max(2);
    for (const [, value] of [...SAMPLES, ['ab', 'ab'] as const]) {
      expect(toPlainResult(compiled.validate(value))).toStrictEqual(
        toPlainResult(interpreted.validate(value)),
      );
      expect(toPlainResult(compiled['~standard'].validate(value))).toStrictEqual(
        toPlainResult(interpreted['~standard'].validate(value) as PlainResult),
      );
    }
    expect(compiled['~standard'].version).toBe(1);
    expect(compiled['~standard'].vendor).toBe(interpreted['~standard'].vendor);
  });

  it('hands back a copy reporting `_standalone` from `standalone()`', () => {
    const compiled = build(Frame.composeSchema(composeArgsOf()).expression);
    const marked = compiled.standalone();
    expect(compiled._standalone).toBe(false);
    expect(marked._standalone).toBe(true);
    expect(marked).not.toBe(compiled);
    expect(Object.getPrototypeOf(marked)).toBe(Object.getPrototypeOf(compiled));
    expect(toPlainResult(marked.validate(1))).toStrictEqual(toPlainResult(compiled.validate(1)));
  });

  it('declares the Standalone brand and reports `_standalone` when marked', () => {
    const { expression, type } = Frame.composeSchema(composeArgsOf({ isStandalone: true }));
    expect(type).toBe('PvlSchema<string, string> & PvlStandaloneMarker');
    expect(expression).toContain(
      '  declare readonly [PVL_SCHEMA_BRAND]: true;\n  declare readonly [PVL_STANDALONE_BRAND]: true;\n  readonly _standalone: boolean = true;',
    );
    expect(build(expression)._standalone).toBe(true);
  });

  it('writes no constructor with no Runtime Argument and no standalone property', () => {
    const { expression } = Frame.composeSchema(composeArgsOf());
    expect(expression).not.toContain('constructor');
    expect(expression).toMatch(/\}\)\(\) as PvlSchema<string, string>\)$/u);
  });

  it('declares a standalone property, building it in the constructor', () => {
    const { expression, type } = Frame.composeSchema(
      composeArgsOf({
        runtimeArguments: [
          { fieldName: 'arg0', type: 'number', passedExpression: 'max', typeParameter: undefined },
        ],
        standaloneProperty: {
          type: '{ readonly shape: {} }',
          declaration: 'readonly shape: {};',
          statement: 'this.shape = {};',
        },
      }),
    );
    expect(type).toBe('PvlSchema<string, string> & { readonly shape: {} }');
    expect(expression).toContain(
      '  readonly _standalone: boolean = false;\n\n  readonly shape: {};\n\n  constructor(readonly arg0: number) {\n    this.shape = {};\n  }',
    );
  });

  it('writes a constructor building a standalone property with no Runtime Argument', () => {
    const { expression } = Frame.composeSchema(
      composeArgsOf({
        standaloneProperty: {
          type: 'E',
          declaration: 'readonly element: unknown;',
          statement: 'this.element = 1;',
        },
      }),
    );
    expect(expression).toContain('  constructor() {\n    this.element = 1;\n  }');
  });

  it('writes no constructor for a standalone property its declaration initializes', () => {
    const { expression } = Frame.composeSchema(
      composeArgsOf({
        standaloneProperty: {
          type: 'E',
          declaration: 'readonly element = 1;',
          statement: undefined,
        },
      }),
    );
    expect(expression).toContain('  readonly element = 1;');
    expect(expression).not.toContain('constructor');
  });

  it('builds a generic arrow function for Runtime Arguments naming a type parameter', () => {
    const { expression, type } = Frame.composeSchema(
      composeArgsOf({
        types: {
          input: { text: 'string', undefinedness: UNDEFINEDNESS.NEVER },
          output: { text: 'TArg1Output', undefinedness: UNDEFINEDNESS.CONDITIONAL },
        },
        runtimeArguments: [
          { fieldName: 'arg0', type: 'number', passedExpression: 'max', typeParameter: undefined },
          {
            fieldName: 'arg1',
            type: '(value: string) => TArg1Output',
            passedExpression: 'trim',
            typeParameter: 'TArg1Output = unknown',
          },
        ],
        parts: rootPartsOf('pvl.string().max(max).transform(trim)'),
      }),
    );
    expect(type).toBe('PvlSchema<string, TArg1Output>');
    expect(expression).toMatch(
      /^\(<TArg1Output = unknown,>\(arg0: number, arg1: \(value: string\) => TArg1Output\): PvlSchema<string, TArg1Output> => new \(class PvlCompiledSchema0 /u,
    );
    expect(expression).toMatch(/\}\)\(arg0, arg1\)\)\(max, trim\)$/u);
    const compiled = build(expression, { max: 4, trim: (value: string) => value.trim() });
    expect(toPlainResult(compiled.validate(' ab '))).toStrictEqual({ value: 'ab' });
    expect(toPlainResult(compiled.validate(' abcd '))).toStrictEqual(
      toPlainResult(pvl.string().max(4).validate(' abcd ')),
    );
  });

  it('indents every line after the first by the indentation, leaving empty lines empty', () => {
    const plain = Frame.composeSchema(composeArgsOf()).expression;
    const indented = Frame.composeSchema(composeArgsOf({ indentation: '    ' })).expression;
    expect(indented).toBe(
      plain
        .split('\n')
        .map((line, index) => (index === 0 || line === '' ? line : `    ${line}`))
        .join('\n'),
    );
  });

  it.each([
    ['an empty class name', ''],
    ['a non-ASCII class name', 'PvlSchémà'],
  ])('writes %s as given', (_label, className) => {
    expect(Frame.composeSchema(composeArgsOf({ className })).expression).toMatch(
      new RegExp(`^\\(new \\(class ${className} implements`, 'u'),
    );
  });
});
