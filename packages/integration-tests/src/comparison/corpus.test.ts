// The comparison suite: every compiled case of the case corpus, validated by
// its Compiled Schema from the `pvl compile` mirror, must give what its
// Interpreted Schema gives and what each row expects, on its rows and on the
// inputs its arbitrary generates. A case that names a `divergent` Result runs
// as an expected failure.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import * as compiledCorpus from '../../.pvl/corpus/corpus.js';
import * as corpus from '../corpus/corpus.js';
import type { Case } from '../corpus/types.js';
import { toPlainResult, validateCapturingThrow } from '../testing/results.js';

// The cases of `cases` `pvl compile` compiles, by name.
const findCompiledCases = (cases: Readonly<Record<string, Case>>): Array<[string, Case]> =>
  Object.entries(cases).filter(([, testCase]) => testCase.compiled !== false);

// A module with no compiled case (union) has nothing to compare.
describe.each(Object.entries(corpus).filter(([, cases]) => findCompiledCases(cases).length > 0))(
  '%s cases',
  (moduleName, cases) => {
    const compiledCases: Readonly<Record<string, Case>> =
      compiledCorpus[moduleName as keyof typeof compiledCorpus];

    describe.each(findCompiledCases(cases))('%s', (caseName, testCase) => {
      const compiledSchema = compiledCases[caseName]!.schema;
      // A case naming a divergence is expected to fail, so it turns red once the paths agree.
      const test = testCase.divergent === undefined ? it : it.fails;

      test.each([...testCase.valid, ...testCase.invalid])(
        'validates $input as the interpreted path does',
        ({ input, expected }) => {
          expect(validateCapturingThrow(compiledSchema, input)).toStrictEqual(
            validateCapturingThrow(testCase.schema, input),
          );
          expect(toPlainResult(compiledSchema.validate(input))).toStrictEqual(expected);
        },
      );

      (testCase.arbitrary === undefined ? it.skip : test)(
        'validates generated inputs as the interpreted path does, throwing where it throws',
        () => {
          fc.assert(
            fc.property(testCase.arbitrary!, (input) => {
              expect(validateCapturingThrow(compiledSchema, input)).toStrictEqual(
                validateCapturingThrow(testCase.schema, input),
              );
            }),
          );
        },
      );
    });
  },
);
