import * as vm from 'node:vm';
import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import type { ArraySchema } from '../schemas/arraySchema.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import {
  expectIssuesAsInterpreted,
  expectResultsAsInterpreted,
  interpret,
} from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readRuntimeArguments, readSchema } from '../testing/schema.js';
import { ArraySchemaEmitter, spellArrayType } from './arraySchemaEmitter.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';
import type { EmittedPostModifierStep } from './types/schemaParts.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "tags"]' });
const OUTPUT = Frame.createNestedCheckingTarget({ value: 'output2', path: '[...path1, "tags"]' });
const ROOT = Frame.rootCheckingTarget;
// A Constraint reads no Schema, so its input types the Schema `never`.
const INPUT = {
  schema: readSchema('pvl.array(pvl.string())') as never,
  target: OUTPUT,
  schemaTarget: FIELD,
  compositeLocals: undefined,
};
const ROOT_INPUT = { ...INPUT, target: ROOT, schemaTarget: ROOT };
const ARRAYS = [
  [],
  ['a'],
  ['a', 'b'],
  ['a', 'b', 'c'],
  ['a', 'b', 'c', 'd'],
  Array.from({ length: 10_000 }, () => 'a'),
];
const NEVER = UNDEFINEDNESS.NEVER;

/** The Schema of `expression`, an array. */
const read = (expression: string): ArraySchema => readSchema(expression) as ArraySchema;

/** The check a post-modifier's step holds, or its transform. */
const textOf = (step: EmittedPostModifierStep): string =>
  'check' in step ? step.check : step.transform;

describe('spellArrayType', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the element's type is spelled by its own Emitter.

  it('parenthesises the element’s type, so a union stays the element’s', () => {
    expect(
      spellArrayType({ text: 'string | undefined', undefinedness: UNDEFINEDNESS.ALWAYS }),
    ).toStrictEqual({
      text: '(string | undefined)[]',
      undefinedness: NEVER,
    });
  });

  it('never admits undefined itself, whatever its element does', () => {
    expect(
      spellArrayType({ text: 'TArg0Output', undefinedness: UNDEFINEDNESS.CONDITIONAL }),
    ).toStrictEqual({
      text: '(TArg0Output)[]',
      undefinedness: NEVER,
    });
  });
});

describe('ArraySchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects; each method is tested below.

  it('adds its Constraints to the post-modifiers, and no .coerce()', () => {
    expect(Object.keys(ArraySchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
    ]);
    expect(Object.keys(ArraySchemaEmitter.postModifierSteps)).toStrictEqual([
      'refine',
      'transform',
      'min',
      'max',
      'length',
    ]);
  });

  it('types each Constraint’s length as a number, then its options', () => {
    expect(ArraySchemaEmitter.parameterTypes).toStrictEqual({
      min: ['number', CHECK_OPTIONS_TYPE_STRING],
      max: ['number', CHECK_OPTIONS_TYPE_STRING],
      length: ['number', CHECK_OPTIONS_TYPE_STRING],
    });
  });
});

describe.each([
  {
    name: 'min',
    check:
      'if (output2.length < 3) {\n  issues.push({ code: "TOO_SMALL", message: "Array has too few elements", path: [...path1, "tags"] });\n}',
    nanDiverges: true,
  },
  {
    name: 'max',
    check:
      'if (output2.length > 3) {\n  issues.push({ code: "TOO_BIG", message: "Array has too many elements", path: [...path1, "tags"] });\n}',
    nanDiverges: true,
  },
  {
    name: 'length',
    check:
      'if (output2.length !== 3) {\n  issues.push({ code: "INVALID_LENGTH", message: "Array has the wrong length", path: [...path1, "tags"] });\n}',
    nanDiverges: false,
  },
] as const)('ArraySchemaEmitter.postModifierSteps.$name', ({ name, check, nanDiverges }) => {
  // N/A: wrong types, `undefined` and `null` as the value, strings, special keys and objects, because the base check has passed, so the value is the array the composite built.
  const method = ArraySchemaEmitter.postModifierSteps[name];

  it('checks the length of the composite’s output, reporting at the array’s path', () => {
    expect(method({ ...INPUT, args: [3] })).toStrictEqual({ check });
  });

  it.each([3, 0, -0, -1, 1.5, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'runs as the interpreted Constraint does around the bound %s, an empty and a very long array',
    (bound) => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [bound] }))],
        interpreted: pvl.array(pvl.string())[name](bound),
        inputs: ARRAYS,
      });
    },
  );

  // A known divergence, reported, not fixed here: the emitted `length < NaN` never fails, while the interpreted `length >= NaN` never passes.
  (nanDiverges ? it.fails : it)(
    'runs as the interpreted Constraint does with the bound NaN',
    () => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: [Number.NaN] }))],
        interpreted: pvl.array(pvl.string())[name](Number.NaN),
        inputs: ARRAYS,
      });
    },
  );

  it.each([undefined, { message: 'Počet 😀' }, { message: '' }])(
    'reads a Runtime Argument bound and options %j off the instance',
    (options) => {
      expectIssuesAsInterpreted({
        statements: [textOf(method({ ...ROOT_INPUT, args: readRuntimeArguments() }))],
        interpreted: pvl.array(pvl.string())[name](3, options),
        inputs: ARRAYS,
        runtimeArguments: [3, options],
      });
    },
  );
});

describe('ArraySchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema and target are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('checks Array.isArray at the target, reporting INVALID_TYPE', () => {
    expect(
      ArraySchemaEmitter._emitBaseCheck({
        schema: read('pvl.array(pvl.string())'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      'if (!Array.isArray(field0)) {\n  issues.push({ code: "INVALID_TYPE", message: "Expected array", path: [...path1, "tags"] });\n}',
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      ArraySchemaEmitter._emitBaseCheck({
        schema: read('pvl.array(pvl.string(), { message: "Seznam" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Seznam"');
  });

  it('runs as the interpreted type check does on every checklist value and another realm’s array', () => {
    expectIssuesAsInterpreted({
      statements: [
        ArraySchemaEmitter._emitBaseCheck({
          schema: read('pvl.array(pvl.any())'),
          target: ROOT,
          scope: new Scope(),
        }),
      ],
      interpreted: pvl.array(pvl.any()),
      inputs: [...SAMPLES.map(([, value]) => value), vm.runInNewContext('["a"]')],
    });
  });
});

describe('ArraySchemaEmitter._emitSchemaCompositeParts', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, special keys and objects, because the Schema, target and scope are typed and built by the compiler; the arrays its parts are handed are walked below.

  it('declares its output and checks each element in one loop, numbering its locals before the element’s', () => {
    const scope = new Scope();
    scope.nextCompositeLocals();

    expect(
      ArraySchemaEmitter['_emitSchemaCompositeParts']({
        schema: read('pvl.array(pvl.array(pvl.string()))'),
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
      declarations: ['const output2: unknown[] = [];'],
      childChecks: [
        [
          'for (let index2 = 0; index2 < field0.length; index2++) {',
          '  let element2: unknown = field0[index2];',
          '  if (!Array.isArray(element2)) {',
          '    issues.push({ code: "INVALID_TYPE", message: "Expected array", path: [...path2, index2] });',
          '  } else {',
          '    const path3 = [...path2, index2];',
          '    const output3: unknown[] = [];',
          '    for (let index3 = 0; index3 < element2.length; index3++) {',
          '      const element3: unknown = element2[index3];',
          '      if (typeof element3 !== "string") {',
          '        issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path3, index3] });',
          '      }',
          '      output3.push(element3);',
          '    }',
          '    element2 = output3;',
          '  }',
          '  output2.push(element2);',
          '}',
        ].join('\n'),
      ],
      setsChildrenApart: false,
      outputStatements: [],
    });
  });

  it.each([
    [
      'pvl.array(pvl.string())',
      [[], ['a', 'b'], ['a', 1, 'b', null], new Array(3), ['é😀', 'שלום'], Object.freeze(['a'])],
    ],
    ['pvl.array(pvl.number().coerce()).min(2)', [['1', '2'], ['1'], ['x', 'y']]],
    ['pvl.array(pvl.string().optional())', [[undefined, 'a'], new Array(2)]],
    [
      'pvl.array(pvl.object({ name: pvl.string() }))',
      [[{ name: 'a', extra: 1 }], [{}], [JSON.parse('{"__proto__": 1, "name": "a"}')]],
    ],
    ['pvl.array(pvl.array(pvl.number()))', [[[1], [2, 'x']], [[]], [1]]],
  ] as const)('validates as the interpreted %s does', (expression, inputs) => {
    expectResultsAsInterpreted({
      schema: read(expression),
      interpreted: interpret(expression),
      inputs,
    });
  });

  it('runs as the interpreted Schema does on an array with extra keys and a cyclic array', () => {
    const extra = Object.assign(['a'], { extra: 1 });
    const cyclic: unknown[] = [];
    cyclic.push(cyclic);

    expectResultsAsInterpreted({
      schema: read('pvl.array(pvl.any())'),
      interpreted: pvl.array(pvl.any()),
      inputs: [extra, cyclic],
    });
  });
});

describe('ArraySchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema is read from the AST into a typed object.

  it('types an array of the element’s types', () => {
    const type = { text: '("A" | "B" | null)[]', undefinedness: NEVER };

    expect(
      ArraySchemaEmitter._spellFactoryTypes({
        schema: read('pvl.array(pvl.enum(["A", "B"]).nullable())'),
      }),
    ).toStrictEqual({ input: type, output: type });
  });

  it('spells the element’s Input and Output apart', () => {
    expect(
      ArraySchemaEmitter._spellFactoryTypes({ schema: read('pvl.array(pvl.number().coerce())') }),
    ).toStrictEqual({
      input: { text: '(unknown)[]', undefinedness: NEVER },
      output: { text: '(number)[]', undefinedness: NEVER },
    });
  });
});

describe('ArraySchemaEmitter._emitElementProperty', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema and class name are typed and built by the compiler.

  it('exposes nothing for an unmarked element', () => {
    expect(
      ArraySchemaEmitter['_emitElementProperty']({
        schema: read('pvl.array(pvl.string())'),
        className: 'PvlCompiledSchema0',
      }),
    ).toBeUndefined();
  });

  it('exposes a marked element as its own Compiled Schema, named after the array’s class', () => {
    const property = ArraySchemaEmitter['_emitElementProperty']({
      schema: read('pvl.array(pvl.string().standalone())'),
      className: 'PvlCompiledSchema0',
    });

    expect(property?.type).toBe(
      '{ readonly element: PvlSchema<string, string> & PvlStandaloneMarker }',
    );
    expect(property?.statement).toContain('this.element = (new (class PvlCompiledSchema0_element ');
  });
});
