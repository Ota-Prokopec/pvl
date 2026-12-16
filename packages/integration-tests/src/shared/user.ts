// The Imported Schema the case corpus nests: a Schema from a module outside
// `pvlconfig.json`'s `include`, which `pvl compile` follows into the Compiled
// Schemas that use it.
import { pvl } from '@pcvl/schema';

export const sharedUser = pvl
  .object({ name: pvl.string().min(2), role: pvl.enum(['ADMIN', 'USER']).optional() })
  .strict();
