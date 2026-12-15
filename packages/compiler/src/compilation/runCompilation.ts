// The programmatic entry point: one compilation run, from resolved settings
// to the written Destination Directory. It prepares the run and collects every
// diagnostic, hands the scanned modules to `compileAll`, then writes what it
// returns. The CLI and any future bundler plugin wrap it.
import * as path from 'node:path';
import type { ResolvedConfig } from '../config/types.js';
import { DestinationWriter } from '../destination/destinationWriter.js';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { isErrorInDiagnostics, promoteAllDiagnostics } from '../diagnostics/utils.js';
import { Module } from '../module/module.js';
import { Precheck } from '../precheck/precheck.js';
import { Scanner } from '../scanner/scanner.js';
import { createNoInputFilesDiagnostic } from '../scanner/utils.js';
import { findMarkedToCompileSchemas } from '../schemas/readSchema.js';
import { TsMorphProject } from '../tsMorphProject/tsMorphProject.js';
import { compileAll } from './compileAll.js';
import type { CompilationUi } from '../ui/types.js';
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
const isRunStoppedBy = (diagnostics: ReadonlyArray<Diagnostic>, strict: boolean): boolean => {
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
type RunCompilationArgs = ResolvedConfig & {
  /** The UI the run reports its progress to. */
  ui?: CompilationUi;
};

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
const runCompilationWithoutPromoting = async ({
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
