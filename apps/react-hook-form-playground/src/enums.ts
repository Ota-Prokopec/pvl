import type { ValueOfEnum } from '@repo/types';

export const SCHEMA_KIND = {
  INTERPRETED: 'INTERPRETED',
  COMPILED: 'COMPILED',
} as const;

export type SchemaKind = ValueOfEnum<typeof SCHEMA_KIND>;
