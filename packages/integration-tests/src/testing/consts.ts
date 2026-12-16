// The files and tsconfig the compiler suite's fixture projects are built from.
/** A scanned file with one export, so it raises no diagnostic of its own. */
export const SCHEMA_FILE =
  "import { pvl } from '@pcvl/schema';\n\nexport const user = pvl.object({ name: pvl.string() });\n" as const;

/**
 * The `tsconfig.json` every fixture gets unless it brings its own: the
 * compiler type-checks the scanned files under it.
 */
export const DEFAULT_FIXTURE_TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    strict: true,
    allowImportingTsExtensions: true,
    skipLibCheck: true,
  },
});

/** A scanned file whose Schema is built by a function call, which type-checks but can't be read statically. */
export const UNRESOLVABLE_SCHEMA_FILE =
  "import { pvl } from '@pcvl/schema';\n\nconst makeUser = () => pvl.object({});\nexport const user = pvl.compile(makeUser());\n" as const;
