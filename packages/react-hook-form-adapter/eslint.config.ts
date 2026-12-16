import { config } from '@repo/eslint-config/base';
import { defineConfig } from 'eslint/config';

// `.pvl/` is generated output: the Compiled Schemas the tests import.
export default defineConfig({ ignores: ['.pvl'] }, config, {
  files: ['src/**/*.ts'],
  rules: { '@repo/conventions/source-has-test': 'warn' },
});
