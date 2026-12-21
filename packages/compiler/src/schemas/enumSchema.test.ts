import { describe, expect, it } from 'vitest';
import { EnumSchemaEmitter } from '../emitters/enumSchemaEmitter.js';
import { ConstCycleException, UnresolvedNodeException } from '../exceptions/index.js';
import { optionsOf, readCallChainOf, readSchema } from '../testing/schema.js';
import { EnumSchema } from './enumSchema.js';

/** The members `pvl.enum()` reads from `argument`, written after `declarations`. */
const readMembers = (argument: string, declarations = ''): unknown => {
  const { chain } = readCallChainOf(`pvl.enum(${argument})`, declarations);
  const [node] = chain.factory.call.getArguments();
  return EnumSchema['readMembers'](node!, chain.factory.followed);
};

describe('EnumSchema.readFactoryArgument', () => {
  // N/A: wrong types, numbers, special keys, cyclic or frozen objects and odd strings, because its argument is read by `readMembers`, whose `describe` walks them.

  it('builds an EnumSchema holding the members its argument is written as', () => {
    const { chain } = readCallChainOf("pvl.enum(['A', 'B'], { message: 'no' })");
    const options = optionsOf(readSchema("pvl.enum(['A']).optional()"));
    const schema = EnumSchema.readFactoryArgument(chain.factory)(options);

    expect(schema).toBeInstanceOf(EnumSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.members).toStrictEqual(['A', 'B']);
    expect(schema.factory).toBe('enum');
    expect(schema.emitter).toBe(EnumSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(1);
  });

  it('throws an UnresolvedNodeException at a call with no members (`undefined`)', () => {
    const { chain } = readCallChainOf('pvl.enum()');

    expect(() => EnumSchema.readFactoryArgument(chain.factory)).toThrow(UnresolvedNodeException);
  });
});

describe('EnumSchema.readMembers', () => {
  // N/A: wrong types, because the argument is an AST node; frozen objects and class instances, because only literals are read.

  it.each([
    ["['A', 'B', 'A']", ['A', 'B']],
    ["{ A: 'a', B: 1 }", ['a', 1]],
    ["{ A: 'a', B: 'a' }", ['a']],
    ['[0, -1, 1.5]', [0, -1, 1.5]],
    ["['', 'é😀', 'שלום']", ['', 'é😀', 'שלום']],
  ])('reads %s as its members, each once', (argument, members) => {
    expect(readMembers(argument)).toStrictEqual(members);
  });

  it('reads an object’s `constructor` and numeric keys, but no `__proto__: <string>`, as `Object.values` of the literal does', () => {
    expect(readMembers("{ __proto__: 'p', constructor: 'c', '0': 'z' }")).toStrictEqual(
      Object.values({ __proto__: 'p', constructor: 'c', '0': 'z' }),
    );
    expect(readMembers("{ __proto__: 'p', constructor: 'c', '0': 'z' }")).toStrictEqual(['z', 'c']);
  });

  it('reads `0` and `-0` as one member, as a Set compares them by SameValueZero', () => {
    expect(readMembers('[0, -0]')).toStrictEqual([0]);
  });

  it('reads the members a `const` holds, followed', () => {
    expect(readMembers('ROLES', "const ROLES = ['admin', 'user'] as const;")).toStrictEqual([
      'admin',
      'user',
    ]);
  });

  it.each(['[]', '{}', "'A'", '1', 'true'])(
    'throws an UnresolvedNodeException at %s, which holds no member',
    (argument) => {
      expect(() => readMembers(argument)).toThrow(UnresolvedNodeException);
    },
  );

  it.each(["['A', true]", "['A', 1n]", "['A', ['B']]", "{ A: { B: 'b' } }"])(
    'throws an UnresolvedNodeException at %s, a member that is no string or number',
    (argument) => {
      expect(() => readMembers(argument)).toThrow(UnresolvedNodeException);
    },
  );

  it.each(['undefined', 'null', 'NaN', '[Infinity]', 'makeRoles()', "[...['A']]"])(
    'throws an UnresolvedNodeException at %s, which can’t be read statically',
    (argument) => {
      expect(() => readMembers(argument)).toThrow(UnresolvedNodeException);
    },
  );

  it('throws a ConstCycleException at a `const` that refers back to itself', () => {
    expect(() => readMembers('a', 'const a = [b];\nconst b = a;')).toThrow(ConstCycleException);
  });
});
