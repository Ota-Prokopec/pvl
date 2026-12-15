import { describe, expect, it } from 'vitest';
import configJsonSchema from '../src/config/json-schema.json' with { type: 'json' };
import { defaultConfig } from '../src/config/defaultConfig.js';
import type { PvlConfigFilePayload } from '../src/index.js';

// Every key `configSchema` declares, which `satisfies` keeps in step with it:
// adding or removing a key there fails type-checking here.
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

describe('json-schema.json', () => {
  it('describes every pvlconfig.json setting, with its default', () => {
    expect(configJsonSchema).toMatchInlineSnapshot(`
      {
        "$schema": "http://json-schema.org/draft-07/schema#",
        "additionalProperties": false,
        "description": "Configuration for \`pvl compile\` (@pcvl/compiler).",
        "properties": {
          "$schema": {
            "description": "The JSON Schema this file is checked against, for editor autocomplete.",
            "type": "string",
          },
          "destination": {
            "description": "The Destination Directory to write, relative to this file. Unset, it is .pvl, which also gets a .gitignore. The compiler only replaces a directory it wrote itself.",
            "type": "string",
          },
          "emit": {
            "default": true,
            "description": "Writes the Destination Directory; false runs every check and writes nothing, as --no-emit does.",
            "type": "boolean",
          },
          "include": {
            "default": [
              "src/schemas/**/*.ts",
            ],
            "description": "Globs selecting the schema files to compile, relative to this file. node_modules and the destination are never included.",
            "items": {
              "type": "string",
            },
            "type": "array",
          },
          "json": {
            "default": false,
            "description": "Prints the result of pvl compile as JSON on stdout, as --json does.",
            "type": "boolean",
          },
          "rootDir": {
            "default": "src",
            "description": "The source root the Destination Directory mirrors, relative to this file: a scanned file at <rootDir>/schemas/user.ts is mirrored to <destination>/schemas/user.ts. Every scanned file must sit under it.",
            "type": "string",
          },
          "strict": {
            "default": false,
            "description": "Treats every warning as an error, as --strict does.",
            "type": "boolean",
          },
          "tsconfig": {
            "default": "tsconfig.json",
            "description": "The application's tsconfig, relative to this file. The scanned files are read and type-checked under its compiler options, and any type error stops the Destination Directory being written.",
            "type": "string",
          },
          "tty": {
            "default": true,
            "description": "Draws the progress UI of pvl compile; false prints plain lines, as --tty false does. --json turns it off whatever this says.",
            "type": "boolean",
          },
        },
        "title": "pvlconfig.json",
        "type": "object",
      }
    `);
  });

  // The file is written by hand, so these catch it drifting from `configSchema`.
  it('has the same keys as configSchema', () => {
    expect(Object.keys(configJsonSchema.properties).sort()).toEqual(
      Object.keys(CONFIG_KEYS).sort(),
    );
  });

  it('has the defaults the compiler runs with', () => {
    const { include, rootDir, emit, tty, strict, json } = configJsonSchema.properties;
    expect([
      include.default,
      rootDir.default,
      emit.default,
      tty.default,
      strict.default,
      json.default,
    ]).toEqual([
      defaultConfig.include,
      defaultConfig.rootDir,
      defaultConfig.emit,
      defaultConfig.tty,
      defaultConfig.strict,
      defaultConfig.json,
    ]);
  });
});
