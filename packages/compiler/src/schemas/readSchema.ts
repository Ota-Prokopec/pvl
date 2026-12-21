// Reading Schemas from source, statically (ADR-0002): every Marked-to-Compile
// Schema of a Module, and the `pvl.*` call chain an expression holds, read
// into the Schema subclass of its factory, with every Schema nested in it.
// The map from each factory to its subclass (`./consts.ts`) imports every
// subclass, so nothing has to load `src/schemas/` before a Schema is read.
// Nothing imports either back: `schema.ts` never does, and a subclass reads
// the Schemas nested in it through the `readNested` it is handed (ADR-0034).
import { once } from 'lodash-es';
import type { Node } from 'ts-morph';
import { GenericAst, type FollowedConsts } from '../ast/genericAst.js';
import { PvlAst } from '../ast/pvlAst.js';
import type { PvlFactoryCall, SchemaCall, ShapeMethodCall } from '../ast/types.js';
import {
  BaseException,
  RuntimeArgumentInImportedSchemaException,
  type RuntimeArgumentCall,
  ShapeMethodAfterCallException,
  UnresolvedNodeException,
} from '../exceptions/index.js';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import {
  PVL_FACTORY_NAMES_ENUM,
  PVL_OBJECT_PROPERTY_NAMES_ENUM,
  PVL_SCHEMA_METHOD_NAME_ENUM,
  type CheckOptions,
  PVL_SCHEMA_SHAPE_METHOD_NAMES,
  type PvlFactoryName,
  type PvlSchemaMethodName,
} from '@pcvl/schema';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { SCHEMA_CLASS_BY_FACTORY } from './consts.js';
import type { Module } from '../module/module.js';
import { RuntimeArgument } from '../runtimeArgument/runtimeArgument.js';
import type { Schema } from './schema.js';
import type { SchemaModifierCall, SchemaModifierCallArgument } from './types/modifierCall.js';
import type { SchemaClass } from './types/schemaClass.js';

/** A parsed scanned module with its `pvl.compile(...)` calls read, ready to be compiled in place. */
export type ModuleCompilation = {
  module: Module;
  /** Its Marked-to-Compile Schemas that compile. */
  schemas: Schema[];
  /** The errors of its `pvl.compile(...)` calls that don't. */
  diagnostics: Diagnostic[];
};

/**
 * Finds every Marked-to-Compile Schema in `module`, one per
 * `pvl.compile(...)` call, keeping the ones that compile and reporting each
 * one that doesn't with its errors:
 *
 * - COMPILE_RESULT_MODIFIED: something is chained onto the result
 *   (`pvl.compile(user).optional()`).
 * - COMPILE_ARGUMENT_UNRESOLVABLE: the argument can't be read statically, as
 *   when it is built by a function, spread, or a default-exported expression.
 * - COMPILE_ARGUMENT_CYCLE: the argument follows a `const` that refers back
 *   to itself, in whichever file.
 * - RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA: a Schema it follows into another
 *   file passes a Runtime Argument written there (ADR-0043).
 * - UNSUPPORTED_SCHEMA: a method `@pcvl/schema` doesn't have is called in
 *   it, on `pvl` or on a Schema, which ends the reading, so only the first
 *   one is reported (ADR-0038).
 * - UNSUPPORTED_SCHEMA, and COMPILE_ARGUMENT_UNRESOLVABLE for a spread
 *   method argument: see Schema.findUncompilableDiagnostics, one error per
 *   problem.
 *
 * ```ts
 * // /repo/src/schemas/user.ts
 * import { pvl } from '@pcvl/schema';
 * export const user = pvl.compile(pvl.object({ name: pvl.string() }));
 * export const home = pvl.compile(makeAddress());
 * findMarkedToCompileSchemas(<user.ts>)
 * // { module: <user.ts>, schemas: [<ObjectSchema>], diagnostics: [COMPILE_ARGUMENT_UNRESOLVABLE] }
 * ```
 *
 * A module that doesn't import `pvl` from `@pcvl/schema` has no call to read.
 * `module` must parse: `runCompilation` reads it only once the precheck,
 * PARSE_FAILED included, raised no error.
 */
export const findMarkedToCompileSchemas = (module: Module): ModuleCompilation => {
  const diagnostics: Diagnostic[] = [];
  const schemas: Schema[] = [];
  for (const call of PvlAst.findCompileCalls(module.moduleFile)) {
    const line = call.getStartLineNumber();
    const modifierName = PvlAst.findModifierOnCompileMarker(call);

    if (modifierName !== undefined) {
      diagnostics.push(
        new Diagnostic({
          code: DIAGNOSTIC_CODE.COMPILE_RESULT_MODIFIED,
          message: `\`.${modifierName}\` is chained onto the result of pvl.compile() on line ${String(line)}, which is a plain Schema. Chain it inside: pvl.compile(schema.${modifierName}(…)).`,
          file: module.path.absolutePath,
        }),
      );
      continue;
    }

    // The whole call, which the Schema is read through and which compiling replaces.
    const schemaPayload = readSchema({ module, expression: call });

    if ('diagnostic' in schemaPayload) {
      diagnostics.push(schemaPayload.diagnostic);
      continue;
    }

    const uncompilableDiagnostics = schemaPayload.schema.findUncompilableDiagnostics();
    if (uncompilableDiagnostics.length > 0) {
      diagnostics.push(...uncompilableDiagnostics);
      continue;
    }

    schemas.push(schemaPayload.schema);
  }
  return {
    module,
    schemas,
    diagnostics,
  };
};

/** The expression a Schema is read from, and the Module it is written in. */
export type ReadSchemaArgs = {
  module: Module;
  /** A `pvl.*` call chain, a `const` holding one, or a `pvl.compile(...)` call, which is read through. */
  expression: Node;
};

/**
 * The Schema `expression` holds, as the subclass of its factory, or the
 * error its reading stopped at, on its Module's file, as the diagnostic the
 * BaseException thrown names, where its `offendingNode` is
 * (`Module.spellLocation`): COMPILE_ARGUMENT_UNRESOLVABLE naming the first
 * node that can't be read statically, with how to write an import the
 * compiler doesn't follow so it does (`findImportHint`, which ADR-0037 lets
 * this catch add for an UnresolvedNodeException),
 * COMPILE_ARGUMENT_CYCLE naming a `const` that reaches itself,
 * UNSUPPORTED_SCHEMA naming the first method `@pcvl/schema` doesn't have, or
 * RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA naming a Runtime Argument written in
 * another file. Only a call chain or a factory's
 * argument can fail to read: a method's argument that isn't a literal is a
 * Runtime Argument, and a spread one is reported by
 * `Schema.findUncompilableDiagnostics` once the Schema is read, so it never
 * hides an argument of a factory that can't be read.
 *
 * ```ts
 * // const name = pvl.string().min(3);
 * // export const user = pvl.compile(pvl.object({ name }));
 * readSchema({ expression: <pvl.compile(…)>, … })
 * // { schema: <ObjectSchema whose shape is [{ key: 'name', schema: <StringSchema with calls [min(3)]> }]> }
 * readSchema({ expression: <pvl.object({ name: pvl.string() })>, … }) // { schema: <ObjectSchema> }: not marked, still read
 * // export const getName = (max: number) => pvl.compile(pvl.string().max(max));
 * readSchema({ expression: <pvl.compile(…)>, … }) // { schema: <StringSchema with calls [max(<Runtime Argument max>)]> }
 * // import { address } from './address.js', where `export const address = pvl.object({ … });`
 * readSchema({ expression: <pvl.compile(address)>, … })            // { schema: <ObjectSchema> }, read in address.ts
 * // export const home = pvl.compile(makeAddress());
 * readSchema({ expression: <pvl.compile(makeAddress())>, … })      // { diagnostic: COMPILE_ARGUMENT_UNRESOLVABLE }
 * // export const tags = pvl.compile(pvl.array('a').max(...limits));
 * readSchema({ expression: <pvl.compile(…)>, … })                  // { diagnostic: COMPILE_ARGUMENT_UNRESOLVABLE }, at <'a'>
 * // const user = pvl.object({ friend: user });
 * readSchema({ expression: <pvl.compile(user)>, … })               // { diagnostic: COMPILE_ARGUMENT_CYCLE }
 * // export const name = pvl.compile(pvl.string().foo());
 * readSchema({ expression: <pvl.compile(…)>, … })                  // { diagnostic: UNSUPPORTED_SCHEMA }, at <….foo()>
 * ```
 */
export const readSchema = (
  args: ReadSchemaArgs,
): { schema: Schema } | { diagnostic: Diagnostic } => {
  try {
    return { schema: readExpression({ ...args, runtimeArguments: [] }, args.expression) };
  } catch (error) {
    if (!(error instanceof BaseException)) {
      throw error;
    }
    const hint =
      error instanceof UnresolvedNodeException
        ? findImportHint(error.offendingNode, args.module)
        : undefined;

    return {
      diagnostic: new Diagnostic({
        code: error.errorCode,
        message: `The Schema on line ${String(args.expression.getStartLineNumber())} can't be compiled: on ${args.module.spellLocation(error.offendingNode)}, ${error.message}${hint === undefined ? '' : ` ${hint}`}`,
        file: args.module.path.absolutePath,
      }),
    };
  }
};

/**
 * How to write `unresolvedNode` so it is followed, when it reads an Imported
 * Schema in a way the compiler doesn't follow (ADR-0043): a name bound to a
 * default-exported expression, which no `const` holds, or a property of a
 * namespace import, which is no name of its own; `undefined` for anything
 * else. Where it names a line, it names it as a diagnostic on `module` does.
 *
 * ```ts
 * // import user from './user.js', where line 3 of user.ts is `export default pvl.object(…);`
 * findImportHint(<user>, module)
 * // '`user` is a default-exported expression on line 3 of user.ts, which the compiler doesn't follow. A default export is followed when it names a `const`: …'
 * // import * as schemas from './schemas.js';
 * findImportHint(<schemas.user>, module) // "Import the Schema by its name instead: `import { user } from './schemas.js'`."
 * findImportHint(<schemas.default>, module) // "Import the default export instead: `import schema from './schemas.js'`."
 * findImportHint(<makeSchema()>, module) // undefined
 * ```
 */
export const findImportHint = (unresolvedNode: Node, module: Module): string | undefined => {
  const defaultExport = GenericAst.findBoundDefaultExport(unresolvedNode);
  if (defaultExport !== undefined) {
    const name = unresolvedNode.getText();
    return `\`${name}\` is a default-exported expression on ${module.spellLocation(defaultExport)}, which the compiler doesn't follow. A default export is followed when it names a \`const\`: \`const ${name} = pvl.object(…); export default ${name};\`.`;
  }
  const namespaceImportRead = GenericAst.asNamespaceImportRead(unresolvedNode);
  if (namespaceImportRead === undefined) {
    return undefined;
  }
  const { propertyName, moduleSpecifierAsString } = namespaceImportRead;
  // `default` is a reserved word, so `import { default }` doesn't parse: it needs a name of its own
  return propertyName === 'default'
    ? `Import the default export instead: \`import schema from '${moduleSpecifierAsString}'\`.`
    : `Import the Schema by its name instead: \`import { ${propertyName} } from '${moduleSpecifierAsString}'\`.`;
};

/** What a Schema is read with: what it was asked to read, and the Runtime Arguments its `pvl.compile(...)` call reaches so far, in the order they are read. */
type ReadingArgs = ReadSchemaArgs & {
  readonly runtimeArguments: RuntimeArgument[];
};

/**
 * The Schema `expression` holds: a `pvl.<factory>(…)` call with methods
 * chained onto it, following `const`s (see `PvlAst.readCallChain`), as the
 * subclass of its factory. `pvl.compile(…)` is read through to its
 * argument, which keeps `args.expression` as its own and is chained, after
 * its own methods, the ones chained onto the call (`outerMethods`, in chain
 * order). It reads in the order the Schema is written, which is the order
 * its Runtime Arguments are numbered in: the factory's argument, with every
 * Schema nested in it, its `{ message }`, then the Shape Methods chained
 * first onto an object, folded into its shape (ADR-0057), then the other
 * methods chained onto the
 * call. Throws an
 * UnresolvedNodeException at the first node that can't be read, a
 * ConstCycleException at a `const` that reaches itself, an
 * UnknownPvlMethodException at the first method `@pcvl/schema` doesn't have,
 * a ShapeMethodAfterCallException at a Shape Method chained after another
 * call, a ShapeMethodUnknownKeyException at a mask naming an undeclared key,
 * or a RuntimeArgumentInImportedSchemaException at a Runtime Argument written
 * in another file than its Module (ADR-0043).
 *
 * ```ts
 * readExpression(args, <pvl.string().min(3)>)       // <StringSchema with calls [min(3)]>
 * readExpression(args, <pvl.literal('a', options)>)  // <LiteralSchema whose factoryOptions is <Runtime Argument options>>
 * readExpression(args, <pvl.string().refine(isOk)>) // <StringSchema with calls [refine(<Runtime Argument isOk>)]>
 * readExpression(args, <pvl.string().transform(trim)>) // <StringSchema with calls [transform(<Runtime Argument trim>)]>
 * readExpression(args, <user>)                      // what `const user = …` holds
 * readExpression(args, <pvl.compile(pvl.string())>) // <StringSchema> read from <pvl.compile(…)>
 * readExpression(args, <pvl.compile(pvl.string()).standalone()>) // <StringSchema with calls [], a Standalone Key>
 * readExpression(args, <pvl.object({ name: pvl.string().max(max) }).strict(options)>)
 * // <ObjectSchema with calls [strict(<Runtime Argument options, the 2nd>)]>, whose field reads <Runtime Argument max, the 1st>
 * readExpression(args, <makeSchema()>)              // throws
 * readExpression(args, <pvl.string().foo()>)        // throws
 * ```
 */
export const readExpression = (
  args: ReadingArgs,
  expression: Node,
  followed?: FollowedConsts,
  outerMethods: ReadonlyArray<SchemaCall> = [],
): Schema => {
  const { factory, methods } = PvlAst.readCallChain(expression, followed);
  const chainedMethods = [...methods, ...outerMethods];
  const [argument] = factory.call.getArguments();
  if (factory.methodName === PVL_OBJECT_PROPERTY_NAMES_ENUM.COMPILE && argument !== undefined) {
    return readExpression(args, argument, factory.followed, chainedMethods);
  }
  if (!isSchemaFactory(factory.methodName)) {
    throw new UnresolvedNodeException(factory.call);
  }

  const factoryName = factory.methodName;
  const schemaClass: SchemaClass = SCHEMA_CLASS_BY_FACTORY[factoryName];
  // Only an object has Shape Methods: on any other Schema, one is a method
  // its Emitter lacks, reported once the Schema is read.
  const { shapeMethods, otherMethods } =
    factoryName === PVL_FACTORY_NAMES_ENUM.OBJECT
      ? splitShapeMethods(chainedMethods)
      : { shapeMethods: [], otherMethods: chainedMethods };
  // Read once, where it is written: after the factory's argument, before an
  // object's Shape Methods, which ObjectSchema folds in after calling it.
  const readOptions = once(() =>
    readFactoryOptions(
      { ...factory, methodName: factoryName },
      schemaClass.factoryOptionsPosition,
      args,
    ),
  );
  const buildSchema = schemaClass.readFactoryArgument(factory, {
    readNested: (nestedExpression, nestedFollowed) =>
      readExpression({ ...args, expression: nestedExpression }, nestedExpression, nestedFollowed),
    readRuntimeArgument: (argument) => readFactoryRuntimeArgument(argument, factoryName, args),
    readFactoryOptions: readOptions,
    shapeMethods,
  });
  const factoryOptions = readOptions();
  // Read once the factory's argument and the Shape Methods folded into it
  // are, as they are written after them. `.standalone()` is a marker, not a
  // Modifier, so it takes no place in the chain, wherever it is written:
  // `pvl.compile(x.standalone())` and `pvl.compile(x).standalone()` read the same.
  const calls = otherMethods
    .filter((method) => method.methodName !== PVL_SCHEMA_METHOD_NAME_ENUM.STANDALONE)
    .map((method) => readMethodCall(method, args));
  return buildSchema({
    factoryOptions,
    module: args.module,
    expression: args.expression,
    location: args.module.spellLocation(factory.call),
    calls,
    isStandalone: chainedMethods.some(
      (method) => method.methodName === PVL_SCHEMA_METHOD_NAME_ENUM.STANDALONE,
    ),
  });
};

/** Whether `method` is a Shape Method, `.extend()`, `.omit()` or `.pick()`. */
export const isShapeMethod = (method: SchemaCall): method is ShapeMethodCall =>
  PVL_SCHEMA_SHAPE_METHOD_NAMES.has(method.methodName);

/**
 * `methods`, chained onto an object's factory call, split into the Shape
 * Methods chained first, which `pvl.object()`'s Schema has until anything
 * else is chained, and the rest. Throws a ShapeMethodAfterCallException at a
 * Shape Method in the rest, where `@pcvl/schema` no longer has it (ADR-0057).
 *
 * ```ts
 * splitShapeMethods([<.extend(a)>, <.omit(b)>, <.strict()>]) // { shapeMethods: [<.extend(a)>, <.omit(b)>], otherMethods: [<.strict()>] }
 * splitShapeMethods([<.strict()>, <.extend(a)>])             // throws ShapeMethodAfterCallException(<.extend(a)>, <.strict()>)
 * ```
 */
export const splitShapeMethods = (
  methods: ReadonlyArray<SchemaCall>,
): { shapeMethods: ReadonlyArray<ShapeMethodCall>; otherMethods: ReadonlyArray<SchemaCall> } => {
  const firstOtherIndex = methods.findIndex((method) => !isShapeMethod(method));
  const shapeMethods = (
    firstOtherIndex === -1 ? methods : methods.slice(0, firstOtherIndex)
  ).filter(isShapeMethod);

  const otherMethods = methods.slice(shapeMethods.length);
  const [firstOther] = otherMethods;

  const lateShapeMethod = otherMethods.find(isShapeMethod);
  if (firstOther !== undefined && lateShapeMethod !== undefined) {
    throw new ShapeMethodAfterCallException(lateShapeMethod, firstOther);
  }

  return { shapeMethods, otherMethods };
};

/**
 * Whether `methodName` is a `pvl.*` factory a subclass reads, rather than
 * another method of `pvl` or a name every object has.
 *
 * ```ts
 * isSchemaFactory('string')   // true
 * isSchemaFactory('compile')  // false
 * isSchemaFactory('toString') // false
 * ```
 */
export const isSchemaFactory = (methodName: string): methodName is PvlFactoryName =>
  Object.hasOwn(SCHEMA_CLASS_BY_FACTORY, methodName);

/**
 * Throws a RuntimeArgumentInImportedSchemaException at `runtimeArgument`,
 * passed to `call`, when it is written in another file than `module`,
 * which a followed import reached: a Runtime Argument is evaluated in the
 * file it is written in, so it can't be inlined into this one (ADR-0043).
 */
export const assertRuntimeArgumentInModule = (
  module: Module,
  runtimeArgument: Node | undefined,
  call: RuntimeArgumentCall,
): void => {
  if (runtimeArgument !== undefined && !module.contains(runtimeArgument)) {
    throw new RuntimeArgumentInImportedSchemaException(runtimeArgument, call);
  }
};

/**
 * `method`, a method chained onto a Schema, with its arguments read (see
 * `readMethodArguments`), each Runtime Argument added to
 * `args.runtimeArguments`. A method written in another file than
 * `args.module` throws at its first Runtime Argument
 * (`assertRuntimeArgumentInModule`).
 *
 * ```ts
 * readMethodCall(<.min(3)>, args)   // { name: 'min', args: [3], location: 'line 3' }
 * readMethodCall(<.min(min)>, args) // { name: 'min', args: [<Runtime Argument min>], location: 'line 3' }
 * readMethodCall(<.max(LIMIT)>, args), in another file // throws RuntimeArgumentInImportedSchemaException(<LIMIT>, { kind: 'method', name: 'max' })
 * ```
 */
export const readMethodCall = (
  { call, methodName }: SchemaCall,
  { module, runtimeArguments }: ReadingArgs,
): SchemaModifierCall => {
  const args = readMethodArguments(call.getArguments(), runtimeArguments, methodName);
  const runtimeArgument = args?.find(
    (argument): argument is RuntimeArgument => argument instanceof RuntimeArgument,
  );
  assertRuntimeArgumentInModule(module, runtimeArgument?.expression, {
    kind: 'method',
    name: methodName,
  });
  return { name: methodName, args, location: module.spellLocation(call) };
};

/**
 * The `{ message }` `factory` passes at `position`, after its static
 * arguments (ADR-0060), read as a method's Issue options are
 * (`readArgument`); `undefined` when none is passed, or `position` is
 * `undefined`, for a factory taking none. Types are the type check's
 * (ADR-0061), so it checks only that one written in place
 * is an object, as Check Options are, and reads a literal that isn't, a type
 * error, as none, which is what the interpreted path makes of it. Throws an
 * UnresolvedNodeException for a spread one, which has no fixed position, and
 * at a Runtime Argument written in another file than `args.module`
 * (`assertRuntimeArgumentInModule`).
 *
 * ```ts
 * readFactoryOptions(<pvl.string({ message: 'no' })>, 0, args)   // { message: 'no' }
 * readFactoryOptions(<pvl.literal('a', options)>, 1, args)        // <Runtime Argument options>
 * readFactoryOptions(<pvl.string()>, 0, args)                     // undefined
 * readFactoryOptions(<pvl.string('no')>, 0, args)                 // undefined
 * readFactoryOptions(<pvl.any(options)>, undefined, args)         // undefined
 * readFactoryOptions(<pvl.string(...options)>, 0, args)           // throws UnresolvedNodeException
 * ```
 */
export const readFactoryOptions = (
  { call, methodName }: PvlFactoryCall & { methodName: PvlFactoryName },
  position: number | undefined,
  { module, runtimeArguments }: ReadingArgs,
): CheckOptions | RuntimeArgument | undefined => {
  const argument = position === undefined ? undefined : call.getArguments()[position];
  if (argument === undefined) {
    return undefined;
  }
  if (GenericAst.isSpread(argument)) {
    throw new UnresolvedNodeException(argument);
  }
  const options = readArgument(argument, runtimeArguments);
  assertRuntimeArgumentInModule(module, options instanceof RuntimeArgument ? argument : undefined, {
    kind: 'factory',
    name: methodName,
  });
  return isCheckOptionsShaped(options) ? options : undefined;
};

/**
 * Whether a factory's `{ message }` as read is a Runtime Argument or has the
 * shape of Check Options: an object, not an array. Only the shape is
 * checked; its `message`'s type is the type check's (ADR-0061).
 *
 * ```ts
 * isCheckOptionsShaped({ message: 'no' })          // true
 * isCheckOptionsShaped(<Runtime Argument options>) // true
 * isCheckOptionsShaped('no')                       // false
 * isCheckOptionsShaped(['no'])                     // false
 * ```
 */
export const isCheckOptionsShaped = (options: unknown): options is CheckOptions | RuntimeArgument =>
  typeof options === 'object' && options !== null && !Array.isArray(options);

/**
 * `argument` as the literal it is written as (`GenericAst.readLiteral`), or
 * else a Runtime Argument, numbered on from the ones `runtimeArguments`
 * holds, which it is added to.
 */
export const readArgument = (
  argument: Node,
  runtimeArguments: RuntimeArgument[],
): SchemaModifierCallArgument => {
  try {
    return GenericAst.readLiteral(argument);
  } catch (error) {
    if (!(error instanceof UnresolvedNodeException)) {
      throw error;
    }
    return addRuntimeArgument(argument, runtimeArguments);
  }
};

/**
 * `argument`, a factory's argument that is always a Runtime Argument, as
 * `pvl.instance(Class)`'s class is, read as one (see `addRuntimeArgument`).
 * Throws an UnresolvedNodeException at a spread one, which has no fixed
 * position, and at one written in another file than `args.module`
 * (`assertRuntimeArgumentInModule`).
 *
 * ```ts
 * readFactoryRuntimeArgument(<User>, 'instance', args)                  // <Runtime Argument User>
 * readFactoryRuntimeArgument(<User>, 'instance', args), in another file // throws RuntimeArgumentInImportedSchemaException(<User>, { kind: 'factory', name: 'instance' })
 * ```
 */
export const readFactoryRuntimeArgument = (
  argument: Node,
  factoryName: PvlFactoryName,
  { module, runtimeArguments }: ReadingArgs,
): RuntimeArgument => {
  if (GenericAst.isSpread(argument)) {
    throw new UnresolvedNodeException(argument);
  }
  assertRuntimeArgumentInModule(module, argument, { kind: 'factory', name: factoryName });
  return addRuntimeArgument(argument, runtimeArguments);
};

/** `argument` as a Runtime Argument, numbered on from the ones `runtimeArguments` holds, which it is added to. */
export const addRuntimeArgument = (
  argument: Node,
  runtimeArguments: RuntimeArgument[],
): RuntimeArgument => {
  const runtimeArgument = new RuntimeArgument(argument, runtimeArguments.length);
  runtimeArguments.push(runtimeArgument);
  return runtimeArgument;
};

/**
 * A method's arguments, each read as the literal it is written as
 * (`GenericAst.readLiteral`), or else a Runtime Argument, numbered on from
 * the ones `runtimeArguments` holds, which it is added to. Every argument
 * of `.default()`, which `methodName` names, is a Runtime Argument. A `const` is
 * never followed, so one is read where it is written, as the interpreted
 * path reads it (ADR-0030). `undefined` when one is spread (`...limits`,
 * or `{ ...options }` written in place), as it has no fixed position.
 * Never throws for an argument it can't read.
 *
 * ```ts
 * readMethodArguments([<3>, <{ message: 'short' }>], [], 'min') // [3, { message: 'short' }]
 * readMethodArguments([<MIN>], [], 'min')                       // [<Runtime Argument MIN>], with `const MIN = 3`
 * readMethodArguments([<min>, <options>], [], 'min')            // [<Runtime Argument min>, <Runtime Argument options>], with parameters `min` and `options`
 * readMethodArguments([<'guest'>], [], 'default')               // [<Runtime Argument 'guest'>]
 * readMethodArguments([<...limits>], [], 'min')                 // undefined
 * ```
 */
export const readMethodArguments = (
  args: ReadonlyArray<Node>,
  runtimeArguments: RuntimeArgument[],
  methodName: PvlSchemaMethodName,
): SchemaModifierCallArgument[] | undefined => {
  if (args.some((argument) => GenericAst.isSpread(argument))) {
    return undefined;
  }
  return args.map((argument) => {
    // Its value is evaluated once where it is written, as the interpreted
    // path holds it, so it compiles alike whether written as a literal or not.
    if (methodName === PVL_SCHEMA_METHOD_NAME_ENUM.DEFAULT) {
      return addRuntimeArgument(argument, runtimeArguments);
    }
    return readArgument(argument, runtimeArguments);
  });
};
