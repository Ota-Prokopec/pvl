// The extensions a module specifier may spell out, which a rewritten one
// keeps, and the settings and files that decide the one it spells otherwise.
import { ts } from 'ts-morph';

/** Extensions a module specifier may spell out, which a rewritten one keeps. */
export const MODULE_SPECIFIER_EXTENSIONS: ReadonlySet<string> = new Set([
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.json',
]);

/** The `moduleResolution` settings under which a relative module specifier spells its extension. */
export const EXTENSION_REQUIRING_MODULE_RESOLUTION_KINDS: ReadonlySet<ts.ModuleResolutionKind> =
  new Set([ts.ModuleResolutionKind.Node16, ts.ModuleResolutionKind.NodeNext]);

/** The `module` settings implying one of {@link EXTENSION_REQUIRING_MODULE_RESOLUTION_KINDS}. */
export const EXTENSION_REQUIRING_MODULE_KINDS: ReadonlySet<ts.ModuleKind> = new Set([
  ts.ModuleKind.Node16,
  ts.ModuleKind.Node18,
  ts.ModuleKind.Node20,
  ts.ModuleKind.NodeNext,
]);

/** The extension a module specifier spells for a TypeScript file, by the file's own: its build output's. */
export const OUTPUT_EXTENSION_BY_SOURCE_EXTENSION: ReadonlyMap<string, string> = new Map([
  ['.ts', '.js'],
  ['.tsx', '.js'],
  ['.d.ts', '.js'],
  ['.mts', '.mjs'],
  ['.d.mts', '.mjs'],
  ['.cts', '.cjs'],
  ['.d.cts', '.cjs'],
]);
