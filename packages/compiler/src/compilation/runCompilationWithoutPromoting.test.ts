import { describe, expect, it } from 'vitest';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE, SEVERITY } from '../diagnostics/enums.js';
import { CLEAN_FILE } from '../testing/consts.js';
import { codesAndSeverities, resolveProject } from '../testing/project.js';
import { existsIn } from '../testing/temporaryDirectory.js';
import {
  isRunStoppedBy,
  runCompilationWithoutPromoting,
} from './runCompilationWithoutPromoting.js';

const error = new Diagnostic({ code: DIAGNOSTIC_CODE.PARSE_FAILED, message: 'bad syntax' });
const warning = new Diagnostic({
  code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING,
  message: 'no export',
});

describe('isRunStoppedBy', () => {
  it('stops on an error, strict or not', () => {
    expect(isRunStoppedBy([warning, error], false)).toBe(true);
    expect(isRunStoppedBy([error], true)).toBe(true);
  });

  it('lets warnings alone through, unless strict', () => {
    expect(isRunStoppedBy([warning, warning], false)).toBe(false);
    expect(isRunStoppedBy([warning], true)).toBe(true);
  });

  it('lets no diagnostic through, strict or not', () => {
    expect(isRunStoppedBy([], false)).toBe(false);
    expect(isRunStoppedBy([], true)).toBe(false);
  });

  it('reads a frozen array', () => {
    expect(isRunStoppedBy(Object.freeze([warning]), true)).toBe(true);
  });

  // N/A: wrong types, `undefined` and `null`, because both parameters are typed and built by the compiler.
  // N/A: numbers, strings, special keys and cyclic objects, because it takes only Diagnostics and a boolean.
});

describe('runCompilationWithoutPromoting', () => {
  it('writes despite a warning when not strict', async () => {
    const config = await resolveProject({
      'src/schemas/user.ts': CLEAN_FILE,
      'src/schemas/setup.ts': 'const internal = 1;\n',
    });

    const { diagnostics, written } = await runCompilationWithoutPromoting(config);

    expect(codesAndSeverities(diagnostics)).toEqual([
      { code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING, severity: SEVERITY.WARNING },
    ]);
    expect(written).toBe(true);
  });

  it('under strict, stops on a warning but leaves it a warning', async () => {
    const config = await resolveProject(
      { 'src/schemas/user.ts': CLEAN_FILE, 'src/schemas/setup.ts': 'const internal = 1;\n' },
      { strict: true },
    );

    const { diagnostics, written } = await runCompilationWithoutPromoting(config);

    expect(codesAndSeverities(diagnostics)).toEqual([
      { code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING, severity: SEVERITY.WARNING },
    ]);
    expect(written).toBe(false);
    expect(await existsIn(config.baseDirectory, '.pvl')).toBe(false);
  });

  it('runs without a UI and reports no diagnostic for a clean run', async () => {
    const config = await resolveProject({ 'src/schemas/user.ts': CLEAN_FILE });

    expect(await runCompilationWithoutPromoting(config)).toMatchObject({
      diagnostics: [],
      written: true,
    });
  });
});
