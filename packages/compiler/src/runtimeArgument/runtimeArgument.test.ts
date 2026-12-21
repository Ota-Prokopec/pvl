import { describe, expect, it } from 'vitest';
import type { Schema } from '../schemas/schema.js';
import { readRuntimeArguments, readSchema } from '../testing/schema.js';
import { RuntimeArgument } from './runtimeArgument.js';
import type { ChainedRuntimeArgument } from './types.js';

const DECLARATIONS = [
  'declare const max: number;',
  'declare const min: number;',
  'declare const options: { message?: string };',
  'declare const trim: (value: string) => string;',
  'declare const isAhoj: (value: string) => value is "ahoj";',
  'declare class User {}',
].join('\n');

/** The Schema of `expression`, whose free names are declared Runtime Arguments. */
const read = (expression: string): Schema => readSchema(expression, DECLARATIONS);

/** The first Runtime Argument chained onto `expression`'s Schema. */
const firstChained = (expression: string): ChainedRuntimeArgument => {
  const [chained] = read(expression).findChainedRuntimeArguments();
  if (chained === undefined) {
    throw new Error(`No Runtime Argument is chained onto ${expression}.`);
  }
  return chained;
};

describe('RuntimeArgument', () => {
  // N/A: wrong types, `undefined` and `null`, because the expression and index are typed and set by the compiler.
  // N/A: strings, collections, special keys and objects, because the index is its only value.

  const [first] = readRuntimeArguments();

  it('keeps the expression and index it is built with', () => {
    const argument = new RuntimeArgument(first.expression, 3);
    expect(argument.expression).toBe(first.expression);
    expect(argument.index).toBe(3);
  });

  it.each<[number, string, string, string, string]>([
    [0, 'arg0', 'this.arg0', 'TArg0Output', 'TArg0Refined'],
    [1, 'arg1', 'this.arg1', 'TArg1Output', 'TArg1Refined'],
    [10, 'arg10', 'this.arg10', 'TArg10Output', 'TArg10Refined'],
    [-0, 'arg0', 'this.arg0', 'TArg0Output', 'TArg0Refined'],
  ])(
    'names the %dth one’s field, reading and type parameters',
    (index, field, reading, output, refined) => {
      const argument = new RuntimeArgument(first.expression, index);
      expect(argument.fieldName).toBe(field);
      expect(argument.emitReading()).toBe(reading);
      expect(argument.outputTypeParameterName).toBe(output);
      expect(argument.refinedTypeParameterName).toBe(refined);
    },
  );
});

describe('RuntimeArgument.assert', () => {
  // N/A: numbers off by one, because it reads no number.

  it('returns a Runtime Argument as it is', () => {
    const [first] = readRuntimeArguments();
    expect(RuntimeArgument.assert(first)).toBe(first);
  });

  it.each<[string, unknown, string]>([
    ['`undefined`', undefined, 'undefined'],
    ['`null`', null, 'null'],
    ['NaN', Number.NaN, 'NaN'],
    ['Infinity', Number.POSITIVE_INFINITY, 'Infinity'],
    ['-0', -0, '0'],
    ['the empty string', '', ''],
    ['a function', (value: number): boolean => value > 0, '(value) => value > 0'],
    ['an empty array', [], ''],
    ['an empty object', {}, '[object Object]'],
    ['a frozen object', Object.freeze({ index: 0 }), '[object Object]'],
    ['a look-alike', { expression: undefined, index: 0, fieldName: 'arg0' }, '[object Object]'],
    ['a non-ASCII string', 'příliš 😀', 'příliš 😀'],
  ])('throws a plain Error for %s, a bug in the compiler', (_label, argument, spelled) => {
    expect(() => RuntimeArgument.assert(argument)).toThrow(
      new Error(`Expected a Runtime Argument, not ${spelled}: a bug in the compiler.`),
    );
  });

  it('throws a TypeError for a null-prototype object, which `String()` can’t spell', () => {
    // shortcut: String(argument) throws on a null-prototype object, so assert() throws a TypeError rather than its own message; spell the argument with a non-throwing formatter if such a value can ever reach it.
    expect(() => RuntimeArgument.assert(Object.create(null))).toThrow(TypeError);
  });
});

describe('RuntimeArgument.spellParameterType', () => {
  // N/A: wrong types, `undefined` and `null`, because the chained argument is typed and found by the Schema.
  // N/A: strings, collections, special keys and objects, because the position is its only value.

  it('spells a method’s argument by its emitter', () => {
    expect(RuntimeArgument['spellParameterType'](firstChained('pvl.string().max(max)'))).toBe(
      'number',
    );
  });

  it('spells a factory’s `{ message }` as Check Options', () => {
    expect(RuntimeArgument['spellParameterType'](firstChained('pvl.string(options)'))).toBe(
      '{ message?: string } | undefined',
    );
  });

  it('spells a factory’s class with its type parameter', () => {
    expect(RuntimeArgument['spellParameterType'](firstChained('pvl.instance(User)'))).toStrictEqual(
      {
        text: 'abstract new (...args: never) => TArg0Instance',
        typeParameter: 'TArg0Instance = unknown',
      },
    );
  });

  it.each<[string, number]>([
    ['one past the last, after its options', 2],
    ['-1', -1],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
  ])('throws a plain Error for a method’s position %s, a bug in an emitter', (_label, position) => {
    expect(() =>
      RuntimeArgument['spellParameterType']({ ...firstChained('pvl.string().max(max)'), position }),
    ).toThrow(
      new Error(`StringSchemaEmitter has no type for argument ${String(position)} of .max().`),
    );
  });

  it('throws a plain Error for a factory’s position with no type', () => {
    expect(() =>
      RuntimeArgument['spellParameterType']({
        ...firstChained('pvl.string(options)'),
        position: 1,
      }),
    ).toThrow(new Error('StringSchemaEmitter has no type for argument 1 of pvl.string().'));
  });
});

describe('RuntimeArgument.getArgumentParameters', () => {
  // N/A: wrong types, `undefined` and `null` beyond a nested class's missing hoisted names, because the Schema is typed and read by the compiler.
  // N/A: numbers, strings, special keys and objects, because it reads the Schema's Runtime Arguments, never a value.

  it('passes a root’s argument as written', () => {
    expect(
      RuntimeArgument.getArgumentParameters({
        schema: read('pvl.string().max(max)'),
        hoistedNameByExpression: new Map(),
      }),
    ).toStrictEqual([
      { fieldName: 'arg0', type: 'number', passedExpression: 'max', typeParameter: undefined },
    ]);
  });

  it('declares the type parameter of a root’s `.transform()` function', () => {
    expect(
      RuntimeArgument.getArgumentParameters({
        schema: read('pvl.string().transform(trim)'),
        hoistedNameByExpression: new Map(),
      }),
    ).toStrictEqual([
      {
        fieldName: 'arg0',
        type: '(value: string) => TArg0Output',
        passedExpression: 'trim',
        typeParameter: 'TArg0Output = unknown',
      },
    ]);
  });

  it('declares the type parameter of a root’s `.refine()` predicate', () => {
    expect(
      RuntimeArgument.getArgumentParameters({
        schema: read('pvl.string().refine(isAhoj)'),
        hoistedNameByExpression: new Map(),
      }),
    ).toStrictEqual([
      {
        fieldName: 'arg0',
        type: '((value: string) => value is TArg0Refined) | ((value: string) => boolean)',
        passedExpression: 'isAhoj',
        typeParameter: 'TArg0Refined extends string = string',
      },
    ]);
  });

  it('passes a nested class its parent’s field, with no type parameter', () => {
    expect(
      RuntimeArgument.getArgumentParameters({
        schema: read('pvl.string().transform(trim)'),
        hoistedNameByExpression: undefined,
      }),
    ).toStrictEqual([
      {
        fieldName: 'arg0',
        type: '(value: string) => TArg0Output',
        passedExpression: 'this.arg0',
        typeParameter: undefined,
      },
    ]);
  });

  it('passes a hoisted argument by its hoisted name', () => {
    const schema = read('pvl.string().max(max)');
    const [chained] = schema.findChainedRuntimeArguments();
    if (chained === undefined) {
      throw new Error('No Runtime Argument.');
    }
    expect(
      RuntimeArgument.getArgumentParameters({
        schema,
        hoistedNameByExpression: new Map([[chained.argument.expression, 'pvlArg0']]),
      }).map(({ passedExpression }) => passedExpression),
    ).toStrictEqual(['pvlArg0']);
  });

  it('orders the arguments of nested Schemas as they are numbered', () => {
    expect(
      RuntimeArgument.getArgumentParameters({
        schema: read('pvl.object({ a: pvl.string().min(min), b: pvl.number().max(max) })'),
        hoistedNameByExpression: new Map(),
      }).map(({ fieldName, passedExpression }) => [fieldName, passedExpression]),
    ).toStrictEqual([
      ['arg0', 'min'],
      ['arg1', 'max'],
    ]);
  });

  it('is empty for a Schema with no Runtime Argument', () => {
    expect(
      RuntimeArgument.getArgumentParameters({
        schema: read('pvl.string().max(3)'),
        hoistedNameByExpression: new Map(),
      }),
    ).toStrictEqual([]);
  });
});
