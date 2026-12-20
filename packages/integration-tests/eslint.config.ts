import { config } from '@repo/eslint-config/base';

// `.pvl/` is generated output: the case corpus with its Schemas compiled.
export default [
  { ignores: ['.pvl'] },
  ...config,
  {
    // A type test declares a schema only to read its inferred type
    // (`typeof schema`), which this rule would report as unused.
    files: ['src/**/*.test-d.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
];
