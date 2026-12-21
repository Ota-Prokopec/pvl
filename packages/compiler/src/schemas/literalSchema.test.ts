import { describe, expect, it } from 'vitest';
import { LiteralSchemaEmitter } from '../emitters/literalSchemaEmitter.js';
import { ConstCycleException, UnresolvedNodeException } from '../exceptions/index.js';
import { optionsOf, readCallChainOf, readSchema } from '../testing/schema.js';
import { LiteralSchema } from './literalSchema.js';

/** The value `pvl.literal()` reads from `argument`, written after `declarations`. */
const readValue = (argument: string, declarations = ''): unknown => {
  const { chain } = readCallChainOf(`pvl.literal(${argument})`, declarations);
  const [node] = chain.factory.call.getArguments();
  return LiteralSchema['readValue'](node!, chain.factory.followed);
};

describe('LiteralSchema.readFactoryArgument', () => {
  // N/A: wrong types, numbers, special keys, cyclic or frozen objects and odd strings, because its argument is read by `readValue`, whose `describe` walks them.

  it('builds a LiteralSchema holding the value its argument is written as', () => {
    const { chain } = readCallChainOf("pvl.literal('a', { message: 'no' })");
    const options = optionsOf(readSchema("pvl.literal('a').optional()"));
    const schema = LiteralSchema.readFactoryArgument(chain.factory)(options);

    expect(schema).toBeInstanceOf(LiteralSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.value).toBe('a');
    expect(schema.factory).toBe('literal');
    expect(schema.emitter).toBe(LiteralSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(1);
  });

  it('throws an UnresolvedNodeException at a call with no value (`undefined`)', () => {
    const { chain } = readCallChainOf('pvl.literal()');

    expect(() => LiteralSchema.readFactoryArgument(chain.factory)).toThrow(UnresolvedNodeException);
  });

  it('throws an UnresolvedNodeException at an object value', () => {
    const { chain } = readCallChainOf('pvl.literal({ a: 1 })');

    expect(() => LiteralSchema.readFactoryArgument(chain.factory)).toThrow(UnresolvedNodeException);
  });
});

describe('LiteralSchema.readValue', () => {
  // N/A: wrong types, because the argument is an AST node; frozen objects and class instances, because no object is a value it reads.

  it.each([
    ["'a'", 'a'],
    ["''", ''],
    ['`é😀שלום`', 'é😀שלום'],
    ['0', 0],
    ['-1', -1],
    ['10n', 10n],
    ['true', true],
    ['!0', true],
  ])('reads %s as %o', (argument, value) => {
    expect(readValue(argument)).toStrictEqual(value);
  });

  it('reads `-0` as -0, not 0', () => {
    expect(Object.is(readValue('-0'), -0)).toBe(true);
  });

  it('reads a very long string whole', () => {
    const long = 'a'.repeat(10_000);
    expect(readValue(`'${long}'`)).toBe(long);
  });

  it('reads the value a `const` holds, followed', () => {
    expect(readValue('ROLE', "const ROLE = 'admin';")).toBe('admin');
  });

  it.each(['undefined', 'null', 'NaN', 'Infinity', '-Infinity', 'makeValue()', 'role'])(
    'throws an UnresolvedNodeException at %s, no literal it reads',
    (argument) => {
      expect(() => readValue(argument, 'let role = "a";')).toThrow(UnresolvedNodeException);
    },
  );

  it.each(['{}', '{ __proto__: 1 }', "{ constructor: 'a' }", "{ '0': 'a' }", '[]', "['a']"])(
    'throws an UnresolvedNodeException at the object or array %s',
    (argument) => {
      expect(() => readValue(argument)).toThrow(UnresolvedNodeException);
    },
  );

  it('throws a ConstCycleException at a `const` that refers back to itself', () => {
    expect(() => readValue('a', 'const a = b;\nconst b = a;')).toThrow(ConstCycleException);
  });
});
