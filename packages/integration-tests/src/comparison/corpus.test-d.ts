// The comparison suite's type half: every Compiled Schema in the `pvl compile`
// mirror of the case corpus infers the same Input and Output as its
// Interpreted Schema.
import { expectTypeOf, it } from 'vitest';
import type * as compiledCorpus from '../../.pvl/corpus/corpus.js';
import type * as corpus from '../corpus/corpus.js';
import type { SchemaTypesOfCorpus } from './types.js';

it('infers the Input and Output of each Interpreted Schema for its Compiled Schema', () => {
  expectTypeOf<SchemaTypesOfCorpus<typeof compiledCorpus>>().toEqualTypeOf<
    SchemaTypesOfCorpus<typeof corpus>
  >();
});
