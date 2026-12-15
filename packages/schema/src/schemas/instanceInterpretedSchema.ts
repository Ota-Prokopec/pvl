import { ISSUE_CODE } from '../issue/enums.js';
import { Issue } from '../issue/issue.js';
import type { Result } from '../result.js';
import type { AbstractClass, InterpretedSchemaKind } from '../types.js';
import { ChainableInterpretedSchema } from './chainableInterpretedSchema.js';

/**
 * The default message of every Issue `InstanceInterpretedSchema` reports, keyed by the method
 * that reports it. `@pcvl/compiler` calls the same functions to write
 * each message into a Compiled Schema.
 *
 * @internal
 */
export const INSTANCE_SCHEMA_ISSUE_MESSAGE = {
  // Takes the class's `name`, which a Compiled Schema reads when it reports
  // the Issue, as the class is never a literal.
  _checkType: (className: string): string => `Expected instance of ${className}`,
} as const;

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
 * pvl.instance(User).validate({}); // { issues: [{ code: 'INVALID_TYPE', message: 'Expected instance of User', ... }] }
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
  constructor(instanceClass: AbstractClass) {
    super();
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
            // Read as it reports, as the class's `name` can be redefined.
            INSTANCE_SCHEMA_ISSUE_MESSAGE._checkType(this.instanceClass.name),
          ),
        ],
      };
    }
    return { value: value as Output };
  }
}
