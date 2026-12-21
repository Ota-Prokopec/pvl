# pvl

A TypeScript validation stack: a Zod-style schema library, and a compiler that turns those schemas into plain, dependency-free validation code ahead of time.

## Language

### Project

**PVL**:
The Precompiled Validation Library: the Schema library and its AOT compiler, together. The library, its `pvl` export, `pvl` CLI, `pvlconfig.json` and `.pvl` Destination Directory are named PVL, while it is published under the `@pcvl` npm organization, as `@pcvl/schema` and `@pcvl/compiler` ([ADR-0047](./docs/adr/0047-the-packages-are-published-under-the-pcvl-npm-organization-while-the-library-stays-pvl.md)).
_Avoid_: PCVL (for the library; `pcvl` names only the npm organization).

### Validation library

**Schema**:
A declarative description of the shape and constraints a value must satisfy, which values can be validated against. Not every Schema takes Modifiers; one that does is a Chainable Schema. In code, `Schema` is the interface every Schema implements, an Interpreted Schema and a Compiled Schema alike, kept nominal by a type-only brand ([ADR-0029](./docs/adr/0029-a-compiled-schema-is-a-class-expression-implementing-the-schema-type.md)), with `.standalone()` on it ([ADR-0036](./docs/adr/0036-standalone-keys-are-reinstated-and-shape-and-element-survive-every-call-but-transform.md)). One Schema is one factory call with its chained methods, and a composite Schema holds others: `pvl.array(pvl.string())` is a Schema, and so is its element `pvl.string()`. `@pcvl/compiler` has its own abstract `Schema` class, for one Schema written in a Module, read from source, with one subclass per factory, named for its schema type as its `@pcvl/schema` counterpart is (`ObjectSchema` for `ObjectInterpretedSchema`, `EnumSchema`); each subclass reads its factory's argument and names its Emitter, and `compile()` compiles it whether it is marked to compile or not ([ADR-0026](./docs/adr/0026-the-compiler-reads-each-factory-into-its-own-schema-subclass.md)). `readSchema` (`src/schemas/readSchema.ts`) picks the subclass by its factory ([ADR-0034](./docs/adr/0034-every-factory-is-read-through-one-readschema-module-holding-the-factory-to-class-map.md)). A composite Schema's fields and elements are themselves Schemas built by `@pcvl/schema`; a Standard Schema from another library is never one ([ADR-0018](./docs/adr/0018-composite-fields-are-pvl-schemas-only.md)).
_Avoid_: Type, Model, Standard Schema (for this library's own Schemas).

**Composite Schema**:
A Schema that holds other Schemas, each a Nested Schema of it: an object its fields, an array or a Set its element, a Map its key and value, a union its members, all Pvl Schemas ([ADR-0018](./docs/adr/0018-composite-fields-are-pvl-schemas-only.md)). Being one is a kind, not a place: a composite can be the root or nested in another. A Schema holding none, such as `pvl.string()`, isn't one. In `@pcvl/compiler`, it is a Schema whose Emitter emits composite parts (`_emitCompositeParts`), each composite numbering its own locals.
_Avoid_: Container Schema, complex Schema, parent Schema (for the kind; a composite is the parent of the Schemas it holds).

**Nested Schema**:
A Schema another one holds, at any depth, as a field, an element or a union member, as opposed to the root Schema, the outermost one, which no other holds and which is validated or marked to compile. Being one is a place, not a kind: a primitive and a Composite Schema can both be nested. The ones a composite holds directly are its children. The compiler inlines every Nested Schema into its root's Compiled Schema ([ADR-0023](./docs/adr/0023-compiled-schemas-inline-nested-schemas-and-mirror-schema-methods.md)), checked at `Frame.createNestedCheckingTarget` rather than `Frame.rootCheckingTarget`; a Standalone Key also gets a Compiled Schema of its own.
_Avoid_: Inner Schema, sub-schema, child Schema (for one at any depth).

**Plain Object**:
The only value `pvl.object()` accepts: a non-null, non-array object whose prototype is `Object.prototype` or `null`, such as an object literal, `JSON.parse` output or `Object.create(null)`. A class instance, a `Date`, a `Map` or a plain object from another realm isn't one ([ADR-0053](./docs/adr/0053-pvl-object-accepts-only-plain-objects.md)).
_Avoid_: Record, POJO, object (for this narrower kind).

**Pvl Object**:
The `pvl` object `@pcvl/schema` exports, which every Pvl Schema is built from: it holds one Pvl Factory per schema type and `compile`, which isn't one, as it builds no Schema but marks one for AOT Compilation. In code, `pvl` in `packages/schema/src/pvl.ts`, whose members `PvlObjectPropertyName` names.
_Avoid_: pvl namespace, Schema builder, factory object.

**Pvl Factory**:
A method of the Pvl Object that builds a Pvl Schema of one schema type, such as `pvl.string`, `pvl.object` or `pvl.enum`. A Pvl Factory takes its schema type's own argument, such as an object's shape, then, every one but `pvl.any()`, optional Check Options whose `message` replaces its own check's Default Message ([ADR-0060](./docs/adr/0060-a-factory-takes-a-trailing-message-for-its-own-check.md)). In code, `PvlFactoryName` (`packages/schema/src/types.ts`) names each one; in `@pcvl/compiler`, each has its own `Schema` subclass ([ADR-0026](./docs/adr/0026-the-compiler-reads-each-factory-into-its-own-schema-subclass.md)).
_Avoid_: Schema constructor, builder, creator.

**Pvl Schema**:
A Schema built from the Pvl Object: one Pvl Factory call and every method chained onto it, such as `pvl.string()` or `pvl.number().max(10).min(0)`, a Transform included. Compiling one keeps it a Pvl Schema: the Schema a `pvl.compile(...)` call wraps is one, and so is the Compiled Schema that replaces the call, so a Pvl Schema is either an Interpreted Schema or a Compiled Schema. A Standard Schema from another library is never one. In code, `PvlSchemaPropertyName`, `PvlSchemaMethodName` and `PvlSchemaModifierMethodName` (`packages/schema/src/types.ts`) name the members a Pvl Schema can have, and `PvlSchemaPreModifierMethodName` and `PvlSchemaPostModifierMethodName` (`packages/schema/src/enums.ts`) split its Modifiers into the pre- and post-modifiers.
_Avoid_: Factory Schema, built Schema.

**Issue**:
A single reported failure produced when a value doesn't satisfy a Schema: its `code`, `message` and `path`. Its message is the Default Message, or the `{ message }` passed to the Pvl Factory or Modifier whose check reported it ([ADR-0060](./docs/adr/0060-a-factory-takes-a-trailing-message-for-its-own-check.md)).
_Avoid_: Error, Violation.

**Default Message**:
The message an Issue carries when no custom `{ message }` replaces it: a fixed text naming no configured value, such as "String is too short" ([ADR-0058](./docs/adr/0058-default-messages-name-no-configured-value-and-compile-to-plain-literals.md)). Every one is written once, in `@pcvl/schema`'s internal `src/defaultMessages.json`, keyed by Schema and then by the method that reports the Issue (`type` for the Schema's own check), with a `common` section for `.refine()`'s default and the fallback for an empty custom message. In code, `DEFAULT_MESSAGES`, which the Interpreted Schemas report and `@pcvl/compiler` writes into a Compiled Schema as literals.
_Avoid_: Default error, fallback message (except for `common.empty`), error map.

**Result**:
The outcome of validating a value against a Schema: either the accepted value (possibly transformed) or the list of Issues that failed it. The term is the name of the type `@pcvl/schema`'s validation call returns, and the one used by the [Standard Schema](./docs/specification/standard-schema.md) specification the package conforms to.
_Avoid_: Validation Result, Parse Result.

**Modifier**:
A chainable method on a Chainable Schema that returns a new Schema with one more step added to how it validates, as opposed to a method that validates or reads it. Steps run in the order the Modifiers were chained ([ADR-0010](./docs/adr/0010-modifiers-run-in-chain-order-around-the-type-check.md)). Every Modifier is either a Shared Modifier or a Local Modifier.
_Avoid_: Combinator, wrapper.

**Shared Modifier**:
A Modifier every Chainable Schema offers, primitive or composite: `.optional()`, `.nullable()`, `.default()`, `.refine()` and `.transform()`. `.optional()` and `.nullable()` on `pvl.never()`, which accepts nothing, are the `undefined` and `null` Schemas, which have no Pvl Factory of their own ([ADR-0055](./docs/adr/0055-never-with-modifiers-replaces-dedicated-null-and-undefined-schemas.md)). See [ADR-0006](./docs/adr/0006-chained-instance-method-api-via-shared-base-schema-class.md) and, for `.default()`, [ADR-0053](./docs/adr/0053-default-is-a-pre-modifier-that-replaces-undefined-and-the-value-is-then-validated.md).
_Avoid_: Common modifier, base modifier, global modifier.

**Local Modifier**:
A Modifier a Schema defines on its own class, so not every Chainable Schema offers it, such as `.min()`, `.coerce()` or `object`'s `.strict()`. What separates it from a Shared Modifier is reach, not importance. See [ADR-0006](./docs/adr/0006-chained-instance-method-api-via-shared-base-schema-class.md) and [ADR-0041](./docs/adr/0041-coerce-is-a-local-modifier-of-the-primitives-and-literal.md).
_Avoid_: Specific modifier, per-type modifier.

**Shape Method**:
A chained method of `pvl.object()`'s Schema that builds a new object Schema from a changed shape, exactly as `pvl.object(newShape)` written by hand would: `.extend(shape)`, `.omit(mask)` and `.pick(mask)`. It is no Modifier: it runs once, where the Schema is defined, never while a value is validated, and takes no place in the pipeline. Shape Methods come first in the chain: once any other call is chained, `.standalone()` included, they are gone from the Schema and its type, and the compiler folds them into the shape it reads, so they cost nothing at runtime. In code, `ShapeableInterpretedObjectSchema`, the `ObjectInterpretedSchema` subclass `pvl.object()` and each Shape Method hand back. See [ADR-0057](./docs/adr/0057-shape-methods-build-a-new-object-schema-and-come-first-in-the-chain.md).
_Avoid_: Object helper, shape modifier, merge (Zod's `.merge()` takes a Schema, not a shape).

**Constraint**:
A built-in check on a value, such as "at least 3 characters" or "a whole number", that a Schema gains through a Local Modifier (`.min()`, `.max()`, `.length()`, `.int()`). On `pvl.function()` they bound the declared parameter count, `fn.length`. Not every Local Modifier adds a Constraint: `object`'s `.strict()`/`.passthrough()` decide what happens to undeclared keys rather than checking a value. A user-supplied check is a Refinement, not a Constraint. See [ADR-0008](./docs/adr/0008-no-regex-backed-constraints-in-v1.md).
_Avoid_: Rule, validator, assertion.

**Refinement**:
An extra, user-supplied predicate attached to a Schema that a value must satisfy in addition to the Schema's base shape. A Refinement only accepts or rejects a value — it never changes it (contrast Transform) — and narrows the Output when its predicate is a type predicate ([ADR-0051](./docs/adr/0051-refine-narrows-the-output-to-its-type-predicates-type.md)). It is attached by `.refine()`, a Shared Modifier.
_Avoid_: Custom validator, constraint.

**Check Options**:
The options a check takes as its last argument, a check being any step that reports an Issue of its own: a Pvl Factory's own check, a Constraint, a Refinement or `object`'s `.strict()` ([ADR-0060](./docs/adr/0060-a-factory-takes-a-trailing-message-for-its-own-check.md)). Today they hold only `message`, which replaces the check's default message, so they are the Issue's editable part (`IssueEditableProps`), but they are named after the check that takes them, not after the Issue. In code, `CheckOptions` (`packages/schema/src/types.ts`). A Compiled Schema's constructor types Check Options passed as a Runtime Argument with `CHECK_OPTIONS_TYPE_STRING` (`src/emitters/consts/checkOptions.ts`), which `checkOptions.test.ts` beside it type-checks against `CheckOptions`.
_Avoid_: Issue options, Modifier options.

**Coercion**:
An explicit, opt-in conversion of an input value to a Schema's target type _before_ that value is checked against the Schema (e.g. the string `"5"` becomes the number `5`, which is then validated as a number). It is opted into by `.coerce()`, a Local Modifier of the four primitives, `literal` and `date`, the Schemas with one target type to convert to ([ADR-0041](./docs/adr/0041-coerce-is-a-local-modifier-of-the-primitives-and-literal.md)).
_Avoid_: Cast, Transform.

**Transform**:
A user-supplied function that converts a Schema's accepted value into a different Output value as part of producing the Result — unlike Coercion, which runs before validation, a Transform runs as validation succeeds, and unlike a Refinement, it changes the value rather than only accepting or rejecting it. It is attached by `.transform()`, a Shared Modifier, and ends the chain: the result is a Schema that is no longer a Chainable Schema.
_Avoid_: Mapper, Coercion.

**Interpreted Schema**:
A Schema that validates by running its own tree at runtime: it runs its Modifiers around its type check, in chain order, and calls each Schema it holds. Every factory such as `pvl.string()` builds one, and `pvl.compile(...)` hands back the one it wraps until the compiler has replaced the call. In code, `InterpretedSchema` is the abstract class that owns the validation pipeline and implements `Schema`; every factory's class extends it through `ChainableInterpretedSchema` and is named after it (`StringInterpretedSchema`). See [ADR-0020](./docs/adr/0020-schema-class-owns-the-pipeline-and-compile-returns-a-plain-schema.md) and [ADR-0029](./docs/adr/0029-a-compiled-schema-is-a-class-expression-implementing-the-schema-type.md).
_Avoid_: Runtime Schema, uncompiled Schema.

**Chainable Schema**:
A Schema Modifiers can still be chained onto: what every factory such as `pvl.string()` hands back, until a Transform or `pvl.compile(...)` ends the chain. `.standalone()` doesn't: it hands the Schema back as its own class, marked. A Schema past that point is just a Schema: it still validates and can still be a field, element or union member of a composite Schema. In code, `ChainableInterpretedSchema` extends `InterpretedSchema` with the Shared Modifiers only. See [ADR-0016](./docs/adr/0016-transform-and-compile-end-the-modifier-chain.md) and [ADR-0020](./docs/adr/0020-schema-class-owns-the-pipeline-and-compile-returns-a-plain-schema.md).
_Avoid_: Read-only Schema (for a Schema that is not chainable, which is just a Schema), editable schema, base schema.

**Standalone Key**:
A field of an object Schema marked `.standalone()`: the only kind of key in that object's `shape`, interpreted and compiled alike, so it can be validated on its own, and the only kind the compiler emits a Compiled Schema of its own for, reachable as `compiled.shape.<key>`. An array's or a Set's element marked `.standalone()` is likewise the only kind its array's or Set's `element` holds, which is `undefined` otherwise, and is compiled the same way, as is a Map's key or value in its `key` or `value`. The marker changes no check, keeps the chain going, so it can be written anywhere in it, and is valid on any Schema, a field or not. Each Modifier after it, a Transform included, keeps it. In code, `.standalone()` on the `Schema` interface, the type-only `StandaloneMarker` it adds, and the `@internal` `_standalone` flag an object reads at runtime; in `@pcvl/compiler`, `Schema.isStandalone`. See [ADR-0036](./docs/adr/0036-standalone-keys-are-reinstated-and-shape-and-element-survive-every-call-but-transform.md), [ADR-0039](./docs/adr/0039-an-arrays-element-is-opt-in-as-shapes-keys-are.md) and [standalone-keys.md](./docs/specification/standalone-keys.md).
_Avoid_: Exposed key, public key, standalone field.

### AOT compiler

**AOT Compilation**:
Turning a Schema into a Compiled Schema before the program runs, as opposed to validating by walking the Schema tree at request time.
_Avoid_: JIT, runtime compilation.

**Marked-to-Compile Schema**:
A Schema passed to `pvl.compile(...)` in a Module, as the compiler reads it from the source before emitting anything. A Module holds any number of them, and each one belongs to exactly one Module. Each one that compiles becomes a Compiled Schema. In code, `findMarkedToCompileSchemas` (`src/schemas/readSchema.ts`) finds a Module's, each a compiler `Schema` read through its `pvl.compile(...)` call, and they are the only Schemas the compiler passes to `Module.compileSchemas`. See [ADR-0020](./docs/adr/0020-schema-class-owns-the-pipeline-and-compile-returns-a-plain-schema.md).
_Avoid_: Compiled Schema (for the Schema before it is compiled).

**Compilable Schema**:
A Marked-to-Compile Schema the compiler can turn into a Compiled Schema: any Schema, primitive or composite, whose own methods, and every Schema nested in it at any depth, are all ones an Emitter compiles, every factory's argument read statically and no method argument spread. Today that is a primitive, a literal, an enum, or an object, array, Set or Map of them and of nested objects, arrays, Sets and Maps, with their Constraints, `.strict()`/`.passthrough()` and `.optional()`/`.nullable()`, on the wrapped Schema itself as on any nested one. One that isn't gets a Diagnostic per problem, and nothing is written. In code, `Schema.findUncompilableDiagnostics` decides it: none means compilable. See [compilation.md](./docs/specification/compiler/compilation.md#what-reads-statically).
_Avoid_: Supported Schema, valid Schema.

**Compiled Schema**:
The artifact `@pcvl/compiler` produces for a Marked-to-Compile Schema: a plain Pvl Schema, never a Chainable Schema, backed by emitted Instructions rather than by walking the Schema tree. In code, it is an instance of a class expression written where its `pvl.compile(...)` call was, which implements `Schema` and extends no class; its one `_validate` holds the Instructions of the whole tree, nested Schemas inlined ([ADR-0023](./docs/adr/0023-compiled-schemas-inline-nested-schemas-and-mirror-schema-methods.md), [ADR-0029](./docs/adr/0029-a-compiled-schema-is-a-class-expression-implementing-the-schema-type.md)). A compiled object exposes its Standalone Keys through `shape`, each a Compiled Schema of its own, and a compiled array its `element` when that element is marked, as the interpreted one does, unless it is transformed ([ADR-0036](./docs/adr/0036-standalone-keys-are-reinstated-and-shape-and-element-survive-every-call-but-transform.md), [ADR-0039](./docs/adr/0039-an-arrays-element-is-opt-in-as-shapes-keys-are.md)); there is no separate type for it, as `pvl.compile()` types it as a plain `Schema` keeping that `shape` or `element`. See [ADR-0016](./docs/adr/0016-transform-and-compile-end-the-modifier-chain.md) and [ADR-0020](./docs/adr/0020-schema-class-owns-the-pipeline-and-compile-returns-a-plain-schema.md).
_Avoid_: Compiled Validator, Runtime validator.

**Runtime Argument**:
A method's argument in a Marked-to-Compile Schema that isn't a literal written in place, such as a `const`, a parameter, a `let`, an import or a call: `maxLength` in `(maxLength: number) => pvl.compile(pvl.string().max(maxLength))`. The Compiled Schema evaluates it once, where it is written, as the interpreted path does, and its checks read the stored values. Only a method's arguments can be one, and a Pvl Factory's trailing Check Options ([ADR-0060](./docs/adr/0060-a-factory-takes-a-trailing-message-for-its-own-check.md)) and the class `pvl.instance(Class)` is passed, which is always one, as a class is never a literal; a factory's other arguments are read statically. In code, `RuntimeArgument` in `src/runtimeArgument/runtimeArgument.ts`; one written in a `const` the call follows is hoisted into a `const pvlArg<n>` in the mirror by `HoistedArguments` (`src/runtimeArgument/hoistedArguments.ts`). A function passed to `.refine()` or `.transform()` is always one, which the Compiled Schema calls rather than inlining it ([ADR-0035](./docs/adr/0035-modifiers-compile-to-calls-to-the-users-own-functions-typed-at-their-place-in-the-chain.md)). One written in an Imported Schema's file is an error, as it can't be evaluated where the Schema is compiled ([ADR-0043](./docs/adr/0043-the-compiler-follows-a-const-into-another-file-and-a-runtime-argument-there-is-an-error.md)). See [ADR-0030](./docs/adr/0030-a-method-argument-the-compiler-cant-read-is-a-runtime-argument-evaluated-once-where-it-is-written.md) and [compilation.md](./docs/specification/compiler/compilation.md#runtime-arguments).
_Avoid_: Dynamic argument, captured argument, snapshot argument.

**Imported Schema**:
A Schema a `pvl.compile(...)` argument reads from another file, by following an import to the top-level `const` that holds it: a named, aliased or default import, through any barrel or tsconfig `paths` alias, into a file `include` matches or not. It is inlined into the Compiled Schema like any nested Schema, read under its own file's Local Names of `pvl`. A Runtime Argument written in its file can't be evaluated in the file being compiled, so it is `RUNTIME_ARGUMENT_IN_IMPORTED_SCHEMA`. In code, `GenericAst.findBoundDeclaration` (`src/ast/genericAst.ts`) follows the import. See [ADR-0043](./docs/adr/0043-the-compiler-follows-a-const-into-another-file-and-a-runtime-argument-there-is-an-error.md) and [compilation.md](./docs/specification/compiler/compilation.md#what-reads-statically).
_Avoid_: Followed Schema, external Schema, shared Schema.

**Emitter**:
The class in `@pcvl/compiler` that writes the Instructions for one schema type (`StringSchemaEmitter` for `StringInterpretedSchema`), with one method per method of that schema type, sharing its name and, through `EmitterMethodOf`, its parameter types, held in the table of its Modifier's kind, `preModifierSteps` or `postModifierSteps`, which a chained method is dispatched through and which alone decide what compiles ([ADR-0033](./docs/adr/0033-an-emitter-dispatches-chained-methods-through-typed-method-tables.md), [ADR-0040](./docs/adr/0040-a-chained-method-compiles-exactly-when-its-emitters-pre-or-post-modifier-table-holds-it.md)). Every Emitter extends the abstract base `Emitter`, which emits a Schema's parts as source text for its Frame to compose, the way every Interpreted Schema extends `InterpretedSchema`. Each compiler `Schema` subclass names its Emitter (`StringSchema.emitter`), which its type, `SchemaEmitter`, requires to write its base check, `undefined` for `pvl.any()`, which has none ([ADR-0056](./docs/adr/0056-pvl-any-is-typed-unknown-despite-its-name-and-has-no-base-check.md), [ADR-0032](./docs/adr/0032-an-emitter-returns-a-schemas-parts-and-the-frame-composes-them-as-a-pure-function.md)), and each Emitter's hooks take that subclass; a subclass with none (`UnionSchema`) can't be compiled yet ([ADR-0026](./docs/adr/0026-the-compiler-reads-each-factory-into-its-own-schema-subclass.md)). See [ADR-0023](./docs/adr/0023-compiled-schemas-inline-nested-schemas-and-mirror-schema-methods.md), [ADR-0028](./docs/adr/0028-emitter-methods-return-source-text-only.md) and [code-generation.md](./docs/specification/compiler/code-generation.md).

**Frame**:
Where one Schema's checks are composed, at the root of a Compiled Schema's `_validate` or nested where a parent reads the value. Its Emitter emits the parts as source text, all in one `SchemaParts` value (base check, pre-modifiers' short-circuit conditions, post-modifiers' checks, and, for a composite, its locals, declarations, children's checks and output), and the Frame's pure functions only join them and put them in order and behind the Gates they need, the same at the root as nested, declaring a composite's path local, which its children's and post-modifiers' Issue paths extend, and the Issue counts its Gates compare with, which it names after the value itself. At the root, the Frame also wraps them in the Compiled Schema's class expression. In code, the static `Frame` in `src/frame/frame.ts`. See [ADR-0027](./docs/adr/0027-the-frame-composes-emitters-emit-and-the-root-frame-writes-the-compiled-schema.md), [ADR-0028](./docs/adr/0028-emitter-methods-return-source-text-only.md), [ADR-0031](./docs/adr/0031-the-root-schema-compiles-as-a-nested-one-under-one-closing-return.md) and [ADR-0032](./docs/adr/0032-an-emitter-returns-a-schemas-parts-and-the-frame-composes-them-as-a-pure-function.md).
_Avoid_: EmitFrame, emit frame.

**Gate**:
An `if (issues.length === <count>)` that the Frame wraps code in, so that the code runs only when no Issue was pushed after the count was taken. A Transform is gated on the count taken before its Schema's validation (`issueCountBeforeField0Validation`), and a Composite Schema's post-modifiers on the count taken before its children's (`issueCountBeforeField0ChildrenValidation`). The Frame places and names every Gate, and an Emitter never emits one. See [ADR-0032](./docs/adr/0032-an-emitter-returns-a-schemas-parts-and-the-frame-composes-them-as-a-pure-function.md) and [code-generation.md](./docs/specification/compiler/code-generation.md).
_Avoid_: guard (a pre-modifier's short-circuit `if (!(…))`, which skips checks rather than gating on Issues).

**Instruction**:
One primitive operation — a conditional check, a loop, a direct property read or assignment — the compiler emits as literal inline JavaScript in a mirrored module of the Destination Directory. An Instruction is generated source text, never a data structure an interpreter later walks.
_Avoid_: Opcode.

**Destination Directory**:
The directory `@pcvl/compiler` writes: a mirror of the Root Directory holding one mirrored module per scanned file at the same relative path — marked Schemas as Compiled Schemas, everything else copied through, only module specifiers rewritten — and no file the Root Directory lacks. An application adopts it by pointing an alias at it. See [ADR-0005](./docs/adr/0005-compiler-emits-a-destination-directory-and-rewrites-nothing.md) for why it exists, [ADR-0015](./docs/adr/0015-compiled-schema-destination-resolution.md) for where it lands, and [destination-directory.md](./docs/specification/compiler/destination-directory.md) for its layout.
_Avoid_: Destination File (the rejected single aggregate module), generated file, output bundle.

**Module**:
One file `include` matches, as the compiler reads it: it is prechecked, type-checked under the application's tsconfig among the rest ([ADR-0061](./docs/adr/0061-the-compiler-type-checks-the-scanned-files-under-the-applications-tsconfig.md)), its Marked-to-Compile Schemas are compiled, and it is mirrored into the Destination Directory as a mirrored module. In code, `Module` places the file in the mirror and rewrites it there: `compileSchemas(schemas)` compiles every Schema it is given with `schema.compile()`, putting each Compiled Schema in place of the Schema's expression, and its module specifiers are rewritten to reach the right files from the mirror. It adds no export of its own: a mirrored module exports exactly what its source exports ([ADR-0046](./docs/adr/0046-a-mirrored-module-exports-exactly-what-its-source-exports.md)). Its checks as a whole file are `Precheck`'s (`src/precheck/`), and its `pvl.compile(...)` calls' errors are `findMarkedToCompileSchemas`'s.
_Avoid_: Scanned Module.

**Root Directory**:
The application's source root, set by `rootDir` (default `src`), that the Destination Directory mirrors: a scanned file at `<rootDir>/schemas/user.ts` is mirrored to `<destination>/schemas/user.ts`. Every scanned file must sit under it. See [destination-directory.md](./docs/specification/compiler/destination-directory.md#a-complete-mirror-of-the-source-root).
_Avoid_: Source folder, schemas folder.

**Base Directory**:
The directory every relative path in a compiler run resolves against, `tsconfig` included: the one holding `pvlconfig.json`, or the working directory for a run with no config file. It is what makes running from the repo root match running from the application directory, and keeps two applications' output apart. See [ADR-0015](./docs/adr/0015-compiled-schema-destination-resolution.md) and [configuration-and-cli.md](./docs/specification/compiler/configuration-and-cli.md#the-base-directory).
_Avoid_: Root, base directory, project directory.

**Diagnostic**:
One problem a compiler run reports: a stable public code, a severity (`ERROR` stops anything being written; `WARNING` doesn't, unless the run is strict), a message and, where there is one, the file. A TypeScript error in a scanned file is one too, `TYPE_CHECK_FAILED`, carrying TypeScript's `TSxxxx` code and position in its message ([ADR-0061](./docs/adr/0061-the-compiler-type-checks-the-scanned-files-under-the-applications-tsconfig.md)). Distinct from an Issue, which is a validation failure at runtime. See [configuration-and-cli.md](./docs/specification/compiler/configuration-and-cli.md#diagnostics).
_Avoid_: Compiler error (a warning is a Diagnostic too).

### React Hook Form adapter

**Pvl Resolver**:
The React Hook Form resolver `@pcvl/react-hook-form-adapter` exports, `pvlResolver(schema, options?)`: it validates a form synchronously with a Schema, Interpreted or Compiled, and maps each Issue onto a field error, its `IssueCode` as the error's `type` and an Issue about no single field onto `errors.root` ([ADR-0059](./docs/adr/0059-the-react-hook-form-adapter-has-its-own-synchronous-resolver-mapping-each-issue-to-a-field-error.md)).
_Avoid_: Standard Schema resolver (`@hookform/resolvers`' generic one, which is asynchronous and drops the `code`), validator, adapter (for the resolver itself).

### Testing

**Case Corpus**:
The Schemas the integration tests in `@repo/integration-tests` describe once each, one case module per schema type (`src/corpus/`). A case is one exported object holding a Schema, its valid rows and its invalid rows, each row an input with the whole Result it must give, and an optional fast-check arbitrary. The schema suite runs every row and the arbitrary on the Interpreted Schema; `pvl compile` mirrors the corpus, and the comparison suite runs the rows and the arbitrary on each Compiled Schema too, which must give what its Interpreted Schema gives. A case the compiler can't compile yet is written without `pvl.compile` and marked `compiled: false` with a reason; one that compiles but diverges names the difference in `divergent` (its Result) or `divergentTypes` (its Input or Output), and the comparison suite expects it to differ ([ADR-0062](./docs/adr/0062-unit-tests-sit-next-to-their-source-and-test-every-function.md), [`packages/integration-tests/AGENTS.md`](./packages/integration-tests/AGENTS.md)).
_Avoid_: Fixtures, test cases (for the corpus as a whole), differential cases.

### Imports

The three parts of an import the compiler reads, named after the fields of an ECMAScript [ImportEntry Record](https://tc39.es/ecma262/#importentry-record) (`[[ModuleRequest]]`, `[[ImportName]]`, `[[LocalName]]`). In `import { pvl as p } from '@pcvl/schema';`, `'@pcvl/schema'` is the Module Specifier, `pvl` the Import Name and `p` the Local Name.

**Module Specifier**:
The string after `from` naming the module an import reads from: `'@pcvl/schema'`, `'./user.js'`, `'@/schemas/user'`. The compiler rewrites module specifiers in mirrored modules so they still resolve from the Destination Directory. See [destination-directory.md](./docs/specification/compiler/destination-directory.md).
_Avoid_: Module expression, module name, import path.

**Import Name**:
The name a module exports and an import asks for: `pvl` in both `import { pvl } from '@pcvl/schema'` and `import { pvl as p } from '@pcvl/schema'`. The compiler recognises `pvl` by its Import Name, whatever Local Name it is bound to.
_Avoid_: Variable expression, imported variable.

**Local Name**:
The name an import binds in the importing module: `p` in `import { pvl as p } from '@pcvl/schema'`, and `pvl` in `import { pvl } from '@pcvl/schema'`, where it equals the Import Name. A `pvl.compile(...)` call is found by what its name is bound to, so `p.compile(...)` counts too, and a parameter or a local that shadows the import doesn't.
_Avoid_: Alias, alias expression (an alias is a tsconfig `paths` entry such as `@/schemas/user`).
