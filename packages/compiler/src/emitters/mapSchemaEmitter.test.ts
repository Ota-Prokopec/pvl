import * as vm from 'node:vm';
import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import type { MapSchema } from '../schemas/mapSchema.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import {
  expectIssuesAsInterpreted,
  expectResultsAsInterpreted,
  interpret,
} from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readSchema } from '../testing/schema.js';
import { MapSchemaEmitter, spellMapType } from './mapSchemaEmitter.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "scores"]' });
const NEVER = UNDEFINEDNESS.NEVER;

/** The Schema of `expression`, a Map. */
const read = (expression: string): MapSchema => readSchema(expression) as MapSchema;

describe('spellMapType', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the key's and the value's types are spelled by their own Emitters.

  it('types a Map of the key’s type to the value’s, never admitting undefined itself', () => {
    expect(
      spellMapType(
        { text: 'string', undefinedness: NEVER },
        { text: 'number | undefined', undefinedness: UNDEFINEDNESS.ALWAYS },
      ),
    ).toStrictEqual({ text: 'Map<string, number | undefined>', undefinedness: NEVER });
  });
});

describe('MapSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects.

  it('compiles the Shared Modifiers alone, no Constraint and no .coerce()', () => {
    expect(Object.keys(MapSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
    ]);
    expect(Object.keys(MapSchemaEmitter.postModifierSteps)).toStrictEqual(['refine', 'transform']);
  });
});

describe('MapSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema, target and scope are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('probes the [[MapData]] slot into a fresh local, reporting INVALID_TYPE without it', () => {
    expect(
      MapSchemaEmitter._emitBaseCheck({
        schema: read('pvl.map(pvl.string(), pvl.number())'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      [
        'let probe0: boolean | undefined;',
        'try {',
        '  probe0 = Map.prototype.has.call(field0, undefined);',
        '} catch {',
        '  // No [[MapData]] slot.',
        '}',
        'if (probe0 === undefined) {',
        '  issues.push({ code: "INVALID_TYPE", message: "Expected map", path: [...path1, "scores"] });',
        '}',
      ].join('\n'),
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      MapSchemaEmitter._emitBaseCheck({
        schema: read('pvl.map(pvl.string(), pvl.number(), { message: "Slovník" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Slovník"');
  });

  it('runs as the interpreted type check does on every checklist value, another realm’s Map, a Proxy of one and a fake one', () => {
    expectIssuesAsInterpreted({
      statements: [
        MapSchemaEmitter._emitBaseCheck({
          schema: read('pvl.map(pvl.any(), pvl.any())'),
          target: Frame.rootCheckingTarget,
          scope: new Scope(),
        }),
      ],
      interpreted: pvl.map(pvl.any(), pvl.any()),
      inputs: [
        ...SAMPLES.map(([, value]) => value),
        vm.runInNewContext('new Map([["a", 1]])'),
        new Proxy(new Map(), {}),
        Object.create(Map.prototype),
        new WeakMap(),
      ],
    });
  });
});

describe('MapSchemaEmitter._emitSchemaCompositeParts', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, special keys and objects, because the Schema, target and scope are typed and built by the compiler; the Maps its parts are handed are walked below.

  it('reads the entries into an array and checks each key and value in one loop, setting them on the Map it builds', () => {
    expect(
      MapSchemaEmitter['_emitSchemaCompositeParts']({
        schema: read('pvl.map(pvl.string(), pvl.number())'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toStrictEqual({
      locals: {
        input: 'input1',
        output: 'output1',
        index: 'index1',
        element: 'element1',
        path: 'path1',
      },
      declarations: [
        'const input1 = Array.from(field0 as ReadonlyMap<unknown, unknown>);',
        'const output1 = new Map<unknown, unknown>();',
      ],
      childChecks: [
        [
          'for (let index1 = 0; index1 < input1.length; index1++) {',
          '  const element1 = input1[index1] as [unknown, unknown];',
          '  const field0: unknown = element1[0];',
          '  if (typeof field0 !== "string") {',
          '    issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path1, index1, "key"] });',
          '  }',
          '  const field1: unknown = element1[1];',
          '  if (typeof field1 !== "number" || Number.isNaN(field1)) {',
          '    issues.push({ code: "INVALID_TYPE", message: "Expected number", path: [...path1, index1, "value"] });',
          '  }',
          '  output1.set(field0, field1);',
          '}',
        ].join('\n'),
      ],
      setsChildrenApart: false,
      outputStatements: [],
    });
  });

  it.each([
    [
      'pvl.map(pvl.string(), pvl.number())',
      [
        new Map(),
        new Map([
          ['a', 1],
          ['é😀', 2],
          ['__proto__', 3],
        ]),
        new Map<unknown, unknown>([
          [1, 'a'],
          ['b', Number.NaN],
        ]),
      ],
    ],
    [
      'pvl.map(pvl.string().coerce(), pvl.number().coerce())',
      [
        new Map<unknown, unknown>([
          [1, '1'],
          ['1', 'x'],
        ]),
      ],
    ],
    ['pvl.map(pvl.string(), pvl.number().optional())', [new Map([['a', undefined]])]],
  ] as const)('validates as the interpreted %s does', (expression, inputs) => {
    expectResultsAsInterpreted({
      schema: read(expression),
      interpreted: interpret(expression),
      inputs,
    });
  });
});

describe('MapSchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema is read from the AST into a typed object.

  it('types a Map of the key’s types to the value’s', () => {
    const type = { text: 'Map<string, number | null>', undefinedness: NEVER };

    expect(
      MapSchemaEmitter._spellFactoryTypes({
        schema: read('pvl.map(pvl.string(), pvl.number().nullable())'),
      }),
    ).toStrictEqual({ input: type, output: type });
  });

  it('spells the key’s and the value’s Input and Output apart', () => {
    expect(
      MapSchemaEmitter._spellFactoryTypes({
        schema: read('pvl.map(pvl.string().coerce(), pvl.number().coerce())'),
      }),
    ).toStrictEqual({
      input: { text: 'Map<unknown, unknown>', undefinedness: NEVER },
      output: { text: 'Map<string, number>', undefinedness: NEVER },
    });
  });
});

describe('MapSchemaEmitter._emitElementProperty', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema and class name are typed and built by the compiler.

  it('exposes nothing when neither the key nor the value is marked', () => {
    expect(
      MapSchemaEmitter['_emitElementProperty']({
        schema: read('pvl.map(pvl.string(), pvl.number())'),
        className: 'PvlCompiledSchema0',
      }),
    ).toBeUndefined();
  });

  it('exposes only the marked value', () => {
    const property = MapSchemaEmitter['_emitElementProperty']({
      schema: read('pvl.map(pvl.string(), pvl.number().standalone())'),
      className: 'PvlCompiledSchema0',
    });

    expect(property?.type).toBe(
      '{ readonly value: PvlSchema<number, number> & PvlStandaloneMarker }',
    );
  });

  it('exposes a marked key and value together, each named after the Map’s class', () => {
    const property = MapSchemaEmitter['_emitElementProperty']({
      schema: read('pvl.map(pvl.string().standalone(), pvl.number().standalone())'),
      className: 'PvlCompiledSchema0',
    });

    expect(property?.type).toBe(
      '{ readonly key: PvlSchema<string, string> & PvlStandaloneMarker } & { readonly value: PvlSchema<number, number> & PvlStandaloneMarker }',
    );
    expect(property?.statement).toContain('this.key = (new (class PvlCompiledSchema0_key ');
    expect(property?.statement).toContain('this.value = (new (class PvlCompiledSchema0_value ');
  });
});
