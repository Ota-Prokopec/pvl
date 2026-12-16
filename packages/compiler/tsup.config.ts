import * as fsPromises from 'node:fs/promises';
import { defineConfig } from 'tsup';

export default defineConfig((options) => ({
  // `bin.ts` is the CLI `bin/pvl.js`, the `pvl` executable, loads.
  entry: ['src/index.ts', 'src/bin.ts'],
  format: ['esm', 'cjs'],
  target: 'es2022',
  dts: true,
  sourcemap: true,
  // Not in watch mode, where cleaning would delete the per-file declarations
  // `dev:types` writes into `dist/types` on every rebuild.
  clean: options.watch === undefined || options.watch === false,
  // `@pcvl/compiler/json-schema`, shipped as written.
  onSuccess: async (): Promise<void> => {
    await fsPromises.copyFile('src/config/json-schema.json', 'dist/json-schema.json');
  },
}));
