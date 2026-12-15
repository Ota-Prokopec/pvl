// What stops a scanned file from being mirrored, and what is worth a warning
// when it is, read from each scanned module as a whole before anything is
// rewritten; each check is one of `./utils.ts`. The errors of its
// `pvl.compile(...)` calls are `findMarkedToCompileSchemas`'s. The type
// check is one of them, run under the application's tsconfig.
import type { Project } from 'ts-morph';
import type { Diagnostic } from '../diagnostics/diagnostic.js';
import type { Module } from '../module/module.js';
import {
  findDefaultExportDiagnostics,
  findExportsNothingDiagnostics,
  findOutsideRootDirectoryDiagnostics,
  findParseFailureDiagnostics,
  findProgramTypeCheckDiagnostics,
  findSideEffectDiagnostics,
  findTypeCheckDiagnostics,
} from './utils.js';

export type PrecheckModulesArgs = {
  /** Every scanned module, in scan order. */
  modules: ReadonlyArray<Module>;
  /** The project every module is read into, whose program-wide type errors are reported once. */
  tsMorphProject: Project;
};

export class Precheck {
  /**
   * Every error and warning the scanned modules raise, collected before any
   * source file is touched so one run reports all the problems instead of
   * stopping at the first.
   *
   * Every module is added to the project before this runs and nothing is
   * rewritten until reading ends, so TypeScript builds its program and
   * checker once.
   *
   * ```ts
   * // user.ts parses, broken.ts doesn't
   * Precheck.precheckModules({ modules: [<user.ts>, <broken.ts>], tsMorphProject })
   * // […the program-wide type errors, …user.ts's diagnostics, PARSE_FAILED (broken.ts)]
   * ```
   */
  public static precheckModules({ modules, tsMorphProject }: PrecheckModulesArgs): Diagnostic[] {
    return [
      ...findProgramTypeCheckDiagnostics(tsMorphProject),
      ...modules.flatMap((module) => Precheck.precheckModule(module)),
    ];
  }

  /**
   * Every error and warning `module` raises.
   *
   * A module that doesn't parse gets only its parse failure, and its
   * FILE_OUTSIDE_ROOT_DIR when it applies: the tree TypeScript recovers from
   * broken code holds statements nobody wrote, so every later check needs
   * the module to parse, the type check too.
   *
   * ```ts
   * // /repo/src/schemas/user.ts
   * import { pvl } from '@pcvl/schema';
   * export const user = pvl.compile(pvl.object({ name: pvl.string() }));
   * Precheck.precheckModule(<user.ts>) // []
   *
   * // /repo/src/schemas/broken.ts
   * export const user = pvl.object({ name: pvl.string() ;
   * Precheck.precheckModule(<broken.ts>) // [PARSE_FAILED]
   *
   * // /repo/src/schemas/count.ts
   * export const count: number = 'one';
   * Precheck.precheckModule(<count.ts>) // [TYPE_CHECK_FAILED]
   * ```
   */
  private static precheckModule(module: Module): Diagnostic[] {
    const parseFailureDiagnostics = findParseFailureDiagnostics(module);
    const outsideRootDirectoryDiagnostics = findOutsideRootDirectoryDiagnostics(module);
    if (parseFailureDiagnostics.length > 0) {
      return [...parseFailureDiagnostics, ...outsideRootDirectoryDiagnostics];
    }

    return [
      ...outsideRootDirectoryDiagnostics,
      ...findTypeCheckDiagnostics(module),
      ...findDefaultExportDiagnostics(module),
      ...findExportsNothingDiagnostics(module),
      ...findSideEffectDiagnostics(module),
    ];
  }
}
