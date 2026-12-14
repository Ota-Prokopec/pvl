// `pvl.instance(Class)`: an instance of a class, whose class is read as a
// Runtime Argument, the first passed to a factory rather than a method
// (ADR-0030), compiled by InstanceSchemaEmitter.
import { PVL_FACTORY_NAMES_ENUM } from '@pcvl/schema';
import { PvlAst } from '../ast/pvlAst.js';
import type { PvlFactoryCall } from '../ast/types.js';
import { InstanceSchemaEmitter } from '../emitters/instanceSchemaEmitter.js';
import type { RuntimeArgument } from '../runtimeArgument/runtimeArgument.js';
import type { ChainedRuntimeArgument } from '../runtimeArgument/types.js';
import { Schema } from './schema.js';
import type { SchemaModifierCall } from './types/modifierCall.js';
import type { ReadFactoryArgs } from './types/schemaClass.js';
import type { InstanceSchemaOptions, SchemaOptions } from './types/schemaOptions.js';

/**
 * A `pvl.instance(Class)` as read from source, holding its class, which is
 * always a Runtime Argument: a class is never a literal.
 *
 * ```ts
 * InstanceSchema.readFactoryArgument(<pvl.instance(User)>, args)(options) // <InstanceSchema whose classArgument is <Runtime Argument User>>
 * ```
 */
export class InstanceSchema extends Schema {
  public static override readonly factory = PVL_FACTORY_NAMES_ENUM.INSTANCE;

  public static override readonly emitter = InstanceSchemaEmitter;

  /** The class its value must be an instance of. */
  public readonly classArgument: RuntimeArgument;
  /**
   * Its factory call, as a call its class is passed to, so the Compiled
   * Schema's constructor takes the class as it takes a method's Runtime
   * Argument, typed by its Emitter's `parameterTypes`.
   */
  public readonly factoryCall: SchemaModifierCall;

  /** A Schema holding its class besides what every Schema does. */
  private constructor({ classArgument, ...options }: InstanceSchemaOptions) {
    super(options);
    this.classArgument = classArgument;
    this.factoryCall = {
      name: PVL_FACTORY_NAMES_ENUM.INSTANCE,
      args: [classArgument],
      location: options.location,
    };
  }

  /**
   * Reads the class of the `pvl.instance(Class)` `link` calls through
   * `readRuntimeArgument`, and returns how its InstanceSchema is built from
   * it and what every Schema holds. Throws an UnresolvedNodeException when
   * its class is missing or spread, and a
   * RuntimeArgumentInImportedSchemaException when it is written in another
   * file (ADR-0043).
   */
  public static readFactoryArgument(
    link: PvlFactoryCall,
    { readRuntimeArgument }: ReadFactoryArgs,
  ): (options: SchemaOptions) => InstanceSchema {
    const classArgument = readRuntimeArgument(PvlAst.readArgument(link));
    return (options: SchemaOptions): InstanceSchema =>
      new InstanceSchema({ ...options, classArgument });
  }

  /**
   * Its class, passed to its factory call, then the Runtime Arguments of the
   * methods chained onto it, in the order they are written.
   *
   * ```ts
   * <pvl.instance(User).refine(isAdmin)>.findChainedRuntimeArguments()
   * // [{ argument: <User>, owner: <pvl.instance(User)…>, call: <pvl.instance(User)>, position: 0 }, { argument: <isAdmin>, …, call: <.refine(isAdmin)>, position: 0 }]
   * ```
   */
  public override findChainedRuntimeArguments(): ReadonlyArray<ChainedRuntimeArgument> {
    return [
      { argument: this.classArgument, owner: this, call: this.factoryCall, position: 0 },
      ...super.findChainedRuntimeArguments(),
    ];
  }
}
