import { pvl } from '@pcvl/schema';

export const pvlConfigSchema = pvl.object({
  include: pvl.array(pvl.string()).optional(),
  rootDir: pvl.string().optional(),
  destination: pvl.string().optional(),
  tsconfig: pvl.string().optional(),
  emit: pvl.boolean().optional(),
  tty: pvl.boolean().optional(),
  strict: pvl.boolean().optional(),
  json: pvl.boolean().optional(),
});

export const pvlConfigFilePayloadSchema = pvl
  .object({
    $schema: pvl.string().optional(),
    include: pvl.array(pvl.string()).optional(),
    rootDir: pvl.string().optional(),
    destination: pvl.string().optional(),
    tsconfig: pvl.string().optional(),
    emit: pvl.boolean().optional(),
    tty: pvl.boolean().optional(),
    strict: pvl.boolean().optional(),
    json: pvl.boolean().optional(),
  })
  .strict();
