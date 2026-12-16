// `CHECK_OPTIONS_TYPE_STRING` is `@pcvl/schema`'s `CheckOptions` spelled by
// hand, so it is parsed and type-checked here against that type, which fails
// on any drift: a field added, removed or retyped, or a typo.
import * as path from 'node:path';
import { Project, ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { CHECK_OPTIONS_TYPE_STRING } from './checkOptions.js';

// Exact equality: mutual assignability would miss an added optional key, and
// the mapped type flattens an intersection, which the check would otherwise
// tell apart from the same object written out.
const TYPE_CHECK_FILE = [
  "import type { CheckOptions } from '@pcvl/schema';",
  'type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;',
  `type Spelled = ${CHECK_OPTIONS_TYPE_STRING};`,
  'true satisfies Equals<Spelled, { [Key in keyof CheckOptions]: CheckOptions[Key] } | undefined>;',
].join('\n');

describe('CHECK_OPTIONS_TYPE_STRING', () => {
  it('spells `CheckOptions | undefined` exactly', () => {
    const project = new Project({
      compilerOptions: {
        strict: true,
        noEmit: true,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        target: ts.ScriptTarget.ES2022,
      },
    });
    // Never saved: placed here only so `@pcvl/schema` resolves from this package's `node_modules`.
    project.createSourceFile(
      path.join(import.meta.dirname, 'checkOptionsTypeCheck.ts'),
      TYPE_CHECK_FILE,
    );

    expect(
      project
        .getPreEmitDiagnostics()
        .map((diagnostic) =>
          ts.flattenDiagnosticMessageText(diagnostic.compilerObject.messageText, ' '),
        ),
    ).toEqual([]);
  });

  // N/A: the wrong-values checklist, because it is a constant, not a function: the one case checks its value.
});
