// What every composite holding one shared element Schema emits alike, an
// array's and a Set's: the loop checking each element at its index, and the
// `element` a compiled one exposes when that element is marked (ADR-0039).
import type { Schema } from '../../schemas/schema.js';
import type { Scope } from '../../scope.js';
import type { CompositeLocalVariableNames } from '../types/schemaParts.js';
import type { EmittedStandaloneProperty } from '../types/standaloneProperties.js';
import { composeBlock, js } from './js.js';

/** What {@link emitElementLoop} loops for: the element's Schema, the array of elements, the composite's locals, and how a checked element is added to its output. */
export type EmitElementLoopArgs = {
  elementSchema: Schema;
  /** The array looped over, as an expression: `value`, `input1`. */
  items: string;
  locals: CompositeLocalVariableNames;
  scope: Scope;
  /** The statement adding the checked element to the output: `output1.push(element1);`. */
  collect: string;
};

/**
 * The loop over the array `items`, checking every element at its index, each
 * added to the output by `collect` as it was read, or as its own checks
 * rebuilt it.
 *
 * ```ts
 * emitElementLoop({ elementSchema: <pvl.string()>, items: 'value', locals: <locals ending in 1>, scope, collect: 'output1.push(element1);' })
 * // for (let index1 = 0; index1 < value.length; index1++) {
 * //   const element1: unknown = value[index1];
 * //   if (typeof element1 !== "string") { … path: [...path1, index1] … }
 * //   output1.push(element1);
 * // }
 * ```
 */
export const emitElementLoop = ({
  elementSchema,
  items,
  locals: { index, element, path },
  scope,
  collect,
}: EmitElementLoopArgs): string => {
  return composeBlock({
    head: js`for (let ${index} = 0; ${index} < ${items}.length; ${index}++)`,
    body: [
      elementSchema.emitter.emitNestedSchemaChecks({
        schema: elementSchema,
        value: element,
        valueType: 'unknown',
        read: js`${items}[${index}]`,
        path: js`[...${path}, ${index}]`,
        scope,
      }),
      collect,
    ].join('\n'),
  });
};

/** What {@link emitElementProperty} emits a compiled `element` for: the element's Schema, and the name of its composite's class. */
export type EmitElementPropertyArgs = {
  element: Schema;
  /** The name of the composite's class, which names its marked element's class: `PvlCompiledSchema0_element`. */
  className: string;
};

/**
 * A compiled composite's `element`: the element's own Compiled Schema,
 * built by the constructor, when it is marked `.standalone()`, and none
 * otherwise, as the interpreted `element` is `undefined` then (ADR-0039).
 *
 * ```ts
 * emitElementProperty({ element: <pvl.string()>, className: 'PvlCompiledSchema0' }) // undefined
 * emitElementProperty({ element: <pvl.string().standalone()>, className: 'PvlCompiledSchema0' })
 * // { type: '{ readonly element: PvlSchema<string, string> & PvlStandaloneMarker }', declaration: 'readonly element: …;', statement: 'this.element = (new (class PvlCompiledSchema0_element …)() as …);' }
 * ```
 */
export const emitElementProperty = ({
  element,
  className,
}: EmitElementPropertyArgs): EmittedStandaloneProperty | undefined => {
  if (!element.isStandalone) {
    return undefined;
  }
  const elementSchema = element.emitter.emitStandaloneCompiledSchema({
    schema: element,
    className: js`${className}_element`,
  });
  return {
    type: js`{ readonly element: ${elementSchema.type} }`,
    declaration: js`readonly element: ${elementSchema.type};`,
    // A plain template: `js` would strip the multi-line class's indentation.
    statement: `this.element = ${elementSchema.expression};`,
  };
};
