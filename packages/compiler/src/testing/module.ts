// Scanned modules read from source held in memory, for the unit tests of what
// reads a Module whole (the prechecks, the Module itself) or a node of one
// (the AST helpers): each one placed against the Root Directory `/repo/src`
// and mirrored into `/repo/.pvl`.
import { Project, SyntaxKind, type Node, type SourceFile, type ts } from 'ts-morph';
import { Destination } from '../destination/destination.js';
import { Module } from '../module/module.js';
import type { ScannedPath } from '../scanner/types.js';

/** The Root Directory every in-memory module is placed against. */
const IN_MEMORY_ROOT_DIRECTORY = '/repo/src' as const;

/**
 * A Module per file of `files`, keyed by absolute path, in their order, all
 * read into one in-memory ts-morph project under `compilerOptions`, so one
 * can import another and they share one program.
 *
 * ```ts
 * createModules({ '/repo/src/user.ts': 'export const user = 1;' }) // [<Module /repo/src/user.ts>]
 * ```
 */
export const createModules = (
  files: Readonly<Record<string, string>>,
  compilerOptions: ts.CompilerOptions = {},
): Module[] => {
  const tsMorphProject = new Project({ useInMemoryFileSystem: true, compilerOptions });
  const destination = Destination.resolveDestination('/repo', { destination: undefined });
  for (const [filePath, text] of Object.entries(files)) {
    tsMorphProject.createSourceFile(filePath, text);
  }
  return Object.keys(files).map(
    (filePath) =>
      new Module({
        scannedFilePath: filePath as ScannedPath,
        tsMorphProject,
        rootDirectory: IN_MEMORY_ROOT_DIRECTORY,
        destination,
      }),
  );
};

/**
 * The Module of `text`, alone in its in-memory project, at `filePath`.
 *
 * ```ts
 * createModule('export const user = 1;') // <Module /repo/src/schemas/user.ts>
 * ```
 */
export const createModule = (
  text: string,
  filePath = `${IN_MEMORY_ROOT_DIRECTORY}/schemas/user.ts`,
): Module => {
  const [module] = createModules({ [filePath]: text });
  if (module === undefined) {
    throw new Error(`No Module was read from ${filePath}.`);
  }
  return module;
};

/**
 * The `occurrence`th node of `sourceFile`, from 0 in source order, whose text
 * is `text`, the outermost first where several nodes share it, a syntax
 * list never counted. Throws when there is none.
 *
 * ```ts
 * findNode(<const MIN = 3; f(MIN);>, 'MIN', 1) // <MIN>, in `f(MIN)`
 * ```
 */
export const findNode = (sourceFile: SourceFile, text: string, occurrence = 0): Node => {
  const node = sourceFile
    .getDescendants()
    .filter(
      (descendant) =>
        descendant.getKind() !== SyntaxKind.SyntaxList && descendant.getText() === text,
    )[occurrence];
  if (node === undefined) {
    throw new Error(
      `No node #${String(occurrence)} reads \`${text}\` in ${sourceFile.getFilePath()}.`,
    );
  }
  return node;
};
