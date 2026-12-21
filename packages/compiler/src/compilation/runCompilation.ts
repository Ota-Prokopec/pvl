// The programmatic entry point: one compilation run, from resolved settings
// to the written Destination Directory. It runs `runCompilationWithoutPromoting`,
// which prepares the run, collects every diagnostic, hands the scanned modules to
// `compileAll` and writes what it returns, then promotes the warnings under
// `strict`. The CLI and any future bundler plugin wrap it.
import { promoteAllDiagnostics } from '../diagnostics/utils.js';
import {
  runCompilationWithoutPromoting,
  type RunCompilationArgs,
} from './runCompilationWithoutPromoting.js';
import type { CompilationOutput } from './types.js';

/**
 * Runs one compilation with the settings {@link resolveConfig} resolved:
 *
 * 1. resolves the Root Directory;
 * 2. creates the ts-morph project from the tsconfig `tsconfig` names, and
 *    reads into it the files `include` selects;
 * 3. collects the destination checks' diagnostics and each scanned module's
 *    precheck, its type check included, and stops there when the precheck
 *    stops the run for anything but a type error;
 * 4. reads each scanned module's `pvl.compile(...)` calls;
 * 5. unless an error fired, compiles every scanned module with `compileAll`
 *    and, unless `emit` is `false`, writes the Destination Directory.
 *
 * Nothing is written when any error fired, or under `strict` any warning,
 * which then comes back as an error. Problems come back as diagnostics; it
 * doesn't throw for them.
 *
 * @example
 * ```ts
 * import { resolveConfig, runCompilation, isErrorInDiagnostics } from '@pcvl/compiler';
 *
 * const config = await resolveConfig({ cwd: process.cwd(), overrides: { destination: 'src/generated' } });
 * const { diagnostics } = config.isResolved ? await runCompilation(config) : config;
 * const failed = isErrorInDiagnostics(diagnostics);
 * ```
 */
export const runCompilation = async (args: RunCompilationArgs): Promise<CompilationOutput> => {
  const payload = await runCompilationWithoutPromoting(args);
  // Promoted here, once, so every warning comes back as an error whichever
  // step the run returned from.
  return args.settings.strict
    ? { ...payload, diagnostics: promoteAllDiagnostics(payload.diagnostics) }
    : payload;
};
