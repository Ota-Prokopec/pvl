// Schemas read from source held in memory, for the unit tests of what reads
// or emits a Schema: each source is one module importing `pvl`, and its
// `pvl.compile(...)` calls are read as a compilation run reads them.
import { Project } from 'ts-morph';
import { Destination } from '../destination/destination.js';
import { Module } from '../module/module.js';
import { RuntimeArgument } from '../runtimeArgument/runtimeArgument.js';
import type { ScannedPath } from '../scanner/types.js';
import { findMarkedToCompileSchemas } from '../schemas/readSchema.js';
import type { Schema } from '../schemas/schema.js';

/**
 * The Schemas of `source`'s `pvl.compile(...)` calls, in source order, read
 * from a module that imports `pvl` from `@pcvl/schema` before `source`.
 * Throws when one of them doesn't compile, naming its diagnostics.
 *
 * ```ts
 * readSchemas('const max = 3;\nexport const a = pvl.compile(pvl.string().max(max));') // [<StringSchema with calls [max(<Runtime Argument max>)]>]
 * ```
 */
export const readSchemas = (source: string): Schema[] => {
  const tsMorphProject = new Project({ useInMemoryFileSystem: true });
  const scannedFilePath = '/repo/src/schemas.ts' as ScannedPath;
  tsMorphProject.createSourceFile(
    scannedFilePath,
    `import { pvl } from '@pcvl/schema';\n${source}\n`,
  );
  const { schemas, diagnostics } = findMarkedToCompileSchemas(
    new Module({
      scannedFilePath,
      tsMorphProject,
      rootDirectory: '/repo/src',
      destination: Destination.resolveDestination('/repo', { destination: undefined }),
    }),
  );
  if (diagnostics.length > 0) {
    throw new Error(diagnostics.map(({ message }) => message).join('\n'));
  }
  return schemas;
};

/**
 * The Schema of `expression`, compiled in a module that first runs
 * `declarations`, which declare what it reads as Runtime Arguments.
 *
 * ```ts
 * readSchema('pvl.string().min(3)')                         // <StringSchema with calls [min(3)]>
 * readSchema('pvl.string().refine(isOk)', 'declare const isOk: (value: string) => boolean;')
 * ```
 */
export const readSchema = (expression: string, declarations = ''): Schema => {
  const [schema] = readSchemas(
    `${declarations}\nexport const schema = pvl.compile(${expression});`,
  );
  if (schema === undefined) {
    throw new Error(`No Schema was read from ${expression}.`);
  }
  return schema;
};

/**
 * The first two Runtime Arguments of a `pvl.compile(...)` call, read as
 * `this.arg0` and `this.arg1`.
 *
 * ```ts
 * readRuntimeArguments()[0].emitReading() // 'this.arg0'
 * ```
 */
export const readRuntimeArguments = (): [RuntimeArgument, RuntimeArgument] => {
  const [min, max] = readSchema(
    'pvl.string().min(first).max(second)',
    'declare const first: number;\ndeclare const second: number;',
  ).calls.map((call) => RuntimeArgument.assert(call.args?.[0]));
  if (min === undefined || max === undefined) {
    throw new Error('Two Runtime Arguments were not read.');
  }
  return [min, max];
};
