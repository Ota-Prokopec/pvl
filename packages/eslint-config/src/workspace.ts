/**
 * The ESLint preset for the root `lint:workspace` task: checks that span the
 * whole workspace rather than one entry's TypeScript (`package.json`,
 * `tsconfig*.json`, `AGENTS.md`, and any JavaScript file).
 */
import * as url from 'node:url';
import { includeIgnoreFile } from '@eslint/compat';
import json from '@eslint/json';
import markdown from '@eslint/markdown';
import { conventionsPlugin } from '@repo/conventions/eslint';
import type { Linter } from 'eslint';
import { defineConfig } from 'eslint/config';

const GITIGNORE = url.fileURLToPath(new URL('../../../.gitignore', import.meta.url));

export const config: Linter.Config[] = defineConfig(
  includeIgnoreFile(GITIGNORE),
  {
    ignores: [
      '.agents/**',
      '.claude/**',
      // A VS Code extension (GitHub Copilot App Modernization) writes its agent hooks here.
      '.github/modernize/**',
      '**/node_modules/**',
      '**/dist/**',
      '**/.turbo/**',
    ],
  },
  {
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' },
  },
  {
    plugins: { json, markdown, '@repo/conventions': conventionsPlugin },
  },
  {
    files: ['**/package.json'],
    language: 'json/json',
    rules: {
      '@repo/conventions/package-json-scripts': 'error',
      '@repo/conventions/package-json-module-type': 'error',
      '@repo/conventions/env-file-names': 'error',
      '@repo/conventions/entry-has-agents-md': 'error',
    },
  },
  {
    files: ['**/tsconfig*.json'],
    // A StackBlitz project installs with plain npm, where no @repo/* resolves (ADR-0050).
    ignores: ['packages/typescript-config/**', 'stackblitz/**'],
    language: 'json/jsonc',
    rules: {
      '@repo/conventions/tsconfig-extends': 'error',
    },
  },
  {
    files: ['**/AGENTS.md'],
    language: 'markdown/gfm',
    rules: {
      '@repo/conventions/no-source-layout-heading': 'error',
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    // The `pvl` bin stub must exist before the build and run under `node_modules`,
    // where Node won't strip types (packages/compiler/AGENTS.md).
    ignores: ['packages/compiler/bin/pvl.js'],
    rules: {
      '@repo/conventions/no-javascript-files': 'error',
    },
  },
);
