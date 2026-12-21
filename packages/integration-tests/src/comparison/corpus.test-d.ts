// The comparison suite's type half: every Compiled Schema in the `pvl compile`
// mirror of the case corpus infers the same Input and Output as its
// Interpreted Schema, except the cases that name a `divergentTypes`.
import { expectTypeOf, it } from 'vitest';
import type * as compiledCorpus from '../../.pvl/corpus/corpus.js';
import type * as corpus from '../corpus/corpus.js';
import type { DivergentTypesCases, MismatchedCases } from './types.js';

type Corpus = typeof corpus;
type CompiledCorpus = typeof compiledCorpus;

it('infers the Input and Output of each Interpreted Schema for its Compiled Schema', () => {
  // As records, so a mismatch names its module and case.
  expectTypeOf<{
    [ModuleName in keyof Corpus]: Record<
      MismatchedCases<Corpus[ModuleName], CompiledCorpus[ModuleName]>,
      true
    >;
  }>().toEqualTypeOf<{
    [ModuleName in keyof Corpus]: Record<DivergentTypesCases<Corpus[ModuleName]>, true>;
  }>();
});
