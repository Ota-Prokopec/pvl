// The config's public types: the settings a run uses, the config file's
// contents, and the overrides that win over it.
import type { InferOutput } from '@pcvl/schema';
import type { Destination } from '../destination/destination.js';
import type { pvlConfigFilePayloadSchema, pvlConfigSchema } from './configValidationSchemas.js';

/**
 * Every setting the compiler runs with, once the overrides, the config file
 * and the defaults are merged. Relative paths are relative to the base
 * directory: the directory holding `pvlconfig.json`, or the working directory
 * without one.
 *
 * @example
 * ```ts
 * import { resolveConfig } from '@pcvl/compiler';
 *
 * const config = await resolveConfig({ cwd: process.cwd() });
 * if (config.isResolved) config.rawSettings.include; // ['src/schemas/**\/*.ts'] unless configured
 * ```
 */
export type PvlConfig = Required<Omit<InferOutput<typeof pvlConfigSchema>, 'destination'>> & {
  /** The Destination Directory's path; unset means the default `.pvl` directory. */
  destination: string | undefined;
};

/**
 * The contents of a valid `pvlconfig.json`: every key it may set, each optional.
 *
 * @example
 * ```ts
 * import type { PvlConfigFilePayload } from '@pcvl/compiler';
 *
 * const file: PvlConfigFilePayload = { include: ['src/schemas/**\/*.ts'], destination: 'out' };
 * ```
 */
export type PvlConfigFilePayload = InferOutput<typeof pvlConfigFilePayloadSchema>;

/**
 * Settings that take precedence over the config file: what each CLI flag sets.
 *
 * @example
 * ```ts
 * import { resolveConfig, type PvlConfigOverrides } from '@pcvl/compiler';
 *
 * const overrides: PvlConfigOverrides = { destination: 'out/schemas' };
 * await resolveConfig({ cwd: process.cwd(), overrides });
 * ```
 */
export type PvlConfigOverrides = Partial<PvlConfig>;

/**
 * What {@link resolveConfig} resolves and {@link runCompilation} runs with:
 * the settings, the base directory relative paths resolve against, and the
 * Destination Directory.
 *
 * @example
 * ```ts
 * import { resolveConfig, runCompilation } from '@pcvl/compiler';
 *
 * const config = await resolveConfig({ cwd: process.cwd() });
 * if (config.isResolved) await runCompilation(config);
 * ```
 */
export type ResolvedConfig = {
  rawSettings: PvlConfig;
  baseDirectory: string;
  destination: Destination;
};
