# How `@pcvl/compiler` reads the TypeScript AST, and whether it does it the recommended way

Checked on **2026-12-02** against **ts-morph 28.0.0** and the TypeScript it bundles, **6.0.2** (`@ts-morph/common` 0.29.0, `node -p "require('ts-morph').ts.version"`). Every TypeScript source link below points at the `v6.0.2` tag, every ts-morph link at the `28.0.0` tag, every TypeScript-Website link at commit `bfee36f9`, and every TypeScript wiki quote at wiki revision `fde5558`, with line numbers. The repo itself pins `typescript` 6.0.3 ([ADR-0021](../adr/0021-whole-repo-on-typescript-6-0-3.md)), but that copy only builds and type-checks the compiler. Everything the compiler does with the AST goes through the `ts` that ts-morph re-exports, and that one is 6.0.2.

This note lists each step `packages/compiler` takes with the TypeScript AST, from building the project to writing the mirrored file. For each step it gives three kinds of evidence, kept apart on purpose:

- **Recommended by**: a normative statement in a primary source, an explicit recommendation, warning, requirement or performance advice ("it's best to", "highly recommended", "avoid", "must"), or an official example that shows how a task is meant to be done. For the semantics of JavaScript itself, ECMA-262 is the normative source.
- **API contract**: what the API is documented or implemented to do. This proves the call does what the code expects, not that it is the right way to do the task.
- **Verdict**: "follows the documented recommendation", "uses the API as its documented contract states; no recommendation found either way", or "deviates from <source> because <reason>".

A recommendation was searched for in every ts-morph docs page at `28.0.0` (all of `docs/`), the JSDoc of `ts-morph.d.ts`, the TypeScript wiki pages "Using the Compiler API", "Architectural Overview", "API Breaking Changes" and "FAQs for API Consumers", the TypeScript Compiler Notes, the TypeScript handbook's module pages and TSConfig reference, and the JSDoc of `typescript.d.ts` 6.0.2 for every API the code calls. Where none was found, the verdict says so.

## Verdicts at a glance

| #   | Step                                                   | Verdict                                                                                                                                                       | Key normative source                                                                                                     |
| --- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | One ts-morph `Project` from the app's tsconfig         | Follows; its `esModuleInterop` gap is gone since ADR-0061                                                                                                     | ts-morph "Instantiating"; ts-morph "Using both the TypeScript API and ts-morph"; TS handbook "Choosing Compiler Options" |
| 2   | Every file added before the first `Program` is built   | Uses the API as its contract states; no recommendation found                                                                                                  | `createProgram` JSDoc: "A Program is an immutable collection"                                                            |
| 3   | Syntactic diagnostics only, no type check              | Outdated: the precheck type-checks every scanned file since ADR-0061                                                                                          | none (wiki example only)                                                                                                 |
| 4   | Classify top-level statements with type guards         | Follows                                                                                                                                                       | ts-morph "Utilities: Type Guards"                                                                                        |
| 5   | Find `pvl.compile(...)` with `getDescendants()`        | **Deviates** from ts-morph's faster `forEachChild` path; no reason recorded                                                                                   | ts-morph `Node.ts` L4386–L4390; TS wiki "Traversing the AST"                                                             |
| 6   | Match shapes with `SyntaxKind` type guards             | Follows                                                                                                                                                       | ts-morph "Utilities: Type Guards"                                                                                        |
| 7   | Read a property-access call chain                      | Uses the API as its contract states; no recommendation found                                                                                                  | none                                                                                                                     |
| 8   | Bind a name with `getSymbol` / `getAliasedSymbol`      | Follows (official example; alias precondition respected; analysis before manipulation)                                                                        | TS wiki "Using the Type Checker"; ts-morph "Performance Tip: Analyze then Manipulate"                                    |
| 9   | Follow top-level `const` initializers                  | Uses the API as its contract states; no API recommendation found. Sound by ECMA-262                                                                           | ECMA-262 §16.2.1.7.3.1, §9.1.1.1.5                                                                                       |
| 10  | Read literal values                                    | Follows (ECMA-262 semantics; ts-morph's bigint instruction)                                                                                                   | ECMA-262 §13.5, §10.1.11.1, §13.2.5.5; `BigIntLiteral.getLiteralValue` JSDoc                                             |
| 11  | Leave an unreadable argument to runtime, copy its text | Uses the API as its contract states; no recommendation found                                                                                                  | none (ADR-0030)                                                                                                          |
| 12  | Resolve module specifiers with `ts.resolveModuleName`  | Follows                                                                                                                                                       | TS wiki "Customizing module resolution"; TS Modules reference on `paths`                                                 |
| 13  | Positions and line numbers                             | Uses the API as its contract states; no recommendation found                                                                                                  | none                                                                                                                     |
| 14  | Rewrite text by ranges, write `getFullText()`, no emit | **Partly deviates**: one batched `applyTextChanges` follows the batching advice, but text-level edits and the manipulations made after it go against ts-morph | ts-morph "Performance Tip: Batch operations"; `applyTextChanges` JSDoc; ts-morph "Manipulating Source Files"             |

The [audit section](#cross-cutting-audit) checks the questions that cut across steps: how many `Project`s and `Program`s, internal API use, forgotten nodes, `getText` against `getFullText`, and batching. [Deviations](#deviations-found) lists every place the code goes against a recommendation, with file and line.

The general idea behind steps 2–10 is the textbook compiler front end: parse the text into an abstract syntax tree, bind names through a symbol table, translate by walking the tree. Aho et al. cover it in chapter 2 ("A Simple Syntax-Directed Translator", sections 2.3 "Syntax-Directed Translation" and 2.7 "Symbol Tables") and chapter 5 ("Syntax-Directed Translation") [`aho2006dragon`]; Appel in the chapters "Abstract Syntax" and "Type Checking" (section "Symbol tables") [`appel1998java`]. TypeScript describes its own pipeline the same way [`tsCompilerNotes`, [README.md L20–L29](https://github.com/microsoft/TypeScript-Compiler-Notes/blob/31425672133e15f4e61f52a0f541d060f239e915/README.md?plain=1#L20-L29); later "README" line numbers refer to this file]:

> The parser then generates AST `Node`s. These are just an abstract representation of the user input in a tree format. A `SourceFile` object represents an AST for a given file with some additional information like the file name and source text.
>
> The binder then passes over the AST nodes and generates and binds `Symbol`s. One `Symbol` is created for each named entity. […] The binder also handles scopes and makes sure that each `Symbol` is created in the correct enclosing scope.

The compiler uses the parser and the binder, and stops before the type checker's type work (steps 3 and 8). These textbooks back the concepts only; none of them is cited as a recommendation for an API call.

## 1. One ts-morph `Project`, built from the application's tsconfig

> **Outdated since 2026-12-15** ([ADR-0061](../adr/0061-the-compiler-type-checks-the-scanned-files-under-the-applications-tsconfig.md)): `BUNDLER_COMPILER_OPTIONS` is deleted. The project is built from the tsconfig the `tsconfig` setting names, as written, with only `noEmit: true` laid over it, so the bundler-pair verdict and the `esModuleInterop` gap below no longer apply: whatever the application sets is what the compiler reads and checks under. A missing or solution-style tsconfig is now `TSCONFIG_UNREADABLE`. The rest of this step was not re-checked.

**What it does.** [`TsMorphProject.create`](../../packages/compiler/src/tsMorphProject/tsMorphProject.ts#L33-L71) makes one `new Project({ tsConfigFilePath, skipAddingFilesFromTsConfig: true, compilerOptions: BUNDLER_COMPILER_OPTIONS })`. The tsconfig is read for its options (its `paths` aliases above all), and none of its files are added, as the scanner picks the files. [`BUNDLER_COMPILER_OPTIONS`](../../packages/compiler/src/tsMorphProject/consts.ts#L13-L20) lays `module: ESNext`, `moduleResolution: Bundler`, `allowJs`, `allowImportingTsExtensions`, `resolveJsonModule` and `noEmit` over the tsconfig's options. A tsconfig error is read from `getConfigFileParsingDiagnostics()`, except TS18003 "No inputs were found", which is expected when no file is added ([L56–L58](../../packages/compiler/src/tsMorphProject/tsMorphProject.ts#L56-L58)). Every `ts` the compiler uses is imported from `ts-morph`, never from `typescript`.

**Why.** [ADR-0002](../adr/0002-static-ast-compilation-via-ts-morph.md) picks ts-morph. Bundler resolution reads imports as the application's bundler does ([ADR-0024](../adr/0024-the-compiler-checks-syntax-not-types.md) calls these the compiler's own resolution settings).

**Recommended by.**

- ts-morph docs, "Instantiating" [`tsmorphDocs`, [docs/setup/index.md L37–L39](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/setup/index.md?plain=1#L37-L39)]: "You can override any `tsconfig.json` options by also providing a `compilerOptions` object." and "If you don't wish to do that, then you will need to set `skipAddingFilesFromTsConfig` to `true`".
- ts-morph docs, "Important: Using both the TypeScript API and ts-morph" [[docs/navigation/compiler-nodes.md L70–L80](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/navigation/compiler-nodes.md?plain=1#L70-L80)]: "It is highly recommended to always use the `ts` named export from ts-morph when needing to use the TypeScript Compiler API and ts-morph at the same time".
- TypeScript handbook, "Choosing Compiler Options", "I'm using a bundler" [`tsChoosingCompilerOptions`, [Choosing Compiler Options.md L14–L38](https://github.com/microsoft/TypeScript-Website/blob/bfee36f956e2f15cc48b5a10516dfd857a1607ba/packages/documentation/copy/en/modules-reference/guides/Choosing%20Compiler%20Options.md?plain=1#L14-L38)] lists as "Required" `"module": "esnext"`, `"moduleResolution": "bundler"`, `"esModuleInterop": true`, and as "Recommended" `"noEmit": true` and `"allowImportingTsExtensions": true`.
- TypeScript Modules reference, `bundler` [`tsModulesReference`, [Reference.md L1167–L1169](https://github.com/microsoft/TypeScript-Website/blob/bfee36f956e2f15cc48b5a10516dfd857a1607ba/packages/documentation/copy/en/modules-reference/Reference.md?plain=1#L1167-L1169)]: "`--moduleResolution bundler` must be paired with `--module esnext` or `--module preserve`."
- TSConfig reference, `allowImportingTsExtensions` [`tsconfigReference`, [allowImportingTsExtensions.md L8](https://github.com/microsoft/TypeScript-Website/blob/bfee36f956e2f15cc48b5a10516dfd857a1607ba/packages/tsconfig-reference/copy/en/options/allowImportingTsExtensions.md?plain=1#L8)]: "This flag is only allowed when `--noEmit` or `--emitDeclarationOnly` is enabled".

**API contract.**

- ts-morph spreads the tsconfig's options first and `compilerOptions` over them ([Project.ts L142–L147](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/Project.ts#L142-L147)), and adds the tsconfig's files only when `skipAddingFilesFromTsConfig !== true` ([L124](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/Project.ts#L124)).
- TSConfig reference, `moduleResolution` [[moduleResolution.md L10](https://github.com/microsoft/TypeScript-Website/blob/bfee36f956e2f15cc48b5a10516dfd857a1607ba/packages/tsconfig-reference/copy/en/options/moduleResolution.md?plain=1#L10)]: "`bundler` never requires file extensions on relative paths in imports." Modules reference, "File extension substitution" [[Reference.md L552–L554](https://github.com/microsoft/TypeScript-Website/blob/bfee36f956e2f15cc48b5a10516dfd857a1607ba/packages/documentation/copy/en/modules-reference/Reference.md?plain=1#L552-L554)]: TypeScript "will first try to find a TypeScript implementation file or type declaration file with the same name", which is how `./user.js` reaches `user.ts`.
- TS18003 is "No inputs were found in config file '{0}'. […]" ([diagnosticMessages.json L7327–L7329](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/diagnosticMessages.json#L7327-L7329)).

**Verdict.** Follows the documented recommendation: the options override, `skipAddingFilesFromTsConfig`, the `ts` named export, and the required and recommended bundler pair `module: esnext` + `moduleResolution: bundler` with `noEmit` and `allowImportingTsExtensions`. One gap: the handbook's bundler template also marks `esModuleInterop: true` as required, and the compiler doesn't set it ([`consts.ts` L13–L20](../../packages/compiler/src/tsMorphProject/consts.ts#L13-L20)). It only changes how default imports are typed and emitted. The compiler neither type-checks nor emits (ADR-0024), so the gap changes nothing it reads, and the application's own tsconfig value is kept unless overridden anyway.

## 2. Parsing every scanned file into one shared `Program`

**What it does.** Each scanned file becomes a [`Module`](../../packages/compiler/src/module/module.ts#L82-L94), whose constructor calls `tsMorphProject.addSourceFileAtPath(scannedFilePath)` ([L89](../../packages/compiler/src/module/module.ts#L89)). [`runCompilation`](../../packages/compiler/src/compilation/runCompilation.ts#L164-L168) adds every file first, then runs the precheck, which is the first call that needs a `Program`. All files live in the one `Project`, so a name in one file can be bound into another (step 8).

**Why.** ADR-0002: Schemas are read from source, never imported.

**Recommended by.** No source says to add every file before building a `Program`. The nearest normative statements are about a `Program` being rebuilt, not about this order:

- ts-morph docs, "Program" [[docs/navigation/program.md L21](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/navigation/program.md?plain=1#L21)]: "**Warning:** The underlying compiler object will be discared whenever manipulation occurs. For that reason, only hold onto the underlying compiler object between manipulations."

**API contract.**

- ts-morph docs, "Adding source files" [[docs/setup/adding-source-files.md L77](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/setup/adding-source-files.md?plain=1#L77)]: `const sourceFile = project.addSourceFileAtPath("path/to/file.ts");`.
- `createProgram` JSDoc, [typescript.d.ts L9615–L9620](https://github.com/microsoft/TypeScript/blob/v6.0.2/tests/baselines/reference/api/typescript.d.ts#L9615-L9620): "A Program is an immutable collection of 'SourceFile's and a 'CompilerOptions' that represent a compilation unit. Creating a program proceeds from a set of root files, expanding the set of inputs by following imports […] transitively."
- ts-morph resets its program whenever a source file is added to the project, and builds the next one lazily, reusing the old one's structure ([LanguageService.ts L74–L91](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/tools/LanguageService.ts#L74-L91), [Program.ts L87–L111](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/tools/Program.ts#L87-L111)).
- Compiler notes README [L21–L22]: "A `SourceFile` object represents an AST for a given file", built by [`createSourceFile`, parser.ts L1344](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/parser.ts#L1344).

**Verdict.** Uses the API as its documented contract states; no recommendation found either way. Because ts-morph resets the program on every added file, adding them all first means one `Program` is built for the whole run.

## 3. Syntax only: the parser's diagnostics, never the type checker's

> **Outdated since 2026-12-15** ([ADR-0061](../adr/0061-the-compiler-type-checks-the-scanned-files-under-the-applications-tsconfig.md)): the precheck now also reports `getSemanticDiagnostics(sourceFile)` of category `Error` for every scanned file that parses, as `TYPE_CHECK_FAILED`, plus the program's global and options diagnostics once per run. ADR-0024 and ADR-0042 are superseded; the analysis below records the syntax-only step as it was.

**What it does.** [`GenericAst.findFirstParseError`](../../packages/compiler/src/ast/genericAst.ts#L172-L186) asks `sourceFile.getProject().getProgram().getSyntacticDiagnostics(sourceFile)` and reports the first one as `PARSE_FAILED`, flattened with `ts.flattenDiagnosticMessageText`. A file that doesn't parse gets no other check ([`precheck.ts` L55–L60](../../packages/compiler/src/precheck/precheck.ts#L55-L60)). Nothing calls `getSemanticDiagnostics` or `getPreEmitDiagnostics`.

**Why.** [ADR-0024](../adr/0024-the-compiler-checks-syntax-not-types.md): the application's own type check reads the same source under its real tsconfig, and a whole-program check here would cost time and judge the code under the compiler's resolution settings. [ADR-0042](../adr/0042-the-precheck-leaves-grammar-errors-to-the-applications-toolchain.md): checker-reported grammar errors are left to that toolchain too.

**Recommended by.** No source recommends syntax-only checking, or recommends against it. The only guidance is an example:

- TypeScript wiki, "A minimal compiler" [`tsCompilerApiWiki`, Using-the-Compiler-API.md L32–L46]: a compiler that emits JavaScript runs `program.emit()` and reports `ts.getPreEmitDiagnostics(program)`, every diagnostic kind.
- ts-morph docs, "Diagnostics" [[docs/setup/diagnostics.md L16](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/setup/diagnostics.md?plain=1#L16)]: "The pre-emit diagnostics are the syntactic, semantic, global, options, config file parsing, and if enabled the declaration diagnostics."

**API contract.**

- `Program.getSyntacticDiagnostics` returns only what the parser recorded on the file, [program.ts L2831–L2841](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/program.ts#L2831-L2841):

  ```ts
  function getSyntacticDiagnosticsForFile(
    sourceFile: SourceFile,
  ): readonly DiagnosticWithLocation[] {
    // For JavaScript files, we report semantic errors for using TypeScript-only
    // constructs from within a JavaScript file as syntactic errors.
    if (isSourceFileJS(sourceFile)) {
      // …
      return concatenate(sourceFile.additionalSyntacticDiagnostics, sourceFile.parseDiagnostics);
    }
    return sourceFile.parseDiagnostics;
  }
  ```

  It is public API ([typescript.d.ts L6038](https://github.com/microsoft/TypeScript/blob/v6.0.2/tests/baselines/reference/api/typescript.d.ts#L6038)), wrapped by ts-morph's `Program.getSyntacticDiagnostics` ([ts-morph.d.ts L9438–L9442](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/lib/ts-morph.d.ts#L9438-L9442)).

- The parser recovers from broken code by inventing nodes, which is why nothing else is checked on a file that fails: `createMissingNode` reports the error and builds a node anyway ([parser.ts L2619–L2621](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/parser.ts#L2619-L2621)), flagged `ThisNodeHasError`, "If the parser encountered an error when parsing the code that created this node" ([types.ts L803](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/types.ts#L803)).
- A top-level `return` is a checker error, not a parser error: compiler notes, checker.md [`tsCompilerNotes`, [checker.md L80–L93](https://github.com/microsoft/TypeScript-Compiler-Notes/blob/31425672133e15f4e61f52a0f541d060f239e915/codebase/src/compiler/checker.md?plain=1#L80-L93)]: "It goes into `checkReturnStatement` […] This triggers `grammarErrorOnFirstToken` which will raise the error: `A 'return' statement can only be used within a function body.ts(1108)`" ([checker.ts L46527–L46542](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/checker.ts#L46527-L46542)).
- Compiler notes README [L39–L40]: the `TypeChecker` is "responsible for […] generating any semantic `Diagnostic`s (i.e. errors)."
- `const x;` is a syntax error by the language, though TypeScript's checker reports it: ECMA-262 §14.3.1.1 [`ecma262`]: "It is a Syntax Error if Initializer is not present and IsConstantDeclaration of the LexicalDeclaration containing this LexicalBinding is true."

**Verdict.** Uses the API as its documented contract states; no recommendation found either way. It differs from the wiki's "minimal compiler" example, which reports every pre-emit diagnostic, because that example emits JavaScript and the compiler doesn't: it leaves type and grammar errors to the application's toolchain (ADR-0024, ADR-0042). An example of a different task is no recommendation for this one.

## 4. Classifying a file's top-level statements

**What it does.** The precheck looks only at `sourceFile.getStatements()` ([`precheck/utils.ts` L80–L90](../../packages/compiler/src/precheck/utils.ts#L80-L90)). [`hasExport`](../../packages/compiler/src/ast/genericAst.ts#L121-L130), [`isDefaultExport`](../../packages/compiler/src/ast/genericAst.ts#L145-L156) and [`isSideEffectStatement`](../../packages/compiler/src/ast/genericAst.ts#L203-L219) decide by node kind through ts-morph's type guards.

**Why.** The mirror copies a module whole, so a statement that runs code runs again wherever the mirror is loaded (SIDE_EFFECT_COPIED), and a mirrored module exports exactly what its source exports ([ADR-0046](../adr/0046-a-mirrored-module-exports-exactly-what-its-source-exports.md)).

**Recommended by.** ts-morph docs, "Type Guards" [[docs/utilities.md L22–L33](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/utilities.md?plain=1#L22-L33)]: "There is a collection of type guard functions that are useful for finding out the type of a node".

**API contract.** Each guard is a `SyntaxKind` comparison, [Node.ts L2229–L2233](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/common/Node.ts#L2229-L2233). That top-level declarations only create bindings, while other statements run when the module is evaluated, is ECMA-262's module semantics (§16.2.1.7.3.1 InitializeEnvironment creates the bindings [`ecma262`]; the clause that runs the statements isn't quoted here).

**Verdict.** Follows the documented recommendation (the type-guard idiom). Which kinds count as side-effect-free is PVL's own list.

## 5. Finding the `pvl.compile(...)` markers

**What it does.** [`PvlAst.findCompileCalls`](../../packages/compiler/src/ast/pvlAst.ts#L116-L130) skips a file with no `import … from '@pcvl/schema'` ([L118](../../packages/compiler/src/ast/pvlAst.ts#L118)). Otherwise it takes `sourceFile.getDescendants()` ([L125–L127](../../packages/compiler/src/ast/pvlAst.ts#L125-L127)), every node of the tree including every token, and keeps the `<name>.compile(…)` calls whose `<name>` is bound to the `pvl` import. [`findModifierOnCompileMarker`](../../packages/compiler/src/ast/pvlAst.ts#L151-L161) looks at each call's parent.

**Why.** ADR-0002: discovery is static. The source order of the result matters (nested calls follow the outer one), and the comment at [L122–L124](../../packages/compiler/src/ast/pvlAst.ts#L122-L124) says `getDescendants()` was picked for being in source order. No ADR picks it over another walk.

**Recommended by.**

- TypeScript wiki, "Traversing the AST with a little linter" [`tsCompilerApiWiki`, L190]: "Generally, we use the `forEachChild` function in a recursive manner to iterate through the tree. This subsumes the visitor pattern and often gives more flexibility."
- ts-morph's own source says which walk is faster, [Node.ts L4386–L4390](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/common/Node.ts#L4386-L4390), and uses it in `getDescendantsOfKind` for any node kind ([L1960–L1970](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/common/Node.ts#L1960-L1970)):

  ```ts
  /**
   * Tells the calling code if it's safe to search for the specified kind
   * using only the ast (`node.forEachChild(...)`... much faster) instead
   * of having to parse all the tokens via `node.getChildren()`.
   */
  ```

- ts-morph docs, "Navigating the AST" [[docs/navigation/index.md L26–L27, L47–L49](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/navigation/index.md?plain=1#L26-L49)]: "`.getChildren()` - Returns all the children including the all the tokens" while "`.forEachChild(child => {})` - Iterates all the child nodes that are properties of the node", and "If you wish to iterate all the descendants, then use the `forEachDescendant` method".

**API contract.**

- `getDescendants()` walks `getChildren()`, tokens included, in pre-order ([Node.ts L4379–L4384](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/common/Node.ts#L4379-L4384)); `forEachDescendant`, `forEachDescendantAsArray()` ([ts-morph.d.ts L3699–L3700](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/lib/ts-morph.d.ts#L3699-L3700)) and `getDescendantsOfKind(SyntaxKind.CallExpression)` walk `forEachChild` in pre-order ([L4364–L4377](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/common/Node.ts#L4364-L4377)).
- Both are in source order: [parser.ts L1246–L1247](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/parser.ts#L1246-L1247): "`forEachChild` must visit the children of a node in the order that they appear in the source code."

**Verdict.** Deviates from ts-morph's own faster path and the wiki's usual `forEachChild` walk, with no recorded reason: `getDescendants()` also materialises every token, which the search can never match. `sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)` returns the same calls in the same source order through the `forEachChild` path. Only speed is affected; the result is correct. The Gang of Four Visitor pattern isn't cited: the code is a flat walk with type guards, which the wiki says "subsumes the visitor pattern".

## 6. Matching node shapes with `SyntaxKind` and type guards

**What it does.** Every shape test is a ts-morph guard (`Node.isCallExpression`, `Node.isPropertyAccessExpression`, …). [`isPropertyAccessCall`](../../packages/compiler/src/ast/genericAst.ts#L234-L236), [`unwrap`](../../packages/compiler/src/ast/genericAst.ts#L82-L86) and [`readPrefixUnary`](../../packages/compiler/src/ast/genericAst.ts#L621-L651), which compares the operator token with `SyntaxKind`, are built on them. Where it needs every node of one kind it uses `getDescendantsOfKind(SyntaxKind.X)` ([`genericAst.ts` L474–L489](../../packages/compiler/src/ast/genericAst.ts#L474-L489), [`hoistedArguments.ts` L97–L100](../../packages/compiler/src/runtimeArgument/hoistedArguments.ts#L97-L100)).

**Why.** [ADR-0038](../adr/0038-pvl-ast-narrows-method-names-and-an-unknown-one-ends-the-reading.md) keeps `GenericAst` free of PVL knowledge.

**Recommended by.** ts-morph docs, "Type Guards" ([docs/utilities.md L22–L33](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/utilities.md?plain=1#L22-L33), quoted in step 4). The TypeScript wiki's own examples use the same idiom with `ts.isClassDeclaration(node)` [`tsCompilerApiWiki`, "Using the Type Checker", L698]. For collecting nodes of one kind, ts-morph's docs show `node.getDescendantsOfKind(SyntaxKind.CallExpression)` ([docs/details/expressions.md L37](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/details/expressions.md?plain=1#L37)) and `getDescendantsOfKind(SyntaxKind.Identifier)` ([docs/details/identifiers.md L24](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/details/identifiers.md?plain=1#L24)).

**API contract.** `SyntaxKind` is the enum of node kinds ([types.ts L40](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/types.ts#L40)); a guard is `node?.getKind() == kind` ([Node.ts L2229–L2233](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/common/Node.ts#L2229-L2233)).

**Verdict.** Follows the documented recommendation.

## 7. Reading a property-access call chain

**What it does.** `pvl.string().min(3).max(5)` parses as nested calls, the outermost being `.max(5)`. [`PvlAst.readCallChain`](../../packages/compiler/src/ast/pvlAst.ts#L186-L208) reads it outside in, recursing on the callee's receiver ([`genericAst.ts` L249–L255](../../packages/compiler/src/ast/genericAst.ts#L249-L255)) down to the factory called on `pvl`. [`readExpression`](../../packages/compiler/src/schemas/readSchema.ts#L249-L286) reads the factory's argument, then the methods.

**Why.** [ADR-0034](../adr/0034-every-factory-is-read-through-one-readschema-module-holding-the-factory-to-class-map.md) fixes the reading order so Runtime Arguments are numbered as the interpreted path evaluates them; [ADR-0038](../adr/0038-pvl-ast-narrows-method-names-and-an-unknown-one-ends-the-reading.md) narrows each name.

**Recommended by.** None found. No source says how a method chain should be read.

**API contract.** `CallExpression.getExpression()` is the callee and `PropertyAccessExpression.getExpression()` / `getName()` its receiver and name (the node kinds in [types.ts L40 onward](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/types.ts#L40)). Translation by recursion over the tree is the textbook method: Aho et al., sections 5.1–5.2 [`aho2006dragon`].

**Verdict.** Uses the API as its documented contract states; no recommendation found either way.

## 8. Binding a name to its declaration: symbols, aliases, imports

**What it does.** [`findBoundDeclaration`](../../packages/compiler/src/ast/genericAst.ts#L345-L351) takes `identifier.getSymbol()` (or in a shorthand `{ age }` the value symbol, `getValueSymbol()`), follows it with `getAliasedSymbol()` only when `isAlias()` is true ([L350](../../packages/compiler/src/ast/genericAst.ts#L350)), and returns `getValueDeclaration()`. That crosses files through imports, re-exports and `paths` (ADR-0043). [`findLocalDeclaration`](../../packages/compiler/src/ast/genericAst.ts#L369-L371) stops at the import specifier itself, which [`PvlAst.isPvlImport`](../../packages/compiler/src/ast/pvlAst.ts#L64-L71) checks against `@pcvl/schema`. Every symbol query happens while reading ([`runCompilation.ts` L183](../../packages/compiler/src/compilation/runCompilation.ts#L183)), before any file is changed ([L200](../../packages/compiler/src/compilation/runCompilation.ts#L200)).

**Why.** [ADR-0024](../adr/0024-the-compiler-checks-syntax-not-types.md): "Binding a name is not type-checking. […] That builds a Program to bind names in, and checks no type." [ADR-0043](../adr/0043-the-compiler-follows-a-const-into-another-file-and-a-runtime-argument-there-is-an-error.md): following into another file through `symbol.getAliasedSymbol()`.

**Recommended by.**

- TypeScript wiki, "Using the Type Checker" [`tsCompilerApiWiki`, L671–L700], the official example of resolving names: build one program ("Build a program using the set of root file names"), get its checker once ("Get the checker, we will use it to find more about classes"), walk the tree, and ask `checker.getSymbolAtLocation(node.name)`. The wiki's "Type Checker APIs" section names this as the call to use: "`getSymbolAtLocation(node)`: retrieves the `Symbol` associated with an AST node".
- The precondition of `getAliasedSymbol`: the checker asserts it is only called on an alias, [checker.ts L4301–L4302](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/checker.ts#L4301-L4302): `Debug.assert((symbol.flags & SymbolFlags.Alias) !== 0, "Should only get Alias here.");`.
- ts-morph docs, "Performance Tip: Analyze then Manipulate" [[docs/manipulation/performance.md L69–L71, L104](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/manipulation/performance.md?plain=1#L69-L104)]: "If the code analysis is using types, symbols type checker, or program, then a large performance improvement can be gained by doing an initial analysis of the code first, then afterwards carrying out the manipulations. […] This is because the program is reset between manipulations."

**API contract.**

- Compiler notes, binder.md [`tsCompilerNotes`, [binder.md L3–L6](https://github.com/microsoft/TypeScript-Compiler-Notes/blob/31425672133e15f4e61f52a0f541d060f239e915/codebase/src/compiler/binder.md?plain=1#L3-L6)]: "For each declaration that it finds, it creates a `Symbol` that records its location and kind of declaration. Then it stores that symbol in a `SymbolTable` in the containing node, like a function, block or module file, that is the current scope."
- ts-morph's `getSymbol` returns the bound symbol or asks `typeChecker.getSymbolAtLocation` ([Node.ts L251–L262](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/common/Node.ts#L251-L262)).
- `getAliasedSymbol`, [typescript.d.ts L6278–L6279](https://github.com/microsoft/TypeScript/blob/v6.0.2/tests/baselines/reference/api/typescript.d.ts#L6278-L6279): "Follow all aliases to get the original symbol." ts-morph: [Symbol.ts L71–L73, L93–L95](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/symbols/Symbol.ts#L71-L95).
- `getShorthandAssignmentValueSymbol`, [typescript.d.ts L6236–L6240](https://github.com/microsoft/TypeScript/blob/v6.0.2/tests/baselines/reference/api/typescript.d.ts#L6236-L6240): "an identifier in short-hand property assignment can contains two meaning: property name and property value."
- `valueDeclaration`: "First value declaration of the symbol" ([types.ts L6041](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/types.ts#L6041)).
- Getting the checker only binds every file; the rest is lazy. [checker.ts L51555–L51558](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/checker.ts#L51555-L51558) ("Bind all source files and propagate errors"), and compiler notes README [L52–L53]: "The `TypeChecker` computes everything lazily; it only "resolves" the necessary information to answer a question." The API lookup passes `ignoreErrors: true` ([checker.ts L1694–L1698](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/checker.ts#L1694-L1698)).
- An alternative the code doesn't use: ts-morph documents `identifier.getDefinitionNodes()` for "Go to Definition" ([docs/navigation/finding-references.md L41–L52](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/navigation/finding-references.md?plain=1#L41-L52)). It goes through the language service. No source says which of the two should be preferred.

**Verdict.** Follows the documented recommendation: the wiki's own example of name resolution (one program, one checker, `getSymbolAtLocation`), the alias precondition (the `isAlias()` check at [L350](../../packages/compiler/src/ast/genericAst.ts#L350) guards the assertion), and "Analyze then Manipulate". The wiki section is an example, not a rule.

## 9. Following `const` initializers, never assignments

**What it does.** [`GenericAst.followConst`](../../packages/compiler/src/ast/genericAst.ts#L286-L303) replaces a name by its declaration's initializer, through any number of `const`s, only when the name is bound (step 8) to a top-level `const` ([`isTopLevelConst`](../../packages/compiler/src/ast/genericAst.ts#L440-L446)). Any other binding throws `UnresolvedNodeException`; a `const` reached again throws `ConstCycleException`.

**Why.** [ADR-0025](../adr/0025-static-reading-never-evaluates-an-assignment.md): following `let`s would be "a data-flow analysis across every statement that can reach the variable, which static reading exists to avoid". [ADR-0024](../adr/0024-the-compiler-checks-syntax-not-types.md): a self-referencing `const` must end in a diagnostic. [ADR-0043](../adr/0043-the-compiler-follows-a-const-into-another-file-and-a-runtime-argument-there-is-an-error.md): it follows into other files.

**Recommended by.** No API source recommends how to follow a `const`. What makes it sound is normative language semantics, ECMA-262 [`ecma262`]:

- §16.2.1.7.3.1 InitializeEnvironment (a module's own bindings): "If IsConstantDeclaration of d is true, then Perform ! env.CreateImmutableBinding(dn, true)".
- §9.1.1.1.5 SetMutableBinding: "Assert: This is an attempt to change the value of an immutable binding. If S is true, throw a TypeError exception.", and by §11.2.2 "Module code is always strict mode code."
- §14.3.1: the variable "may not be accessed in any way until the variable's LexicalBinding is evaluated", which is why ADR-0030 stopped following a `const` for a method argument (declaration order).

**API contract.** `VariableDeclarationKind.Const` and the declaration's parent (`getVariableStatement()`, `getParent()`); background in Aho et al., sections 9.2 "Introduction to Data-Flow Analysis" and 9.4 "Constant Propagation" [`aho2006dragon`], and Nielson, Nielson and Hankin, chapter 2 "Data Flow Analysis" [`nielson1999ppa`]: replacing a name by its constant needs data-flow analysis in general, which an immutable binding makes unnecessary.

**Verdict.** Uses the API as its documented contract states; no recommendation found either way. Its soundness follows ECMA-262: a module's `const` is immutable, so its initializer is the only value it can ever hold.

## 10. Reading literal values without running code

**What it does.** [`GenericAst.readStaticValue`](../../packages/compiler/src/ast/genericAst.ts#L526-L558) reads string, no-substitution template, numeric, boolean and bigint literals through `getLiteralValue()`, with the bigint cast `as bigint` ([L540](../../packages/compiler/src/ast/genericAst.ts#L540)); `-`, `+` and `!` as JavaScript computes them ([`readPrefixUnary`](../../packages/compiler/src/ast/genericAst.ts#L621-L651)); and array and object literals ([`readArray`](../../packages/compiler/src/ast/genericAst.ts#L667-L677), [`readObject`](../../packages/compiler/src/ast/genericAst.ts#L702-L743)), keeping JavaScript's key order on a prototype-less object and skipping a plain `__proto__:`. Anything else throws `UnresolvedNodeException`, `++`/`--` included.

**Why.** [ADR-0025](../adr/0025-static-reading-never-evaluates-an-assignment.md) and [ADR-0030](../adr/0030-a-method-argument-the-compiler-cant-read-is-a-runtime-argument-evaluated-once-where-it-is-written.md).

**Recommended by.**

- ts-morph's JSDoc tells callers how to take a bigint's value, [ts-morph.d.ts L6692–L6697](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/lib/ts-morph.d.ts#L6692-L6697): "Gets the BigInt literal value. Assert this as a `bigint` in environments that support it."
- ECMA-262 [`ecma262`], normative for what the read must give: §13.5.4.1 unary `+`: "Return ? ToNumber(? GetValue(expr))."; §13.5.5.1 unary `-`: "If oldValue is a Number, then Return Number::unaryMinus(oldValue). Else, Assert: oldValue is a BigInt. Return BigInt::unaryMinus(oldValue)."; §13.5.7.1 `!`: "Let oldValue be ToBoolean(? GetValue(expr)). If oldValue is true, return false. Return true."; §10.1.11.1 OrdinaryOwnPropertyKeys: array-index keys "in ascending numeric index order", then other strings "in ascending chronological order of property creation"; §13.2.5.5 PropertyDefinitionEvaluation: "Else if propKey is "**proto**" and IsComputedPropertyKey of PropertyName is false, then Let isProtoSetter be true."

**API contract.** ts-morph docs, "Literals" [[docs/details/literals.md L17](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/details/literals.md?plain=1#L17)]: "`.getLiteralValue()` - Returns the string, number, boolean, or RegExp value." `++`/`--` assign (ECMA-262 §13.4.2, §13.4.4). Evaluating constant expressions at compile time is constant folding, Aho et al., section 9.4 [`aho2006dragon`, subsection unverified].

**Verdict.** Follows the documented recommendation: ts-morph's bigint instruction, and ECMA-262's normative semantics for each operator, key order and `__proto__`. That only a fixed subset is read is PVL's choice (ADR-0025); Rice's theorem [`rice1953`] is background for why any static reader must stop somewhere, not a recommendation.

## 11. Leaving an unreadable method argument to runtime

**What it does.** [`readMethodArguments`](../../packages/compiler/src/schemas/readSchema.ts#L348-L367) tries `readLiteral` on each method argument and, when it can't, keeps the node as a `RuntimeArgument`, whose text (`getText()`) is copied into the Compiled Schema's constructor call ([`runtimeArgument.ts` L160–L163](../../packages/compiler/src/runtimeArgument/runtimeArgument.ts#L160-L163)). One in a followed top-level `const` is hoisted into a fresh `const pvlArg<n>` ([`hoistedArguments.ts` L80–L194](../../packages/compiler/src/runtimeArgument/hoistedArguments.ts#L80-L194)), found with `getFirstAncestor` ([`genericAst.ts` L432–L437](../../packages/compiler/src/ast/genericAst.ts#L432-L437)).

**Why.** [ADR-0030](../adr/0030-a-method-argument-the-compiler-cant-read-is-a-runtime-argument-evaluated-once-where-it-is-written.md), [ADR-0043](../adr/0043-the-compiler-follows-a-const-into-another-file-and-a-runtime-argument-there-is-an-error.md).

**Recommended by.** None found.

**API contract.** `getText()`, [ts-morph.d.ts L3753–L3757](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/lib/ts-morph.d.ts#L3753-L3757): "Gets the text without leading trivia (comments and whitespace)", so an argument is copied without the comment before it; `getFirstAncestor` ([Node.ts L1881–L1882](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/common/Node.ts#L1881-L1882)).

**Verdict.** Uses the API as its documented contract states; no recommendation found either way. The "evaluated once, where it is written" rule is PVL's own.

## 12. Finding and resolving module specifiers

**What it does.** [`GenericAst.findModuleSpecifierLiterals`](../../packages/compiler/src/ast/genericAst.ts#L468-L497) collects every literal that names a module (import and export declarations, `import('…')`, `import x = require('…')`, `import('…')` types). [`Specifier.resolveModule`](../../packages/compiler/src/specifier/specifier.ts#L119-L129) resolves each with `ts.resolveModuleName(specifier, importerPath, compilerOptions, ts.sys)`. [`resolveApplicationFile`](../../packages/compiler/src/specifier/specifier.ts#L150-L169) treats a bare specifier that `node_modules` holds as a package even when `paths` maps it. [`Module.rewriteSpecifiers`](../../packages/compiler/src/module/module.ts#L296-L313) re-spells each so it reaches the same file from the mirror.

**Why.** The mirror sits elsewhere, so every relative or aliased specifier is re-spelled ([destination-directory.md](../specification/compiler/destination-directory.md)); [ADR-0044](../adr/0044-include-never-follows-a-symlink-and-warns-on-it.md) says a file is resolved from the path `include` matched.

**Recommended by.**

- TypeScript wiki, "Customizing module resolution" [`tsCompilerApiWiki`, L483–L486]: "You can invoke the standard module resolution process via calling `resolveModuleName`". Its example passes a host built from `ts.sys.fileExists` and `ts.sys.readFile` (L530).
- TypeScript Modules reference [`tsModulesReference`, [Reference.md L679–L681](https://github.com/microsoft/TypeScript-Website/blob/bfee36f956e2f15cc48b5a10516dfd857a1607ba/packages/documentation/copy/en/modules-reference/Reference.md?plain=1#L679-L681)], heading "`paths` should not point to monorepo packages or node_modules packages": "resolution features that happen for `node_modules` package lookups, including package.json `"exports"` field support, do not take effect when a `paths` alias is matched." The compiler keeps such a specifier as a package.
- Same page [[L656–L658](https://github.com/microsoft/TypeScript-Website/blob/bfee36f956e2f15cc48b5a10516dfd857a1607ba/packages/documentation/copy/en/modules-reference/Reference.md?plain=1#L656-L658)]: "The `paths` option does _not_ change the import path in the code emitted by TypeScript", so a tool that moves files has to re-spell aliases itself.

**API contract.** `resolveModuleName` dispatches to the bundler resolver ([moduleNameResolver.ts L1406, L1452–L1453](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/moduleNameResolver.ts#L1406-L1453)) and tries `paths` first ([L1555–L1569](https://github.com/microsoft/TypeScript/blob/v6.0.2/src/compiler/moduleNameResolver.ts#L1555-L1569)); `isExternalLibraryImport`: "True if `resolvedFileName` comes from `node_modules`" ([typescript.d.ts L7291–L7292](https://github.com/microsoft/TypeScript/blob/v6.0.2/tests/baselines/reference/api/typescript.d.ts#L7291-L7292)). Its optional `cache` parameter ([L9340](https://github.com/microsoft/TypeScript/blob/v6.0.2/tests/baselines/reference/api/typescript.d.ts#L9340)) isn't passed. `ts.sys` is the real file system, the same one a default ts-morph `Project` uses ([docs/setup/file-system.md L7](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/setup/file-system.md?plain=1#L7)).

**Verdict.** Follows the documented recommendation (the public `resolveModuleName`, called as the wiki's example calls it, and the handbook's warning about `paths` and packages). No source asks for the resolution cache, so not passing one isn't a deviation; it only means a bare specifier can be resolved twice ([`specifier.ts` L155–L165](../../packages/compiler/src/specifier/specifier.ts#L155-L165)).

## 13. Positions and line numbers for diagnostics

**What it does.** Line numbers come from `getStartLineNumber()` ([`module.ts` L151–L160](../../packages/compiler/src/module/module.ts#L151-L160), [`precheck/utils.ts` L87](../../packages/compiler/src/precheck/utils.ts#L87), [`readSchema.ts` L77](../../packages/compiler/src/schemas/readSchema.ts#L77)) and `Diagnostic.getLineNumber()` ([`genericAst.ts` L184](../../packages/compiler/src/ast/genericAst.ts#L184)); containment from `getStart()`/`getEnd()` ([`isWithin`](../../packages/compiler/src/ast/genericAst.ts#L449-L451)).

**Why.** [ADR-0037](../adr/0037-the-compilers-expected-failures-are-base-exceptions-naming-their-diagnostic.md): each expected failure carries its `offendingNode`; [ADR-0043](../adr/0043-the-compiler-follows-a-const-into-another-file-and-a-runtime-argument-there-is-an-error.md): a line in another file is spelled relative to the compiled one.

**Recommended by.** None found.

**API contract.** ts-morph docs, "Diagnostics" [[docs/setup/diagnostics.md L46–L54](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/setup/diagnostics.md?plain=1#L46-L54)]: "Position in the file, the line number, and length of the diagnostic". `getStart`: "Gets the source file text position where the node starts that does not include the leading trivia" ([ts-morph.d.ts L3731–L3735](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/lib/ts-morph.d.ts#L3731-L3735)), so a line points at the code, not at a comment above it. Implementations: [Node.ts L1354–L1369](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/common/Node.ts#L1354-L1369), [Diagnostic.ts L59–L65](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/tools/results/Diagnostic.ts#L59-L65). The raw-API equivalent in the wiki is `getLineAndCharacterOfPosition` [`tsCompilerApiWiki`, L51].

**Verdict.** Uses the API as its documented contract states; no recommendation found either way.

## 14. Rewriting the source text, and writing it without emitting

**What it does.** [`Module.compileSchemas`](../../packages/compiler/src/module/module.ts#L195-L255) computes every edit as a text range (each outermost `pvl.compile(...)` call becomes its Compiled Schema's source, each hoisted Runtime Argument gets its `const`), checks that none overlap, and applies them all in one `sourceFile.applyTextChanges(…)` ([L242–L247](../../packages/compiler/src/module/module.ts#L242-L247)). After that it makes more manipulations: one or two `insertStatements` for the added imports ([L249–L254](../../packages/compiler/src/module/module.ts#L249-L254), [L269–L275](../../packages/compiler/src/module/module.ts#L269-L275)), then one `setLiteralValue` per module specifier that changes ([L301–L311](../../packages/compiler/src/module/module.ts#L301-L311)). The mirrored file is `getFullText()` behind a header ([L122](../../packages/compiler/src/module/module.ts#L122)), written by the compiler's own `DestinationWriter` only after every module compiled ([`runCompilation.ts` L200–L205](../../packages/compiler/src/compilation/runCompilation.ts#L200-L205)). Nothing calls `emit`, `save` or the printer.

**Why.** [ADR-0005](../adr/0005-compiler-emits-a-destination-directory-and-rewrites-nothing.md): write a mirror and leave the source alone. The comment at [L230–L232](../../packages/compiler/src/module/module.ts#L230-L232) says why it edits ranges instead of replacing nodes: ts-morph would re-indent a replaced node by its own count. No ADR covers that, or the manipulations after `applyTextChanges`.

**Recommended by.**

- ts-morph docs, "Performance Tip: Batch operations" [[docs/manipulation/performance.md L13–L16, L52–L54](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/manipulation/performance.md?plain=1#L13-L54)]: with every manipulation "1. The file text is updated. 2. The new text is parsed and a new AST is created using the compiler API." and "You can reduce the amount of parsing that needs to happen by batching operations."
- The `applyTextChanges` JSDoc, [ts-morph.d.ts L7781–L7787](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/lib/ts-morph.d.ts#L7781-L7787): "WARNING! This will forget all the nodes in the file! It's best to do this after you're all done with the file."
- ts-morph docs, "Manipulating Source Files" [[docs/manipulation/index.md L39–L41, L97, L110–L113](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/manipulation/index.md?plain=1#L39-L113)]: "Use the `.replaceWithText(...)` method that exists on any node." For the text-level methods (`insertText`, `replaceText`, `removeText`): "_generally you will want to avoid using these if possible_", and "all previously navigated descendants of the node will be forgotten".
- Same page, [L24](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/manipulation/index.md?plain=1#L24): saving everything at the end with `project.save()` "is recommended because it means if your code errors halfway through, the files won't be in a halfway state."

**API contract.** `applyTextChanges` replaces the file's whole text from the changes and forgets its descendants ([SourceFile.ts L947–L965](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/module/SourceFile.ts#L947-L965)); nodes navigated before an ordinary manipulation are tracked and updated ([docs/manipulation/performance.md L106–L113](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/manipulation/performance.md?plain=1#L106-L113)); `getFullText`: "Gets the full text with leading trivia" ([ts-morph.d.ts L3766–L3767](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/lib/ts-morph.d.ts#L3766-L3767)); the Emitter produces ".js, .jsx, .d.ts, and .js.map outputs" (compiler notes README [L55–L56]), none of which the mirror is.

**Verdict.** Partly deviates.

- **Follows** "Batch operations" for the main edits: every Compiled Schema and hoisted `const` of a module goes in through one `applyTextChanges`, one reparse.
- **Follows the reason behind** "save at the end": nothing is written until the whole run has compiled, though through `DestinationWriter` instead of `project.save()`, because the output goes to another directory and the source is never written (ADR-0005).
- **Deviates from** "Manipulating Source Files" ("generally you will want to avoid" text-level edits, use `replaceWithText`) because replacing a node would re-indent it (the comment at L230–L232; no ADR).
- **Deviates from** the `applyTextChanges` JSDoc ("It's best to do this after you're all done with the file") and from "Batch operations": after it, `insertStatements` runs once or twice and `setLiteralValue` once per changed specifier, each a separate reparse. No reason is recorded. It is correct, since every node used afterwards is navigated again from the `SourceFile`, but the imports and the re-spelled specifiers could go into the same `applyTextChanges` call.

## Cross-cutting audit

Each item was checked by reading the code and grepping `packages/compiler/src` (test files excluded).

- **One `Project`.** The only `new Project` is [`tsMorphProject.ts` L38](../../packages/compiler/src/tsMorphProject/tsMorphProject.ts#L38), called once per run ([`runCompilation.ts` L151](../../packages/compiler/src/compilation/runCompilation.ts#L151)).
- **`getProgram()` / `getTypeChecker()`.** `getProgram()` is called once per scanned file, in the precheck ([`genericAst.ts` L175](../../packages/compiler/src/ast/genericAst.ts#L175)). The checker is reached only through `getSymbol`, `getValueSymbol` and `getAliasedSymbol` while reading. Every file is added before the precheck, and nothing is changed between the precheck and the end of reading, so ts-morph builds the compiler `Program` and its checker once ([Program.ts L87–L111](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/tools/Program.ts#L87-L111)). No `Program`, checker or symbol is used after the first manipulation: the compile phase uses only node text and positions. This matches "Analyze then Manipulate" (step 8).
- **Internal API.** No `compilerNode`, no `as any`, no `import … from 'typescript'`, no internal TypeScript function. Every `ts.*` call (`resolveModuleName`, `flattenDiagnosticMessageText`, `sys`, `ModuleKind`, `ModuleResolutionKind`) is in the public `typescript.d.ts`. The TypeScript wiki says helpers outside it "were not part of the supported TypeScript API" [`tsApiBreakingChanges`, API-Breaking-Changes.md L297–L299]. The only underlying object read is `Diagnostic.compilerObject` ([`genericAst.ts` L181](../../packages/compiler/src/ast/genericAst.ts#L181), [`tsMorphProject.ts` L67](../../packages/compiler/src/tsMorphProject/tsMorphProject.ts#L67)), a documented public getter ("Gets the underlying compiler diagnostic", [ts-morph.d.ts L9530–L9531](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/lib/ts-morph.d.ts#L9530-L9531)). It is read at once and not held across a manipulation, as [docs/navigation/compiler-nodes.md L15–L16](https://github.com/dsherret/ts-morph/blob/28.0.0/docs/navigation/compiler-nodes.md?plain=1#L15-L16) warns not to.
- **Forgotten nodes.** Inside a module, every node is read before `applyTextChanges`. After it, the code navigates afresh from the `SourceFile`: `getImportDeclarations()` and `findModuleSpecifierLiterals`. Across modules, modules are compiled one after another ([`compileAll.ts` L30–L32](../../packages/compiler/src/compilation/compileAll.ts#L30-L32)), so a later module could in principle hold a node of an earlier module that has already been rewritten. A Schema followed into another file is read fully when reading, and the compile phase only reads nodes inside the module being compiled: the outermost calls, their Runtime Arguments, and a Runtime Argument from another file is an error first. So no forgotten node is read. This holds by how the code is written today; no type or test I found enforces it.
- **`getText` against `getFullText`.** `getFullText()` is used only for a whole file's text ([`module.ts` L122, L201](../../packages/compiler/src/module/module.ts#L122), [`hoistedArguments.ts` L61](../../packages/compiler/src/runtimeArgument/hoistedArguments.ts#L61)). Positions into that text come from `getStart()`/`getEnd()`, both offsets into the same full text. `getText()` copies an expression without its leading trivia. `getStart(true)` is used where a hoisted `const` must go before a JSDoc comment ([`hoistedArguments.ts` L180](../../packages/compiler/src/runtimeArgument/hoistedArguments.ts#L180)). Each use matches the documented contract (steps 11 and 13).
- **Batching.** One batch per module, followed by unbatched manipulations (step 14).

## Deviations found

1. **[`pvlAst.ts` L125–L127](../../packages/compiler/src/ast/pvlAst.ts#L125-L127)**: `sourceFile.getDescendants()` walks every token through `getChildren()`, where ts-morph's own source calls the `forEachChild` walk "much faster" ([Node.ts L4386–L4390](https://github.com/dsherret/ts-morph/blob/28.0.0/packages/ts-morph/src/compiler/ast/common/Node.ts#L4386-L4390)). `sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)` would return the same calls in the same order. Performance only.
2. **[`module.ts` L249–L254 and L301–L311](../../packages/compiler/src/module/module.ts#L249-L311)**: `insertStatements` and per-specifier `setLiteralValue` after `applyTextChanges`, each a separate reparse, against the `applyTextChanges` JSDoc ("It's best to do this after you're all done with the file") and "Batch operations". Correct but unbatched; no recorded reason.
3. **[`module.ts` L242–L247](../../packages/compiler/src/module/module.ts#L242-L247)**: text-level editing where ts-morph says "generally you will want to avoid using these if possible" and recommends `replaceWithText`. The reason is a code comment (re-indentation, L230–L232), not an ADR.
4. ~~`esModuleInterop` unset in `BUNDLER_COMPILER_OPTIONS`~~: resolved, as those options are deleted (ADR-0061).
5. ~~**Step 3**: syntactic diagnostics only~~: resolved, as the precheck type-checks every scanned file (ADR-0061).

## Claims I could not source

- **Never executing user code to find Schemas** (ADR-0002). The reasons are PVL's own (no risk from a Schema file's runtime dependencies, composing with build tools). Rice's theorem [`rice1953`] explains why a static reader can't decide everything, not that a schema compiler should read statically.
- **The Runtime Argument rules** (ADR-0030): reading a factory's argument statically but a method's at runtime, "evaluated once, where it is written", and hoisting into `pvlArg<n>`.
- **Following only top-level `const`s**, not block-scoped ones. ECMA-262 backs that a `const` is immutable; stopping at the top level is PVL's scope choice.
- **The costs in ADR-0024 and ADR-0042** ("about 5 ms per file", a whole-program check being too slow). TypeScript says the checker is lazy, but nothing quantifies `getSymbol()` against `getPreEmitDiagnostics()`.
- **The side-effect rule** (step 4): the exact ECMA-262 clause that runs a module's top-level statements wasn't quoted, and the list of side-effect-free kinds is PVL's.
- **Adding every file before the first `Program`** (step 2) and **analysing every module before changing any**: the second is ts-morph's "Analyze then Manipulate"; the first is only a consequence of ts-morph's implementation (it resets the program on each added file), not a documented recommendation.
- **Textbook subsections and pages.** Aho et al. section numbers are checked to two levels against a published table of contents (for example 9.4 "Constant Propagation"); finer subsections and all page numbers are unverified. Appel's chapter and section titles are from the author's table of contents; cite them by title, as their numbers are inferred from order. Nielson et al. are checked to the chapter.
- **Gamma et al., Visitor**: not cited. The code doesn't implement the pattern, and the TypeScript wiki says its `forEachChild` style "subsumes the visitor pattern" (step 5).

## BibTeX

`thesis/refs.bib` holds only `standardschema`, so none of these keys clash. Web sources are `@online` with `urldate`; source code is pinned to its tag in `version` and `url`.

```bibtex
@online{tsCompilerApiWiki,
  title    = {Using the Compiler API},
  author   = {{Microsoft}},
  organization = {TypeScript wiki on GitHub},
  url      = {https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API/fde555857bf2e48b3d076979ee60f07f14b8b1db},
  urldate  = {2026-12-02},
  note     = {Revision fde5558, 2026-11-17}
}

@online{tsApiBreakingChanges,
  title    = {API Breaking Changes},
  author   = {{Microsoft}},
  organization = {TypeScript wiki on GitHub},
  url      = {https://github.com/microsoft/TypeScript/wiki/API-Breaking-Changes/fde555857bf2e48b3d076979ee60f07f14b8b1db},
  urldate  = {2026-12-02},
  note     = {Revision fde5558, 2026-11-17}
}

@online{tsCompilerNotes,
  title    = {TypeScript Compiler Notes},
  author   = {{Microsoft}},
  url      = {https://github.com/microsoft/TypeScript-Compiler-Notes/tree/31425672133e15f4e61f52a0f541d060f239e915},
  urldate  = {2026-12-02},
  note     = {Commit 3142567, 2023-04-10}
}

@online{tsSource602,
  title    = {TypeScript},
  author   = {{Microsoft}},
  version  = {6.0.2},
  url      = {https://github.com/microsoft/TypeScript/tree/v6.0.2},
  urldate  = {2026-12-02},
  note     = {Source code, files \texttt{src/compiler/program.ts}, \texttt{checker.ts}, \texttt{parser.ts}, \texttt{types.ts}, \texttt{moduleNameResolver.ts} and the public API \texttt{tests/baselines/reference/api/typescript.d.ts}}
}

@online{tsModulesReference,
  title    = {Modules -- Reference},
  author   = {{Microsoft}},
  organization = {TypeScript Handbook},
  url      = {https://www.typescriptlang.org/docs/handbook/modules/reference.html},
  urldate  = {2026-12-02}
}

@online{tsChoosingCompilerOptions,
  title    = {Modules -- Choosing Compiler Options},
  author   = {{Microsoft}},
  organization = {TypeScript Handbook},
  url      = {https://www.typescriptlang.org/docs/handbook/modules/guides/choosing-compiler-options.html},
  urldate  = {2026-12-02}
}

@online{tsconfigReference,
  title    = {TSConfig Reference},
  author   = {{Microsoft}},
  organization = {TypeScript documentation},
  url      = {https://www.typescriptlang.org/tsconfig/},
  urldate  = {2026-12-02}
}

@online{tsmorphDocs,
  title    = {ts-morph documentation},
  author   = {Sherret, David},
  url      = {https://ts-morph.com/},
  urldate  = {2026-12-02},
  note     = {Source of the pages: \url{https://github.com/dsherret/ts-morph/tree/28.0.0/docs}}
}

@online{tsmorphSource,
  title    = {ts-morph},
  author   = {Sherret, David},
  version  = {28.0.0},
  url      = {https://github.com/dsherret/ts-morph/tree/28.0.0},
  urldate  = {2026-12-02},
  note     = {Source code and the public API \texttt{packages/ts-morph/lib/ts-morph.d.ts}}
}

@online{ecma262,
  title    = {ECMAScript 2025 Language Specification},
  author   = {{Ecma International}},
  organization = {Ecma International, TC39},
  version  = {16th edition, ECMA-262},
  url      = {https://tc39.es/ecma262/2025/},
  urldate  = {2026-12-02}
}

@article{rice1953,
  author   = {Rice, H. G.},
  title    = {Classes of Recursively Enumerable Sets and Their Decision Problems},
  journaltitle = {Transactions of the American Mathematical Society},
  volume   = {74},
  number   = {2},
  pages    = {358--366},
  year     = {1953},
  doi      = {10.1090/S0002-9947-1953-0053041-6}
}

@book{aho2006dragon,
  author    = {Aho, Alfred V. and Lam, Monica S. and Sethi, Ravi and Ullman, Jeffrey D.},
  title     = {Compilers: Principles, Techniques, and Tools},
  edition   = {2},
  publisher = {Addison-Wesley},
  location  = {Boston},
  year      = {2006},
  isbn      = {978-0-321-48681-3}
}

@book{appel1998java,
  author    = {Appel, Andrew W.},
  title     = {Modern Compiler Implementation in Java},
  publisher = {Cambridge University Press},
  location  = {Cambridge},
  year      = {1998},
  isbn      = {0-521-58388-8}
}

@book{nielson1999ppa,
  author    = {Nielson, Flemming and Nielson, Hanne Riis and Hankin, Chris},
  title     = {Principles of Program Analysis},
  publisher = {Springer},
  location  = {Berlin, Heidelberg},
  year      = {1999},
  isbn      = {978-3-662-03811-6},
  doi       = {10.1007/978-3-662-03811-6}
}
```

How each was verified:

- `tsCompilerApiWiki`, `tsApiBreakingChanges`: the wiki's git repository, cloned at revision `fde5558`; the line numbers are of its `Using-the-Compiler-API.md` and `API-Breaking-Changes.md`.
- `tsCompilerNotes`, `tsSource602`, `tsmorphSource`, `tsmorphDocs`, `tsModulesReference`, `tsChoosingCompilerOptions`, `tsconfigReference`: the raw files fetched at the pinned commit or tag. Every quote and line number above is from those files.
- `ecma262`: the 2025 edition's single-page HTML; section numbers and quotes read from it.
- `rice1953`: the DOI's Crossref metadata (the AMS page refuses automated fetches).
- `nielson1999ppa`: the book's and its chapters' DOI metadata (chapter 2, "Data Flow Analysis", pages 35–139).
- `aho2006dragon`: the table of contents published for the TDDE66 course at Linköping University ([Compilers-TOC.pdf](https://www.ida.liu.se/~TDDE66/lectures/Compilers-TOC.pdf)); the ISBN from Pearson's listing.
- `appel1998java`: the author's book page and table of contents ([toc.html](https://www.cs.princeton.edu/~appel/modern/toc.html)).
