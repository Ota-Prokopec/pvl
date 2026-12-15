// The ts-morph project the scanned files are read into and type-checked in,
// built from the application's tsconfig as written.
import { Project, ts } from 'ts-morph';
import { errorMessage } from '../errorMessage.js';
import { NO_INPUTS_FOUND_ERROR_CODE } from './consts.js';
import type { CreateTsMorphProjectPayload } from './types.js';
import { createTsConfigUnreadablePayload, isSolutionStyleTsConfig } from './utils.js';

/** Builds the ts-morph project the mirror reads the scanned files into, from the application's tsconfig. */
export class TsMorphProject {
  /**
   * An empty ts-morph project under the compiler options of the tsconfig at
   * `tsConfigFilePath` (and whatever it extends), with only `noEmit` laid
   * over them, so the scanned files are resolved and type-checked exactly
   * as the application's build does. None of the tsconfig's files are
   * added: the mirror adds the scanned files itself.
   *
   * ```ts
   * // /repo/tsconfig.json: { "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }
   * TsMorphProject.create('/repo/tsconfig.json') // { tsMorphProject, diagnostics: [] }: '@/schemas/user' resolves to /repo/src/schemas/user.ts
   * // /repo/tsconfig.json: { "include": ["app/**\/*.ts"] }, with no file there
   * TsMorphProject.create('/repo/tsconfig.json') // { tsMorphProject, diagnostics: [] }: "No inputs were found" is ignored
   * // no /repo/tsconfig.json; or '{ "compilerOptions": ', a file the process may not read,
   * // { "extends": "./missing.json" }, or { "files": [], "references": [{ "path": "./tsconfig.app.json" }] }
   * TsMorphProject.create('/repo/tsconfig.json') // { tsMorphProject: undefined, diagnostics: [TSCONFIG_UNREADABLE] }
   * ```
   */
  public static create(tsConfigFilePath: string): CreateTsMorphProjectPayload {
    if (!ts.sys.fileExists(tsConfigFilePath)) {
      return createTsConfigUnreadablePayload(
        tsConfigFilePath,
        'The file does not exist. Add it, or point `tsconfig` at the tsconfig the application builds with.',
      );
    }

    let tsMorphProject: Project;
    try {
      tsMorphProject = new Project({
        tsConfigFilePath,
        skipAddingFilesFromTsConfig: true,
        compilerOptions: { noEmit: true },
      });
    } catch (error) {
      // Only ts-morph reading the tsconfig runs here, so what it throws (a
      // file it can't read, JSON it can't parse) is the tsconfig's fault,
      // never a bug of the compiler's (ADR-0037).
      return createTsConfigUnreadablePayload(tsConfigFilePath, errorMessage(error));
    }

    // An `extends` that can't be read doesn't throw: TypeScript lists it among the tsconfig's
    // errors, next to the harmless "No inputs were found" one, which is skipped.
    const tsConfigError = tsMorphProject
      .getConfigFileParsingDiagnostics()
      .find((diagnostic) => diagnostic.getCode() !== NO_INPUTS_FOUND_ERROR_CODE);
    if (tsConfigError !== undefined) {
      return createTsConfigUnreadablePayload(
        tsConfigFilePath,
        ts.flattenDiagnosticMessageText(tsConfigError.compilerObject.messageText, ' '),
      );
    }

    return isSolutionStyleTsConfig(tsConfigFilePath)
      ? createTsConfigUnreadablePayload(
          tsConfigFilePath,
          'It is solution-style: it compiles no file and only references other tsconfigs. Set `tsconfig` to the referenced one the schema files belong to.',
        )
      : { tsMorphProject, diagnostics: [] };
  }
}
