// What every Schema holds, and what each subclass holds besides.
import type { CheckOptions, EnumMember, PossibleLiteralValue } from '@pcvl/schema';
import type { Node } from 'ts-morph';
import type { Module } from '../../module/module.js';
import type { RuntimeArgument } from '../../runtimeArgument/runtimeArgument.js';
import type { Schema } from '../schema.js';
import type { SchemaModifierCall } from './modifierCall.js';

/** What every Schema holds, whichever factory built it. */
export type SchemaOptions = {
  /** The Module it is written in. */
  module: Module;
  /** The expression it is read from. */
  expression: Node;
  /** Where its factory call is written, as a diagnostic on its Module names it (`Module.spellLocation`): `line 3`, or `line 2 of ../shared/user.ts` in another file (ADR-0043). */
  location: string;
  /** The Modifiers chained onto its factory call, pre- and post-modifiers together, in chain order, its `.transform()` included, last. */
  calls: ReadonlyArray<SchemaModifierCall>;
  /** Whether `.standalone()` is chained onto it. */
  isStandalone: boolean;
  /** The `{ message }` its factory was passed, read as written or a Runtime Argument; `undefined` without one. */
  factoryOptions: CheckOptions | RuntimeArgument | undefined;
};

/** What an ArraySchema holds besides what every Schema does. */
export type ArraySchemaOptions = SchemaOptions & {
  element: Schema;
};

/** What a SetSchema holds besides what every Schema does. */
export type SetSchemaOptions = SchemaOptions & {
  element: Schema;
};

/** What a MapSchema holds besides what every Schema does. */
export type MapSchemaOptions = SchemaOptions & {
  key: Schema;
  value: Schema;
};

/** What an InstanceSchema holds besides what every Schema does. */
export type InstanceSchemaOptions = SchemaOptions & {
  classArgument: RuntimeArgument;
};

/** What an EnumSchema holds besides what every Schema does. */
export type EnumSchemaOptions = SchemaOptions & {
  members: ReadonlyArray<EnumMember>;
};

/** What a LiteralSchema holds besides what every Schema does. */
export type LiteralSchemaOptions = SchemaOptions & {
  value: PossibleLiteralValue;
};

/** One field of an object Schema. */
export type ObjectField = {
  key: string;
  schema: Schema;
};

/** What an ObjectSchema holds besides what every Schema does. */
export type ObjectSchemaOptions = SchemaOptions & {
  shape: ReadonlyArray<ObjectField>;
};

/** What a UnionSchema holds besides what every Schema does. */
export type UnionSchemaOptions = SchemaOptions & {
  members: ReadonlyArray<Schema>;
};
