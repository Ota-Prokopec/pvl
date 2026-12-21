import { describe, expect, it } from 'vitest';
import { Frame } from '../../frame/frame.js';
import type { EmittedPostModifierStep } from '../types/schemaParts.js';
import { readRuntimeArguments, readSchema } from '../../testing/schema.js';
import { defaultModifier, nullable, optional, refine, transform } from './sharedModifiers.js';

// A Shared Modifier reads no Schema, so its input types the Schema `never`.
const SCHEMA = readSchema('pvl.string()') as never;
const FIELD = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });
const OUTPUT = Frame.createNestedCheckingTarget({ value: 'output2', path: '[...path1, "name"]' });

/** The check a post-modifier's step holds, or `undefined` for a transform. */
const checkOf = (step: EmittedPostModifierStep): string | undefined =>
  'check' in step ? step.check : undefined;

/** What every method is handed besides its arguments: a field's value, read where its Schema is checked. */
const INPUT = { schema: SCHEMA, target: FIELD, schemaTarget: FIELD, compositeLocals: undefined };

describe('optional', () => {
  // N/A: wrong types, `undefined`, `null`, numbers, collections, special keys and objects, because `.optional()` takes no argument and its target is built by the Frame.

  it('short-circuits on undefined', () => {
    expect(optional({ ...INPUT, args: [] })).toStrictEqual({
      shortCircuitCondition: 'field0 === undefined',
    });
  });

  it('reads the value at the root', () => {
    expect(optional({ ...INPUT, target: Frame.rootCheckingTarget, args: [] })).toStrictEqual({
      shortCircuitCondition: 'value === undefined',
    });
  });
});

describe('nullable', () => {
  // N/A: wrong types, `undefined`, `null`, numbers, collections, special keys and objects, because `.nullable()` takes no argument and its target is built by the Frame.

  it('short-circuits on null', () => {
    expect(nullable({ ...INPUT, args: [] })).toStrictEqual({
      shortCircuitCondition: 'field0 === null',
    });
  });
});

describe('defaultModifier', () => {
  // N/A: numbers, strings, collections, special keys and objects as the default, because the reader always holds it as a Runtime Argument, evaluated where it is written.

  it('replaces undefined with its Runtime Argument', () => {
    const [value] = readRuntimeArguments();

    expect(defaultModifier({ ...INPUT, args: [value] })).toStrictEqual({
      coercion: 'if (field0 === undefined) {\n  field0 = this.arg0;\n}',
    });
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a literal', 3],
  ])('throws for %s, which is no Runtime Argument, a bug in the compiler', (_label, value) => {
    expect(() => defaultModifier({ ...INPUT, args: [value as never] })).toThrow(
      `Expected a Runtime Argument, not ${String(value)}: a bug in the compiler.`,
    );
  });
});

describe('refine', () => {
  // N/A: numbers, strings, collections, special keys and objects as the predicate, because the reader always holds a function argument as a Runtime Argument.

  it('reports CUSTOM with the default message when its predicate fails', () => {
    const [predicate] = readRuntimeArguments();

    expect(refine({ ...INPUT, args: [predicate] })).toStrictEqual({
      check:
        'if (!this.arg0.call(undefined, field0 as never)) {\n  issues.push({ code: "CUSTOM", message: "Invalid type", path: [...path1, "name"] });\n}',
    });
  });

  it('reports its static message', () => {
    const [predicate] = readRuntimeArguments();

    expect(checkOf(refine({ ...INPUT, args: [predicate, { message: 'Nope ✋' }] }))).toContain(
      'message: "Nope ✋"',
    );
  });

  it('reads its message off a Runtime Argument', () => {
    const [predicate, options] = readRuntimeArguments();

    expect(checkOf(refine({ ...INPUT, args: [predicate, options] }))).toContain(
      'message: (this.arg1?.message ?? "Invalid type") || "Invalid type"',
    );
  });

  it('checks a composite’s output, at its target', () => {
    const [predicate] = readRuntimeArguments();

    expect(checkOf(refine({ ...INPUT, target: OUTPUT, args: [predicate] }))).toContain(
      'if (!this.arg0.call(undefined, output2 as never))',
    );
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
  ])('throws for %s as its predicate, a bug in the compiler', (_label, predicate) => {
    expect(() => refine({ ...INPUT, args: [predicate as never] })).toThrow(
      `Expected a Runtime Argument, not ${String(predicate)}: a bug in the compiler.`,
    );
  });
});

describe('transform', () => {
  // N/A: numbers, strings, collections, special keys and objects as the function, because the reader always holds a function argument as a Runtime Argument.

  it('replaces the value with what its function returns', () => {
    const [fn] = readRuntimeArguments();

    expect(transform({ ...INPUT, args: [fn] })).toStrictEqual({
      transform: 'field0 = this.arg0.call(undefined, field0 as never);',
    });
  });

  it('replaces the Schema’s own value, not a composite’s output', () => {
    const [fn] = readRuntimeArguments();

    expect(transform({ ...INPUT, target: OUTPUT, args: [fn] })).toStrictEqual({
      transform: 'field0 = this.arg0.call(undefined, field0 as never);',
    });
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
  ])('throws for %s as its function, a bug in the compiler', (_label, fn) => {
    expect(() => transform({ ...INPUT, args: [fn as never] })).toThrow(
      `Expected a Runtime Argument, not ${String(fn)}: a bug in the compiler.`,
    );
  });
});
