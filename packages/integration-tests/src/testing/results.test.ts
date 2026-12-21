// The key order the comparison suite compares, since `toStrictEqual` compares
// neither an object's key order nor a Set's or a Map's insertion order.
import { describe, expect, it } from 'vitest';
import { listKeyOrder } from './results.js';

describe('listKeyOrder', () => {
  it("lists an object's own keys in order, with the keys under each", () => {
    expect(listKeyOrder({ b: 1, a: { d: 2, c: 3 } })).toStrictEqual([
      ['b', undefined],
      [
        'a',
        [
          ['d', undefined],
          ['c', undefined],
        ],
      ],
    ]);
  });

  it("lists a Set's elements in insertion order", () => {
    expect(listKeyOrder(new Set(['b', 'a']))).toStrictEqual([
      ['b', undefined],
      ['a', undefined],
    ]);
    expect(listKeyOrder(new Set(['b', 'a']))).not.toStrictEqual(listKeyOrder(new Set(['a', 'b'])));
  });

  it("lists a Map's keys in insertion order, with the keys under each value", () => {
    expect(
      listKeyOrder(
        new Map<string, unknown>([
          ['b', { y: 1, x: 2 }],
          ['a', 1],
        ]),
      ),
    ).toStrictEqual([
      [
        'b',
        [
          ['y', undefined],
          ['x', undefined],
        ],
      ],
      ['a', undefined],
    ]);
  });

  it('reads a Set or a Map nested in an object, and a Proxy of a Set by its own keys', () => {
    expect(listKeyOrder({ tags: new Set([2, 1]) })).toStrictEqual([
      [
        'tags',
        [
          [2, undefined],
          [1, undefined],
        ],
      ],
    ]);
    expect(listKeyOrder(new Proxy(new Set([1]), {}))).toStrictEqual([]);
  });

  it('is undefined for a primitive, undefined and null', () => {
    expect(listKeyOrder('ab')).toBeUndefined();
    expect(listKeyOrder(undefined)).toBeUndefined();
    expect(listKeyOrder(null)).toBeUndefined();
  });
});
