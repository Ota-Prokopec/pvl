// Turns the config file and the overrides into the settings a run uses, and
// finds the base directory relative paths resolve against.
import * as fsPromises from 'node:fs/promises';
import * as path from 'node:path';
import { Destination } from '../destination/destination.js';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { errorMessage } from '../errorMessage.js';
import { pvlConfigSchema } from './configValidationSchemas.js';
import { DEFAULT_CONFIG_FILE_NAME } from './consts.js';
import { defaultConfig } from './defaultConfig.js';
import type {
  PvlConfig,
  PvlConfigFilePayload,
  PvlConfigOverrides,
  ResolvedConfig,
} from './types.js';
import {
  createConfigFileUnreadableDiagnostic,
  definedOnlyKeys,
  getInvalidConfigDiagnostics,
  isMissingFileError,
  parseSettingsFile,
} from './utils.js';

type ResolveSettingsPayload =
  (ResolvedConfig & { isResolved: true }) | { diagnostics: Diagnostic[]; isResolved: false };

type ResolveSettingsArgs = {
  /** The working directory: where `pvlconfig.json` is looked for, and the base directory without one. */
  cwd: string;
  /** The config file, relative to `cwd`. Defaults to `pvlconfig.json` in `cwd`, which may be absent. */
  configPath?: string;
  /** Settings that win over the config file. */
  overrides?: PvlConfigOverrides;
};

/**
 * Resolves the settings a run uses (`overrides`, then the config file, then
 * the defaults), the base directory and the Destination Directory, or the
 * diagnostics saying why they can't be. {@link runCompilation} runs with what it resolves.
 *
 * @example
 * ```ts
 * import { resolveConfig, runCompilation } from '@pcvl/compiler';
 *
 * const config = await resolveConfig({ cwd: process.cwd() });
 * if (config.isResolved) await runCompilation(config);
 * ```
 */
export const resolveConfig = async ({
  cwd: givenCwd,
  configPath,
  overrides = {},
}: ResolveSettingsArgs): Promise<ResolveSettingsPayload> => {
  const cwd = path.resolve(givenCwd);
  const givenOverrides = definedOnlyKeys(overrides);
  const overrideIssues = pvlConfigSchema.validate(givenOverrides).issues;
  if (overrideIssues) {
    return {
      //TODO: This will throw error in the future
      diagnostics: getInvalidConfigDiagnostics(overrideIssues, undefined),
      isResolved: false,
    };
  }

  const file = path.resolve(cwd, configPath ?? DEFAULT_CONFIG_FILE_NAME);
  let text: string | undefined;
  try {
    text = await fsPromises.readFile(file, 'utf8');
  } catch (error) {
    // Only the implicit lookup may come up empty: a path the user named
    // has to exist.
    if (configPath !== undefined || !isMissingFileError(error)) {
      return {
        diagnostics: [createConfigFileUnreadableDiagnostic(file, errorMessage(error))],
        isResolved: false,
      };
    }
  }

  let config: PvlConfigFilePayload = {};
  if (text === undefined) {
    // `emit`, `tty`, `strict` and `json` say how to run, not what to compile, so they don't stand in for a config file.
    const { include, rootDir, destination } = givenOverrides;
    if ((include ?? rootDir ?? destination) === undefined) {
      return {
        diagnostics: [
          new Diagnostic({
            code: DIAGNOSTIC_CODE.NO_CONFIG,
            message: `No ${DEFAULT_CONFIG_FILE_NAME} in ${cwd}, and no setting passed as a flag. Add a ${DEFAULT_CONFIG_FILE_NAME}, point --config at one, or pass --include/--destination.`,
          }),
        ],
        isResolved: false,
      };
    }
  } else {
    const parsed = parseSettingsFile(file, text);
    if (parsed.config === undefined) {
      return { diagnostics: parsed.diagnostics, isResolved: false };
    }
    config = parsed.config;
  }

  const baseDirectory = text === undefined ? cwd : path.dirname(file);

  // `destination` has no default here: unset, the Destination Directory goes to `defaultConfig.destination`.
  const settings: PvlConfig = {
    include: givenOverrides.include ?? config.include ?? [...defaultConfig.include],
    rootDir: givenOverrides.rootDir ?? config.rootDir ?? defaultConfig.rootDir,
    destination: givenOverrides.destination ?? config.destination,
    tsconfig: givenOverrides.tsconfig ?? config.tsconfig ?? defaultConfig.tsconfig,
    emit: givenOverrides.emit ?? config.emit ?? defaultConfig.emit,
    tty: givenOverrides.tty ?? config.tty ?? defaultConfig.tty,
    strict: givenOverrides.strict ?? config.strict ?? defaultConfig.strict,
    json: givenOverrides.json ?? config.json ?? defaultConfig.json,
  };

  return {
    settings,
    destination: Destination.resolveDestination(baseDirectory, settings),
    baseDirectory,
    isResolved: true,
  };
};
