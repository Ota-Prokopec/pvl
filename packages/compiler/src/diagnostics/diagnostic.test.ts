import { describe, expect, it } from 'vitest';
import { Diagnostic } from './diagnostic.js';
import { DIAGNOSTIC_CODE, SEVERITY } from './enums.js';

const FILE = '/repo/src/schemas/user.ts' as const;

describe('Diagnostic', () => {
  describe('constructor', () => {
    it("takes an error code's own severity", () => {
      expect({
        ...new Diagnostic({ code: DIAGNOSTIC_CODE.NO_CONFIG, message: 'none', file: FILE }),
      }).toStrictEqual({
        code: DIAGNOSTIC_CODE.NO_CONFIG,
        severity: SEVERITY.ERROR,
        message: 'none',
        file: FILE,
      });
    });

    it("takes a warning code's own severity", () => {
      expect(
        new Diagnostic({ code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING, message: 'none' }).severity,
      ).toBe(SEVERITY.WARNING);
    });

    it("lets a given severity win over the code's own", () => {
      expect(
        new Diagnostic({
          code: DIAGNOSTIC_CODE.SYMLINK_SKIPPED,
          message: 'skipped',
          severity: SEVERITY.ERROR,
        }).severity,
      ).toBe(SEVERITY.ERROR);
      expect(
        new Diagnostic({
          code: DIAGNOSTIC_CODE.PARSE_FAILED,
          message: 'bad syntax',
          severity: SEVERITY.WARNING,
        }).severity,
      ).toBe(SEVERITY.WARNING);
    });

    it('has no `file` key without a file, nor with `file: undefined`', () => {
      expect(
        Object.keys(new Diagnostic({ code: DIAGNOSTIC_CODE.NO_CONFIG, message: 'none' })),
      ).not.toContain('file');
      expect(
        Object.keys(
          new Diagnostic({ code: DIAGNOSTIC_CODE.NO_CONFIG, message: 'none', file: undefined }),
        ),
      ).not.toContain('file');
    });

    it('keeps an empty message and an empty file', () => {
      expect({
        ...new Diagnostic({ code: DIAGNOSTIC_CODE.NO_CONFIG, message: '', file: '' }),
      }).toStrictEqual({
        code: DIAGNOSTIC_CODE.NO_CONFIG,
        severity: SEVERITY.ERROR,
        message: '',
        file: '',
      });
    });

    it('keeps a non-ASCII and a very long message whole', () => {
      const long = 'x'.repeat(10_000);
      expect(
        new Diagnostic({ code: DIAGNOSTIC_CODE.NO_CONFIG, message: 'Chybí 📁 – חסר' }).message,
      ).toBe('Chybí 📁 – חסר');
      expect(new Diagnostic({ code: DIAGNOSTIC_CODE.NO_CONFIG, message: long }).message).toBe(long);
    });

    // N/A: wrong types, `undefined` and `null` for `code` and `message`, because the options are typed and every caller is the compiler's own code.
    // N/A: numbers, collections, special keys, cyclic, frozen and class-instance objects, because each option is a string or a code.
  });

  describe('isError', () => {
    it('is true for an error', () => {
      expect(new Diagnostic({ code: DIAGNOSTIC_CODE.PARSE_FAILED, message: 'x' }).isError()).toBe(
        true,
      );
    });

    it('is false for a warning', () => {
      expect(new Diagnostic({ code: DIAGNOSTIC_CODE.DEFAULT_EXPORT, message: 'x' }).isError()).toBe(
        false,
      );
    });

    it('follows a given severity over the code', () => {
      expect(
        new Diagnostic({
          code: DIAGNOSTIC_CODE.PARSE_FAILED,
          message: 'x',
          severity: SEVERITY.WARNING,
        }).isError(),
      ).toBe(false);
    });

    // N/A: wrong types, `undefined`, `null`, numbers, strings, collections, special keys and objects, because it takes no argument.
  });

  describe('promote', () => {
    it('returns a copy as an error, keeping code, message and file', () => {
      const warning = new Diagnostic({
        code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
        message: 'copied',
        file: FILE,
      });
      const promoted = warning.promote();
      expect(promoted).toBeInstanceOf(Diagnostic);
      expect({ ...promoted }).toStrictEqual({
        code: DIAGNOSTIC_CODE.SIDE_EFFECT_COPIED,
        severity: SEVERITY.ERROR,
        message: 'copied',
        file: FILE,
      });
      expect(promoted).not.toBe(warning);
      expect(warning.severity).toBe(SEVERITY.WARNING);
    });

    it('keeps an error an error, so promoting twice changes nothing', () => {
      const error = new Diagnostic({ code: DIAGNOSTIC_CODE.NO_CONFIG, message: 'none' });
      expect({ ...error.promote().promote() }).toStrictEqual({ ...error });
    });

    it('adds no `file` key to a diagnostic without one', () => {
      expect(
        Object.keys(
          new Diagnostic({ code: DIAGNOSTIC_CODE.DEFAULT_EXPORT, message: 'x' }).promote(),
        ),
      ).not.toContain('file');
    });

    // N/A: wrong types, `undefined`, `null`, numbers, strings, collections, special keys and objects, because it takes no argument.
  });

  describe('toString', () => {
    it('prints the severity in lower case, the code, the message and the file, on one line', () => {
      expect(
        new Diagnostic({
          code: DIAGNOSTIC_CODE.PARSE_FAILED,
          message: 'bad syntax',
          file: FILE,
        }).toString(),
      ).toBe(`error PARSE_FAILED: bad syntax (${FILE})\n`);
    });

    it('leaves the file out when there is none', () => {
      expect(
        new Diagnostic({
          code: DIAGNOSTIC_CODE.DEFAULT_EXPORT,
          message: 'named instead',
        }).toString(),
      ).toBe('warning DEFAULT_EXPORT: named instead\n');
    });

    it('prints an empty message and an empty file as they are', () => {
      expect(
        new Diagnostic({ code: DIAGNOSTIC_CODE.NO_CONFIG, message: '', file: '' }).toString(),
      ).toBe('error NO_CONFIG:  ()\n');
    });

    it('keeps a multi-line, non-ASCII message as written', () => {
      expect(
        new Diagnostic({
          code: DIAGNOSTIC_CODE.INTERNAL_ERROR,
          message: 'pád 💥\n    at x',
        }).toString(),
      ).toBe('error INTERNAL_ERROR: pád 💥\n    at x\n');
    });

    // N/A: wrong types, `undefined`, `null`, numbers, collections, special keys and objects, because it takes no argument.
  });
});
