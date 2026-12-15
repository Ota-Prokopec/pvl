// Times a resolver call over many runs, since a single call takes microseconds.
import { BENCHMARK_RUNS } from './consts.js';

export type BenchmarkResult = { totalMilliseconds: number; operationsPerSecond: number };

/**
 * Calls `resolve` `BENCHMARK_RUNS` times and reports the total time and the
 * throughput.
 *
 * ```ts
 * benchmarkResolver(() => resolver(values, undefined, options)); // { totalMilliseconds: 42, operationsPerSecond: 2380952 }
 * ```
 */
export const benchmarkResolver = (resolve: () => unknown): BenchmarkResult => {
  const start = performance.now();
  for (let run = 0; run < BENCHMARK_RUNS; run++) resolve();
  const totalMilliseconds = performance.now() - start;
  return { totalMilliseconds, operationsPerSecond: (BENCHMARK_RUNS / totalMilliseconds) * 1000 };
};
