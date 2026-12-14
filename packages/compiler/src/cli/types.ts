import type * as stream from 'node:stream';
import type { PvlConfigOverrides } from '../config/types.js';

export type CliOptions = {
  /** The working directory `pvl compile` runs in. */
  cwd: string;
  /** Where the CLI writes; `process.stdout` and `process.stderr` fit. */
  stdout: stream.Writable;
  stderr: stream.Writable;
};

// Every setting is also a flag, so the settings come from `PvlConfigOverrides`
// and only the CLI's own flags are listed here.
export type CompileFlags = PvlConfigOverrides & {
  config: string | undefined;
  /** `--no-emit` sets it to `false`, which sets `noEmit`. */
  emit: boolean | undefined;
};
