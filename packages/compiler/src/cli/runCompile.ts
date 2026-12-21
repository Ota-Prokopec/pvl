import type { CompilationOutput } from '../compilation/types.js';
import { runCompilation } from '../compilation/runCompilation.js';
import { resolveConfig } from '../config/configResolver.js';
import { defaultConfig } from '../config/defaultConfig.js';
import type { PvlConfigOverrides } from '../config/types.js';
import { definedOnlyKeys } from '../config/utils.js';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { isErrorInDiagnostics } from '../diagnostics/utils.js';
import { report } from '../ui/report.js';
import type { CompileFlags, CliOptions } from './types.js';
import { CompileUi } from '../ui/compileUi.js';

/** The payload of a run that threw: one `INTERNAL_ERROR` carrying the stack. */
export const createCrashPayload = (error: unknown): CompilationOutput => {
  const stack = error instanceof Error ? error.stack : String(error);
  const message = `pvl compile crashed. This is a bug in pvl; please report it.\n${stack}`;
  return {
    diagnostics: [new Diagnostic({ code: DIAGNOSTIC_CODE.INTERNAL_ERROR, message })],
    settings: undefined,
    destination: undefined,
    written: false,
  };
};

/**
 * Runs `pvl compile` with its parsed `flags`: resolves the settings, the flags
 * winning over the config file, draws the run on the UI or prints it, and
 * returns its exit code: `1` when an error fired, `0` otherwise.
 */
export const runCompile = async (flags: CompileFlags, options: CliOptions): Promise<number> => {
  const { cwd, stdout, stderr } = options;
  const overrides: PvlConfigOverrides = {
    include: flags.include,
    rootDir: flags.rootDir,
    destination: flags.destination,
    tsconfig: flags.tsconfig,
    emit: flags.emit,
    tty: flags.tty,
    strict: flags.strict,
    json: flags.json,
  };

  const config = await resolveConfig({ cwd, configPath: flags.config, overrides }).catch(
    (error: unknown) => ({ ...createCrashPayload(error), isResolved: false as const }),
  );
  // Settings that don't resolve leave the flags to decide how the run is reported.
  const settings = config.isResolved
    ? config.settings
    : { ...defaultConfig, ...definedOnlyKeys(overrides) };
  const ui = CompileUi.start(settings, options);

  const payload: CompilationOutput = config.isResolved
    ? await runCompilation({ ...config, ui }).catch(createCrashPayload)
    : {
        diagnostics: config.diagnostics,
        settings: undefined,
        destination: undefined,
        written: false,
      };
  report({ payload, json: settings.json, ui, stdout, stderr });
  return isErrorInDiagnostics(payload.diagnostics) ? 1 : 0;
};
