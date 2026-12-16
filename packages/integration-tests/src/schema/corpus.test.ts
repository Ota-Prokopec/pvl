// The schema suite: every row of every case in the case corpus, validated on
// the interpreted path, must give exactly its expected Result.
import { describe, expect, it } from 'vitest';
import * as corpus from '../corpus/corpus.js';
import type { Case } from '../corpus/types.js';
import { toPlainResult } from '../testing/results.js';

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
  });
});
