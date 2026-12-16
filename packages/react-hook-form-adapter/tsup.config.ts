import { defineConfig } from 'tsup';

export default defineConfig((options) => ({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  target: 'es2022',
  dts: true,
  sourcemap: true,
  // Not in watch mode, where cleaning would delete the per-file declarations
  // `dev:types` writes into `dist/types` on every rebuild.
  clean: options.watch === undefined || options.watch === false,
}));
