import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { InferInput, InferOutput, InterpretedSchemaKind } from '../types.js';
import type { StandaloneElement } from './arrayInterpretedSchema.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';
import type { Schema } from './schema.js';

/**
 * The default message of every Issue `SetInterpretedSchema` reports, keyed by the method
 * that reports it. `@pcvl/compiler` calls the same functions to write
 * each message into a Compiled Schema as a literal.
 *
 * @internal
 */
export const SET_SCHEMA_ISSUE_MESSAGE = {
  _checkType: (): string => 'Expected set',
} as const;

interface SetInterpretedSchemaKind<
  ItemSchema extends Schema<unknown, unknown>,
> extends InterpretedSchemaKind<SetInterpretedSchema<ItemSchema, unknown, unknown>> {
  readonly type: SetInterpretedSchema<ItemSchema, this['Input'], this['Output']>;
}

/**
 * Whether `value` is a `Set`, from this realm or another, a subclass
 * included: whether it has a `[[SetData]]` slot, which
 * `Set.prototype.has` throws without. A Proxy of a Set has none.
 */
const isSet = (value: unknown): value is ReadonlySet<unknown> => {
  try {
    Set.prototype.has.call(value, undefined);
    return true;
  } catch {
    return false;
  }
};

/**
 * Validates every item of a `Set` against one shared item schema. Build one
 * with `pvl.set(item)`.
 *
 * A Set is recognised by its internal `[[SetData]]` slot, never by
 * `instanceof`, so a Set from another realm (an iframe, `node:vm`) passes
 * and a Proxy of a Set or an object faking `Set.prototype` doesn't. Items
 * are checked in iteration order and independently: one `Result` carries
 * one `Issue` per failing item, pathed with its iteration index, as an
 * item needn't be a property key. A valid Set comes out as a new `Set` of
 * each item's Output. There is no `.coerce()` and no size Constraint.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * const tags = pvl.set(pvl.string());
 *
 * tags.validate(new Set(['a', 'b'])); // { value: Set { 'a', 'b' } }
 * tags.validate(new Set(['a', 2])); // { issues: [{ path: [1], code: 'INVALID_TYPE', ... }] }
 * ```
 */
export class SetInterpretedSchema<
  ItemSchema extends Schema = Schema,
  Input = Set<InferInput<ItemSchema>>,
  Output = Set<InferOutput<ItemSchema>>,
> extends ChainableInterpretedSchema<Input, Output> {
  /** @internal */
  declare readonly '~kind': SetInterpretedSchemaKind<ItemSchema>;
  private readonly itemSchema: ItemSchema;

  /** @internal */
  constructor(itemSchema: ItemSchema) {
    super();
    this.itemSchema = itemSchema;
  }

  // Opt-in as an array's `element` is (ADR-0039).
  /**
   * The schema every item of this Set is validated against, when the item
   * schema is marked `.standalone()`, so a single item can be validated on
   * its own, and `undefined` otherwise. It survives every modifier,
   * `.standalone()` and `pvl.compile()`, but not `.transform()`.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const tags = pvl.set(pvl.string().min(1).standalone());
   *
   * tags.element.validate(''); // { issues: [{ code: 'TOO_SMALL', ... }] }
   * pvl.set(pvl.string()).element; // undefined: the item isn't marked
   * ```
   */
  get element(): StandaloneElement<ItemSchema> {
    // The type can't follow the runtime flag back to the marker type.
    return (
      this.itemSchema._standalone ? this.itemSchema : undefined
    ) as StandaloneElement<ItemSchema>;
  }

  /** @internal */
  _checkType(set: unknown, path: ReadonlyArray<PropertyKey>): Result<Output> {
    if (!isSet(set)) {
      return {
        issues: [new Issue(ISSUE_CODE.INVALID_TYPE, path, SET_SCHEMA_ISSUE_MESSAGE._checkType())],
      };
    }

    const output = new Set<unknown>();
    const issues: Issue[] = [];
    let index = 0;

    for (const item of set) {
      const result = this.itemSchema._validate(item, [...path, index]);
      index++;
      if (result.issues) {
        issues.push(...result.issues);
        continue;
      }
      output.add(result.value);
    }

    if (issues.length > 0) {
      return { issues };
    }
    // Built item by item, which the type system can't follow back to `Output`.
    return { value: output as unknown as Output };
  }
}
