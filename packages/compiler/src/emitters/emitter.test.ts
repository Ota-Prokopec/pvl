import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { RuntimeArgument } from '../runtimeArgument/runtimeArgument.js';
import { Scope } from '../scope.js';
import type { Schema } from '../schemas/schema.js';
import type { SchemaModifierCall } from '../schemas/types/modifierCall.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import { readSchema } from '../testing/schema.js';
import { ArraySchemaEmitter } from './arraySchemaEmitter.js';
import { BooleanSchemaEmitter } from './booleanSchemaEmitter.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import { Emitter } from './emitter.js';
import { EnumSchemaEmitter } from './enumSchemaEmitter.js';
import { ObjectSchemaEmitter } from './objectSchemaEmitter.js';
import { StringSchemaEmitter } from './stringSchemaEmitter.js';

const DECLARATIONS = [
  'declare const max: number;',
  'declare const trim: (value: unknown) => string;',
  'declare const isOk: (value: unknown) => boolean;',
].join('\n');

/** The Schema of `expression`, whose free names are declared Runtime Arguments. */
const read = (expression: string): Schema => readSchema(expression, DECLARATIONS);

/** `schema`'s first call of `name`. */
const callOf = (schema: Schema, name: string): SchemaModifierCall => {
  const found = schema.calls.find((call) => call.name === name);
  if (found === undefined) {
    throw new Error(`No .${name}() is chained.`);
  }
  return found;
};

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });

/** The Issue a check at `FIELD` pushes. */
const fieldIssue = (code: string, message: string): string =>
  `issues.push({ code: "${code}", message: "${message}", path: [...path1, "name"] });`;

/** Whether `indented` is `plain` with every non-empty line after its first indented by `indentation`. */
const isIndentedBy = (indented: string, plain: string, indentation: string): boolean =>
  indented ===
  plain
    .split('\n')
    .map((line, index) => (index === 0 || line === '' ? line : `${indentation}${line}`))
    .join('\n');

/** An emitter of no schema, whose `parameterTypes` the base `_spellParameterTypes` reads. */
class TypedEmitter extends Emitter {
  public static override readonly parameterTypes = { max: ['number'] };
}

describe('Emitter._emitSchemaParts', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema, target and scope are typed and built by the compiler.

  it('emits a Schema with no Modifier as its base check alone', () => {
    const schema = read('pvl.string()');

    expect(
      StringSchemaEmitter._emitSchemaParts({ schema, target: FIELD, scope: new Scope() }),
    ).toStrictEqual({
      baseCheck: `if (typeof field0 !== "string") {\n  ${fieldIssue('INVALID_TYPE', 'Expected string')}\n}`,
      preModifierSteps: [],
      postModifierChecks: [],
      transform: undefined,
      composite: undefined,
    });
  });

  it('emits every part of a primitive’s chain at its target', () => {
    const schema = read('pvl.string().optional().min(3).transform(trim)');

    expect(
      StringSchemaEmitter._emitSchemaParts({ schema, target: FIELD, scope: new Scope() }),
    ).toStrictEqual({
      baseCheck: `if (typeof field0 !== "string") {\n  ${fieldIssue('INVALID_TYPE', 'Expected string')}\n}`,
      preModifierSteps: [{ shortCircuitCondition: 'field0 === undefined' }],
      postModifierChecks: [
        `if (field0.length < 3) {\n  ${fieldIssue('TOO_SMALL', 'String is too short')}\n}`,
      ],
      transform: 'field0 = this.arg0.call(undefined, field0 as never);',
      composite: undefined,
    });
  });

  it('checks a composite’s output with its post-modifiers, and transforms its own value', () => {
    const schema = read('pvl.array(pvl.string()).min(1).transform(trim)');
    const parts = ArraySchemaEmitter._emitSchemaParts({
      schema,
      target: FIELD,
      scope: new Scope(),
    });

    expect(parts.composite?.locals.output).toBe('output1');
    expect(parts.postModifierChecks).toStrictEqual([
      `if (output1.length < 1) {\n  ${fieldIssue('TOO_SMALL', 'Array has too few elements')}\n}`,
    ]);
    expect(parts.transform).toBe('field0 = this.arg0.call(undefined, field0 as never);');
  });

  it('numbers a composite’s locals from the scope before any Schema nested in it', () => {
    const scope = new Scope();
    scope.nextCompositeLocals();
    const schema = read('pvl.array(pvl.array(pvl.string()))');

    const parts = ArraySchemaEmitter._emitSchemaParts({ schema, target: FIELD, scope });

    expect(parts.composite?.locals.output).toBe('output2');
    expect(parts.composite?.childChecks.join('\n')).toContain('output3');
  });
});

describe('Emitter.emitPreModifierSteps', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema and target are typed and built by the compiler.

  it('writes each pre-modifier’s step, in chain order', () => {
    const schema = read('pvl.string().nullable().coerce().optional()');

    expect(StringSchemaEmitter.emitPreModifierSteps({ schema, target: FIELD })).toStrictEqual([
      { shortCircuitCondition: 'field0 === null' },
      { coercion: 'field0 = String(field0);' },
      { shortCircuitCondition: 'field0 === undefined' },
    ]);
  });

  it('writes .default()’s conversion reading its Runtime Argument', () => {
    const schema = read('pvl.string().default("x")');

    expect(StringSchemaEmitter.emitPreModifierSteps({ schema, target: FIELD })).toStrictEqual([
      { coercion: 'if (field0 === undefined) {\n  field0 = this.arg0;\n}' },
    ]);
  });

  it('is empty for a Schema with only post-modifiers', () => {
    const schema = read('pvl.string().min(3).refine(isOk)');

    expect(StringSchemaEmitter.emitPreModifierSteps({ schema, target: FIELD })).toStrictEqual([]);
  });

  it('throws when its table has no method for a pre-modifier, a bug in an emitter', () => {
    const schema = read('pvl.string().coerce()');

    expect(() => EnumSchemaEmitter.emitPreModifierSteps({ schema, target: FIELD })).toThrow(
      'EnumSchemaEmitter has no method to emit .coerce() with.',
    );
  });
});

describe('Emitter.emitPostModifierSteps', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema, targets and locals are typed and built by the compiler.

  it('writes each post-modifier’s check in chain order, with no transform', () => {
    const schema = read('pvl.string().min(3).max(20)');

    expect(
      StringSchemaEmitter.emitPostModifierSteps({
        schema,
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: undefined,
      }),
    ).toStrictEqual({
      postModifierChecks: [
        `if (field0.length < 3) {\n  ${fieldIssue('TOO_SMALL', 'String is too short')}\n}`,
        `if (field0.length > 20) {\n  ${fieldIssue('TOO_BIG', 'String is too long')}\n}`,
      ],
      transform: undefined,
    });
  });

  it('sets .transform()’s call apart, at the Schema’s own value', () => {
    const schema = read('pvl.string().refine(isOk).transform(trim)');
    const output = Frame.createNestedCheckingTarget({
      value: 'output2',
      path: '[...path1, "name"]',
    });

    const steps = StringSchemaEmitter.emitPostModifierSteps({
      schema,
      target: output,
      schemaTarget: FIELD,
      compositeLocals: undefined,
    });

    expect(steps.postModifierChecks).toHaveLength(1);
    expect(steps.postModifierChecks[0]).toContain(
      'if (!this.arg0.call(undefined, output2 as never))',
    );
    expect(steps.transform).toBe('field0 = this.arg1.call(undefined, field0 as never);');
  });

  it('leaves out a method writing nothing', () => {
    const schema = read('pvl.object({}).passthrough()');

    expect(
      ObjectSchemaEmitter.emitPostModifierSteps({
        schema,
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: undefined,
      }),
    ).toStrictEqual({ postModifierChecks: [], transform: undefined });
  });

  it('is empty for a Schema with only pre-modifiers', () => {
    const schema = read('pvl.string().optional()');

    expect(
      StringSchemaEmitter.emitPostModifierSteps({
        schema,
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: undefined,
      }),
    ).toStrictEqual({ postModifierChecks: [], transform: undefined });
  });

  it('throws when its table has no method for a post-modifier, a bug in an emitter', () => {
    const schema = read('pvl.string().min(3)');

    expect(() =>
      BooleanSchemaEmitter.emitPostModifierSteps({
        schema,
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: undefined,
      }),
    ).toThrow('BooleanSchemaEmitter has no method to emit .min() with.');
  });
});

describe('Emitter._spellParameterTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the Schema and its call are read from the AST into typed objects.
  // N/A: `__proto__` and `constructor` as a call's name, because `compilesMethod` reads own keys only and gates every call before its types are spelled.

  it('is its emitter’s parameterTypes for the method of the call’s name', () => {
    const schema = read('pvl.string().max(3)');

    expect(
      TypedEmitter._spellParameterTypes({ schema, call: callOf(schema, 'max') }),
    ).toStrictEqual(['number']);
  });

  it('is undefined for a method its emitter has no types for', () => {
    const schema = read('pvl.string().min(3)');

    expect(
      TypedEmitter._spellParameterTypes({ schema, call: callOf(schema, 'min') }),
    ).toBeUndefined();
    expect(Emitter._spellParameterTypes({ schema, call: callOf(schema, 'min') })).toBeUndefined();
  });
});

describe('Emitter._spellFactoryParameterTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because `factoryOptionsPosition` is a fixed static of each Schema subclass.

  it('types a factory taking only { message } as Check Options', () => {
    expect(Emitter._spellFactoryParameterTypes({ schema: read('pvl.string()') })).toStrictEqual([
      CHECK_OPTIONS_TYPE_STRING,
    ]);
  });

  it('types its { message } after the arguments always read statically', () => {
    expect(Emitter._spellFactoryParameterTypes({ schema: read('pvl.literal("a")') })).toStrictEqual(
      [undefined, CHECK_OPTIONS_TYPE_STRING],
    );
  });

  it('is empty for a factory taking no { message }', () => {
    expect(Emitter._spellFactoryParameterTypes({ schema: read('pvl.any()') })).toStrictEqual([]);
  });
});

describe('Emitter._spellFactoryTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema is read from the AST into a typed object.

  it('types a primitive by its factory’s name, which never admits undefined', () => {
    const string = { text: 'string', undefinedness: UNDEFINEDNESS.NEVER };
    const boolean = { text: 'boolean', undefinedness: UNDEFINEDNESS.NEVER };

    expect(Emitter._spellFactoryTypes({ schema: read('pvl.string()') })).toStrictEqual({
      input: string,
      output: string,
    });
    expect(Emitter._spellFactoryTypes({ schema: read('pvl.boolean()') })).toStrictEqual({
      input: boolean,
      output: boolean,
    });
  });
});

describe('Emitter._spellTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema is read from the AST into a typed object.

  it('is the factory’s types, widened for no Modifier', () => {
    const string = { text: 'string', undefinedness: UNDEFINEDNESS.NEVER };

    expect(Emitter._spellTypes({ schema: read('pvl.string().optional()') })).toStrictEqual({
      input: string,
      output: string,
    });
  });
});

describe('Emitter.emitNestedSchemaChecks', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because every argument is typed and written by a composite's emitter; an absent `valueType` is covered below.

  it('reads the value into a const, then checks it at its path', () => {
    expect(
      StringSchemaEmitter.emitNestedSchemaChecks({
        schema: read('pvl.string().min(3)'),
        value: 'field0',
        valueType: undefined,
        read: 'input1["name"]',
        path: '[...path1, "name"]',
        scope: new Scope(),
      }),
    ).toBe(
      [
        'const field0 = input1["name"];',
        'if (typeof field0 !== "string") {',
        `  ${fieldIssue('INVALID_TYPE', 'Expected string')}`,
        '} else {',
        '  if (field0.length < 3) {',
        `    ${fieldIssue('TOO_SMALL', 'String is too short')}`,
        '  }',
        '}',
      ].join('\n'),
    );
  });

  it('declares the value with its type, when it is given one', () => {
    expect(
      StringSchemaEmitter.emitNestedSchemaChecks({
        schema: read('pvl.string()'),
        value: 'element1',
        valueType: 'unknown',
        read: 'value[index1]',
        path: '[...path1, index1]',
        scope: new Scope(),
      }),
    ).toMatch(/^const element1: unknown = value\[index1\];\nif \(typeof element1 !== "string"\)/u);
  });

  it('declares a value its checks replace with let', () => {
    const checks = StringSchemaEmitter.emitNestedSchemaChecks({
      schema: read('pvl.string().transform(trim)'),
      value: 'field0',
      valueType: undefined,
      read: 'input1["name"]',
      path: '[...path1, "name"]',
      scope: new Scope(),
    });

    expect(checks).toMatch(/^let field0 = input1\["name"\];\n/u);
    expect(checks).toContain('field0 = this.arg0.call(undefined, field0 as never);');
  });

  it('declares a composite’s value with let, as its output replaces it', () => {
    const checks = ArraySchemaEmitter.emitNestedSchemaChecks({
      schema: read('pvl.array(pvl.string())'),
      value: 'element1',
      valueType: 'unknown',
      read: 'value[index1]',
      path: '[...path1, index1]',
      scope: new Scope(),
    });

    expect(checks).toMatch(/^let element1: unknown = value\[index1\];\n/u);
    expect(checks).toContain('element1 = output1;');
  });

  it('reads a special or non-ASCII key as written', () => {
    expect(
      StringSchemaEmitter.emitNestedSchemaChecks({
        schema: read('pvl.string()'),
        value: 'field0',
        valueType: undefined,
        read: 'input1["__proto__"]',
        path: '[...path1, "é😀"]',
        scope: new Scope(),
      }),
    ).toBe(
      'const field0 = input1["__proto__"];\nif (typeof field0 !== "string") {\n  issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path1, "é😀"] });\n}',
    );
  });
});

describe('Emitter.emitCompiledSchema', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because every argument is typed and built by the compiler.

  const object = read('pvl.object({ name: pvl.string() })');
  const plain = ObjectSchemaEmitter.emitCompiledSchema({
    schema: object,
    className: 'PvlCompiledSchema0',
    indentation: '',
    hoistedNameByExpression: new Map(),
  });

  it('casts an instance of its class up to its types and the shape it exposes', () => {
    expect(plain.type).toBe(
      'PvlSchema<{ name: string }, { name: string }> & { readonly shape: {} }',
    );
    expect(plain.expression).toMatch(
      /^\(new \(class PvlCompiledSchema0 implements PvlSchema<\{ name: string \}, \{ name: string \}> \{\n/u,
    );
    expect(plain.expression).toMatch(
      /\n\}\)\(\) as PvlSchema<\{ name: string \}, \{ name: string \}> & \{ readonly shape: \{\} \}\)$/u,
    );
  });

  it('checks the Schema at the root, in _validate', () => {
    expect(plain.expression).toContain(
      '  _validate(value: unknown, path: ReadonlyArray<PropertyKey>): PvlResult<unknown> {\n    const issues: PvlIssue[] = [];\n    if (typeof value !== "object"',
    );
    expect(plain.expression).toContain(
      'issues.push({ code: "INVALID_TYPE", message: "Expected object", path: path.length > 0 ? path : undefined });',
    );
    expect(plain.expression).toContain('      value = output1;\n');
  });

  it('indents every line after its first by its indentation', () => {
    const indented = ObjectSchemaEmitter.emitCompiledSchema({
      schema: object,
      className: 'PvlCompiledSchema0',
      indentation: '    ',
      hoistedNameByExpression: new Map(),
    });

    expect(isIndentedBy(indented.expression, plain.expression, '    ')).toBe(true);
    expect(indented.type).toBe(plain.type);
  });

  it('passes its Runtime Arguments as written, or by the const each is hoisted into', () => {
    const schema = read('pvl.object({ name: pvl.string().max(max) }).transform(trim)');
    const hoisted = RuntimeArgument.assert(callOf(schema, 'transform').args?.[0]);

    const compiled = ObjectSchemaEmitter.emitCompiledSchema({
      schema,
      className: 'PvlCompiledSchema1',
      indentation: '',
      hoistedNameByExpression: new Map([[hoisted.expression, 'hoisted0']]),
    });

    expect(compiled.expression).toMatch(/\}\)\(arg0, arg1\)\)\(max, hoisted0\)$/u);
    expect(compiled.expression).toMatch(/^\(<TArg1Output = unknown,>\(arg0: number, arg1: /u);
  });

  it('exposes no shape for a transformed Schema, whose value needn’t have one', () => {
    const compiled = ObjectSchemaEmitter.emitCompiledSchema({
      schema: read('pvl.object({ name: pvl.string().standalone() }).transform(trim)'),
      className: 'PvlCompiledSchema0',
      indentation: '',
      hoistedNameByExpression: new Map(),
    });

    expect(compiled.type).toBe('PvlSchema<{ name: string }, TArg0Output>');
    expect(compiled.expression).not.toContain('shape');
  });

  it('exposes a marked element, as an array does', () => {
    const compiled = ArraySchemaEmitter.emitCompiledSchema({
      schema: read('pvl.array(pvl.string().standalone())'),
      className: 'PvlCompiledSchema0',
      indentation: '',
      hoistedNameByExpression: new Map(),
    });

    expect(compiled.type).toBe(
      'PvlSchema<(string)[], (string)[]> & { readonly element: PvlSchema<string, string> & PvlStandaloneMarker }',
    );
    expect(compiled.expression).toContain('this.element = (new (class PvlCompiledSchema0_element ');
  });

  it('exposes nothing for a Schema with nothing to expose', () => {
    const compiled = StringSchemaEmitter.emitCompiledSchema({
      schema: read('pvl.string()'),
      className: 'PvlCompiledSchema0',
      indentation: '',
      hoistedNameByExpression: new Map(),
    });

    expect(compiled.type).toBe('PvlSchema<string, string>');
  });

  it('marks a Schema chained with .standalone() as one', () => {
    const compiled = StringSchemaEmitter.emitCompiledSchema({
      schema: read('pvl.string().standalone()'),
      className: 'PvlCompiledSchema0',
      indentation: '',
      hoistedNameByExpression: new Map(),
    });

    expect(compiled.type).toBe('PvlSchema<string, string> & PvlStandaloneMarker');
    expect(compiled.expression).toContain('readonly _standalone: boolean = true;');
  });
});

describe('Emitter.emitStandaloneCompiledSchema', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because every argument is typed and built by a composite's emitter.

  it('passes each Runtime Argument as its parent holds it', () => {
    const compiled = StringSchemaEmitter.emitStandaloneCompiledSchema({
      schema: read('pvl.string().max(max).standalone()'),
      className: 'PvlCompiledSchema0_0',
    });

    expect(compiled.type).toBe('PvlSchema<string, string> & PvlStandaloneMarker');
    expect(compiled.expression).toMatch(
      /^\(new \(class PvlCompiledSchema0_0 implements PvlSchema<string, string> \{\n {2}declare readonly \[PVL_SCHEMA_BRAND\]: true;\n/u,
    );
    expect(compiled.expression).toMatch(
      /\n\}\)\(this\.arg0\) as PvlSchema<string, string> & PvlStandaloneMarker\)$/u,
    );
  });

  it('is generic in nothing, as the root’s type parameters are in scope', () => {
    const compiled = StringSchemaEmitter.emitStandaloneCompiledSchema({
      schema: read('pvl.string().refine(isOk).standalone()'),
      className: 'PvlCompiledSchema0_0',
    });

    expect(compiled.expression).toMatch(/^\(new \(class PvlCompiledSchema0_0 /u);
    expect(compiled.type).toBe('PvlSchema<string, TArg0Refined> & PvlStandaloneMarker');
  });
});

describe('Emitter.compilesMethod', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because `name` is a method name read from the AST as a string.

  it.each([
    [StringSchemaEmitter, 'min', true],
    [StringSchemaEmitter, 'optional', true],
    [StringSchemaEmitter, 'transform', true],
    [StringSchemaEmitter, 'coerce', true],
    [ObjectSchemaEmitter, 'passthrough', true],
    [EnumSchemaEmitter, 'coerce', false],
    [BooleanSchemaEmitter, 'length', false],
    [StringSchemaEmitter, '_emitBaseCheck', false],
    [Emitter, 'optional', false],
  ])('%o compiles .%s(): %s', (emitter, name, compiles) => {
    expect(emitter.compilesMethod({ name })).toBe(compiles);
  });

  it.each([
    '__proto__',
    'constructor',
    'toString',
    'hasOwnProperty',
    '0',
    '',
    'é😀',
    'm'.repeat(10_000),
  ])('never compiles %j, which no table holds as its own', (name) => {
    expect(StringSchemaEmitter.compilesMethod({ name })).toBe(false);
  });
});
