// The types of the suites' shared helpers.
import type { Result } from '@pcvl/schema';

/** What one `validate()` call did: returned a Result, or threw. */
export type ValidationOutcome =
  { readonly result: Result<unknown>; readonly keyOrder: unknown } | { readonly thrown: unknown };
