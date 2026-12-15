import { DEFAULT_MESSAGES } from '../consts.js';
import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { AbstractClass, CheckOptions, InterpretedSchemaKind } from '../types.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

interface InstanceInterpretedSchemaKind extends InterpretedSchemaKind<
  InstanceInterpretedSchema<unknown, unknown>
> {
  readonly type: InstanceInterpretedSchema<this['Input'], this['Output']>;
}

/**
 * Accepts a value whose prototype chain holds `Class.prototype`
 * (`value instanceof Class`), handing back the same value. Build one with
 * `pvl.instance(Class)`.
 *
 * `instanceof` is realm-specific, so an instance built in another realm (an
 * iframe, `node:vm`) is rejected, and a class's `Symbol.hasInstance`
 * decides it in place of the prototype chain. A detached `ArrayBuffer` is
 * still an instance of `ArrayBuffer`: reject one with
 * `.refine((buffer) => !buffer.detached)`.
 *
 * @example
 * ```ts
 * import { pvl } from '@pcvl/schema';
 *
 * class User {}
 *
 * pvl.instance(User).validate(new User()); // { value: <the same User> }
 * pvl.instance(User).validate({}); // { issues: [{ code: 'INVALID_TYPE', message: 'Expected an instance of the expected class', ... }] }
 * ```
 */
export class InstanceInterpretedSchema<
  Input = unknown,
  Output = unknown,
> extends ChainableInterpretedSchema<Input, Output> {
  /** @internal */
  declare readonly '~kind': InstanceInterpretedSchemaKind;
  private readonly instanceClass: AbstractClass;

  /** @internal */
  constructor(instanceClass: AbstractClass, options?: CheckOptions) {
    super(options);
    this.instanceClass = instanceClass;
  }

  /** @internal */
  _checkType(value: unknown, path: ReadonlyArray<PropertyKey>): Result<Output> {
    if (!(value instanceof this.instanceClass)) {
      return {
        issues: [
          new Issue(
            ISSUE_CODE.INVALID_TYPE,
            path,
            this._pickBaseCheckMessage(DEFAULT_MESSAGES.instanceSchema.type),
          ),
        ],
      };
    }
    return { value: value as Output };
  }
}
