// Labelled values of every kind TESTS.md's wrong-values checklist names, for
// the unit tests running emitted checks on what `validate(input: unknown)`
// may be handed.

class Point {
  public readonly x = 1;
}

const cyclic: Record<string, unknown> = {};
cyclic.self = cyclic;

/** Every wrong value of the checklist, and one right value of each type, labelled for a test's title. */
export const SAMPLES: ReadonlyArray<readonly [label: string, value: unknown]> = [
  ['undefined', undefined],
  ['null', null],
  ['NaN', Number.NaN],
  ['Infinity', Number.POSITIVE_INFINITY],
  ['-Infinity', Number.NEGATIVE_INFINITY],
  ['-0', -0],
  ['0', 0],
  ['1.5', 1.5],
  ['the empty string', ''],
  ['an ASCII string', 'abc'],
  ['an accented string', 'příliš'],
  ['an emoji', '😀'],
  ['a right-to-left string', 'שלום'],
  ['a very long string', 'a'.repeat(10_000)],
  ['true', true],
  ['false', false],
  ['a bigint', 1n],
  ['a symbol', Symbol('s')],
  ['a function', (first: unknown): unknown => first],
  ['an empty array', []],
  ['an array', ['a']],
  ['an empty object', {}],
  ['an object', { name: 'a' }],
  ['a null-prototype object', Object.create(null)],
  ['an own __proto__ key', JSON.parse('{"__proto__": 1}')],
  ['a constructor key', { constructor: 1 }],
  ['a numeric string key', { '0': 1 }],
  ['a cyclic object', cyclic],
  ['a frozen object', Object.freeze({ name: 'a' })],
  ['a class instance', new Point()],
  ['a Date', new Date(0)],
  ['an invalid Date', new Date(Number.NaN)],
  ['a RegExp', new RegExp('a', 'g')],
  ['an empty Set', new Set()],
  ['a Set', new Set(['a'])],
  ['an empty Map', new Map()],
  ['a Map', new Map([['a', 1]])],
];
