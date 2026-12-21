// The code a `SetSchema` compiles to: its slot check, as it has no Constraint,
// and the composite parts of a compiled Set, at the root or nested in another
// Schema: its items read into an array, then the loop an array's is, with
// the item's checks inlined into it.
import { DEFAULT_MESSAGES } from '@pcvl/schema';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import type { EmittedCheck } from './types/emittedText.js';
import type {
  EmitElementPropertyArgs,
  EmitSchemaCompositePartsArgs,
  SpellTypesArgs,
} from './types/hookArgs.js';
import type { CompositeLocalVariableNames, SchemaCompositeParts } from './types/schemaParts.js';
import type { EmittedStandaloneProperty } from './types/standaloneProperties.js';
import { emitSlotCheck, emitVariableDeclaration } from './utils/emittedText.js';
import { emitElementLoop, emitElementProperties } from './utils/elements.js';
import { js } from './utils/js.js';
import type { EmitBaseCheckArgs } from './schemaEmitter.js';
import type { SetSchema } from '../schemas/setSchema.js';
import type { SchemaTypes, SpelledType } from '../spelledType/types.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';

/**
 * A Set type of `itemType`.
 *
 * ```ts
 * spellSetType({ text: 'string | undefined', undefinedness: 'ALWAYS' }) // { text: 'Set<string | undefined>', undefinedness: 'NEVER' }
 * ```
 */
export const spellSetType = ({ text }: SpelledType): SpelledType => {
  return { text: `Set<${text}>`, undefinedness: UNDEFINEDNESS.NEVER };
};

export class SetSchemaEmitter extends ChainableSchemaEmitter {
  /**
   * Whether `Set.prototype.has` throws on the value, which has no
   * `[[SetData]]` slot then, reporting `INVALID_TYPE`: inlined, as the
   * emitted code imports nothing at runtime, as `SetInterpretedSchema`'s
   * `isSet` checks.
   */
  public static _emitBaseCheck({
    schema,
    target: { value, issuePath },
    scope,
  }: EmitBaseCheckArgs): EmittedCheck {
    return emitSlotCheck({
      local: scope.nextLocal('probe'),
      localType: 'boolean',
      probe: js`Set.prototype.has.call(${value}, undefined)`,
      slot: '[[SetData]]',
      options: schema.factoryOptions,
      defaultMessage: DEFAULT_MESSAGES.setSchema.type,
      issuePath,
    });
  }

  /**
   * A Set's composite parts, at the root or nested in another Schema: its
   * locals, its items read into an array in iteration order, the Set it
   * builds, declared among them, and the array's loop over those items,
   * each added to that Set, as its one child. The frame runs its
   * `.refine()`s, which read that Set, only once every item has passed, and
   * hands it on.
   *
   * ```ts
   * SetSchemaEmitter._emitSchemaCompositeParts({ schema: <pvl.set(pvl.string())>, target: <field0 at [...path1, "tags"]>, scope })
   * // { locals: <locals ending in 2>, declarations: ['const input2 = Array.from(field0 as ReadonlySet<unknown>);', 'const output2 = new Set<unknown>();'],
   * //   childChecks: ['for (let index2 = 0; index2 < input2.length; index2++) {\n  …\n  output2.add(element2);\n}'], setsChildrenApart: false, outputStatements: [] }
   * ```
   */
  protected static override _emitSchemaCompositeParts({
    schema,
    target,
    scope,
  }: EmitSchemaCompositePartsArgs<SetSchema>): SchemaCompositeParts {
    // Numbered first, so before the item's own locals.
    const locals: CompositeLocalVariableNames = scope.nextCompositeLocals();
    return {
      locals,
      declarations: [
        emitVariableDeclaration({
          name: locals.input,
          initializer: js`Array.from(${target.value} as ReadonlySet<unknown>)`,
        }),
        emitVariableDeclaration({ name: locals.output, initializer: 'new Set<unknown>()' }),
      ],
      childChecks: [
        emitElementLoop({
          items: locals.input,
          locals,
          scope,
          children: [
            {
              schema: schema.element,
              value: locals.element,
              read: js`${locals.input}[${locals.index}]`,
            },
          ],
          collect: js`${locals.output}.add(${locals.element});`,
        }),
      ],
      setsChildrenApart: false,
      outputStatements: [],
    };
  }

  /**
   * A Set of the item's types.
   *
   * ```ts
   * SetSchemaEmitter._spellFactoryTypes({ schema: <pvl.set(pvl.string().nullable())> })
   * // { input: { text: 'Set<string | null>', undefinedness: 'NEVER' }, output: <the same> }
   * ```
   */
  public static override _spellFactoryTypes({
    schema: { element },
  }: SpellTypesArgs<SetSchema>): SchemaTypes {
    const { input, output } = element.emitter._spellTypes({ schema: element });
    return { input: spellSetType(input), output: spellSetType(output) };
  }

  /** A compiled Set's `element`, as an array's (`emitElementProperties`, ADR-0039). */
  protected static override _emitElementProperty({
    schema: { element },
    className,
  }: EmitElementPropertyArgs<SetSchema>): EmittedStandaloneProperty | undefined {
    return emitElementProperties({ elements: { element }, className });
  }
}
