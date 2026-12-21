import * as vm from 'node:vm';
import { pvl } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { Frame } from '../frame/frame.js';
import { Scope } from '../scope.js';
import type { SetSchema } from '../schemas/setSchema.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import {
  expectIssuesAsInterpreted,
  expectResultsAsInterpreted,
  interpret,
} from '../testing/emitted.js';
import { SAMPLES } from '../testing/samples.js';
import { readSchema } from '../testing/schema.js';
import { SetSchemaEmitter, spellSetType } from './setSchemaEmitter.js';

const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "tags"]' });
const NEVER = UNDEFINEDNESS.NEVER;

/** The Schema of `expression`, a Set. */
const read = (expression: string): SetSchema => readSchema(expression) as SetSchema;

describe('spellSetType', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the item's type is spelled by its own Emitter.

  it('wraps the item’s type in Set<>, never admitting undefined itself', () => {
    expect(
      spellSetType({ text: 'string | undefined', undefinedness: UNDEFINEDNESS.ALWAYS }),
    ).toStrictEqual({ text: 'Set<string | undefined>', undefinedness: NEVER });
  });
});

describe('SetSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects.

  it('compiles the Shared Modifiers alone, no Constraint and no .coerce()', () => {
    expect(Object.keys(SetSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
    ]);
    expect(Object.keys(SetSchemaEmitter.postModifierSteps)).toStrictEqual(['refine', 'transform']);
  });
});

describe('SetSchemaEmitter._emitBaseCheck', () => {
  // N/A: wrong types, `undefined` and `null` as arguments, because the Schema, target and scope are typed and built by the compiler; every checklist value is walked below as the value the check is handed.

  it('probes the [[SetData]] slot into a fresh local, reporting INVALID_TYPE without it', () => {
    expect(
      SetSchemaEmitter._emitBaseCheck({
        schema: read('pvl.set(pvl.string())'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toBe(
      [
        'let probe0: boolean | undefined;',
        'try {',
        '  probe0 = Set.prototype.has.call(field0, undefined);',
        '} catch {',
        '  // No [[SetData]] slot.',
        '}',
        'if (probe0 === undefined) {',
        '  issues.push({ code: "INVALID_TYPE", message: "Expected set", path: [...path1, "tags"] });',
        '}',
      ].join('\n'),
    );
  });

  it('reports the factory’s static message', () => {
    expect(
      SetSchemaEmitter._emitBaseCheck({
        schema: read('pvl.set(pvl.string(), { message: "Množina" })'),
        target: FIELD,
        scope: new Scope(),
      }),
    ).toContain('message: "Množina"');
  });

  it('runs as the interpreted type check does on every checklist value, another realm’s Set, a Proxy of one and a fake one', () => {
    expectIssuesAsInterpreted({
      statements: [
        SetSchemaEmitter._emitBaseCheck({
          schema: read('pvl.set(pvl.any())'),
          target: Frame.rootCheckingTarget,
          scope: new Scope(),
        }),
      ],
      interpreted: pvl.set(pvl.any()),
      inputs: [
        ...SAMPLES.map(([, value]) => value),
        vm.runInNewContext('new Set(["a"])'),
        new Proxy(new Set(), {}),
        Object.create(Set.prototype),
        new WeakSet(),
      ],
    });
  });
});

describe('SetSchemaEmitter._emitSchemaCompositeParts', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, special keys and objects, because the Schema, target and scope are typed and built by the compiler; the Sets its parts are handed are walked below.

  it('reads the items into an array and checks each in one loop, adding it to the Set it builds', () => {
    expect(
      SetSchemaEmitter['_emitSchemaCompositeParts']({
        schema: read('pvl.set(pvl.string())'),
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
        'const input1 = Array.from(field0 as ReadonlySet<unknown>);',
        'const output1 = new Set<unknown>();',
      ],
      childChecks: [
        [
          'for (let index1 = 0; index1 < input1.length; index1++) {',
          '  const element1: unknown = input1[index1];',
          '  if (typeof element1 !== "string") {',
          '    issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path1, index1] });',
          '  }',
          '  output1.add(element1);',
          '}',
        ].join('\n'),
      ],
      setsChildrenApart: false,
      outputStatements: [],
    });
  });

  it.each([
    ['pvl.set(pvl.string())', [new Set(), new Set(['a', 'é😀', 'שלום']), new Set(['a', 1])]],
    ['pvl.set(pvl.number().coerce())', [new Set(['1', 1]), new Set(['x'])]],
    ['pvl.set(pvl.string().optional())', [new Set([undefined, 'a'])]],
    ['pvl.set(pvl.object({ name: pvl.string() }))', [new Set([{ name: 'a', extra: 1 }, {}])]],
  ] as const)('validates as the interpreted %s does', (expression, inputs) => {
    expectResultsAsInterpreted({
      schema: read(expression),
      interpreted: interpret(expression),
      inputs,
    });
  });
});

describe('SetSchemaEmitter._spellFactoryTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema is read from the AST into a typed object.

  it('types a Set of the item’s types', () => {
    const type = { text: 'Set<string | null>', undefinedness: NEVER };

    expect(
      SetSchemaEmitter._spellFactoryTypes({ schema: read('pvl.set(pvl.string().nullable())') }),
    ).toStrictEqual({ input: type, output: type });
  });

  it('spells the item’s Input and Output apart', () => {
    expect(
      SetSchemaEmitter._spellFactoryTypes({ schema: read('pvl.set(pvl.number().coerce())') }),
    ).toStrictEqual({
      input: { text: 'Set<unknown>', undefinedness: NEVER },
      output: { text: 'Set<number>', undefinedness: NEVER },
    });
  });
});

describe('SetSchemaEmitter._emitElementProperty', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema and class name are typed and built by the compiler.

  it('exposes nothing for an unmarked item', () => {
    expect(
      SetSchemaEmitter['_emitElementProperty']({
        schema: read('pvl.set(pvl.string())'),
        className: 'PvlCompiledSchema0',
      }),
    ).toBeUndefined();
  });

  it('exposes a marked item as its own Compiled Schema, named after the Set’s class', () => {
    const property = SetSchemaEmitter['_emitElementProperty']({
      schema: read('pvl.set(pvl.string().standalone())'),
      className: 'PvlCompiledSchema0',
    });

    expect(property?.type).toBe(
      '{ readonly element: PvlSchema<string, string> & PvlStandaloneMarker }',
    );
    expect(property?.statement).toContain('this.element = (new (class PvlCompiledSchema0_element ');
  });
});
