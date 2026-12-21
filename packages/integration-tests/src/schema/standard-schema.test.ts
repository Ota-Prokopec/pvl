// Standard Schema conformance: every case's Interpreted Schema reports
// version 1 and this library's vendor, and its `'~standard'.validate` gives
// each row the Result `validate()` gives.
import type { Schema } from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import * as corpus from '../corpus/corpus.js';
import type { Case } from '../corpus/types.js';
import { toPlainResult } from '../testing/results.js';

describe.each(Object.entries(corpus))('%s cases', (_, cases) => {
  describe.each(Object.entries<Case>(cases))('%s', (_, testCase) => {
    // Every pvl Schema is a Standard Schema; a case only types the `validate()` it calls.
    const standard = (testCase.schema as Schema)['~standard'];

    it("reports version 1 and the '@pcvl/schema' vendor", () => {
      expect(standard.version).toBe(1);
      expect(standard.vendor).toBe('@pcvl/schema');
    });

    it.each([...testCase.valid, ...testCase.invalid])(
      "gives $input the Result of validate() through '~standard'.validate",
      ({ input, expected }) => {
        expect(toPlainResult(standard.validate(input))).toStrictEqual(expected);
      },
    );
  });
});
