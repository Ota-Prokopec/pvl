import { describe, expect, it } from 'vitest';
import { pvlConfigFilePayloadSchema, pvlConfigSchema } from './configValidationSchemas.js';
import { defaultConfig } from './defaultConfig.js';
import configJsonSchema from './json-schema.json' with { type: 'json' };
import type { PvlConfigFilePayload } from './types.js';

// Every key `pvlConfigFilePayloadSchema` declares, which `satisfies` keeps in
// step with it: adding or removing a key there fails type-checking here.
const CONFIG_KEYS = {
  $schema: true,
  include: true,
  rootDir: true,
  destination: true,
  tsconfig: true,
  emit: true,
  tty: true,
  strict: true,
  json: true,
} as const satisfies Record<keyof PvlConfigFilePayload, true>;

const VALID_SETTINGS = {
  include: ['src/**/*.ts'],
  rootDir: 'src',
  destination: 'out',
  tsconfig: 'tsconfig.app.json',
  emit: false,
  tty: false,
  strict: true,
  json: true,
} as const;

/** The path of each Issue `validate` reports, or `undefined` when it passes. */
const issuePaths = (
  result: ReturnType<typeof pvlConfigSchema.validate>,
): Array<ReadonlyArray<PropertyKey> | undefined> | undefined =>
  result.issues?.map(({ path }) => path);

describe('pvlConfigSchema', () => {
  it('accepts every setting', () => {
    expect(pvlConfigSchema.validate(VALID_SETTINGS)).toStrictEqual({ value: VALID_SETTINGS });
  });

  it('accepts no setting', () => {
    expect(pvlConfigSchema.validate({})).toStrictEqual({ value: {} });
  });

  it('accepts empty strings and an empty include', () => {
    expect(pvlConfigSchema.validate({ include: [], rootDir: '' }).issues).toBeUndefined();
  });

  it('strips a key it does not declare, `$schema` included', () => {
    expect(
      pvlConfigSchema.validate({ $schema: 'x', watch: true, constructor: 'c', 0: 'zero' }),
    ).toStrictEqual({ value: {} });
  });

  it('rejects a wrongly typed setting, naming it', () => {
    expect(
      issuePaths(
        pvlConfigSchema.validate({ rootDir: 1, emit: 'true', include: 'src', strict: Number.NaN }),
      ),
    ).toEqual([['include'], ['rootDir'], ['emit'], ['strict']]);
  });

  it('rejects a wrongly typed include entry, naming its index', () => {
    expect(issuePaths(pvlConfigSchema.validate({ include: ['a.ts', null] }))).toEqual([
      ['include', 1],
    ]);
  });

  it('rejects null and the infinities as a setting', () => {
    expect(
      issuePaths(
        pvlConfigSchema.validate({
          destination: null,
          tty: Number.POSITIVE_INFINITY,
          json: Number.NEGATIVE_INFINITY,
        }),
      ),
    ).toEqual([['destination'], ['tty'], ['json']]);
  });

  it('rejects anything but an object', () => {
    for (const input of [undefined, null, 'src', 0, -0, [], new Set(), new Map()]) {
      expect(issuePaths(pvlConfigSchema.validate(input))).toEqual([undefined]);
    }
  });

  it('accepts a frozen object', () => {
    expect(pvlConfigSchema.validate(Object.freeze({ rootDir: 'src' })).issues).toBeUndefined();
  });

  it('rejects a class instance, which is not a plain object, even with the same fields', () => {
    class Overrides {
      public rootDir = 'src';
    }
    expect(issuePaths(pvlConfigSchema.validate(new Overrides()))).toEqual([undefined]);
  });

  it('accepts a cyclic object, as it does not read the cycle', () => {
    const cyclic: Record<string, unknown> = { rootDir: 'src' };
    cyclic.self = cyclic;
    expect(pvlConfigSchema.validate(cyclic)).toStrictEqual({ value: { rootDir: 'src' } });
  });

  it('keeps non-ASCII and very long paths', () => {
    const long = 'a'.repeat(10_000);
    expect(
      pvlConfigSchema.validate({ destination: 'výstup/📁/מסלול', rootDir: long }),
    ).toStrictEqual({ value: { destination: 'výstup/📁/מסלול', rootDir: long } });
  });

  // N/A: `-0` and number boundaries beyond the cases above, because no setting is a number.
});

describe('pvlConfigFilePayloadSchema', () => {
  it('accepts every setting and `$schema`', () => {
    const file = { $schema: './node_modules/@pcvl/compiler/json-schema', ...VALID_SETTINGS };
    expect(pvlConfigFilePayloadSchema.validate(file)).toStrictEqual({ value: file });
  });

  it('accepts no setting', () => {
    expect(pvlConfigFilePayloadSchema.validate({})).toStrictEqual({ value: {} });
  });

  it.each([['watch'], ['__proto__'], ['constructor'], ['0'], ['složka']])(
    'rejects the key `%s`, which it does not declare',
    (key) => {
      const result = pvlConfigFilePayloadSchema.validate(JSON.parse(`{ "${key}": true }`));
      expect(result.issues?.map(({ code, path }) => ({ code, path }))).toEqual([
        { code: 'UNRECOGNIZED_KEY', path: [key] },
      ]);
    },
  );

  it('rejects a wrongly typed setting, naming it', () => {
    expect(
      issuePaths(pvlConfigFilePayloadSchema.validate({ $schema: 1, tsconfig: false })),
    ).toEqual([['$schema'], ['tsconfig']]);
  });

  it('rejects anything but an object', () => {
    for (const input of [undefined, null, '', Number.NaN, []]) {
      expect(issuePaths(pvlConfigFilePayloadSchema.validate(input))).toEqual([undefined]);
    }
  });

  // N/A: number boundaries, because no setting is a number.
  // N/A: cyclic, frozen and class-instance objects, because the file's payload comes from JSON.parse, which builds only fresh plain objects; `pvlConfigSchema` covers them.
  // N/A: non-ASCII and very long strings, because every string setting is read by the same `pvl.string()` `pvlConfigSchema` covers them for.
});

// `json-schema.json` is written by hand, so these catch it drifting from the schema it describes.
describe('json-schema.json', () => {
  it('has the same keys as pvlConfigFilePayloadSchema', () => {
    expect(Object.keys(configJsonSchema.properties).sort()).toEqual(
      Object.keys(CONFIG_KEYS).sort(),
    );
  });

  it('has the defaults the compiler runs with', () => {
    const { include, rootDir, tsconfig, emit, tty, strict, json } = configJsonSchema.properties;
    expect([
      include.default,
      rootDir.default,
      tsconfig.default,
      emit.default,
      tty.default,
      strict.default,
      json.default,
    ]).toEqual([
      defaultConfig.include,
      defaultConfig.rootDir,
      defaultConfig.tsconfig,
      defaultConfig.emit,
      defaultConfig.tty,
      defaultConfig.strict,
      defaultConfig.json,
    ]);
  });

  it('gives `destination` no default, as an unset one means the default directory', () => {
    expect(Object.keys(configJsonSchema.properties.destination)).not.toContain('default');
  });

  it('has defaults pvlConfigFilePayloadSchema accepts', () => {
    const defaults = Object.fromEntries(
      Object.entries(configJsonSchema.properties).flatMap(([key, property]) =>
        'default' in property ? [[key, property.default]] : [],
      ),
    );
    expect(pvlConfigFilePayloadSchema.validate(defaults).issues).toBeUndefined();
  });
});
