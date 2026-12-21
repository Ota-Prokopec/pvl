import { describe, expect, it } from 'vitest';
import { composeBlock, indentContinuationLines, indentLines, js } from './js.js';

describe('js', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because a tagged template's slots are typed strings written by the compiler.

  it('fills its slots and keeps the text as written', () => {
    expect(js`typeof ${'field0'} !== "string"`).toBe('typeof field0 !== "string"');
  });

  it('strips the indentation its lines share and trims the surrounding whitespace', () => {
    expect(js`
      if (ok) {
        run();
      }
    `).toBe('if (ok) {\n  run();\n}');
  });

  it('keeps backslashes, so an escape in emitted code survives', () => {
    expect(js`"a\nb" + /\d/`).toBe(String.raw`"a\nb" + /\d/`);
  });

  it('gives an empty template an empty string', () => {
    expect(js``).toBe('');
    expect(js`${''}`).toBe('');
  });

  it('keeps non-ASCII and very long slots whole', () => {
    const long = 'a'.repeat(10_000);
    expect(js`"${'é😀עברית'}" + "${long}"`).toBe(`"é😀עברית" + "${long}"`);
  });
});

describe('indentLines', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because both parameters are typed strings written by the compiler.

  it('indents every line', () => {
    expect(indentLines('run();\nstop();', '  ')).toBe('  run();\n  stop();');
  });

  it('leaves an empty line empty, so no line ends in whitespace', () => {
    expect(indentLines('run();\n\nstop();', '  ')).toBe('  run();\n\n  stop();');
  });

  it('leaves empty text empty', () => {
    expect(indentLines('', '  ')).toBe('');
  });

  it('leaves the text as it is with an empty indentation', () => {
    expect(indentLines('run();\n  stop();', '')).toBe('run();\n  stop();');
  });

  it('indents a line of whitespace alone, which is not empty', () => {
    expect(indentLines(' ', '  ')).toBe('   ');
  });

  it('indents non-ASCII and very long lines like any other', () => {
    const long = 'x'.repeat(10_000);
    expect(indentLines(`é😀\n${long}`, '\t')).toBe(`\té😀\n\t${long}`);
  });
});

describe('composeBlock', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because `head` and `body` are typed strings written by the compiler.

  it('wraps the body in braces after the head, indented one level', () => {
    expect(composeBlock({ head: 'if (ok)', body: 'run();' })).toBe('if (ok) {\n  run();\n}');
  });

  it('keeps a multi-line body indented beneath the head, its empty lines empty', () => {
    expect(composeBlock({ head: 'if (ok)', body: 'if (a) {\n  run();\n}\n\nstop();' })).toBe(
      'if (ok) {\n  if (a) {\n    run();\n  }\n\n  stop();\n}',
    );
  });

  it('writes an empty line between the braces for an empty body', () => {
    expect(composeBlock({ head: 'try', body: '' })).toBe('try {\n\n}');
  });

  it('writes the braces alone after an empty head', () => {
    expect(composeBlock({ head: '', body: 'run();' })).toBe(' {\n  run();\n}');
  });

  it('keeps non-ASCII and very long statements whole', () => {
    const long = `x = "${'é'.repeat(5000)}";`;
    expect(composeBlock({ head: 'if (ok)', body: long })).toBe(`if (ok) {\n  ${long}\n}`);
  });
});

describe('indentContinuationLines', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because both parameters are typed strings written by the compiler.

  it('indents every line after the first', () => {
    expect(indentContinuationLines('class A {\n  m() {}\n}', '    ')).toBe(
      'class A {\n      m() {}\n    }',
    );
  });

  it('leaves a one-line text as it is', () => {
    expect(indentContinuationLines('a', '    ')).toBe('a');
  });

  it('leaves empty text empty', () => {
    expect(indentContinuationLines('', '    ')).toBe('');
  });

  it('leaves an empty continuation line empty', () => {
    expect(indentContinuationLines('a\n\nb', '  ')).toBe('a\n\n  b');
  });

  it('leaves a text that only ends in a line break as it is', () => {
    expect(indentContinuationLines('a\n', '  ')).toBe('a\n');
  });

  it('indents a continuation after an empty first line', () => {
    expect(indentContinuationLines('\nb', '  ')).toBe('\n  b');
  });

  it('indents non-ASCII and very long continuation lines like any other', () => {
    const long = 'é'.repeat(10_000);
    expect(indentContinuationLines(`a\n${long}`, '  ')).toBe(`a\n  ${long}`);
  });
});
