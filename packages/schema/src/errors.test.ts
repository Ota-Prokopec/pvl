import { describe, expect, it } from 'vitest';
import { shapeMethodErrorMessage } from './errors.js';

describe('shapeMethodErrorMessage.unknownKey', () => {
  it('names the method and the key the shape does not declare', () => {
    expect(shapeMethodErrorMessage.unknownKey('omit', 'email')).toBe(
      '.omit() got the key "email", which the shape doesn\'t declare.',
    );
    expect(shapeMethodErrorMessage.unknownKey('pick', 'email')).toBe(
      '.pick() got the key "email", which the shape doesn\'t declare.',
    );
  });

  it('quotes an empty key', () => {
    expect(shapeMethodErrorMessage.unknownKey('pick', '')).toBe(
      '.pick() got the key "", which the shape doesn\'t declare.',
    );
  });

  it('writes __proto__, constructor and a numeric-string key as given', () => {
    expect(shapeMethodErrorMessage.unknownKey('omit', '__proto__')).toBe(
      '.omit() got the key "__proto__", which the shape doesn\'t declare.',
    );
    expect(shapeMethodErrorMessage.unknownKey('omit', 'constructor')).toBe(
      '.omit() got the key "constructor", which the shape doesn\'t declare.',
    );
    expect(shapeMethodErrorMessage.unknownKey('omit', '0')).toBe(
      '.omit() got the key "0", which the shape doesn\'t declare.',
    );
  });

  it('writes a key holding quotes unescaped', () => {
    expect(shapeMethodErrorMessage.unknownKey('pick', 'a"b')).toBe(
      '.pick() got the key "a"b", which the shape doesn\'t declare.',
    );
  });

  it('keeps a non-ASCII and a very long key whole', () => {
    const long = 'k'.repeat(10_000);
    expect(shapeMethodErrorMessage.unknownKey('pick', 'jméno 🐴 שם')).toBe(
      '.pick() got the key "jméno 🐴 שם", which the shape doesn\'t declare.',
    );
    expect(shapeMethodErrorMessage.unknownKey('pick', long)).toBe(
      `.pick() got the key "${long}", which the shape doesn't declare.`,
    );
  });

  // N/A: wrong types, `undefined` and `null`, because both parameters are typed and the key comes from a typed mask.
  // N/A: NaN, the infinities, -0 and off-by-one boundaries, because it takes no number.
  // N/A: collections, cyclic, frozen and class-instance objects, because it takes no object.
});
