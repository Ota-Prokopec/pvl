import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // The `*.test-d.ts` type tests run through `tsc` in the same `vitest run`.
    typecheck: { enabled: true, include: ['src/**/*.test-d.ts'] },
    // A compiler suite test builds a TypeScript program over a fixture on disk,
    // which can stall past the 5s default while `pnpm test` builds in parallel.
    testTimeout: 30_000,
    unstubEnvs: true,
  },
});
