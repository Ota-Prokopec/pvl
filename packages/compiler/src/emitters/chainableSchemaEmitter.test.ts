import { describe, expect, it } from 'vitest';
import type { Schema } from '../schemas/schema.js';
import type { SchemaModifierCall } from '../schemas/types/modifierCall.js';
import { UNDEFINEDNESS } from '../spelledType/enums.js';
import { readSchema } from '../testing/schema.js';
import { ChainableSchemaEmitter } from './chainableSchemaEmitter.js';
import { CHECK_OPTIONS_TYPE_STRING } from './consts/checkOptions.js';

const DECLARATIONS = [
  'declare const isOk: (value: unknown) => boolean;',
  'declare const isSet: (value: unknown) => boolean;',
  'declare const trim: (value: unknown) => string;',
].join('\n');

/** The Schema of `expression`, whose functions are declared Runtime Arguments. */
const read = (expression: string): Schema => readSchema(expression, DECLARATIONS);

/** `schema`'s call of `name`, which must be chained onto it. */
const callOf = (schema: Schema, name: string): SchemaModifierCall => {
  const found = schema.calls.find((call) => call.name === name);
  if (found === undefined) {
    throw new Error(`No .${name}() is chained.`);
  }
  return found;
};

const ALWAYS = UNDEFINEDNESS.ALWAYS;
const NEVER = UNDEFINEDNESS.NEVER;
const CONDITIONAL = UNDEFINEDNESS.CONDITIONAL;

describe('ChainableSchemaEmitter method tables', () => {
  // N/A: wrong values, because the tables are fixed objects; what each method writes is tested in utils/sharedModifiers.test.ts.

  it('compiles the Shared Modifiers', () => {
    for (const name of ['optional', 'nullable', 'default', 'refine', 'transform']) {
      expect(ChainableSchemaEmitter.compilesMethod({ name })).toBe(true);
    }
  });

  it('holds the pre-modifiers and the post-modifiers apart', () => {
    expect(Object.keys(ChainableSchemaEmitter.preModifierSteps)).toStrictEqual([
      'optional',
      'nullable',
      'default',
    ]);
    expect(Object.keys(ChainableSchemaEmitter.postModifierSteps)).toStrictEqual([
      'refine',
      'transform',
    ]);
  });
});

describe('ChainableSchemaEmitter._spellParameterTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema and its call are read from the AST into typed objects; a call with no Runtime Argument is covered below.

  it('types .default()’s value as the Output before it, in NoInfer', () => {
    const schema = read('pvl.string().nullable().default("x")');

    expect(
      schema.emitter._spellParameterTypes({ schema, call: callOf(schema, 'default') }),
    ).toStrictEqual(['NoInfer<string | null>']);
  });

  it('types .default()’s value as the type parameter of a .refine() before it', () => {
    const schema = read('pvl.string().refine(isOk).default("x")');

    expect(
      schema.emitter._spellParameterTypes({ schema, call: callOf(schema, 'default') }),
    ).toStrictEqual(['NoInfer<TArg0Refined>']);
  });

  it('types .refine()’s predicate by the value before it, as a type predicate or a boolean one, then its options', () => {
    const schema = read('pvl.string().optional().refine(isOk)');

    expect(
      schema.emitter._spellParameterTypes({ schema, call: callOf(schema, 'refine') }),
    ).toStrictEqual([
      {
        text: '((value: string | undefined) => value is TArg0Refined) | ((value: string | undefined) => boolean)',
        typeParameter: 'TArg0Refined extends string | undefined = string | undefined',
      },
      CHECK_OPTIONS_TYPE_STRING,
    ]);
  });

  it('types .transform()’s function by the value before it, returning its type parameter', () => {
    const schema = read('pvl.string().optional().transform(trim)');

    expect(
      schema.emitter._spellParameterTypes({ schema, call: callOf(schema, 'transform') }),
    ).toStrictEqual([
      {
        text: '(value: string | undefined) => TArg0Output',
        typeParameter: 'TArg0Output = unknown',
      },
    ]);
  });

  it('names each function’s type parameter after its own Runtime Argument', () => {
    const schema = read('pvl.string().max(max).refine(isOk).transform(trim)');

    expect(
      schema.emitter._spellParameterTypes({ schema, call: callOf(schema, 'transform') }),
    ).toStrictEqual([
      { text: '(value: TArg1Refined) => TArg2Output', typeParameter: 'TArg2Output = unknown' },
    ]);
  });

  it('types any other method as its emitter’s parameterTypes do', () => {
    const schema = read('pvl.string().max(3)');

    expect(
      schema.emitter._spellParameterTypes({ schema, call: callOf(schema, 'max') }),
    ).toStrictEqual(['number', CHECK_OPTIONS_TYPE_STRING]);
  });

  it('is undefined for a method taking no argument', () => {
    const schema = read('pvl.string().optional()');

    expect(
      schema.emitter._spellParameterTypes({ schema, call: callOf(schema, 'optional') }),
    ).toBeUndefined();
  });

  it.each(['refine', 'transform'])(
    'throws for a .%s() whose function is no Runtime Argument, a bug in the compiler',
    (name) => {
      const schema = read('pvl.string()');
      expect(() =>
        schema.emitter._spellParameterTypes({
          schema,
          call: { name, args: undefined, location: 'line 1' },
        }),
      ).toThrow('Expected a Runtime Argument, not undefined: a bug in the compiler.');
    },
  );
});

describe('ChainableSchemaEmitter._spellTypes', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections, special keys and objects, because the Schema and `before` are read from the AST into typed objects; a `before` from another Schema is covered below.

  it('leaves the factory’s types with no Modifier', () => {
    const schema = read('pvl.string()');
    const string = { text: 'string', undefinedness: NEVER };

    expect(schema.emitter._spellTypes({ schema })).toStrictEqual({
      input: string,
      output: string,
    });
  });

  it('adds | null and | undefined for each .nullable() and .optional(), in chain order', () => {
    const schema = read('pvl.string().nullable().optional()');
    const widened = { text: 'string | null | undefined', undefinedness: ALWAYS };

    expect(schema.emitter._spellTypes({ schema })).toStrictEqual({
      input: widened,
      output: widened,
    });
  });

  it('makes the Output .refine()’s type parameter, keeping what was chained before and after it', () => {
    const schema = read('pvl.string().nullable().refine(isSet).optional()');

    expect(schema.emitter._spellTypes({ schema })).toStrictEqual({
      input: { text: 'string | null | undefined', undefinedness: ALWAYS },
      output: { text: 'TArg0Refined | null | undefined', undefinedness: ALWAYS },
    });
  });

  it('makes the Output the last .refine()’s type parameter, the narrowest', () => {
    const schema = read('pvl.string().refine(isOk).refine(isSet)');

    expect(schema.emitter._spellTypes({ schema }).output).toStrictEqual({
      text: 'TArg1Refined',
      undefinedness: NEVER,
    });
  });

  it('makes a .refine() of an unknown Output conditional, as its type parameter may name undefined', () => {
    const schema = read('pvl.any().refine(isOk)');

    expect(schema.emitter._spellTypes({ schema }).output).toStrictEqual({
      text: 'TArg0Refined',
      undefinedness: CONDITIONAL,
    });
  });

  it('adds | undefined to the Input alone for a .default()', () => {
    const schema = read('pvl.string().default("x")');

    expect(schema.emitter._spellTypes({ schema })).toStrictEqual({
      input: { text: 'string | undefined', undefinedness: ALWAYS },
      output: { text: 'string', undefinedness: NEVER },
    });
  });

  it('makes the Input unknown once a .coerce() is chained', () => {
    const schema = read('pvl.number().coerce().optional()');

    expect(schema.emitter._spellTypes({ schema }).input).toStrictEqual({
      text: 'unknown',
      undefinedness: ALWAYS,
    });
  });

  it('makes the Output .transform()’s type parameter over the whole chain', () => {
    const schema = read('pvl.number().coerce().transform(String)');

    expect(schema.emitter._spellTypes({ schema })).toStrictEqual({
      input: { text: 'unknown', undefinedness: ALWAYS },
      output: { text: 'TArg0Output', undefinedness: CONDITIONAL },
    });
  });

  it('spells the types the calls before `before` left, leaving out every one from it on', () => {
    const schema = read('pvl.string().optional().refine(isOk).nullable().transform(trim)');
    const optionalString = { text: 'string | undefined', undefinedness: ALWAYS };

    expect(schema.emitter._spellTypes({ schema, before: callOf(schema, 'refine') })).toStrictEqual({
      input: optionalString,
      output: optionalString,
    });
    expect(
      schema.emitter._spellTypes({ schema, before: callOf(schema, 'transform') }),
    ).toStrictEqual({
      input: { text: 'string | undefined | null', undefinedness: ALWAYS },
      output: { text: 'TArg0Refined | undefined | null', undefinedness: ALWAYS },
    });
  });

  it('throws for a `before` chained onto another Schema, a bug in the compiler', () => {
    const schema = read('pvl.string().optional()');
    const other = read('pvl.string().optional()');

    expect(() => schema.emitter._spellTypes({ schema, before: callOf(other, 'optional') })).toThrow(
      ".optional() on line 5 isn't chained onto this Schema.",
    );
  });
});
