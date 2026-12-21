import { describe, expect, it } from 'vitest';
import { readRuntimeArguments } from '../../testing/schema.js';
import { emitArgument, emitFunctionCall } from './arguments.js';

describe('emitArgument', () => {
  // N/A: wrong types, `undefined` and `null`, because a method's argument is typed and read statically from the AST, which reads anything else as a Runtime Argument.
  // N/A: collections, special keys and objects, because a literal argument is a primitive and anything else is a Runtime Argument.

  it('writes a literal argument as a JavaScript literal', () => {
    expect(emitArgument(3)).toBe('3');
    expect(emitArgument(10n)).toBe('10n');
    expect(emitArgument('a')).toBe('"a"');
    expect(emitArgument(true)).toBe('true');
  });

  it('keeps -0, NaN and the infinities', () => {
    expect(emitArgument(-0)).toBe('-0');
    expect(emitArgument(Number.NaN)).toBe('NaN');
    expect(emitArgument(Number.POSITIVE_INFINITY)).toBe('Infinity');
    expect(emitArgument(Number.NEGATIVE_INFINITY)).toBe('-Infinity');
  });

  it('writes empty, non-ASCII and very long strings as string literals', () => {
    const long = 'é'.repeat(10_000);
    expect(emitArgument('')).toBe('""');
    expect(emitArgument('😀עברית')).toBe('"😀עברית"');
    expect(emitArgument(long)).toBe(`"${long}"`);
  });

  it('reads a Runtime Argument off the Compiled Schema instance, by its index', () => {
    const [first, second] = readRuntimeArguments();

    expect(emitArgument(first)).toBe('this.arg0');
    expect(emitArgument(second)).toBe('this.arg1');
  });
});

describe('emitFunctionCall', () => {
  // N/A: `undefined`, `null`, numbers, collections, special keys and objects as `value`, because it is an expression the compiler writes, a typed string.

  it('calls the Runtime Argument with no `this`, its value passed as never', () => {
    const [first, second] = readRuntimeArguments();

    expect(emitFunctionCall(first, 'field0')).toBe('this.arg0.call(undefined, field0 as never)');
    expect(emitFunctionCall(second, 'output2')).toBe('this.arg1.call(undefined, output2 as never)');
  });

  it('passes any expression as the value, an empty one included', () => {
    const [first] = readRuntimeArguments();

    expect(emitFunctionCall(first, 'input1["é"]')).toBe(
      'this.arg0.call(undefined, input1["é"] as never)',
    );
    expect(emitFunctionCall(first, '')).toBe('this.arg0.call(undefined,  as never)');
  });

  it('throws for a function that is no Runtime Argument, a bug in the compiler', () => {
    expect(() => emitFunctionCall(() => true, 'field0')).toThrow(
      'Expected a Runtime Argument, not () => true: a bug in the compiler.',
    );
  });
});
