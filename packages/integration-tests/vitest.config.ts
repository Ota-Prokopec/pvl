import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // The `*.test-d.ts` type tests run through `tsc` in the same `vitest run`.
    typecheck: { enabled: true, include: ['src/**/*.test-d.ts'] },
  },
});
