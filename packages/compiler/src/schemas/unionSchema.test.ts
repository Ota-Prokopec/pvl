import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { UnresolvedNodeException } from '../exceptions/index.js';
import {
  createReadFactoryArgs,
  optionsOf,
  readCallChainOf,
  readUncompilableSchema,
} from '../testing/schema.js';
import { UnionSchema } from './unionSchema.js';

describe('UnionSchema.readFactoryArgument', () => {
  // N/A: wrong types, numbers, special keys, cyclic or frozen objects and odd strings, because its members are AST nodes read through `readNested`, which `readSchema.test.ts` walks.

  it('builds a UnionSchema whose members are its array’s elements read through `readNested`, in order', () => {
    const { chain } = readCallChainOf('pvl.union([pvl.string(), pvl.number(), pvl.string()])');
    const options = optionsOf(readUncompilableSchema('pvl.union([pvl.string()]).optional()'));
    const schema = UnionSchema.readFactoryArgument(chain.factory, createReadFactoryArgs())(options);

    expect(schema).toBeInstanceOf(UnionSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.members.map(({ factory }) => factory)).toStrictEqual([
      'string',
      'number',
      'string',
    ]);
    expect(schema.factory).toBe('union');
    expect(schema.factoryOptionsPosition).toBe(1);
  });

  it('builds a union of no members from an empty array', () => {
    const { chain } = readCallChainOf('pvl.union([])');
    const schema = UnionSchema.readFactoryArgument(
      chain.factory,
      createReadFactoryArgs(),
    )(optionsOf(readUncompilableSchema('pvl.union([])')));

    expect(schema.members).toStrictEqual([]);
  });

  it.each(['pvl.union()', 'pvl.union(members())', 'pvl.union({ 0: pvl.string() })'])(
    'throws an UnresolvedNodeException at %s, whose members are missing or no array literal',
    (expression) => {
      const { chain } = readCallChainOf(expression);

      expect(() => UnionSchema.readFactoryArgument(chain.factory, createReadFactoryArgs())).toThrow(
        UnresolvedNodeException,
      );
    },
  );
});

describe('UnionSchema.findChildren', () => {
  // N/A: every checklist item, because it takes no argument and returns the members it was built with.

  it('returns its members’ Schemas, in order', () => {
    const schema = readUncompilableSchema('pvl.union([pvl.number(), pvl.string()])');

    expect(schema.findChildren().map(({ factory }) => factory)).toStrictEqual(['number', 'string']);
  });
});

describe('UnionSchema.emitter', () => {
  // N/A: every checklist item, because it is a getter taking no argument.

  it('has none, so its Schema throws when asked for one and reports UNSUPPORTED_SCHEMA', () => {
    const schema = readUncompilableSchema('pvl.union([pvl.string()])');

    expect(UnionSchema.emitter).toBeUndefined();
    expect(() => schema.emitter).toThrow('A pvl.union() has no emitter.');
    expect(schema.findUncompilableDiagnostics().map(({ code }) => code)).toStrictEqual([
      DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA,
    ]);
  });
});
