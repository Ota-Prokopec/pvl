// What every composite holding shared element Schemas emits alike, an
// array's, a Set's and a Map's: the loop checking each element at its index,
// and the `element`, or a Map's `key` and `value`, a compiled one exposes
// when that Schema is marked (ADR-0039).
import type { Schema } from '../../schemas/schema.js';
import type { Scope } from '../../scope.js';
import type { CompositeLocalVariableNames } from '../types/schemaParts.js';
import type { EmittedStandaloneProperty } from '../types/standaloneProperties.js';
import { composeBlock, js } from './js.js';

/** One Schema {@link emitElementLoop} checks for every element: an array's or a Set's element, a Map's key or value. */
export type ElementLoopChild = {
  schema: Schema;
  /** The local it is read into: `element1`, `field1`. */
  value: string;
  /** What it is read from: `value[index1]`, `element2[0]`. */
  read: string;
  /** What its path adds after the index: `, "key"`; nothing for an array's or a Set's element. */
  pathSuffix?: string;
};

/** What {@link emitElementLoop} loops for: the array of elements, the composite's locals, the Schemas checked for each element, and how they are added to its output. */
export type EmitElementLoopArgs = {
  /** The array looped over, as an expression: `value`, `input1`. */
  items: string;
  locals: CompositeLocalVariableNames;
  scope: Scope;
  /** The type each element is first declared as, in the `element` local, for children reading parts of it: a Map's `[unknown, unknown]` entry. Left undeclared otherwise. */
  elementType?: string;
  children: ReadonlyArray<ElementLoopChild>;
  /** The statement adding the checked children to the output: `output1.push(element1);`. */
  collect: string;
};

/**
 * The loop over the array `items`, checking each of `children` for every
 * element, at its index plus its `pathSuffix`, then adding them to the
 * output by `collect`, as they were read, or as their own checks rebuilt
 * them.
 *
 * ```ts
 * emitElementLoop({ items: 'value', locals: <locals ending in 1>, scope, children: [{ schema: <pvl.string()>, value: 'element1', read: 'value[index1]' }], collect: 'output1.push(element1);' })
 * // for (let index1 = 0; index1 < value.length; index1++) {
 * //   const element1: unknown = value[index1];
 * //   if (typeof element1 !== "string") { … path: [...path1, index1] … }
 * //   output1.push(element1);
 * // }
 * ```
 */
export const emitElementLoop = ({
  items,
  locals: { index, element, path },
  scope,
  elementType,
  children,
  collect,
}: EmitElementLoopArgs): string => {
  return composeBlock({
    head: js`for (let ${index} = 0; ${index} < ${items}.length; ${index}++)`,
    body: [
      ...(elementType === undefined
        ? []
        : [js`const ${element} = ${items}[${index}] as ${elementType};`]),
      ...children.map(({ schema, value, read, pathSuffix = '' }) =>
        schema.emitter.emitNestedSchemaChecks({
          schema,
          value,
          valueType: 'unknown',
          read,
          path: js`[...${path}, ${index}${pathSuffix}]`,
          scope,
        }),
      ),
      collect,
    ].join('\n'),
  });
};

/** What {@link emitElementProperties} emits a compiled composite's properties for: each element Schema by the property exposing it, and the name of its composite's class. */
export type EmitElementPropertiesArgs = {
  /** An array's or a Set's `{ element }`, a Map's `{ key, value }`. */
  elements: Readonly<Partial<Record<'element' | 'key' | 'value', Schema>>>;
  /** The name of the composite's class, which names a marked element's class: `PvlCompiledSchema0_element`. */
  className: string;
};

/**
 * A compiled composite's `element`, or a Map's `key` and `value`: each
 * marked `.standalone()` as its own Compiled Schema, built by the
 * constructor, the marked ones together, and none when none is, as the
 * interpreted property is `undefined` then (ADR-0039).
 *
 * ```ts
 * emitElementProperties({ elements: { element: <pvl.string()> }, className: 'PvlCompiledSchema0' }) // undefined
 * emitElementProperties({ elements: { element: <pvl.string().standalone()> }, className: 'PvlCompiledSchema0' })
 * // { type: '{ readonly element: PvlSchema<string, string> & PvlStandaloneMarker }', declaration: 'readonly element: …;', statement: 'this.element = (new (class PvlCompiledSchema0_element …)() as …);' }
 * emitElementProperties({ elements: { key: <pvl.string().standalone()>, value: <pvl.number().standalone()> }, className: 'PvlCompiledSchema0' })
 * // { type: '{ readonly key: … } & { readonly value: … }', declaration: 'readonly key: …;\nreadonly value: …;', statement: 'this.key = …;\nthis.value = …;' }
 * ```
 */
export const emitElementProperties = ({
  elements,
  className,
}: EmitElementPropertiesArgs): EmittedStandaloneProperty | undefined => {
  const properties = Object.entries(elements)
    .filter(([, element]) => element.isStandalone)
    .map(([name, element]) => {
      const elementSchema = element.emitter.emitStandaloneCompiledSchema({
        schema: element,
        className: js`${className}_${name}`,
      });
      return {
        type: js`{ readonly ${name}: ${elementSchema.type} }`,
        declaration: js`readonly ${name}: ${elementSchema.type};`,
        // A plain template: `js` would strip the multi-line class's indentation.
        statement: `this.${name} = ${elementSchema.expression};`,
      };
    });
  if (properties.length === 0) {
    return undefined;
  }
  return {
    type: properties.map(({ type }) => type).join(' & '),
    declaration: properties.map(({ declaration }) => declaration).join('\n'),
    statement: properties.map(({ statement }) => statement).join('\n'),
  };
};
