import * as util from 'node:util';
import { describe, expect, it } from 'vitest';
import type { CompilationOutput } from '../compilation/types.js';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { collectingStream } from '../testing/streams.js';
import { CompileUi } from './compileUi.js';
import { report } from './report.js';

const error = new Diagnostic({
  code: DIAGNOSTIC_CODE.PARSE_FAILED,
  message: 'bad syntax',
  file: '/repo/src/schemas/user.ts',
});
const warning = new Diagnostic({ code: DIAGNOSTIC_CODE.DEFAULT_EXPORT, message: 'named' });

const output = (overrides: Partial<CompilationOutput>): CompilationOutput => ({
  diagnostics: [],
  settings: undefined,
  destination: '/repo/.pvl',
  written: true,
  ...overrides,
});

/** Reports `payload` in the mode `json` and `tty` pick, and returns what landed on each stream, escape codes stripped. */
const runReport = (
  payload: CompilationOutput,
  { json, tty }: { json: boolean; tty: boolean },
): { stdout: string; stderr: string } => {
  const stdout = collectingStream();
  const stderr = collectingStream();
  const ui = CompileUi.start(
    { json, tty, emit: true },
    { cwd: '/repo', stdout: stdout.stream, stderr: stderr.stream },
  );
  report({ payload, json, ui, stdout: stdout.stream, stderr: stderr.stream });
  return {
    stdout: util.stripVTControlCharacters(stdout.text()),
    stderr: util.stripVTControlCharacters(stderr.text()),
  };
};

describe('report', () => {
  describe('through the UI', () => {
    it('draws every diagnostic on stderr and closes the frame on stdout', () => {
      const { stdout, stderr } = runReport(
        output({ diagnostics: [error, warning], written: false }),
        {
          json: false,
          tty: true,
        },
      );

      expect(stderr).toMatch(/error PARSE_FAILED: bad syntax[\s\S]*warning DEFAULT_EXPORT: named/);
      expect(stdout).toContain('❌ 1 error, 1 warning. Nothing written');
    });

    it('closes the frame with where it wrote, and nothing on stderr', () => {
      const { stdout, stderr } = runReport(output({}), { json: false, tty: true });

      expect(stdout).toContain('📁 Written to .pvl');
      expect(stderr).toBe('');
    });
  });

  describe('as JSON', () => {
    it('prints the payload as one indented JSON document on stdout, and nothing on stderr', () => {
      const payload = output({ diagnostics: [error], written: false });

      const { stdout, stderr } = runReport(payload, { json: true, tty: true });

      expect(stdout).toBe(`${JSON.stringify(payload, null, 2)}\n`);
      expect(JSON.parse(stdout)).toStrictEqual({
        diagnostics: [
          {
            code: DIAGNOSTIC_CODE.PARSE_FAILED,
            severity: 'ERROR',
            message: 'bad syntax',
            file: '/repo/src/schemas/user.ts',
          },
        ],
        destination: '/repo/.pvl',
        written: false,
      });
      expect(stderr).toBe('');
    });

    it('prints an empty diagnostics list', () => {
      expect(JSON.parse(runReport(output({}), { json: true, tty: false }).stdout)).toMatchObject({
        diagnostics: [],
        written: true,
      });
    });

    it('keeps non-ASCII text, escaping nothing', () => {
      const payload = output({
        diagnostics: [
          new Diagnostic({ code: DIAGNOSTIC_CODE.NO_CONFIG, message: 'Chybí 📁 – חסר' }),
        ],
      });

      expect(runReport(payload, { json: true, tty: false }).stdout).toContain('Chybí 📁 – חסר');
    });
  });

  describe('as plain lines', () => {
    it('prints each diagnostic on stderr, then where it wrote on stdout', () => {
      const { stdout, stderr } = runReport(output({ diagnostics: [warning] }), {
        json: false,
        tty: false,
      });

      expect(stderr).toBe('warning DEFAULT_EXPORT: named\n');
      expect(stdout).toBe('Wrote /repo/.pvl\n');
    });

    it('prints nothing on stdout when nothing was written', () => {
      const { stdout, stderr } = runReport(
        output({ diagnostics: [error, warning], written: false }),
        {
          json: false,
          tty: false,
        },
      );

      expect(stderr).toBe(
        'error PARSE_FAILED: bad syntax (/repo/src/schemas/user.ts)\nwarning DEFAULT_EXPORT: named\n',
      );
      expect(stdout).toBe('');
    });

    it('prints nothing at all for a clean run that wrote nothing', () => {
      expect(runReport(output({ written: false }), { json: false, tty: false })).toStrictEqual({
        stdout: '',
        stderr: '',
      });
    });

    it('prints `undefined` for a written run without a destination, as it spells what it is given', () => {
      expect(
        runReport(output({ destination: undefined }), { json: false, tty: false }).stdout,
      ).toBe('Wrote undefined\n');
    });
  });

  // N/A: wrong types and `null`, because every argument is typed and built by the CLI.
  // N/A: numbers, special keys, cyclic and class-instance objects, because it reads only the payload's typed fields.
  // N/A: very long strings, because it writes each diagnostic's `toString()` whole, which Diagnostic's tests cover.
});
