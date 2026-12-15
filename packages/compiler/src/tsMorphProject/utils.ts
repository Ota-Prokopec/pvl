// What `TsMorphProject.create` returns for a tsconfig it can't use, and the
// one tsconfig shape it reads raw to tell.
import { ts } from 'ts-morph';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import type { CreateTsMorphProjectPayload } from './types.js';

/**
 * No project, for a TSCONFIG_UNREADABLE error on the tsconfig at
 * `tsConfigFilePath`, giving `reason` for it in TypeScript's or Node's words.
 *
 * ```ts
 * createTsConfigUnreadablePayload('/repo/tsconfig.json', "Cannot read file '/repo/missing.json'.")
 * // → { tsMorphProject: undefined, diagnostics: [TSCONFIG_UNREADABLE: The scanned files can't be
 * //     read or type-checked under this tsconfig: Cannot read file '/repo/missing.json'.] }
 * ```
 */
export const createTsConfigUnreadablePayload = (
  tsConfigFilePath: string,
  reason: string,
): CreateTsMorphProjectPayload => {
  return {
    tsMorphProject: undefined,
    diagnostics: [
      new Diagnostic({
        code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE,
        message: `The scanned files can't be read or type-checked under this tsconfig: ${reason}`,
        file: tsConfigFilePath,
      }),
    ],
  };
};

/**
 * Whether the tsconfig at `tsConfigFilePath`, which already parsed, is
 * solution-style: an empty `files` with `references` set. ts-morph exposes
 * neither, so its raw JSON is read through TypeScript.
 *
 * ```ts
 * // { "files": [], "references": [{ "path": "./tsconfig.app.json" }] } → true
 * // { "compilerOptions": { "strict": true } }                          → false
 * ```
 */
export const isSolutionStyleTsConfig = (tsConfigFilePath: string): boolean => {
  const { config }: { config?: unknown } = ts.readConfigFile(tsConfigFilePath, (filePath) =>
    ts.sys.readFile(filePath),
  );
  return (
    typeof config === 'object' &&
    config !== null &&
    'files' in config &&
    'references' in config &&
    Array.isArray(config.files) &&
    config.files.length === 0 &&
    Array.isArray(config.references) &&
    config.references.length > 0
  );
};
