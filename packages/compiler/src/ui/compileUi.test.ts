import * as util from 'node:util';
import { describe, expect, it, vi } from 'vitest';
import type { CompilationOutput } from '../compilation/types.js';
import { Diagnostic } from '../diagnostics/diagnostic.js';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { collectingStream } from '../testing/streams.js';
import { CompileUi } from './compileUi.js';

const CWD = '/repo' as const;
const RED = '\u001B[31m' as const;
const YELLOW = '\u001B[33m' as const;

const error = new Diagnostic({
  code: DIAGNOSTIC_CODE.PARSE_FAILED,
  message: 'bad syntax',
  file: '/repo/src/schemas/user.ts',
});
const warning = new Diagnostic({
  code: DIAGNOSTIC_CODE.FILE_EXPORTS_NOTHING,
  message: 'no export',
  file: '/repo/src/schemas/setup.ts',
});

type UiRun = {
  ui: CompileUi | undefined;
  /** What it wrote on stdout so far, its escape codes stripped. */
  stdout: () => string;
  /** What it wrote on stderr so far, its escape codes stripped. */
  stderr: () => string;
  /** What it wrote on stderr so far, as written. */
  rawStderr: () => string;
};

const startUi = (settings: Parameters<typeof CompileUi.start>[0]): UiRun => {
  const stdout = collectingStream();
  const stderr = collectingStream();
  return {
    ui: CompileUi.start(settings, { cwd: CWD, stdout: stdout.stream, stderr: stderr.stream }),
    stdout: () => util.stripVTControlCharacters(stdout.text()),
    stderr: () => util.stripVTControlCharacters(stderr.text()),
    rawStderr: stderr.text,
  };
};

/** The UI of an emitting run, failing the test when `start` returned none. */
const startEmittingUi = (emit = true): UiRun & { ui: CompileUi } => {
  const run = startUi({ json: false, tty: true, emit });
  if (run.ui === undefined) {
    throw new Error('Expected a UI');
  }
  return { ...run, ui: run.ui };
};

const output = (overrides: Partial<CompilationOutput>): CompilationOutput => ({
  diagnostics: [],
  settings: undefined,
  destination: '/repo/.pvl',
  written: true,
  ...overrides,
});

describe('CompileUi', () => {
  describe('start', () => {
    it('opens the frame on stdout, and nothing on stderr', () => {
      const { ui, stdout, stderr } = startUi({ json: false, tty: true, emit: true });

      expect(ui).toBeInstanceOf(CompileUi);
      expect(stdout()).toContain('pvl compile');
      expect(stderr()).toBe('');
    });

    it('returns no UI under json, and writes nothing', () => {
      const { ui, stdout } = startUi({ json: true, tty: true, emit: true });

      expect(ui).toBeUndefined();
      expect(stdout()).toBe('');
    });

    it('returns no UI under tty: false, and writes nothing', () => {
      const { ui, stdout } = startUi({ json: false, tty: false, emit: true });

      expect(ui).toBeUndefined();
      expect(stdout()).toBe('');
    });

    it('returns no UI under json with tty: false', () => {
      expect(startUi({ json: true, tty: false, emit: false }).ui).toBeUndefined();
    });

    // N/A: wrong types, `undefined` and `null`, because the settings are typed and resolved before the UI starts.
    // N/A: numbers, strings, collections, special keys and objects, because every setting it reads is a boolean.
  });

  describe('onProgress', () => {
    it('draws each phase on stdout, capitalised, in order', () => {
      const { ui, stdout } = startEmittingUi();

      ui.onProgress('scanning');
      ui.onProgress('compiling');
      ui.onProgress('writing');

      expect(stdout()).toMatch(/pvl compile[\s\S]*Scanning[\s\S]*Compiling[\s\S]*Writing/);
    });

    // N/A: wrong types, `undefined`, `null`, numbers, empty, non-ASCII and very long strings, because a phase is one of three literals `runCompilation` passes.
    // N/A: collections, special keys and objects, because it takes only a phase.
  });

  describe('drawDiagnostic', () => {
    it('draws an error on stderr, as its line, in red', () => {
      vi.stubEnv('FORCE_COLOR', '1');
      vi.stubEnv('NO_COLOR', undefined);
      const { ui, stdout, stderr, rawStderr } = startEmittingUi();
      const before = stdout();

      ui.drawDiagnostic(error);

      expect(stderr()).toContain('error PARSE_FAILED: bad syntax (/repo/src/schemas/user.ts)');
      expect(rawStderr()).toContain(RED);
      expect(stdout()).toBe(before);
    });

    it('draws a warning on stderr, in yellow', () => {
      vi.stubEnv('FORCE_COLOR', '1');
      vi.stubEnv('NO_COLOR', undefined);
      const { ui, stderr, rawStderr } = startEmittingUi();

      ui.drawDiagnostic(warning);

      expect(stderr()).toContain('warning FILE_EXPORTS_NOTHING: no export');
      expect(rawStderr()).toContain(YELLOW);
      expect(rawStderr()).not.toContain(RED);
    });

    it('draws a promoted warning as an error', () => {
      const { ui, stderr } = startEmittingUi();

      ui.drawDiagnostic(warning.promote());

      expect(stderr()).toContain('error FILE_EXPORTS_NOTHING: no export');
    });

    it("keeps a multi-line, non-ASCII message's lines", () => {
      const { ui, stderr } = startEmittingUi();

      ui.drawDiagnostic(
        new Diagnostic({ code: DIAGNOSTIC_CODE.INTERNAL_ERROR, message: 'pád 💥\n    at run' }),
      );

      expect(stderr()).toMatch(/error INTERNAL_ERROR: pád 💥\n.*at run/);
    });

    // N/A: wrong types, `undefined` and `null`, because a Diagnostic is typed and built by the compiler.
    // N/A: numbers, collections, special keys, cyclic, frozen and class-instance objects, because it takes only a Diagnostic, whose own tests cover its fields.
  });

  describe('finish', () => {
    it('says where it wrote, relative to cwd', () => {
      const { ui, stdout } = startEmittingUi();

      ui.finish(output({ destination: '/repo/out/schemas' }));

      expect(stdout()).toMatch(/📁 Written to out\/schemas\n/);
    });

    it('says `.` when it wrote into cwd itself', () => {
      const { ui, stdout } = startEmittingUi();

      ui.finish(output({ destination: CWD }));

      expect(stdout()).toMatch(/📁 Written to \.\n/);
    });

    it('spells a destination outside cwd from cwd', () => {
      const { ui, stdout } = startEmittingUi();

      ui.finish(output({ destination: '/elsewhere/.pvl' }));

      expect(stdout()).toContain('📁 Written to ../elsewhere/.pvl');
    });

    it('counts the warnings after where it wrote', () => {
      const { ui, stdout } = startEmittingUi();

      ui.finish(output({ diagnostics: [warning, warning] }));

      expect(stdout()).toContain('📁 Written to .pvl  (⚠️ 2 warnings)');
    });

    it('says nothing was written under --no-emit when no error fired', () => {
      const { ui, stdout } = startEmittingUi(false);

      ui.finish(output({ written: false }));

      expect(stdout()).toMatch(/✅ No errors\. Nothing written \(--no-emit\)\n/);
    });

    it('counts a warning under --no-emit', () => {
      const { ui, stdout } = startEmittingUi(false);

      ui.finish(output({ written: false, diagnostics: [warning] }));

      expect(stdout()).toContain('✅ No errors. Nothing written (--no-emit)  (⚠️ 1 warning)');
    });

    it('counts the errors and warnings when an error fired, under --no-emit too', () => {
      for (const emit of [true, false]) {
        const { ui, stdout } = startEmittingUi(emit);

        ui.finish(output({ written: false, diagnostics: [error, warning, error] }));

        expect(stdout()).toMatch(/❌ 2 errors, 1 warning\. Nothing written\n/);
      }
    });

    it('says nothing was written with no diagnostic and no write', () => {
      const { ui, stdout } = startEmittingUi();

      ui.finish(output({ written: false, destination: undefined }));

      expect(stdout()).toContain('❌ 0 errors, 0 warnings. Nothing written');
    });

    it('says nothing was written when written is true without a destination', () => {
      const { ui, stdout } = startEmittingUi();

      ui.finish(output({ written: true, destination: undefined }));

      expect(stdout()).toContain('❌ 0 errors, 0 warnings. Nothing written');
    });

    it('keeps a non-ASCII and a very long destination whole', () => {
      const long = 'a'.repeat(1000);
      const { ui, stdout } = startEmittingUi();

      ui.finish(output({ destination: `/repo/výstup📁/${long}` }));

      expect(stdout()).toContain(`📁 Written to výstup📁/${long}`);
    });

    it('draws nothing on stderr', () => {
      const { ui, stderr } = startEmittingUi();

      ui.finish(output({ diagnostics: [error], written: false }));

      expect(stderr()).toBe('');
    });

    // N/A: wrong types, `undefined` and `null`, because the payload is typed and built by `runCompilation` or the CLI.
    // N/A: numbers, special keys, cyclic and class-instance objects, because it reads only the payload's typed fields.
  });
});
