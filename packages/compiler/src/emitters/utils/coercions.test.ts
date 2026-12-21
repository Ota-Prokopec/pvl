import * as vm from 'node:vm';
import {
  coerceToBigint,
  coerceToBoolean,
  coerceToDate,
  coerceToNumber,
  coerceToString,
} from '@pcvl/schema';
import { describe, expect, it } from 'vitest';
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

class Point {
  public readonly x = 1;
}

const cyclic: Record<string, unknown> = {};
cyclic.self = cyclic;

/** The wrong values of TESTS.md's checklist, each a value `.coerce()` may be handed by `validate(input: unknown)`. */
const INPUTS: ReadonlyArray<readonly [string, unknown]> = [
  ['undefined', undefined],
  ['null', null],
  ['NaN', Number.NaN],
  ['Infinity', Number.POSITIVE_INFINITY],
  ['-Infinity', Number.NEGATIVE_INFINITY],
  ['-0', -0],
  ['0', 0],
  ['1.5', 1.5],
  ['an integer', 12],
  ['the empty string', ''],
  ['a blank string', ' '],
  ['a numeric string', '12'],
  ['a decimal string', '12.5'],
  ['a hexadecimal string', '0x1f'],
  ['an exponent string', '1e3'],
  ['a date string', '2024-01-02'],
  ['a word', 'abc'],
  ['a non-ASCII string', 'é😀עברית'],
  ['a very long string', '9'.repeat(10_000)],
  ['true', true],
  ['false', false],
  ['a bigint', 10n],
  ['0n', 0n],
  ['a symbol', Symbol('s')],
  ['an empty array', []],
  ['an empty object', {}],
  ['an empty Set', new Set()],
  ['an empty Map', new Map()],
  ['an object with a __proto__ key', JSON.parse('{"__proto__": 1}') as unknown],
  ['an object with a constructor key', { constructor: 1 }],
  ['an object with a numeric-string key', { '0': 1 }],
  ['a cyclic object', cyclic],
  ['a frozen object', Object.freeze({ a: 1 })],
  ['a class instance', new Point()],
  ['a null-prototype object', Object.create(null) as unknown],
  ['a Date', new Date(0)],
  ['a function', (): void => undefined],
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
