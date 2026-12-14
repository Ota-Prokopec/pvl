// The code a `MapSchema` compiles to: its slot check, as it has no Constraint,
// and the composite parts of a compiled Map, at the root or nested in another
// Schema: its entries read into an array, then one loop over them, with the
// key's and the value's checks inlined into it.
import { MAP_SCHEMA_ISSUE_MESSAGE } from '@pcvl/schema';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import type { EmittedCheck } from './types/emittedText.js';
import type {
  EmitElementPropertyArgs,
  EmitSchemaCompositePartsArgs,
  SpellTypesArgs,
} from './types/hookArgs.js';
import type { CompositeLocalVariableNames, SchemaCompositeParts } from './types/schemaParts.js';
import type { EmittedStandaloneProperty } from './types/standaloneProperties.js';
import { emitTypeCheck, emitVariableDeclaration } from './utils/emittedText.js';
import { emitElementProperty } from './utils/elements.js';
import { composeBlock, js } from './utils/js.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';
import type { MapSchema } from '../schemas/mapSchema.js';
import type { SchemaTypes, SpelledType } from '../spelledType/types.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';

/**
 * A Map type of `keyType` to `valueType`.
 *
 * ```ts
 * spellMapType({ text: 'string', undefinedness: 'NEVER' }, { text: 'number | undefined', undefinedness: 'ALWAYS' }) // { text: 'Map<string, number | undefined>', undefinedness: 'NEVER' }
 * ```
 */
const spellMapType = (keyType: SpelledType, valueType: SpelledType): SpelledType => {
  return { text: `Map<${keyType.text}, ${valueType.text}>`, undefinedness: UNDEFINEDNESS.NEVER };
};

export class MapSchemaEmitter extends ChainableSchemaEmitter {
  /**
   * Whether `Map.prototype.has` throws on the value, which has no
   * `[[MapData]]` slot then, reporting `INVALID_TYPE`: inlined, as the
   * emitted code imports nothing at runtime, as `MapInterpretedSchema`'s
   * `isMap` checks.
   */
  public static _emitBaseCheck({ target: { value, issuePath } }: EmitBaseCheckArgs): EmittedCheck {
    return emitTypeCheck({
      failsWhen: js`(() => { try { Map.prototype.has.call(${value}, undefined); return false; } catch { return true; } })()`,
      message: MAP_SCHEMA_ISSUE_MESSAGE._checkType(),
      issuePath,
    });
  }

  /**
   * A Map's composite parts, at the root or nested in another Schema: its
   * locals, its entries read into an array in iteration order, the Map it
   * builds, declared among them, and one loop over those entries as its
   * one child, checking each entry's key at `[..., index, "key"]` and its
   * value at `[..., index, "value"]` (ADR-0054), each in a field local of
   * its own, then setting them on that Map. The frame runs its `.refine()`s
   * only once every entry has passed, and hands it on.
   *
   * ```ts
   * MapSchemaEmitter._emitSchemaCompositeParts({ schema: <pvl.map(pvl.string(), pvl.number())>, target: <field0 at [...path1, "scores"]>, scope })
   * // { locals: <locals ending in 2>, declarations: ['const input2 = Array.from(field0 as ReadonlyMap<unknown, unknown>);', 'const output2 = new Map<unknown, unknown>();'],
   * //   childChecks: ['for (let index2 = 0; index2 < input2.length; index2++) {\n  const element2 = input2[index2] as [unknown, unknown];\n  const field1: unknown = element2[0];\n  …\n  output2.set(field1, field2);\n}'], setsChildrenApart: false, outputStatements: [] }
   * ```
   */
  protected static override _emitSchemaCompositeParts({
    schema: { key, value },
    target,
    scope,
  }: EmitSchemaCompositePartsArgs<MapSchema>): SchemaCompositeParts {
    // Numbered first, so before the key's and the value's own locals.
    const locals: CompositeLocalVariableNames = scope.nextCompositeLocals();
    const { input, output, index, element: entry, path } = locals;
    const keyValue = scope.nextField();
    const valueValue = scope.nextField();
    return {
      locals,
      declarations: [
        emitVariableDeclaration({
          name: input,
          initializer: js`Array.from(${target.value} as ReadonlyMap<unknown, unknown>)`,
        }),
        emitVariableDeclaration({ name: output, initializer: 'new Map<unknown, unknown>()' }),
      ],
      childChecks: [
        composeBlock({
          head: js`for (let ${index} = 0; ${index} < ${input}.length; ${index}++)`,
          body: [
            js`const ${entry} = ${input}[${index}] as [unknown, unknown];`,
            key.emitter.emitNestedSchemaChecks({
              schema: key,
              value: keyValue,
              valueType: 'unknown',
              read: js`${entry}[0]`,
              path: js`[...${path}, ${index}, "key"]`,
              scope,
            }),
            value.emitter.emitNestedSchemaChecks({
              schema: value,
              value: valueValue,
              valueType: 'unknown',
              read: js`${entry}[1]`,
              path: js`[...${path}, ${index}, "value"]`,
              scope,
            }),
            js`${output}.set(${keyValue}, ${valueValue});`,
          ].join('\n'),
        }),
      ],
      setsChildrenApart: false,
      outputStatements: [],
    };
  }

  /**
   * A Map of the key's types to the value's.
   *
   * ```ts
   * MapSchemaEmitter._spellFactoryTypes({ schema: <pvl.map(pvl.string(), pvl.number().nullable())> })
   * // { input: { text: 'Map<string, number | null>', undefinedness: 'NEVER' }, output: <the same> }
   * ```
   */
  public static override _spellFactoryTypes({
    schema: { key, value },
  }: SpellTypesArgs<MapSchema>): SchemaTypes {
    const keyTypes = key.emitter._spellTypes({ schema: key });
    const valueTypes = value.emitter._spellTypes({ schema: value });
    return {
      input: spellMapType(keyTypes.input, valueTypes.input),
      output: spellMapType(keyTypes.output, valueTypes.output),
    };
  }

  /**
   * A compiled Map's `key` and `value`, each as an array's `element` is
   * (`emitElementProperty`, ADR-0039): only the marked ones, together, and
   * none when neither is marked.
   *
   * ```ts
   * MapSchemaEmitter._emitElementProperty({ schema: <pvl.map(pvl.string(), pvl.number())>, className: 'PvlCompiledSchema0' }) // undefined
   * MapSchemaEmitter._emitElementProperty({ schema: <pvl.map(pvl.string().standalone(), pvl.number().standalone())>, className: 'PvlCompiledSchema0' })
   * // { type: '{ readonly key: … } & { readonly value: … }', declaration: 'readonly key: …;\nreadonly value: …;', statement: 'this.key = …;\nthis.value = …;' }
   * ```
   */
  protected static override _emitElementProperty({
    schema: { key, value },
    className,
  }: EmitElementPropertyArgs<MapSchema>): EmittedStandaloneProperty | undefined {
    const properties = [
      emitElementProperty({ element: key, className, name: 'key' }),
      emitElementProperty({ element: value, className, name: 'value' }),
    ].filter((property) => property !== undefined);
    if (properties.length === 0) {
      return undefined;
    }
    return {
      type: properties.map(({ type }) => type).join(' & '),
      declaration: properties.map(({ declaration }) => declaration).join('\n'),
      statement: properties.map(({ statement }) => statement).join('\n'),
    };
  }
}
