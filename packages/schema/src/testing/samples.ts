// One labelled value of each kind TESTS.md's wrong-values checklist names, and
// one of each type a primitive Schema checks for, so a schema's unit test
// lists the labels it accepts and checks that it rejects the rest. A Schema
// only reads a value, so the samples are shared, never mutated.
import { Point } from './point.js';

const cyclic: Record<string, unknown> = {};
cyclic['self'] = cyclic;

const SAMPLES = {
  undefined: undefined,
  null: null,
  NaN: Number.NaN,
  Infinity: Number.POSITIVE_INFINITY,
  '-Infinity': Number.NEGATIVE_INFINITY,
  '-0': -0,
  integer: 42,
  fraction: 1.5,
  'empty string': '',
  string: 'abc',
  'numeric string': '42',
  'non-ASCII string': 'Žluťoučký 🐴 – שלום',
  'very long string': 'é'.repeat(10_000),
  true: true,
  false: false,
  bigint: 10n,
  symbol: Symbol('id'),
  function: (): void => undefined,
  date: new Date(0),
  'invalid date': new Date(Number.NaN),
  // `RegExp.prototype` is the one object the RegExp check accepts that no
  // regex literal builds (no-regex).
  'RegExp.prototype': RegExp.prototype,
  'empty array': [],
  'empty object': {},
  'empty Set': new Set(),
  'empty Map': new Map(),
  'special-keys object': JSON.parse('{"__proto__":1,"constructor":2,"0":3}') as unknown,
  'cyclic object': cyclic,
  'frozen object': Object.freeze({ a: 1 }),
  'class instance': new Point(),
};

/**
 * The label of one value {@link samplesOf} and {@link samplesExcept} pick.
 *
 * @internal
 */
export type SampleLabel = keyof typeof SAMPLES;

/**
 * The `[label, value]` pairs of the given labels, for `it.each`.
 *
 * @internal
 */
export const samplesOf = (...labels: ReadonlyArray<SampleLabel>): Array<[SampleLabel, unknown]> =>
  labels.map((label) => [label, SAMPLES[label]]);

/**
 * The `[label, value]` pairs of every sample but the given labels, for `it.each`.
 *
 * @internal
 */
export const samplesExcept = (
  ...labels: ReadonlyArray<SampleLabel>
): Array<[SampleLabel, unknown]> =>
  (Object.entries(SAMPLES) as Array<[SampleLabel, unknown]>).filter(
    ([label]) => !labels.includes(label),
  );
