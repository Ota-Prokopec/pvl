/**
 * Rule: a barrel (any `index.ts` under `packages/<name>/src/`) holds only
 * `export * from '…'` statements and comments, and every sibling module or
 * directory is either re-exported or named in a comment. Tests and a
 * `testing/` folder are left out.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import { createRule, isTestFile } from '../utils.ts';

const isBarrel = (filename: string): boolean => {
  return /[\\/]packages[\\/][^\\/]+[\\/]src[\\/](?:.+[\\/])?index\.tsx?$/.test(filename);
};

/**
 * Whether a barrel never names `sibling`: itself, anything but a module or a
 * directory, and the tests and testing helpers, which never ship.
 */
const isSkippedSibling = (sibling: fs.Dirent, own: string): boolean => {
  const isModule =
    sibling.isFile() && /\.tsx?$/.test(sibling.name) && !sibling.name.endsWith('.d.ts');
  return (
    sibling.name === own ||
    (!isModule && !sibling.isDirectory()) ||
    isTestFile(sibling.name) ||
    (sibling.isDirectory() && sibling.name === 'testing')
  );
};

/** `./schemas/index.js` → `schemas`, `./issue.js` → `issue`. */
const exportedName = (source: string): string => {
  return source
    .replace(/^\.\//, '')
    .replace(/\/index(?:\.[cm]?[jt]sx?)?$/, '')
    .replace(/\.[cm]?[jt]sx?$/, '');
};

export const barrelExportsOnly = createRule({
  meta: {
    type: 'suggestion',
    docs: {
      description:
        "A barrel (`index.ts` under `packages/<name>/src/`) holds only `export * from '…'` statements and comments, and re-exports or names every sibling.",
    },
    messages: {
      onlyExportAll:
        "A barrel holds only `export * from '…'` statements and comments. Move this into its own module and re-export that module.",
      missingSibling:
        'Re-export `./{{name}}` from this barrel, or name `{{entry}}` in a comment saying why it is left out.',
    },
    schema: [],
  },
  defaultOptions: [],
  create: (context) => {
    if (!isBarrel(context.filename)) {
      return {};
    }
    return {
      Program: (program): void => {
        const exported = new Set<string>();
        for (const statement of program.body) {
          if (
            statement.type === AST_NODE_TYPES.ExportAllDeclaration &&
            statement.exportKind === 'value' &&
            statement.exported === null
          ) {
            exported.add(exportedName(statement.source.value));
          } else {
            context.report({ node: statement, messageId: 'onlyExportAll' });
          }
        }
        const comments = context.sourceCode
          .getAllComments()
          .map((comment): string => comment.value)
          .join('\n');
        const own = path.basename(context.filename);
        for (const sibling of fs.readdirSync(path.dirname(context.filename), {
          withFileTypes: true,
        })) {
          if (isSkippedSibling(sibling, own)) {
            continue;
          }
          const name = sibling.name.replace(/\.tsx?$/, '');
          const entry = sibling.isDirectory() ? `${name}/` : sibling.name;
          if (!exported.has(name) && !comments.includes(entry)) {
            context.report({ node: program, messageId: 'missingSibling', data: { name, entry } });
          }
        }
      },
    };
  },
});
