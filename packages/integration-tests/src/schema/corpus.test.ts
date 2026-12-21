// The schema suite: every row of every case in the case corpus, validated on
// the interpreted path, must give exactly its expected Result, and every input
// its arbitrary generates a well-formed Result, never throwing unless the case
// names why in `mayThrow`.
import { ISSUE_CODE, type Result } from '@pcvl/schema';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import * as corpus from '../corpus/corpus.js';
import type { Case } from '../corpus/types.js';
import { toPlainResult, validateCapturingThrow } from '../testing/results.js';

const ISSUE_CODES: ReadonlyArray<string> = Object.values(ISSUE_CODE);

/** Asserts `result` is a success holding only its value, or a failure of one Issue or more, each well formed. */
const expectWellFormed = (result: Result<unknown>): void => {
  if (!result.issues) {
    expect(Object.keys(result)).toStrictEqual(['value']);
    return;
  }
  expect(result.issues.length).toBeGreaterThan(0);
  for (const { code, message, path } of toPlainResult(result).issues!) {
    expect(ISSUE_CODES).toContain(code);
    expect(typeof message).toBe('string');
    // A root Issue has no path, so a path is never empty.
    expect(path === undefined || path.length > 0).toBe(true);
  }
};

describe.each(Object.entries(corpus))('%s cases', (_, cases) => {
  describe.each(Object.entries<Case>(cases))('%s', (_, testCase) => {
    it.each(testCase.valid)('accepts $input', ({ input, expected }) => {
      expect(expected.issues).toBeUndefined();
      expect(toPlainResult(testCase.schema.validate(input))).toStrictEqual(expected);
    });

    it.each(testCase.invalid)('rejects $input', ({ input, expected }) => {
      expect(expected.issues).toBeDefined();
      expect(toPlainResult(testCase.schema.validate(input))).toStrictEqual(expected);
    });

    it.skipIf(testCase.arbitrary === undefined)(
      'gives a well-formed Result for generated inputs, throwing only where the case names why',
      () => {
        fc.assert(
          fc.property(testCase.arbitrary!, (input) => {
            if (
              testCase.mayThrow !== undefined &&
              'thrown' in validateCapturingThrow(testCase.schema, input)
            ) {
              return;
            }
            expectWellFormed(testCase.schema.validate(input));
          }),
        );
      },
    );
  });
});
