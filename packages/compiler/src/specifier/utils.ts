// Whether the application's module resolution requires a rewritten relative
// module specifier to spell its extension.
import type { ts } from 'ts-morph';
import {
  EXTENSION_REQUIRING_MODULE_KINDS,
  EXTENSION_REQUIRING_MODULE_RESOLUTION_KINDS,
} from './consts.js';

/**
 * Whether a relative module specifier must spell its file's extension under
 * `compilerOptions`: under a `moduleResolution` of `node16` or `nodenext`,
 * set or implied by `module`, as Node's ES module loader adds none.
 *
 * ```ts
 * requiresSpelledExtension({ moduleResolution: ts.ModuleResolutionKind.NodeNext }) // true
 * requiresSpelledExtension({ module: ts.ModuleKind.Node20 })                      // true: implies node16
 * requiresSpelledExtension({ moduleResolution: ts.ModuleResolutionKind.Bundler })  // false
 * requiresSpelledExtension({})                                                    // false
 * ```
 */
export const requiresSpelledExtension = ({
  module,
  moduleResolution,
}: ts.CompilerOptions): boolean => {
  return moduleResolution === undefined
    ? module !== undefined && EXTENSION_REQUIRING_MODULE_KINDS.has(module)
    : EXTENSION_REQUIRING_MODULE_RESOLUTION_KINDS.has(moduleResolution);
};
