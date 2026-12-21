import * as vm from 'node:vm';
import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import type { ObjectSchema } from '../schemas/objectSchema.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import {
  expectIssuesAsInterpreted,
  expectResultsAsInterpreted,
  interpret,
} from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readRuntimeArguments, readSchema } from '../testing/schema.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import {
  emitFieldChecks,
  emitKeyValueNotIncluded,
  emitOutputAssignment,
  emitUnknownKeysCopy,
  emitUnrecognizedKeyIssue,
  formatKey,
  nameFields,
  ObjectSchemaEmitter,
  spellFieldsType,
  spellObjectType,
} from './objectSchemaEmitter.js';
import type { CompositeLocalVariableNames } from './types/schemaParts.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "user"]' });
const ALWAYS = UNDEFINEDNESS.ALWAYS;
const NEVER = UNDEFINEDNESS.NEVER;
const CONDITIONAL = UNDEFINEDNESS.CONDITIONAL;
const DECLARATIONS =
  'declare const isOk: (value: unknown) => boolean;\ndeclare const toName: (value: unknown) => unknown;' as const;

class User {
  public readonly name = 'a';
}

/** Whether `value` has no key named `extra`, a `.refine()` reading the undeclared keys. */
const hasNoExtra = (value: object): boolean => !('extra' in value);

/** The Schema of `expression`, an object, whose functions are declared Runtime Arguments. */
const read = (expression: string): ObjectSchema =>
  readSchema(expression, DECLARATIONS) as ObjectSchema;

/** The locals of the first composite of a fresh Scope: `input1`, `output1`, … */
const firstLocals = (): CompositeLocalVariableNames => new Scope().nextCompositeLocals();

describe('nameFields', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, cyclic, frozen and class-instance objects, because the shape is read from the AST into typed fields.

  it('names each field from the scope, in shape order', () => {
    const { shape } = read('pvl.object({ name: pvl.string(), age: pvl.number() })');
    const scope = new Scope();
    scope.nextField();

    expect(nameFields(shape, scope).map(({ key, value }) => [key, value])).toStrictEqual([
      ['name', 'field1'],
      ['age', 'field2'],
    ]);
  });

  it('names nothing for an empty shape', () => {
    expect(nameFields([], new Scope())).toStrictEqual([]);
  });

  it('keeps special and numeric keys as they are', () => {
    const { shape } = read(
      'pvl.object({ ["__proto__"]: pvl.string(), constructor: pvl.string(), 0: pvl.string() })',
    );

    expect(nameFields(shape, new Scope()).map(({ key }) => key)).toStrictEqual(
      shape.map(({ key }) => key),
    );
  });
});

describe('emitKeyValueNotIncluded', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, cyclic, frozen and class-instance objects, because the keys are the shape's, read as strings.

  it('is true for no declared key', () => {
    expect(emitKeyValueNotIncluded([])).toBe('true');
  });

  it('compares the key with each declared one', () => {
    expect(emitKeyValueNotIncluded(['name', 'age'])).toBe('key !== "name" && key !== "age"');
  });

  it('writes special, empty, quoted and non-ASCII keys as string literals', () => {
    expect(emitKeyValueNotIncluded(['__proto__', 'constructor', '0', '', 'say "hi"', 'é😀'])).toBe(
      String.raw`key !== "__proto__" && key !== "constructor" && key !== "0" && key !== "" && key !== "say \"hi\"" && key !== "é😀"`,
    );
  });
});

describe('emitUnrecognizedKeyIssue', () => {
  // N/A: wrong types, numbers, collections, special keys and objects, because the path is built by the compiler and the options are read as Check Options or a Runtime Argument.

  it('reports UNRECOGNIZED_KEY at the key’s path with the default message', () => {
    expect(emitUnrecognizedKeyIssue('path1', undefined)).toBe(
      '{ code: "UNRECOGNIZED_KEY", message: "Unrecognized key", path: [...path1, key] }',
    );
  });

  it('reports a static message, or the fallback for an empty one', () => {
    expect(emitUnrecognizedKeyIssue('path1', { message: 'Neznámý klíč 😀' })).toContain(
      'message: "Neznámý klíč 😀"',
    );
    expect(emitUnrecognizedKeyIssue('path1', { message: '' })).toContain('message: "Invalid type"');
  });

  it('reads a Runtime Argument’s message off the instance', () => {
    const [options] = readRuntimeArguments();

    expect(emitUnrecognizedKeyIssue('path1', options)).toBe(
      '{ code: "UNRECOGNIZED_KEY", message: (this.arg0?.message ?? "Unrecognized key") || "Invalid type", path: [...path1, key] }',
    );
  });
});

describe('formatKey', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because a key is read as a string.

  it.each(['name', '_private', '$ref', 'a1', '__proto__', 'constructor'])(
    'leaves the identifier %s bare',
    (key) => {
      expect(formatKey(key)).toBe(key);
    },
  );

  it.each([
    ['e-mail', '"e-mail"'],
    ['0', '"0"'],
    ['', '""'],
    ['a b', '"a b"'],
    ['é', '"é"'],
    ['😀', '"😀"'],
    ['שלום', '"שלום"'],
  ])('quotes %j', (key, formatted) => {
    expect(formatKey(key)).toBe(formatted);
  });

  it('quotes a very long non-identifier key whole', () => {
    const key = `-${'a'.repeat(10_000)}`;

    expect(formatKey(key)).toBe(`"${key}"`);
  });
});

describe('spellObjectType', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, cyclic, frozen and class-instance objects, because the fields are built by spellFieldsType.

  it('is {} for no field', () => {
    expect(spellObjectType([])).toBe('{}');
  });

  it('joins each key and its type', () => {
    expect(
      spellObjectType([
        { key: 'name', type: 'string' },
        { key: 'age?', type: 'number | undefined' },
      ]),
    ).toBe('{ name: string; age?: number | undefined }');
  });
});

describe('spellFieldsType', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, cyclic, frozen and class-instance objects, because the fields are spelled by their own Emitters.

  it('is {} for no field', () => {
    expect(spellFieldsType([])).toBe('{}');
  });

  it('marks the key of a field always admitting undefined optional', () => {
    expect(
      spellFieldsType([
        { key: 'name', type: { text: 'string', undefinedness: NEVER } },
        { key: '"e-mail"', type: { text: 'string | undefined', undefinedness: ALWAYS } },
      ]),
    ).toBe('{ name: string; "e-mail"?: string | undefined }');
  });

  it('intersects a field admitting undefined only conditionally, flattened by a mapped type', () => {
    const composed =
      '({ name: string } & (undefined extends TArg0Output ? { age?: TArg0Output } : { age: TArg0Output }))';

    expect(
      spellFieldsType([
        { key: 'name', type: { text: 'string', undefinedness: NEVER } },
        { key: 'age', type: { text: 'TArg0Output', undefinedness: CONDITIONAL } },
      ]),
    ).toBe(`{ [K in keyof ${composed}]: ${composed}[K] }`);
  });
});

describe('emitFieldChecks', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, cyclic, frozen and class-instance objects, because the field and locals are built by the object's own parts.

  it('reads the field off the input under a comment naming its key, then checks it at its path', () => {
    const [field] = nameFields(read('pvl.object({ name: pvl.string() })').shape, new Scope());

    expect(field && emitFieldChecks({ field, locals: firstLocals(), scope: new Scope() })).toBe(
      [
        '// name',
        'const field0 = input1["name"];',
        'if (typeof field0 !== "string") {',
        '  issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path1, "name"] });',
        '}',
      ].join('\n'),
    );
  });

  it('quotes a special or non-ASCII key in the comment and reads it as a string literal', () => {
    const [field] = nameFields(read('pvl.object({ ["é-mail"]: pvl.string() })').shape, new Scope());
    const checks = field && emitFieldChecks({ field, locals: firstLocals(), scope: new Scope() });

    expect(checks?.split('\n').slice(0, 2)).toStrictEqual([
      '// "é-mail"',
      'const field0 = input1["é-mail"];',
    ]);
  });
});

describe('emitOutputAssignment', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, cyclic, frozen and class-instance objects, because the field and locals are built by the object's own parts.

  it('assigns a field that never outputs undefined', () => {
    const [field] = nameFields(read('pvl.object({ name: pvl.string() })').shape, new Scope());

    expect(field && emitOutputAssignment({ field, locals: firstLocals() })).toBe(
      'output1["name"] = field0;',
    );
  });

  it('leaves off a field outputting undefined whose key was omitted', () => {
    const [field] = nameFields(
      read('pvl.object({ age: pvl.number().optional() })').shape,
      new Scope(),
    );

    expect(field && emitOutputAssignment({ field, locals: firstLocals() })).toBe(
      'if (field0 !== undefined || Object.hasOwn(input1, "age")) {\n  output1["age"] = field0;\n}',
    );
  });

  it('guards a transformed field, which may output undefined', () => {
    const [field] = nameFields(
      read('pvl.object({ name: pvl.string().transform(toName) })').shape,
      new Scope(),
    );

    expect(field && emitOutputAssignment({ field, locals: firstLocals() })).toContain(
      'if (field0 !== undefined || Object.hasOwn(input1, "name"))',
    );
  });

  it('defines __proto__ rather than reparenting the output', () => {
    const [field] = nameFields(
      read('pvl.object({ ["__proto__"]: pvl.string() })').shape,
      new Scope(),
    );

    expect(field && emitOutputAssignment({ field, locals: firstLocals() })).toBe(
      'Object.defineProperty(output1, "__proto__", { value: field0, writable: true, enumerable: true, configurable: true });',
    );
  });
});

describe('emitUnknownKeysCopy', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, cyclic, frozen and class-instance objects, because the keys and locals are the object's own.

  it('copies every undeclared key after the declared ones, defining __proto__', () => {
    expect(emitUnknownKeysCopy({ declaredKeys: ['name'], locals: firstLocals() })).toBe(
      [
        'for (const key of Object.keys(input1)) {',
        '  if (key !== "name") {',
        '    if (key === "__proto__") {',
        '      Object.defineProperty(output1, key, { value: input1[key], writable: true, enumerable: true, configurable: true });',
        '    } else {',
        '      output1[key] = input1[key];',
        '    }',
        '  }',
        '}',
      ].join('\n'),
    );
  });

  it('copies every key when the shape declares none', () => {
    expect(emitUnknownKeysCopy({ declaredKeys: [], locals: firstLocals() })).toContain(
      '  if (true) {',
    );
  });
});

describe('ObjectSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects; each method is tested below.

  it('adds .strict() and .passthrough() to the post-modifiers, and no .coerce()', () => {
    expect(Object.keys(ObjectSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
    ]);
    expect(Object.keys(ObjectSchemaEmitter.postModifierSteps)).toStrictEqual([
      'refine',
      'transform',
      'strict',
      'passthrough',
    ]);
  });

  it('types .strict()’s options, and nothing for .passthrough()', () => {
    expect(ObjectSchemaEmitter.parameterTypes).toStrictEqual({
      strict: [CHECK_OPTIONS_TYPE_STRING],
      passthrough: [],
    });
  });
});

describe('ObjectSchemaEmitter.postModifierSteps.strict', () => {
  // N/A: wrong types, numbers, cyclic, frozen and class-instance objects as arguments, because its options are read as Check Options or a Runtime Argument; the objects its check is handed are walked below.

  const schema = read('pvl.object({ name: pvl.string() }).strict()');

  it('reports each key of the input the shape doesn’t declare', () => {
    expect(
      ObjectSchemaEmitter.postModifierSteps.strict({
        schema,
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: firstLocals(),
        args: [],
      }),
    ).toStrictEqual({
      check: [
        'for (const key of Object.keys(input1)) {',
        '  if (key !== "name") {',
        '    issues.push({ code: "UNRECOGNIZED_KEY", message: "Unrecognized key", path: [...path1, key] });',
        '  }',
        '}',
      ].join('\n'),
    });
  });

  it('reports every key of an empty shape', () => {
    expect(
      ObjectSchemaEmitter.postModifierSteps.strict({
        schema: read('pvl.object({}).strict()'),
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: firstLocals(),
        args: [],
      }),
    ).toStrictEqual({ check: expect.stringContaining('  if (true) {') });
  });

  it('throws without composite locals, a bug in the compiler', () => {
    expect(() =>
      ObjectSchemaEmitter.postModifierSteps.strict({
        schema,
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: undefined,
        args: [],
      }),
    ).toThrow("ObjectSchemaEmitter has no composite locals to check an object's keys with.");
  });

  it.each([undefined, { message: 'Nic navíc 😀' }, { message: '' }])(
    'runs as the interpreted .strict(%j) does, static or a Runtime Argument',
    (options) => {
      const inputs = [
        { name: 'a' },
        { name: 'a', extra: 1 },
        { name: 'a', constructor: 1, '0': 1 },
        JSON.parse('{"name": "a", "__proto__": 1}'),
        Object.freeze({ name: 'a', é: 1 }),
      ];
      expectResultsAsInterpreted({
        schema: read(`pvl.object({ name: pvl.string() }).strict(${JSON.stringify(options)})`),
        interpreted: pvl.object({ name: pvl.string() }).strict(options),
        inputs,
      });
      expectResultsAsInterpreted({
        schema: readSchema(
          'pvl.object({ name: pvl.string() }).strict(options)',
          'declare const options: { message?: string } | undefined;',
        ),
        interpreted: pvl.object({ name: pvl.string() }).strict(options),
        inputs,
        runtimeArguments: [options],
      });
    },
  );
});

describe('ObjectSchemaEmitter.postModifierSteps.passthrough', () => {
  // N/A: wrong values, because it takes nothing and writes nothing.

  it('writes nothing', () => {
    expect(
      ObjectSchemaEmitter.postModifierSteps.passthrough({
        schema: read('pvl.object({}).passthrough()') as never,
        target: FIELD,
        schemaTarget: FIELD,
        compositeLocals: firstLocals(),
        args: [],
      }),
    ).toBeUndefined();
  });
});

describe('ObjectSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema and target are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('accepts only a Plain Object at the target, reporting INVALID_TYPE', () => {
    expect(
      ObjectSchemaEmitter._emitBaseCheck({
        schema: read('pvl.object({})'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (typeof field0 !== "object" || field0 === null || Array.isArray(field0) || (Object.getPrototypeOf(field0) ?? Object.prototype) !== Object.prototype) {\n  issues.push({ code: "INVALID_TYPE", message: "Expected object", path: [...path1, "user"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      ObjectSchemaEmitter._emitBaseCheck({
        schema: read('pvl.object({}, { message: "Objekt" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Objekt"');
  });

  it('runs as the interpreted type check does on every checklist value and another realm’s object', () => {
    expectIssuesAsInterpreted({
      statements: [
        ObjectSchemaEmitter._emitBaseCheck({
          schema: read('pvl.object({})'),
          target: Frame.rootCheckingTarget,
          scope: new Scope(),
        }),
      ],
      interpreted: pvl.object({}),
      inputs: [...SAMPLES.map(([, value]) => value), vm.runInNewContext('({})'), new User()],
    });
  });
});

describe('ObjectSchemaEmitter._emitSchemaCompositeParts', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, because the Schema, target and scope are typed and built by the compiler; the objects its parts are handed are walked below.

  it('reads the input, checks each field set apart, then builds the output from them', () => {
    const scope = new Scope();
    scope.nextCompositeLocals();

    expect(
      ObjectSchemaEmitter['_emitSchemaCompositeParts']({
        schema: read('pvl.object({ name: pvl.string(), age: pvl.number().optional() })'),
        target: FIELD,
        scope,
      }),
    ).toStrictEqual({
      locals: {
        input: 'input2',
        output: 'output2',
        index: 'index2',
        element: 'element2',
        path: 'path2',
      },
      declarations: ['const input2 = field0 as Record<string, unknown>;'],
      childChecks: [
        [
          '// name',
          'const field0 = input2["name"];',
          'if (typeof field0 !== "string") {',
          '  issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path2, "name"] });',
          '}',
        ].join('\n'),
        [
          '// age',
          'const field1 = input2["age"];',
          'if (!((field1 === undefined))) {',
          '  if (typeof field1 !== "number" || Number.isNaN(field1)) {',
          '    issues.push({ code: "INVALID_TYPE", message: "Expected number", path: [...path2, "age"] });',
          '  }',
          '}',
        ].join('\n'),
      ],
      setsChildrenApart: true,
      outputStatements: [
        'const output2: Record<string, unknown> = {};',
        'output2["name"] = field0;',
        'if (field1 !== undefined || Object.hasOwn(input2, "age")) {\n  output2["age"] = field1;\n}',
      ],
    });
  });

  it.each([
    ['strips them', 'pvl.object({ name: pvl.string() })', false],
    [
      'skips copying them under a .strict() nothing else reads',
      'pvl.object({ name: pvl.string() }).strict()',
      false,
    ],
    ['copies them under .passthrough()', 'pvl.object({ name: pvl.string() }).passthrough()', true],
    [
      'copies them under a .strict() a .refine() reads',
      'pvl.object({ name: pvl.string() }).strict().refine(isOk)',
      true,
    ],
    [
      'skips copying them under a .strict() only a .transform() reads',
      'pvl.object({ name: pvl.string() }).strict().transform(toName)',
      false,
    ],
  ])('%s, for undeclared keys', (_label, expression, copies) => {
    const { outputStatements } = ObjectSchemaEmitter['_emitSchemaCompositeParts']({
      schema: read(expression),
      target: FIELD,
      scope: new Scope(),
    });

    expect(outputStatements.some((statement) => statement.includes('Object.keys(input1)'))).toBe(
      copies,
    );
  });

  it('declares nothing but the input and the empty output for an empty shape', () => {
    expect(
      ObjectSchemaEmitter['_emitSchemaCompositeParts']({
        schema: read('pvl.object({})'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toMatchObject({
      childChecks: [],
      outputStatements: ['const output1: Record<string, unknown> = {};'],
    });
  });

  const OBJECTS = [
    {},
    { name: 'a' },
    { name: 'a', age: 1, extra: true },
    { name: 'é😀שלום', age: undefined },
    { name: 1, age: 'x' },
    JSON.parse('{"name": "a", "__proto__": {"polluted": true}}'),
    { name: 'a', constructor: 'c', '0': 'zero' },
    Object.freeze({ name: 'a', age: 2 }),
    Object.assign(Object.create(null), { name: 'a' }),
    { name: 'a'.repeat(10_000) },
  ];

  it.each([
    'pvl.object({ name: pvl.string(), age: pvl.number().optional() })',
    'pvl.object({ name: pvl.string(), age: pvl.number().optional() }).passthrough()',
    'pvl.object({ name: pvl.string(), age: pvl.number().optional() }).strict()',
    'pvl.object({ name: pvl.string().optional(), age: pvl.number().coerce().optional() }).passthrough().strict()',
    'pvl.object({ ["__proto__"]: pvl.string().optional(), constructor: pvl.string().optional(), 0: pvl.string().optional() })',
    'pvl.object({ inner: pvl.object({ name: pvl.string() }).optional(), name: pvl.string().optional() })',
    'pvl.object({})',
  ])('validates every object as the interpreted %s does', (expression) => {
    expectResultsAsInterpreted({
      schema: read(expression),
      interpreted: interpret(expression),
      inputs: OBJECTS,
    });
  });

  it('hands a .refine() after .strict() the undeclared keys, as the interpreted Schema does', () => {
    expectResultsAsInterpreted({
      schema: read('pvl.object({ name: pvl.string() }).strict().refine(isOk)'),
      interpreted: pvl.object({ name: pvl.string() }).strict().refine(hasNoExtra),
      inputs: OBJECTS,
      runtimeArguments: [hasNoExtra],
    });
  });

  it('validates a cyclic object as the interpreted Schema does', () => {
    const cyclic: Record<string, unknown> = { name: 'a' };
    cyclic.self = cyclic;

    expectResultsAsInterpreted({
      schema: read('pvl.object({ name: pvl.string() }).passthrough()'),
      interpreted: pvl.object({ name: pvl.string() }).passthrough(),
      inputs: [cyclic],
    });
  });
});

describe('ObjectSchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, cyclic, frozen and class-instance objects, because the Schema is read from the AST into a typed object.

  it('types an object of the fields’ types, an optional one’s key marked', () => {
    const type = { text: '{ name: string; age?: number | undefined }', undefinedness: NEVER };

    expect(
      ObjectSchemaEmitter._spellFactoryTypes({
        schema: read('pvl.object({ name: pvl.string(), age: pvl.number().optional() })'),
      }),
    ).toStrictEqual({ input: type, output: type });
  });

  it('types an empty shape {}', () => {
    expect(
      ObjectSchemaEmitter._spellFactoryTypes({ schema: read('pvl.object({})') }),
    ).toStrictEqual({
      input: { text: '{}', undefinedness: NEVER },
      output: { text: '{}', undefinedness: NEVER },
    });
  });

  it('marks a coerced field optional in the Input alone', () => {
    expect(
      ObjectSchemaEmitter._spellFactoryTypes({
        schema: read('pvl.object({ age: pvl.number().coerce() })'),
      }),
    ).toStrictEqual({
      input: { text: '{ age?: unknown }', undefinedness: NEVER },
      output: { text: '{ age: number }', undefinedness: NEVER },
    });
  });

  it('types a transformed field’s Output by its type parameter, conditionally optional', () => {
    const composed =
      '({} & (undefined extends TArg0Output ? { name?: TArg0Output } : { name: TArg0Output }))';

    expect(
      ObjectSchemaEmitter._spellFactoryTypes({
        schema: read('pvl.object({ name: pvl.string().transform(toName) })'),
      }).output.text,
    ).toBe(`{ [K in keyof ${composed}]: ${composed}[K] }`);
  });

  it('quotes special, numeric and non-ASCII keys', () => {
    expect(
      ObjectSchemaEmitter._spellFactoryTypes({
        schema: read(
          'pvl.object({ ["e-mail"]: pvl.string(), 0: pvl.string(), ["é"]: pvl.string(), constructor: pvl.string() })',
        ),
      }).input.text,
    ).toBe('{ "0": string; "e-mail": string; "é": string; constructor: string }');
  });

  it('widens the Output with Record<string, unknown> for a .passthrough() before `before`, even under a later .strict()', () => {
    const schema = read('pvl.object({ name: pvl.string() }).passthrough().strict().refine(isOk)');
    const refine = schema.calls.find((call) => call.name === 'refine');
    const passthrough = schema.calls.find((call) => call.name === 'passthrough');

    expect(ObjectSchemaEmitter._spellFactoryTypes({ schema, before: refine }).output.text).toBe(
      '{ name: string } & Record<string, unknown>',
    );
    expect(
      ObjectSchemaEmitter._spellFactoryTypes({ schema, before: passthrough }).output.text,
    ).toBe('{ name: string }');
  });
});

describe('ObjectSchemaEmitter._emitShapeProperty', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, cyclic, frozen and class-instance objects, because the Schema and class name are typed and built by the compiler.

  it('exposes an empty shape when no field is a Standalone Key', () => {
    expect(
      ObjectSchemaEmitter['_emitShapeProperty']({
        schema: read('pvl.object({ age: pvl.number() })'),
        className: 'PvlCompiledSchema0',
      }),
    ).toStrictEqual({
      type: '{ readonly shape: {} }',
      declaration: 'readonly shape: {} = {};',
      statement: undefined,
    });
  });

  it('exposes each Standalone Key alone, its class named by its index in the shape', () => {
    const property = ObjectSchemaEmitter['_emitShapeProperty']({
      schema: read('pvl.object({ age: pvl.number(), name: pvl.string().standalone() })'),
      className: 'PvlCompiledSchema0',
    });

    expect(property.type).toBe(
      '{ readonly shape: { readonly name: PvlSchema<string, string> & PvlStandaloneMarker } }',
    );
    expect(property.declaration).toBe(
      'readonly shape: { readonly name: PvlSchema<string, string> & PvlStandaloneMarker };',
    );
    expect(property.statement).toMatch(
      /^this\.shape = \{\n {2}"name": \(new \(class PvlCompiledSchema0_1 /u,
    );
    expect(property.statement).toMatch(/\n\};$/u);
  });

  it('writes a __proto__ Standalone Key as a computed key, and quotes a non-identifier one in its type', () => {
    const property = ObjectSchemaEmitter['_emitShapeProperty']({
      schema: read(
        'pvl.object({ ["__proto__"]: pvl.string().standalone(), ["e-mail"]: pvl.string().standalone() })',
      ),
      className: 'PvlCompiledSchema0',
    });

    expect(property.type).toContain('readonly __proto__: ');
    expect(property.type).toContain('readonly "e-mail": ');
    expect(property.statement).toContain('["__proto__"]: (new (class PvlCompiledSchema0_0 ');
    expect(property.statement).toContain('"e-mail": (new (class PvlCompiledSchema0_1 ');
  });
});
