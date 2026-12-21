// A temporary project on disk with its resolved settings, for the unit tests
// of a compilation run.
import { resolveConfig } from '../config/configResolver.js';
import type { PvlConfigOverrides, ResolvedConfig } from '../config/types.js';
import type { Diagnostic } from '../diagnostics/diagnostic.js';
import { createTemporaryDirectory } from './temporaryDirectory.js';

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    strict: true,
  },
});

/** Each diagnostic's code and severity, in the order the run reported them. */
export const codesAndSeverities = (
  diagnostics: ReadonlyArray<Diagnostic>,
): Array<{ code: string; severity: string }> =>
  diagnostics.map(({ code, severity }) => ({ code, severity }));

/** The settings `resolveConfig` resolves for a project holding `files`, next to a `tsconfig.json` unless `withTsconfig` is false. */
export const resolveProject = async (
  files: Readonly<Record<string, string>>,
  overrides: PvlConfigOverrides = {},
  { withTsconfig = true } = {},
): Promise<ResolvedConfig> => {
  const cwd = await createTemporaryDirectory({
    'pvlconfig.json': '{}',
    ...(withTsconfig ? { 'tsconfig.json': TSCONFIG } : {}),
    ...files,
  });
  const config = await resolveConfig({ cwd, overrides });
  if (!config.isResolved) {
    throw new Error('Expected the project config to resolve');
  }
  return config;
};
