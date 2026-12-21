import * as vm from 'node:vm';
import {
  coerceToBigint,
  coerceToBoolean,
  coerceToDate,
  coerceToNumber,
  coerceToString,
} from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
import { SAMPLES } from '../../testing/samples.js';
import {
  emitCoerceToBigint,
  emitCoerceToBoolean,
  emitCoerceToDate,
  emitCoerceToNumber,
  emitCoerceToString,
} from './coercions.js';

/** What a coercion gives: its value, a Date as its time, or the name of the error it throws. */
type Outcome = { value: unknown } | { date: number } | { throws: string };

const outcomeOf = (run: () => unknown): Outcome => {
  try {
    const value = run();
    return value instanceof Date ? { date: value.getTime() } : { value };
  } catch (error) {
    return { throws: error instanceof Error ? error.name : String(error) };
  }
};

/** What the emitted `coercion` of a local named `value` leaves in it, run in this realm. */
const runEmitted = (coercion: string, input: unknown): Outcome => {
  const coerce = vm.runInThisContext(`(value) => {\n${coercion}\nreturn value;\n}`) as (
    value: unknown,
  ) => unknown;
  return outcomeOf(() => coerce(input));
};

/** The checklist's samples, plus the strings and numbers a coercion reads differently. */
const INPUTS: ReadonlyArray<readonly [string, unknown]> = [
  ...SAMPLES,
  ['an integer', 12],
  ['0n', 0n],
  ['a blank string', ' '],
  ['a numeric string', '12'],
  ['a decimal string', '12.5'],
  ['a hexadecimal string', '0x1f'],
  ['an exponent string', '1e3'],
  ['a date string', '2024-01-02'],
  ['a very long numeric string', '9'.repeat(10_000)],
];

describe.each([
  {
    name: 'emitCoerceToString',
    emit: emitCoerceToString,
    reference: coerceToString,
    text: 'field0 = String(field0);',
  },
  {
    name: 'emitCoerceToNumber',
    emit: emitCoerceToNumber,
    reference: coerceToNumber,
    text: 'if (typeof field0 === "string" || typeof field0 === "boolean") {\n  field0 = Number(field0);\n}',
  },
  {
    name: 'emitCoerceToBoolean',
    emit: emitCoerceToBoolean,
    reference: coerceToBoolean,
    text: 'if (typeof field0 === "string" || typeof field0 === "number" || typeof field0 === "bigint") {\n  field0 = Boolean(field0);\n}',
  },
  {
    name: 'emitCoerceToBigint',
    emit: emitCoerceToBigint,
    reference: coerceToBigint,
    text: 'if (typeof field0 === "string" || typeof field0 === "number") {\n  try {\n    field0 = BigInt(field0);\n  } catch {\n    // Not a bigint: the base check rejects the value as it is.\n  }\n}',
  },
  {
    name: 'emitCoerceToDate',
    emit: emitCoerceToDate,
    reference: coerceToDate,
    text: 'if (typeof field0 === "string" || typeof field0 === "number") {\n  field0 = new Date(field0);\n}',
  },
])('$name', ({ emit, reference, text }) => {
  // N/A: wrong types, `undefined`, `null`, numbers, collections, special keys and objects as the local's name, because it is a typed string from `Scope`; the values the local holds are covered below.

  it('replaces the value held in the local it is given', () => {
    expect(emit('field0')).toBe(text);
  });

  it('names the local it is given wherever it reads or writes it', () => {
    expect(emit('element12')).toBe(text.replaceAll('field0', 'element12'));
  });

  it.each(INPUTS)('converts %s as @pcvl/schema does', (_label, input) => {
    expect(runEmitted(emit('value'), input)).toStrictEqual(outcomeOf(() => reference(input)));
  });
});
