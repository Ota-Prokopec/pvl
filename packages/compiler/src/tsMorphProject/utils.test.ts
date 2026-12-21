import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import { createTemporaryDirectory } from '../testing/temporaryDirectory.js';
import { createTsConfigUnreadablePayload, isSolutionStyleTsConfig } from './utils.js';

/** Whether the tsconfig holding `text` is solution-style. */
const isSolutionStyle = async (text: string): Promise<boolean> => {
  const directory = await createTemporaryDirectory({ 'tsconfig.json': text });
  return isSolutionStyleTsConfig(path.join(directory, 'tsconfig.json'));
};

describe('createTsConfigUnreadablePayload', () => {
  it('is no project and one TSCONFIG_UNREADABLE error on the tsconfig, giving the reason', () => {
    const { tsMorphProject, diagnostics } = createTsConfigUnreadablePayload(
      '/repo/tsconfig.json',
      "Cannot read file '/repo/missing.json'.",
    );
    expect(tsMorphProject).toBeUndefined();
    expect(diagnostics.map((diagnostic) => ({ ...diagnostic }))).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.TSCONFIG_UNREADABLE,
        severity: SEVERITY.ERROR,
        message:
          "The scanned files can't be read or type-checked under this tsconfig: Cannot read file '/repo/missing.json'.",
        file: '/repo/tsconfig.json',
      },
    ]);
  });

  it('writes an empty reason as it is', () => {
    expect(createTsConfigUnreadablePayload('/repo/tsconfig.json', '').diagnostics[0]?.message).toBe(
      "The scanned files can't be read or type-checked under this tsconfig: ",
    );
  });

  it('writes non-ASCII and very long paths and reasons as they are', () => {
    const reason = `Soubor nelze přečíst 📁 ${'x'.repeat(10_000)}`;
    const [diagnostic] = createTsConfigUnreadablePayload(
      '/repo/složka/tsconfig.json',
      reason,
    ).diagnostics;
    expect(diagnostic?.message.endsWith(reason)).toBe(true);
    expect(diagnostic?.file).toBe('/repo/složka/tsconfig.json');
  });

  // N/A: wrong types, `undefined` and `null`, because both parameters are typed `string`: a path and a TypeScript or Node message.
  // N/A: numbers, object keys, collections, cyclic, frozen and class-instance values, because it takes two strings.
});

describe('isSolutionStyleTsConfig', () => {
  it('is true for an empty `files` with `references`', async () => {
    expect(
      await isSolutionStyle('{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }'),
    ).toBe(true);
  });

  it('reads JSON with comments and trailing commas, as TypeScript does', async () => {
    expect(
      await isSolutionStyle(
        '// solution\n{ "files": [], /* refs */ "references": [{ "path": "./a.json" },], }',
      ),
    ).toBe(true);
  });

  it('is false for a tsconfig that compiles files', async () => {
    expect(await isSolutionStyle('{ "compilerOptions": { "strict": true } }')).toBe(false);
  });

  it('is false for references beside files it compiles', async () => {
    expect(
      await isSolutionStyle('{ "files": ["a.ts"], "references": [{ "path": "./b.json" }] }'),
    ).toBe(false);
  });

  it('is false for an empty `files` without references, or with none listed', async () => {
    expect(await isSolutionStyle('{ "files": [] }')).toBe(false);
    expect(await isSolutionStyle('{ "files": [], "references": [] }')).toBe(false);
  });

  it('is false for references without `files`, which compiles what `include` finds', async () => {
    expect(await isSolutionStyle('{ "references": [{ "path": "./b.json" }] }')).toBe(false);
  });

  it('is false when `files` or `references` is no array', async () => {
    expect(await isSolutionStyle('{ "files": {}, "references": [{ "path": "./b.json" }] }')).toBe(
      false,
    );
    expect(await isSolutionStyle('{ "files": [], "references": { "0": { "path": "./b" } } }')).toBe(
      false,
    );
    expect(await isSolutionStyle('{ "files": null, "references": null }')).toBe(false);
    expect(await isSolutionStyle('{ "files": "", "references": "x" }')).toBe(false);
  });

  it('is false for JSON that holds no object', async () => {
    expect(await isSolutionStyle('null')).toBe(false);
    expect(await isSolutionStyle('[]')).toBe(false);
    expect(await isSolutionStyle('0')).toBe(false);
    expect(await isSolutionStyle('"files"')).toBe(false);
  });

  it('is false for an empty object and an empty file', async () => {
    expect(await isSolutionStyle('{}')).toBe(false);
    expect(await isSolutionStyle('')).toBe(false);
  });

  it('is false for a missing file', async () => {
    const directory = await createTemporaryDirectory();
    expect(isSolutionStyleTsConfig(path.join(directory, 'tsconfig.json'))).toBe(false);
  });

  it('reads `files` and `references` inherited through a `__proto__` key as set', async () => {
    // Reported, not fixed: TypeScript's parser makes `__proto__` the prototype and `in` reads
    // through it, while TypeScript itself reads only own keys, so this tsconfig isn't solution-style.
    expect(
      await isSolutionStyle('{ "__proto__": { "files": [], "references": [{ "path": "./b" }] } }'),
    ).toBe(true);
  });

  it('ignores `constructor` and numeric keys', async () => {
    expect(
      await isSolutionStyle(
        '{ "constructor": 1, "0": 1, "files": [], "references": [{ "path": "./b" }] }',
      ),
    ).toBe(true);
  });

  it('reads non-ASCII and very long reference paths', async () => {
    expect(
      await isSolutionStyle(
        `{ "files": [], "references": [{ "path": "./složka/📁/${'a'.repeat(10_000)}.json" }] }`,
      ),
    ).toBe(true);
  });

  // N/A: wrong types, `undefined` and `null` as the path, because it is typed `string`, the tsconfig path that already parsed.
  // N/A: NaN, ±Infinity and -0, because JSON holds none and only array lengths are read.
  // N/A: cyclic, frozen and class-instance values, because the config is fresh JSON TypeScript parsed.
});
