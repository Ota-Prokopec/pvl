import { describe, expect, it } from 'vitest';
import { Scope } from '../../scope.js';
import { readSchema } from '../../testing/schema.js';
import { emitElementLoop, emitElementProperties } from './elements.js';

describe('emitElementLoop', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, special keys and objects, because every argument is typed and built by a composite's emitter; empty `children` and an absent `elementType` and `pathSuffix` are covered below.

  it('checks each element at its index, then collects it', () => {
    const scope = new Scope();
    const locals = scope.nextCompositeLocals();

    expect(
      emitElementLoop({
        items: 'value',
        locals,
        scope,
        children: [
          { schema: readSchema('pvl.string()'), value: 'element1', read: 'value[index1]' },
        ],
        collect: 'output1.push(element1);',
      }),
    ).toBe(
      [
        'for (let index1 = 0; index1 < value.length; index1++) {',
        '  const element1: unknown = value[index1];',
        '  if (typeof element1 !== "string") {',
        '    issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path1, index1] });',
        '  }',
        '  output1.push(element1);',
        '}',
      ].join('\n'),
    );
  });

  it('declares the element as its type first, then checks each child at its path suffix', () => {
    const scope = new Scope();
    const locals = scope.nextCompositeLocals();

    expect(
      emitElementLoop({
        items: 'input1',
        locals,
        scope,
        elementType: '[unknown, unknown]',
        children: [
          {
            schema: readSchema('pvl.string()'),
            value: 'key1',
            read: 'element1[0]',
            pathSuffix: ', "key"',
          },
          {
            schema: readSchema('pvl.number()'),
            value: 'field1',
            read: 'element1[1]',
            pathSuffix: ', "value"',
          },
        ],
        collect: 'output1.set(key1, field1);',
      }),
    ).toBe(
      [
        'for (let index1 = 0; index1 < input1.length; index1++) {',
        '  const element1 = input1[index1] as [unknown, unknown];',
        '  const key1: unknown = element1[0];',
        '  if (typeof key1 !== "string") {',
        '    issues.push({ code: "INVALID_TYPE", message: "Expected string", path: [...path1, index1, "key"] });',
        '  }',
        '  const field1: unknown = element1[1];',
        '  if (typeof field1 !== "number" || Number.isNaN(field1)) {',
        '    issues.push({ code: "INVALID_TYPE", message: "Expected number", path: [...path1, index1, "value"] });',
        '  }',
        '  output1.set(key1, field1);',
        '}',
      ].join('\n'),
    );
  });

  it('numbers a nested composite’s locals after its own, from the same scope', () => {
    const scope = new Scope();
    const locals = scope.nextCompositeLocals();

    const loop = emitElementLoop({
      items: 'value',
      locals,
      scope,
      children: [
        { schema: readSchema('pvl.array(pvl.string())'), value: 'element1', read: 'value[index1]' },
      ],
      collect: 'output1.push(element1);',
    });

    expect(loop).toContain('let element1: unknown = value[index1];');
    expect(loop).toContain('for (let index2 = 0; index2 < element1.length; index2++) {');
    expect(loop).toContain('element1 = output2;');
  });

  it('only collects for an element with no children', () => {
    const scope = new Scope();

    expect(
      emitElementLoop({
        items: 'value',
        locals: scope.nextCompositeLocals(),
        scope,
        children: [],
        collect: 'output1.push(value[index1]);',
      }),
    ).toBe(
      'for (let index1 = 0; index1 < value.length; index1++) {\n  output1.push(value[index1]);\n}',
    );
  });
});

describe('emitElementProperties', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, strings, cyclic, frozen and class-instance objects, because `elements` is typed and built by a composite's emitter from its own Schemas.
  // N/A: `__proto__`, `constructor` and numeric-string keys, because `elements` holds only `element`, `key` or `value`.

  it('is undefined when no element is marked, as the interpreted property is', () => {
    expect(
      emitElementProperties({
        elements: { element: readSchema('pvl.string()') },
        className: 'PvlCompiledSchema0',
      }),
    ).toBeUndefined();
  });

  it('is undefined for no elements at all', () => {
    expect(
      emitElementProperties({ elements: {}, className: 'PvlCompiledSchema0' }),
    ).toBeUndefined();
  });

  it('exposes a marked element as its own Compiled Schema, built by the constructor', () => {
    const property = emitElementProperties({
      elements: { element: readSchema('pvl.string().standalone()') },
      className: 'PvlCompiledSchema0',
    });

    expect(property?.type).toBe(
      '{ readonly element: PvlSchema<string, string> & PvlStandaloneMarker }',
    );
    expect(property?.declaration).toBe(
      'readonly element: PvlSchema<string, string> & PvlStandaloneMarker;',
    );
    expect(property?.statement).toMatch(
      /^this\.element = \(new \(class PvlCompiledSchema0_element implements PvlSchema<string, string> \{\n[\s\S]*\}\)\(\) as PvlSchema<string, string> & PvlStandaloneMarker\);$/u,
    );
  });

  it('exposes only the marked ones of a Map’s key and value', () => {
    const property = emitElementProperties({
      elements: { key: readSchema('pvl.string()'), value: readSchema('pvl.number().standalone()') },
      className: 'PvlCompiledSchema3',
    });

    expect(property?.type).toBe(
      '{ readonly value: PvlSchema<number, number> & PvlStandaloneMarker }',
    );
    expect(property?.statement).toMatch(/^this\.value = \(new \(class PvlCompiledSchema3_value /u);
  });

  it('exposes a Map’s marked key and value together, in order', () => {
    const property = emitElementProperties({
      elements: {
        key: readSchema('pvl.string().standalone()'),
        value: readSchema('pvl.number().standalone()'),
      },
      className: 'PvlCompiledSchema0',
    });

    expect(property?.type).toBe(
      '{ readonly key: PvlSchema<string, string> & PvlStandaloneMarker } & { readonly value: PvlSchema<number, number> & PvlStandaloneMarker }',
    );
    expect(property?.declaration).toBe(
      'readonly key: PvlSchema<string, string> & PvlStandaloneMarker;\nreadonly value: PvlSchema<number, number> & PvlStandaloneMarker;',
    );
    expect(property?.statement).toMatch(
      /^this\.key = \(new \(class PvlCompiledSchema0_key [\s\S]*\);\nthis\.value = \(new \(class PvlCompiledSchema0_value [\s\S]*\);$/u,
    );
  });

  it('passes a marked element’s Runtime Arguments as its parent holds them', () => {
    const property = emitElementProperties({
      elements: {
        element: readSchema('pvl.string().max(max).standalone()', 'declare const max: number;'),
      },
      className: 'PvlCompiledSchema0',
    });

    expect(property?.statement).toMatch(
      /\}\)\(this\.arg0\) as PvlSchema<string, string> & PvlStandaloneMarker\);$/u,
    );
  });
});
