// The map from each `pvl.*` factory to the Schema subclass that reads it,
// which imports every subclass, so `readSchema.ts` loads them all through it.
import { PVL_FACTORY_NAMES_ENUM, type PvlFactoryName } from '@pcvl/schema';
import { AnySchema } from './anySchema.js';
import { ArraySchema } from './arraySchema.js';
import { BigintSchema } from './bigintSchema.js';
import { BooleanSchema } from './booleanSchema.js';
import { DateSchema } from './dateSchema.js';
import { EnumSchema } from './enumSchema.js';
import { FunctionSchema } from './functionSchema.js';
import { InstanceSchema } from './instanceSchema.js';
import { LiteralSchema } from './literalSchema.js';
import { MapSchema } from './mapSchema.js';
import { NeverSchema } from './neverSchema.js';
import { NumberSchema } from './numberSchema.js';
import { ObjectSchema } from './objectSchema.js';
import { RegexpSchema } from './regexpSchema.js';
import { SetSchema } from './setSchema.js';
import type { SchemaClass } from './types/schemaClass.js';
import { StringSchema } from './stringSchema.js';
import { SymbolSchema } from './symbolSchema.js';
import { UnionSchema } from './unionSchema.js';

/** Every Schema subclass, by the `pvl.*` factory it reads, which is the subclass's own `factory`. */
export const SCHEMA_CLASS_BY_FACTORY = {
  [PVL_FACTORY_NAMES_ENUM.STRING]: StringSchema,
  [PVL_FACTORY_NAMES_ENUM.NUMBER]: NumberSchema,
  [PVL_FACTORY_NAMES_ENUM.BOOLEAN]: BooleanSchema,
  [PVL_FACTORY_NAMES_ENUM.BIGINT]: BigintSchema,
  [PVL_FACTORY_NAMES_ENUM.SYMBOL]: SymbolSchema,
  [PVL_FACTORY_NAMES_ENUM.NEVER]: NeverSchema,
  [PVL_FACTORY_NAMES_ENUM.ANY]: AnySchema,
  [PVL_FACTORY_NAMES_ENUM.DATE]: DateSchema,
  [PVL_FACTORY_NAMES_ENUM.FUNCTION]: FunctionSchema,
  [PVL_FACTORY_NAMES_ENUM.REGEXP]: RegexpSchema,
  [PVL_FACTORY_NAMES_ENUM.INSTANCE]: InstanceSchema,
  [PVL_FACTORY_NAMES_ENUM.LITERAL]: LiteralSchema,
  [PVL_FACTORY_NAMES_ENUM.ENUM]: EnumSchema,
  [PVL_FACTORY_NAMES_ENUM.OBJECT]: ObjectSchema,
  [PVL_FACTORY_NAMES_ENUM.ARRAY]: ArraySchema,
  [PVL_FACTORY_NAMES_ENUM.SET]: SetSchema,
  [PVL_FACTORY_NAMES_ENUM.MAP]: MapSchema,
  [PVL_FACTORY_NAMES_ENUM.UNION]: UnionSchema,
} satisfies { readonly [Factory in PvlFactoryName]: SchemaClass & { readonly factory: Factory } };
