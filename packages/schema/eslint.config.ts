import { config } from '@repo/eslint-config/base';
import { conventionsPlugin } from '@repo/conventions/eslint';
import { defineConfig } from 'eslint/config';
import jsdoc from 'eslint-plugin-jsdoc';

// Exported declarations and public class members, the surface TypeDoc
// publishes as the API reference.
const DOCUMENTED = [
  'ExportNamedDeclaration[declaration.type]',
  "ExportNamedDeclaration > ClassDeclaration MethodDefinition:not([accessibility='private'], [accessibility='protected'], [key.type='PrivateIdentifier'])",
  "ExportNamedDeclaration > ClassDeclaration PropertyDefinition:not([accessibility='private'], [accessibility='protected'], [key.type='PrivateIdentifier'])",
];

export default defineConfig(
  config,
  {
    files: ['src/**/*.ts'],
    plugins: { '@repo/conventions': conventionsPlugin },
    rules: {
      '@repo/conventions/no-regex': 'error',
      '@repo/conventions/source-has-test': 'error',
    },
  },
  {
    files: ['src/**/*.ts'],
    // Outside the barrel on purpose, so TypeDoc never publishes them.
    ignores: [
      'src/modifiers/**',
      'src/testing/**',
      'src/utils.ts',
      'src/schemas/isMap.ts',
      'src/schemas/isRegexp.ts',
      'src/schemas/isSet.ts',
      'src/schemas/objectStrictModifier.ts',
    ],
    plugins: { jsdoc },
    rules: {
      'jsdoc/require-jsdoc': ['error', { require: {}, contexts: DOCUMENTED }],
      'jsdoc/require-example': ['error', { contexts: DOCUMENTED, exemptedBy: ['internal'] }],
    },
  },
);
