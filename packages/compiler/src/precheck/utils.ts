// The checks `Precheck` runs on each scanned module, each the diagnostics
// one kind of problem raises, read from the module alone, and the type
// check's program-wide errors, which belong to no module.
import { ts, type Project, type Statement } from 'ts-morph';
import { GenericAst } from '../ast/genericAst.js';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE, type DiagnosticCode } from '../diagnostics/enums.js';
import type { Module } from '../module/module.js';
import { isOutsideBase } from '../path/path.js';

/**
 * A PARSE_FAILED error when TypeScript's parser rejects the module, naming
 * its first error.
 *
 * ```ts
 * // src/schemas/user.ts
 * export const user = pvl.object({ name: pvl.string() ;
 * // → PARSE_FAILED: This file doesn't parse, so it can't be mirrored: ',' expected. (line 1).
 * ```
 */
export const findParseFailureDiagnostics = ({
  path: { absolutePath },
  moduleFile,
}: Module): Diagnostic[] => {
  const parseError = GenericAst.findFirstParseError(moduleFile);
  return parseError === undefined
    ? []
    : [
        new Diagnostic({
          code: DIAGNOSTIC_CODE.PARSE_FAILED,
          message: `This file doesn't parse, so it can't be mirrored: ${parseError.message} (line ${String(parseError.line)}).`,
          file: absolutePath,
        }),
      ];
};

/**
 * `tsDiagnostic`'s code and message as TypeScript prints them.
 *
 * ```ts
 * spellTsDiagnostic(<TS2322>) // "TS2322: Type 'string' is not assignable to type 'number'."
 * ```
 */
export const spellTsDiagnostic = ({ code, messageText }: ts.Diagnostic): string =>
  `TS${String(code)}: ${ts.flattenDiagnosticMessageText(messageText, ' ')}`;

/**
 * A TYPE_CHECK_FAILED error per error TypeScript's checker reports in the
 * module under the application's tsconfig: its type errors, and the
 * grammar errors only the checker reports. Warnings and suggestions are
 * left out, and so is an error inside a file it imports: only its effect on
 * this module is reported.
 *
 * ```ts
 * // src/schemas/user.ts
 * export const count: number = 'one';
 * // → TYPE_CHECK_FAILED: /repo/src/schemas/user.ts:1:14 TS2322: Type 'string' is not assignable to type 'number'.
 * return;
 * // → TYPE_CHECK_FAILED: /repo/src/schemas/user.ts:2:1 TS1108: A 'return' statement can only be used within a function body.
 * ```
 */
export const findTypeCheckDiagnostics = ({
  path: { absolutePath },
  moduleFile,
}: Module): Diagnostic[] => {
  return moduleFile
    .getProject()
    .getProgram()
    .getSemanticDiagnostics(moduleFile)
    .filter((tsDiagnostic) => tsDiagnostic.getCategory() === ts.DiagnosticCategory.Error)
    .map((tsDiagnostic) => {
      const start = tsDiagnostic.getStart();
      // A semantic diagnostic of a file has a start; without one, no place is made up.
      const position = start === undefined ? undefined : moduleFile.getLineAndColumnAtPos(start);
      const place =
        position === undefined
          ? absolutePath
          : `${absolutePath}:${String(position.line)}:${String(position.column)}`;
      return new Diagnostic({
        code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED,
        message: `${place} ${spellTsDiagnostic(tsDiagnostic.compilerObject)}`,
        file: absolutePath,
      });
    });
};

/**
 * A TYPE_CHECK_FAILED error, naming no file, per error that belongs to the
 * whole program rather than to a module: an invalid combination of compiler
 * options, or a global type a broken `lib` leaves out.
 *
 * ```ts
 * // tsconfig.json: { "compilerOptions": { "module": "ESNext", "moduleResolution": "NodeNext" } }
 * // → TYPE_CHECK_FAILED: TS5110: Option 'module' must be set to 'NodeNext' when option 'moduleResolution' is set to 'NodeNext'.
 * ```
 */
export const findProgramTypeCheckDiagnostics = (tsMorphProject: Project): Diagnostic[] => {
  const program = tsMorphProject.getProgram();
  return [
    ...program.getGlobalDiagnostics().map((tsDiagnostic) => tsDiagnostic.compilerObject),
    // ts-morph's `Program` has no getter for these, so they are read through TypeScript's own.
    ...program.compilerObject.getOptionsDiagnostics(),
  ]
    .filter(({ category }) => category === ts.DiagnosticCategory.Error)
    .map(
      (tsDiagnostic) =>
        new Diagnostic({
          code: DIAGNOSTIC_CODE.TYPE_CHECK_FAILED,
          message: spellTsDiagnostic(tsDiagnostic),
        }),
    );
};

/**
 * A FILE_OUTSIDE_ROOT_DIR error when the module is outside the Root
 * Directory, so it has no path inside the mirror.
 *
 * ```ts
 * // rootDir: 'src', include: ['src/**\/*.ts', 'lib/*.ts']
 * // src/schemas/user.ts → fine
 * // lib/helpers.ts      → FILE_OUTSIDE_ROOT_DIR
 * ```
 */
export const findOutsideRootDirectoryDiagnostics = ({ path: modulePath }: Module): Diagnostic[] => {
  return isOutsideBase(modulePath)
    ? [
        new Diagnostic({
          code: DIAGNOSTIC_CODE.FILE_OUTSIDE_ROOT_DIR,
          message: `This file isn't under rootDir (${modulePath.relativePath.absoluteBase}), so it has no place in the mirror. Move it under rootDir, or point rootDir at a directory holding every included file.`,
          file: modulePath.absolutePath,
        }),
      ]
    : [];
};

export type FindStatementDiagnosticsArgs = {
  module: Module;
  /** Whether a top-level statement raises the diagnostic. */
  isRaisedBy: (statement: Statement) => boolean;
  code: DiagnosticCode;
  /** The message for the statement starting on line `line`. */
  createMessage: (line: number) => string;
};

/**
 * A `code` diagnostic per top-level statement of the module that
 * `isRaisedBy` matches, its message made from the statement's line.
 */
export const findStatementDiagnostics = ({
  module: {
    path: { absolutePath },
    moduleFile,
  },
  isRaisedBy,
  code,
  createMessage,
}: FindStatementDiagnosticsArgs): Diagnostic[] => {
  return moduleFile
    .getStatements()
    .filter((statement) => isRaisedBy(statement))
    .map(
      (statement) =>
        new Diagnostic({
          code,
          message: createMessage(statement.getStartLineNumber()),
          file: absolutePath,
        }),
    );
};

/**
 * A DEFAULT_EXPORT warning per top-level statement that exports a default
 * (`GenericAst.isDefaultExport`), in any scanned file, whatever it exports.
 * It is mirrored as written.
 *
 * ```ts
 * export default pvl.string();               // DEFAULT_EXPORT
 * export { user as default };                // DEFAULT_EXPORT
 * export = user;                             // DEFAULT_EXPORT
 * export { default as legacy } from './legacy.js'; // fine: exported under a name
 * ```
 */
export const findDefaultExportDiagnostics = (module: Module): Diagnostic[] => {
  return findStatementDiagnostics({
    module,
    isRaisedBy: (statement) => GenericAst.isDefaultExport(statement),
    code: DIAGNOSTIC_CODE.DEFAULT_EXPORT,
    createMessage: (line) =>
      `The statement on line ${String(line)} exports a default. Export it under a name instead.`,
  });
};

/**
 * A FILE_EXPORTS_NOTHING warning when the module has no export, so nothing
 * in it can be imported from its mirrored module (`const internal = 1;`
 * alone).
 */
export const findExportsNothingDiagnostics = ({
  path: { absolutePath },
  moduleFile,
}: Module): Diagnostic[] => {
  return GenericAst.hasExport(moduleFile)
    ? []
    : [
        new Diagnostic({
          code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING,
          message:
            'This file exports nothing, so nothing can be imported from its mirrored module.',
          file: absolutePath,
        }),
      ];
};

/**
 * A SIDE_EFFECT_COPIED warning per top-level statement that runs code
 * (`GenericAst.isSideEffectStatement`), such as `console.log('loaded');`,
 * which runs again wherever the mirror is loaded.
 */
export const findSideEffectDiagnostics = (module: Module): Diagnostic[] => {
  return findStatementDiagnostics({
    module,
    isRaisedBy: (statement) => GenericAst.isSideEffectStatement(statement),
    code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
    createMessage: (line) =>
      `The top-level statement on line ${String(line)} is copied into the mirror, so it runs again wherever the mirrored module is loaded.`,
  });
};
