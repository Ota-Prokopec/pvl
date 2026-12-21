// Schemas read from source held in memory, for the unit tests of what reads
// or emits a Schema: each source is one module importing `pvl`, and its
// `pvl.compile(...)` calls are read as a compilation run reads them. Also
// the call chains, Schema options and reading arguments a Schema subclass's
// `readFactoryArgument` is unit-tested with.
import { Project, type Node } from 'ts-morph';
import { PvlAst } from '../ast/pvlAst.js';
import type { CallChain } from '../ast/types.js';
import { Destination } from '../destination/destination.js';
import { Module } from '../module/module.js';
import { RuntimeArgument } from '../runtimeArgument/runtimeArgument.js';
import type { ScannedPath } from '../scanner/types.js';
import {
  findMarkedToCompileSchemas,
  readSchema as readModuleSchema,
} from '../schemas/readSchema.js';
import type { Schema } from '../schemas/schema.js';
import type { ReadFactoryArgs } from '../schemas/types/schemaClass.js';
import type { SchemaOptions } from '../schemas/types/schemaOptions.js';
import { createModule } from './module.js';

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

/**
 * `expression` as the initializer of `export const schema` in a module that
 * imports `pvl` and runs `declarations` first, written on the line after
 * them, and its Module.
 *
 * ```ts
 * createSchemaModule('pvl.string()') // { module: <Module /repo/src/schemas/user.ts>, expression: <pvl.string()> }, on line 3
 * ```
 */
export const createSchemaModule = (
  expression: string,
  declarations = '',
): { module: Module; expression: Node } => {
  const module = createModule(
    `import { pvl } from '@pcvl/schema';\n${declarations}\nexport const schema = ${expression};\n`,
  );
  return {
    module,
    expression: module.moduleFile.getVariableDeclarationOrThrow('schema').getInitializerOrThrow(),
  };
};

/**
 * The call chain of `expression`, written as `createSchemaModule` writes it,
 * and its Module, for the units that read a chain's factory call or methods.
 *
 * ```ts
 * readCallChainOf('pvl.array(pvl.string()).min(1)') // { module, chain: { factory: <pvl.array(…)>, methods: [<….min(1)>] } }
 * ```
 */
export const readCallChainOf = (
  expression: string,
  declarations = '',
): { module: Module; chain: CallChain } => {
  const created = createSchemaModule(expression, declarations);
  return { module: created.module, chain: PvlAst.readCallChain(created.expression) };
};

/**
 * The Schema `expression` holds, written as `createSchemaModule` writes it,
 * read whether it can be compiled or not, as a union, which `readSchema`
 * throws at. Throws the diagnostic its reading stopped at.
 *
 * ```ts
 * readUncompilableSchema('pvl.union([pvl.string()])') // <UnionSchema whose members are [<StringSchema>]>
 * ```
 */
export const readUncompilableSchema = (expression: string, declarations = ''): Schema => {
  const payload = readModuleSchema(createSchemaModule(expression, declarations));
  if ('diagnostic' in payload) {
    throw new Error(payload.diagnostic.message);
  }
  return payload.schema;
};

/**
 * What every Schema holds, as `schema` holds it, to build a Schema subclass
 * from with its `readFactoryArgument`.
 *
 * ```ts
 * optionsOf(readSchema('pvl.string().min(3)')) // { module, expression, location: 'line 3', calls: [min(3)], isStandalone: false, factoryOptions: undefined }
 * ```
 */
export const optionsOf = ({
  module,
  expression,
  location,
  calls,
  isStandalone,
  factoryOptions,
}: Schema): SchemaOptions => ({
  module,
  expression,
  location,
  calls,
  isStandalone,
  factoryOptions,
});

/**
 * What a subclass's `readFactoryArgument` reads with: a nested Schema read
 * from its text alone, a factory's Runtime Argument numbered `0`, no
 * `{ message }` and no Shape Method, each replaced by `overrides`.
 */
export const createReadFactoryArgs = (
  overrides: Partial<ReadFactoryArgs> = {},
): ReadFactoryArgs => ({
  readNested: (expression) => readSchema(expression.getText()),
  readRuntimeArgument: (argument) => new RuntimeArgument(argument, 0),
  readFactoryOptions: () => undefined,
  shapeMethods: [],
  ...overrides,
});
