/**
 * Rule: a source file that exports runtime logic (a function, a class, or a
 * constant computed by a call or a `new`) has a sibling `<name>.test.ts`
 * (`<name>.test.tsx` for a `.tsx` source).
 * Types-only files, plain constant and enum files, barrels, tests and files
 * under a `testing/` folder export none, or are exempt.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { TSESTree } from '@typescript-eslint/utils';
import { createRule, isTestFile } from '../utils.ts';

// The nodes that make an export runtime logic. A `new Set`/`new Map` of
// literals is a plain constant, so only a call inside it counts.
const LOGIC =
  ":matches(ArrowFunctionExpression, FunctionExpression, FunctionDeclaration, ClassDeclaration, ClassExpression, CallExpression, NewExpression:not([callee.name='Set'], [callee.name='Map']))" as const;

// shortcut: `const f = …; export { f };` is not seen; the in-scope packages export declarations in place.
export const sourceHasTest = createRule({
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'A source file exporting a function, a class or a constant computed by a call or a `new` has a sibling `<name>.test.ts` (`<name>.test.tsx` for a `.tsx` source). Types-only files, plain constant and enum files, barrels, tests, `.d.ts` files and files under a `testing/` folder are exempt.',
    },
    messages: {
      missingTest:
        'Add a sibling `{{test}}` that unit-tests every function in this file, on its happy paths and on the wrong-values checklist in TESTS.md.',
    },
    schema: [],
  },
  defaultOptions: [],
  create: (context) => {
    if (
      isTestFile(context.filename) ||
      context.filename.endsWith('.d.ts') ||
      context.filename.split(path.sep).includes('testing')
    ) {
      return {};
    }
    let firstLogic: TSESTree.Node | undefined;
    return {
      [`:matches(ExportNamedDeclaration, ExportDefaultDeclaration) ${LOGIC}`]: (
        node: TSESTree.Node,
      ): void => {
        firstLogic ??= node;
      },
      'Program:exit': (): void => {
        // `form.tsx` → `form.test.tsx`: the test keeps its source's extension.
        const test = path.basename(context.filename).replace(/\.(tsx?)$/, '.test.$1');
        if (
          firstLogic !== undefined &&
          !fs.existsSync(path.join(path.dirname(context.filename), test))
        ) {
          context.report({ node: firstLogic, messageId: 'missingTest', data: { test } });
        }
      },
    };
  },
});
