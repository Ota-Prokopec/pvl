// The code an `AnySchema` compiles to: no type check, as it accepts every
// value, only the Shared Modifiers it inherits, typed `unknown` (ADR-0056).
import { UNKNOWN_SPELLED_TYPE } from '../spelledType/consts.js';
import type { SchemaTypes } from '../spelledType/types.js';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';

export class AnySchemaEmitter extends ChainableSchemaEmitter {
  /** No base check: every value passes, so its post-modifiers run on their own. */
  public static _emitBaseCheck(): undefined {
    return undefined;
  }

  /** `unknown`, not the factory's name `any`, the type `pvl.any()`'s Input and Output start as. */
  public static override _spellFactoryTypes(): SchemaTypes {
    return { input: UNKNOWN_SPELLED_TYPE, output: UNKNOWN_SPELLED_TYPE };
  }
}
