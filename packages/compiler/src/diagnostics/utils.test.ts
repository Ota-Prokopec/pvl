import { describe, expect, it } from 'vitest';
import { Diagnostic } from './diagnostic.js';
import { DIAGNOSTIC_CODE, SEVERITY } from './enums.js';
import { isErrorInDiagnostics, promoteAllDiagnostics } from './utils.js';

const error = new Diagnostic({ code: DIAGNOSTIC_CODE.PARSE_FAILED, message: 'bad syntax' });
const warning = new Diagnostic({
  code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING,
  message: 'no export',
  file: '/repo/src/schemas/setup.ts',
});

describe('isErrorInDiagnostics', () => {
  it('is true when one diagnostic is an error', () => {
    expect(isErrorInDiagnostics([warning, error])).toBe(true);
  });

  it('is false when every diagnostic is a warning', () => {
    expect(isErrorInDiagnostics([warning, warning])).toBe(false);
  });

  it('is false for no diagnostic', () => {
    expect(isErrorInDiagnostics([])).toBe(false);
  });

  it('is true for a promoted warning', () => {
    expect(isErrorInDiagnostics([warning.promote()])).toBe(true);
  });

  it('reads a frozen array', () => {
    expect(isErrorInDiagnostics(Object.freeze([error]))).toBe(true);
  });

  // N/A: wrong types, `undefined` and `null`, because the array is typed and built by the compiler, never read from an untyped boundary.
  // N/A: numbers, strings, special keys and cyclic objects, because it takes only an array of Diagnostics.
});

describe('promoteAllDiagnostics', () => {
  it('returns every diagnostic as an error, in order, keeping its other fields', () => {
    expect(
      promoteAllDiagnostics([warning, error]).map((diagnostic) => ({ ...diagnostic })),
    ).toStrictEqual([
      {
        code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING,
        severity: SEVERITY.ERROR,
        message: 'no export',
        file: '/repo/src/schemas/setup.ts',
      },
      { code: DIAGNOSTIC_CODE.PARSE_FAILED, severity: SEVERITY.ERROR, message: 'bad syntax' },
    ]);
  });

  it('returns an empty array for no diagnostic', () => {
    expect(promoteAllDiagnostics([])).toEqual([]);
  });

  it('leaves the given diagnostics as they were', () => {
    promoteAllDiagnostics([warning]);
    expect(warning.severity).toBe(SEVERITY.WARNING);
  });

  it('promotes a frozen array into a new one', () => {
    const promoted = promoteAllDiagnostics(Object.freeze([warning]));
    expect(promoted.map(({ severity }) => severity)).toEqual([SEVERITY.ERROR]);
  });

  // N/A: wrong types, `undefined` and `null`, because the array is typed and built by the compiler, never read from an untyped boundary.
  // N/A: numbers, strings, special keys and cyclic objects, because it takes only an array of Diagnostics.
});
