// Times the adapter's resolver over many runs, since a single call takes microseconds.
import { pvlResolver } from '@pcvl/react-hook-form-adapter';
import { BENCHMARK_RUNS } from './consts.js';
import type { BenchmarkResult, SignupSchema, SignupValues } from './types.js';

type BenchmarkSchemaArgs = { schema: SignupSchema; values: SignupValues };

/**
 * Resolves `values` with `schema`'s resolver `BENCHMARK_RUNS` times, called as
 * React Hook Form calls it, and reports the total time and the throughput.
 *
 * ```ts
 * benchmarkSchema({ schema: signup, values }); // { totalMilliseconds: 42, operationsPerSecond: 2380952 }
 * ```
 */
export const benchmarkSchema = ({ schema, values }: BenchmarkSchemaArgs): BenchmarkResult => {
  const resolver = pvlResolver(schema);
  const start = performance.now();
  for (let run = 0; run < BENCHMARK_RUNS; run++) {
    resolver(values, undefined, { fields: {}, shouldUseNativeValidation: false });
  }
  const totalMilliseconds = performance.now() - start;
  return { totalMilliseconds, operationsPerSecond: (BENCHMARK_RUNS / totalMilliseconds) * 1000 };
};
