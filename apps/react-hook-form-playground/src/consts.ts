import * as compiledSchemas from '../.pvl/schemas/signup.js';
import { SCHEMA_KIND } from './enums.js';
import * as interpretedSchemas from './schemas/signup.js';

// How many times the benchmark resolves the form's values.
export const BENCHMARK_RUNS = 100_000 as const;

export const SIGNUP_SCHEMA_BY_SCHEMA_KIND = {
  [SCHEMA_KIND.INTERPRETED]: interpretedSchemas.signup,
  [SCHEMA_KIND.COMPILED]: compiledSchemas.signup,
} as const;
