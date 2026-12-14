import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { InferInput, InferOutput, InterpretedSchemaKind } from '../types.js';
import type { StandaloneElement } from './arrayInterpretedSchema.js';
import { hasInternalSlot } from '../utils.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';
import type { Schema } from './schema.js';

/**
 * The default message of every Issue `MapInterpretedSchema` reports, keyed by the method
 * that reports it. `@pcvl/compiler` calls the same functions to write
 * each message into a Compiled Schema as a literal.
 *
 * @internal
 */
export const MAP_SCHEMA_ISSUE_MESSAGE = {
  _checkType: (): string => 'Expected map',
} as const;

interface MapInterpretedSchemaKind<
  KeySchema extends Schema<unknown, unknown>,
  ValueSchema extends Schema<unknown, unknown>,
> extends InterpretedSchemaKind<MapInterpretedSchema<KeySchema, ValueSchema, unknown, unknown>> {
  readonly type: MapInterpretedSchema<KeySchema, ValueSchema, this['Input'], this['Output']>;
}

/**
 * Whether `value` is a `Map`, from this realm or another, a subclass
 * included: whether it has a `[[MapData]]` slot, which
 * `Map.prototype.has` throws without. A Proxy of a Map has none.
 */
const isMap = (value: unknown): value is ReadonlyMap<unknown, unknown> =>
  hasInternalSlot(value, (map) => Map.prototype.has.call(map, undefined));

/**
 * Validates every entry of a `Map`: its key against one shared key schema,
 * its value against one shared value schema. Build one with
 * `pvl.map(key, value)`.
 *
 * A Map is recognised by its internal `[[MapData]]` slot, never by
 * `instanceof`, so a Map from another realm (an iframe, `node:vm`) passes
 * and a Proxy of a Map or an object faking `Map.prototype` doesn't. Entries
 * are checked in iteration order and independently: one `Result` carries
 * one `Issue` per failing key or value, pathed with the entry's iteration
 * index and `'key'` or `'value'`, as a key needn't be a property key. A
 * valid Map comes out as a new `Map` of each entry's key Output and value
 * Output. There is no `.coerce()` and no size Constraint.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * const scores = pvl.map(pvl.string(), pvl.number());
 *
 * scores.validate(new Map([['ada', 1]])); // { value: Map { 'ada' => 1 } }
 * scores.validate(new Map([['ada', 'x']])); // { issues: [{ path: [0, 'value'], code: 'INVALID_TYPE', ... }] }
 * ```
 */
export class MapInterpretedSchema<
  KeySchema extends Schema = Schema,
  ValueSchema extends Schema = Schema,
  Input = Map<InferInput<KeySchema>, InferInput<ValueSchema>>,
  Output = Map<InferOutput<KeySchema>, InferOutput<ValueSchema>>,
> extends ChainableInterpretedSchema<Input, Output> {
  /** @internal */
  declare readonly '~kind': MapInterpretedSchemaKind<KeySchema, ValueSchema>;
  private readonly keySchema: KeySchema;
  private readonly valueSchema: ValueSchema;

  /** @internal */
  constructor(keySchema: KeySchema, valueSchema: ValueSchema) {
    super();
    this.keySchema = keySchema;
    this.valueSchema = valueSchema;
  }

  /**
   * The schema every key of this Map is validated against, when the key
   * schema is marked `.standalone()`, so a single key can be validated on
   * its own, and `undefined` otherwise. It survives every modifier,
   * `.standalone()` and `pvl.compile()`, but not `.transform()`.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const scores = pvl.map(pvl.string().min(1).standalone(), pvl.number());
   *
   * scores.key.validate(''); // { issues: [{ code: 'TOO_SMALL', ... }] }
   * scores.value; // undefined: the value isn't marked
   * ```
   */
  // Opt-in as an array's `element` is (ADR-0039).
  get key(): StandaloneElement<KeySchema> {
    // The type can't follow the runtime flag back to the marker type.
    return (
      this.keySchema._standalone ? this.keySchema : undefined
    ) as StandaloneElement<KeySchema>;
  }

  /**
   * The schema every value of this Map is validated against, when the
   * value schema is marked `.standalone()`, and `undefined` otherwise, as
   * {@link MapInterpretedSchema.key} is.
   *
   * @example
   * ```ts
   * import { pvl } from '@pcvl/schema';
   *
   * const scores = pvl.map(pvl.string(), pvl.number().int().standalone());
   *
   * scores.value.validate(1.5); // { issues: [{ code: 'NOT_INTEGER', ... }] }
   * ```
   */
  get value(): StandaloneElement<ValueSchema> {
    return (
      this.valueSchema._standalone ? this.valueSchema : undefined
    ) as StandaloneElement<ValueSchema>;
  }

  /** @internal */
  _checkType(map: unknown, path: ReadonlyArray<PropertyKey>): Result<Output> {
    if (!isMap(map)) {
      return {
        issues: [new Issue(ISSUE_CODE.INVALID_TYPE, path, MAP_SCHEMA_ISSUE_MESSAGE._checkType())],
      };
    }

    const output = new Map<unknown, unknown>();
    const issues: Issue[] = [];
    let index = 0;

    for (const [key, value] of map) {
      const keyResult = this.keySchema._validate(key, [...path, index, 'key']);
      const valueResult = this.valueSchema._validate(value, [...path, index, 'value']);
      index++;
      if (keyResult.issues || valueResult.issues) {
        issues.push(...(keyResult.issues ?? []), ...(valueResult.issues ?? []));
        continue;
      }
      output.set(keyResult.value, valueResult.value);
    }

    if (issues.length > 0) {
      return { issues };
    }
    // Built entry by entry, which the type system can't follow back to `Output`.
    return { value: output as unknown as Output };
  }
}
