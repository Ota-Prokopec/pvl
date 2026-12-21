// The body of a compilation run, every diagnostic left at its own severity,
// and the rule that stops it before anything is written. `runCompilation`
// wraps it; the package barrel re-exports `runCompilation.ts` whole, so these
// live here to stay unpublished.
import * as path from 'node:path';
import type { ResolvedConfig } from '../config/types.js';
import { DestinationWriter } from '../destination/destinationWriter.js';
import type { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { isErrorInDiagnostics } from '../diagnostics/utils.js';
import { Module } from '../module/module.js';
import { Precheck } from '../precheck/precheck.js';
import { Scanner } from '../scanner/scanner.js';
import { createNoInputFilesDiagnostic } from '../scanner/utils.js';
import { findMarkedToCompileSchemas } from '../schemas/readSchema.js';
import { TsMorphProject } from '../tsMorphProject/tsMorphProject.js';
import type { CompilationUi } from '../ui/types.js';
import { compileAll } from './compileAll.js';
import type { CompilationOutput } from './types.js';

/**
 * Whether `diagnostics` stop the run before anything is written: any error
 * does, and under `strict` any warning too; warnings alone let it go ahead
 * otherwise.
 *
 * ```ts
 * isRunStoppedBy([PARSE_FAILED], false)         // true
 * isRunStoppedBy([FILE_EXPORTS_NOTHING], false) // false: a warning
 * isRunStoppedBy([FILE_EXPORTS_NOTHING], true)  // true
 * ```
 */
export const isRunStoppedBy = (
  diagnostics: ReadonlyArray<Diagnostic>,
  strict: boolean,
): boolean => {
  return isErrorInDiagnostics(diagnostics) || (strict && diagnostics.length > 0);
};

/**
 * What {@link runCompilation} runs with: the settings {@link resolveConfig}
 * resolved, and the UI the run reports its progress to.
 *
 * @example
 * ```ts
 * import { resolveConfig, runCompilation } from '@pcvl/compiler';
 *
 * const config = await resolveConfig({ cwd: process.cwd() });
 * if (config.isResolved) await runCompilation(config);
 * ```
 */
export type RunCompilationArgs = ResolvedConfig & {
  /** The UI the run reports its progress to. */
  ui?: CompilationUi;
};

/**
 * The {@link runCompilation} run, with every diagnostic left at its own
 * severity. `strict` only decides here that a warning stops the Destination
 * Directory from being written too; `runCompilation` promotes the warnings
 * once this returns.
 *
 * ```ts
 * // src/schemas/setup.ts exports nothing
 * runCompilationWithoutPromoting(config) // settings.strict: false
 * // { diagnostics: [FILE_EXPORTS_NOTHING, a warning], written: true, … }
 * runCompilationWithoutPromoting(config) // settings.strict: true
 * // { diagnostics: [FILE_EXPORTS_NOTHING, a warning], written: false, … }
 * ```
 */
export const runCompilationWithoutPromoting = async ({
  settings,
  baseDirectory,
  destination,
  ui,
}: RunCompilationArgs): Promise<CompilationOutput> => {
  const rootDirectory = path.resolve(baseDirectory, settings.rootDir);

  ui?.onProgress('scanning');
  const [destinationDiagnostics, scanPayload] = await Promise.all([
    DestinationWriter.checkDestination(destination.absolutePath),
    Scanner.scan({ baseDirectory, include: settings.include, destination }),
  ]);

  // What `include` and the destination raise before any file is read.
  const scanScopeDiagnostics: Diagnostic[] = [
    ...scanPayload.diagnostics,
    ...destinationDiagnostics,
    ...(scanPayload.scannedFilePaths.length === 0
      ? [createNoInputFilesDiagnostic(settings.include)]
      : []),
  ];

  const tsMorphProjectPayload = TsMorphProject.create(
    path.resolve(baseDirectory, settings.tsconfig),
  );
  // Without a project, no file can be read, so TSCONFIG_UNREADABLE is
  // reported alone, before any scanned module.
  if (tsMorphProjectPayload.tsMorphProject === undefined) {
    return {
      diagnostics: [...scanScopeDiagnostics, ...tsMorphProjectPayload.diagnostics],
      settings,
      destination: destination.absolutePath,
      written: false,
    };
  }
  const { tsMorphProject } = tsMorphProjectPayload;

  const modules = scanPayload.scannedFilePaths.map(
    (scannedFilePath) =>
      new Module({ scannedFilePath, tsMorphProject, rootDirectory, destination }),
  );
  const precheckDiagnostics = Precheck.precheckModules({ modules, tsMorphProject });

  // A precheck that stops the run stops it before any `pvl.compile(...)` call
  // is read. PARSE_FAILED is an error, so past this point every scanned
  // module parsed. A type error alone doesn't stop the reading, so one run
  // reports a module's type errors and its Marked-to-Compile Schemas' errors.
  if (
    isRunStoppedBy(
      precheckDiagnostics.filter(({ code }) => code !== DIAGNOSTIC_CODE.TYPE_CHECK_FAILED),
      settings.strict,
    )
  ) {
    return {
      diagnostics: [...scanScopeDiagnostics, ...precheckDiagnostics],
      settings,
      destination: destination.absolutePath,
      written: false,
    };
  }

  ui?.onProgress('compiling');
  const compilations = modules.map((module) => findMarkedToCompileSchemas(module));

  const diagnostics = [
    ...scanScopeDiagnostics,
    ...precheckDiagnostics,
    ...compilations.flatMap((compilation) => compilation.diagnostics),
  ];

  if (isRunStoppedBy(diagnostics, settings.strict)) {
    return {
      diagnostics,
      settings,
      destination: destination.absolutePath,
      written: false,
    };
  }

  const mirroredFiles = compileAll(compilations);

  if (settings.emit) {
    ui?.onProgress('writing');
  }
  // Under `emit: false`, the mirrored files are still generated, so a failure there
  // surfaces, and are dropped here.
  const { isWritten, diagnostics: writeDestinationDiagnostics } = settings.emit
    ? await DestinationWriter.writeDestination({ destination, mirroredFiles })
    : { isWritten: false, diagnostics: [] };

  return {
    diagnostics: [...diagnostics, ...writeDestinationDiagnostics],
    settings,
    destination: destination.absolutePath,
    written: isWritten,
  };
};
