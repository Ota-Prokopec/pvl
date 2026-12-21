import { describe, expect, it } from 'vitest';
import type { SchemaModifierCall } from '../schemas/types/modifierCall.js';
import { UNDEFINEDNESS } from './enums.js';
import { widenBy, widenInputType, widenOutputType } from './spelledType.js';
import type { SpelledType } from './types.js';

const STRING: SpelledType = { text: 'string', undefinedness: UNDEFINEDNESS.NEVER };

/** A call of the method `name`, with no arguments. */
const call = (name: string): SchemaModifierCall => ({ name, args: [], location: 'line 1' });

describe('widenBy', () => {
  it('adds `| undefined` for a call it names, and then admits undefined', () => {
    expect(widenBy(['optional'], STRING, [call('optional')])).toStrictEqual({
      text: 'string | undefined',
      undefinedness: UNDEFINEDNESS.ALWAYS,
    });
  });

  it('adds `| null` for `.nullable()`, keeping the undefinedness', () => {
    expect(widenBy(['optional'], STRING, [call('nullable')])).toStrictEqual({
      text: 'string | null',
      undefinedness: UNDEFINEDNESS.NEVER,
    });
  });

  it('widens in chain order, once per call', () => {
    expect(
      widenBy(['optional'], STRING, [call('nullable'), call('optional'), call('nullable')]),
    ).toStrictEqual({
      text: 'string | null | undefined | null',
      undefinedness: UNDEFINEDNESS.ALWAYS,
    });
  });

  it('keeps a CONDITIONAL undefinedness until a named call makes it ALWAYS', () => {
    const transformed: SpelledType = {
      text: 'TArg0Output',
      undefinedness: UNDEFINEDNESS.CONDITIONAL,
    };
    expect(widenBy(['optional'], transformed, [call('nullable')]).undefinedness).toBe(
      UNDEFINEDNESS.CONDITIONAL,
    );
    expect(widenBy(['optional'], transformed, [call('optional')]).undefinedness).toBe(
      UNDEFINEDNESS.ALWAYS,
    );
  });

  it('leaves the type as it is for calls it neither names nor reads as `.nullable()`', () => {
    expect(widenBy(['optional'], STRING, [call('min'), call('default')])).toBe(STRING);
  });

  it('leaves the type as it is with no calls, or no names', () => {
    expect(widenBy(['optional'], STRING, [])).toBe(STRING);
    expect(widenBy([], STRING, [call('optional')])).toBe(STRING);
  });

  it('reads `nullable` among the names as an undefined-adding name first', () => {
    expect(widenBy(['nullable'], STRING, [call('nullable')])).toStrictEqual({
      text: 'string | undefined',
      undefinedness: UNDEFINEDNESS.ALWAYS,
    });
  });

  it('matches a call by its exact name only', () => {
    expect(widenBy(['optional'], STRING, [call('Optional'), call('optional ')])).toBe(STRING);
  });

  it('ignores calls named `__proto__`, `constructor` or `0`', () => {
    expect(widenBy(['optional'], STRING, [call('__proto__'), call('constructor'), call('0')])).toBe(
      STRING,
    );
  });

  it('appends to an empty, non-ASCII or very long type text as written', () => {
    expect(
      widenBy([], { text: '', undefinedness: UNDEFINEDNESS.NEVER }, [call('nullable')]).text,
    ).toBe(' | null');
    const long = `'${'é📁'.repeat(5_000)}'`;
    expect(
      widenBy(['optional'], { text: long, undefinedness: UNDEFINEDNESS.NEVER }, [call('optional')])
        .text,
    ).toBe(`${long} | undefined`);
  });

  it('never changes a frozen type it is given', () => {
    const frozen = Object.freeze({ ...STRING });
    expect(widenBy(['optional'], frozen, [call('optional')]).text).toBe('string | undefined');
    expect(frozen).toStrictEqual(STRING);
  });

  // N/A: wrong types, `undefined` and `null`, because types and calls are built by the compiler, never read from input.
  // N/A: numbers, because nothing numeric is read.
  // N/A: cyclic and class-instance values, because a SpelledType and a call are plain data the compiler builds.
});

describe('widenOutputType', () => {
  it('adds `| undefined` for `.optional()` and `| null` for `.nullable()`, in chain order', () => {
    expect(widenOutputType(STRING, [call('nullable'), call('optional')])).toStrictEqual({
      text: 'string | null | undefined',
      undefinedness: UNDEFINEDNESS.ALWAYS,
    });
  });

  it('leaves a `.default()` out, as the Output never holds undefined for it', () => {
    expect(widenOutputType(STRING, [call('default')])).toBe(STRING);
  });

  it('leaves the type as it is for validating calls and for none', () => {
    expect(widenOutputType(STRING, [call('min')])).toBe(STRING);
    expect(widenOutputType(STRING, [])).toBe(STRING);
  });

  // N/A: the rest of the wrong-values checklist, because it only fixes `widenBy`'s names, which `widenBy`'s cases walk.
});

describe('widenInputType', () => {
  it('adds `| undefined` for `.default()`, which accepts it', () => {
    expect(widenInputType(STRING, [call('default')])).toStrictEqual({
      text: 'string | undefined',
      undefinedness: UNDEFINEDNESS.ALWAYS,
    });
  });

  it('widens for `.optional()` and `.nullable()` as an Output does', () => {
    expect(widenInputType(STRING, [call('optional'), call('nullable')])).toStrictEqual({
      text: 'string | undefined | null',
      undefinedness: UNDEFINEDNESS.ALWAYS,
    });
  });

  it('leaves the type as it is for validating calls and for none', () => {
    expect(widenInputType(STRING, [call('min')])).toBe(STRING);
    expect(widenInputType(STRING, [])).toBe(STRING);
  });

  // N/A: the rest of the wrong-values checklist, because it only fixes `widenBy`'s names, which `widenBy`'s cases walk.
});
