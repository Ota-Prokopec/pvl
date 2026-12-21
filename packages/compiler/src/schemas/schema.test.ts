import { describe, expect, it } from 'vitest';
import { DIAGNOSTIC_CODE } from '../diagnostics/enums.js';
import { StringSchemaEmitter } from '../emitters/stringSchemaEmitter.js';
import { readSchema, readUncompilableSchema } from '../testing/schema.js';
import type { Schema } from './schema.js';
import { StringSchema } from './stringSchema.js';
import type { SchemaModifierCall } from './types/modifierCall.js';

const DECLARATIONS = [
  'declare const isOk: (value: unknown) => boolean;',
  'declare const trim: (value: string) => string;',
  'declare const max: number;',
  'declare const limits: [number];',
  'declare const options: { message: string };',
].join('\n');

/** The Schema `expression` holds, whose free names are declared. */
const read = (expression: string): Schema => readSchema(expression, DECLARATIONS);

/** The Schema `expression` holds, read even when it can't be compiled. */
const readUncompilable = (expression: string): Schema =>
  readUncompilableSchema(expression, DECLARATIONS);

/** Each call's name. */
const namesOf = (calls: ReadonlyArray<SchemaModifierCall>): string[] =>
  calls.map(({ name }) => name);

/** Each diagnostic as its code and message. */
const plain = (schema: Schema): Array<[string, string]> =>
  schema.findUncompilableDiagnostics().map(({ code, message }) => [code, message]);

describe('Schema.constructor', () => {
  // N/A: wrong types, numbers, collections, special keys and odd strings, because its options are typed and built by `readSchema`.

  it('takes the factory, Emitter and `{ message }` position of the subclass being built', () => {
    const schema = read("pvl.string({ message: 'no' }).min(3).standalone()");

    expect(schema).toBeInstanceOf(StringSchema);
    expect(schema.factory).toBe('string');
    expect(schema.emitter).toBe(StringSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(0);
    expect(schema.factoryOptions).toStrictEqual({ message: 'no' });
    expect(schema.isStandalone).toBe(true);
    expect(schema.location).toBe('line 7');
    expect(namesOf(schema.calls)).toStrictEqual(['min']);
  });
});

describe('Schema.preModifierCalls', () => {
  // N/A: every checklist item, because it is a getter taking no argument.

  it('lists its pre-modifiers in chain order', () => {
    expect(
      namesOf(
        read("pvl.string().optional().min(3).default('a').nullable().coerce()").preModifierCalls,
      ),
    ).toStrictEqual(['optional', 'default', 'nullable', 'coerce']);
  });

  it('is empty with none', () => {
    expect(read('pvl.string().min(3)').preModifierCalls).toStrictEqual([]);
  });
});

describe('Schema.postModifierCalls', () => {
  // N/A: every checklist item, because it is a getter taking no argument.

  it('lists its post-modifiers in chain order, its `.transform()` last', () => {
    expect(
      namesOf(
        read('pvl.string().optional().min(3).refine(isOk).transform(trim)').postModifierCalls,
      ),
    ).toStrictEqual(['min', 'refine', 'transform']);
  });

  it('is empty with none', () => {
    expect(read('pvl.string().optional()').postModifierCalls).toStrictEqual([]);
  });
});

describe('Schema.getTransformFunction', () => {
  // N/A: every checklist item, because it takes no argument.

  it('returns the Runtime Argument its `.transform()` is passed', () => {
    expect(read('pvl.string().transform(trim)').getTransformFunction()?.expression.getText()).toBe(
      'trim',
    );
  });

  it('returns `undefined` without a `.transform()`', () => {
    expect(read('pvl.string().refine(isOk)').getTransformFunction()).toBeUndefined();
  });
});

describe('Schema.findCallsBefore', () => {
  // N/A: numbers, collections, special keys and odd strings, because a call is one the compiler read.

  const schema = read('pvl.string().refine(isOk).optional().max(3)');
  const [refine, optional, maxCall] = schema.calls;

  it('returns the calls chained before `call`, in chain order', () => {
    expect(schema.findCallsBefore(refine)).toStrictEqual([]);
    expect(schema.findCallsBefore(maxCall)).toStrictEqual([refine, optional]);
  });

  it('returns every call when `call` is `undefined`', () => {
    expect(schema.findCallsBefore(undefined)).toStrictEqual(schema.calls);
  });

  it('throws for a call chained onto another Schema, even one equal to its own', () => {
    expect(() =>
      schema.findCallsBefore({ name: 'max', args: [3], location: maxCall!.location }),
    ).toThrow(".max() on line 7 isn't chained onto this Schema.");
  });

  it('returns none on a Schema with no call', () => {
    expect(read('pvl.string()').findCallsBefore(undefined)).toStrictEqual([]);
  });
});

describe('Schema.emitter', () => {
  // N/A: every checklist item, because it is a getter taking no argument.

  it('returns its subclass’s Emitter', () => {
    expect(read('pvl.string()').emitter).toBe(StringSchemaEmitter);
  });

  it('throws for a Schema with no Emitter yet', () => {
    expect(() => readUncompilable('pvl.union([pvl.string()])').emitter).toThrow(
      'A pvl.union() has no emitter.',
    );
  });
});

describe('Schema.findUncompilableDiagnostics', () => {
  // N/A: every checklist item, because it takes no argument; the Schemas it reads walk them in `readSchema.test.ts`.

  it('finds none in a Compilable Schema, nested ones included', () => {
    expect(
      plain(
        readUncompilable(
          'pvl.object({ name: pvl.string().min(3), tags: pvl.array(pvl.number().refine(isOk)) }).optional()',
        ),
      ),
    ).toStrictEqual([]);
  });

  it('reports UNSUPPORTED_SCHEMA for a Schema with no Emitter, and nothing nested in it', () => {
    expect(plain(readUncompilable('pvl.union([pvl.string().strict()])'))).toStrictEqual([
      [DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA, "The `pvl.union()` on line 7 can't be compiled yet."],
    ]);
  });

  it('reports each problem once, its own calls first, then each nested Schema’s, at any depth', () => {
    expect(
      plain(
        readUncompilable(
          'pvl.object({ a: pvl.string().strict(), b: pvl.array(pvl.union([])) }).min(...limits)',
        ),
      ),
    ).toStrictEqual([
      [DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA, "`.min()` on line 7 can't be compiled yet."],
      [DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA, "`.strict()` on line 7 can't be compiled yet."],
      [DIAGNOSTIC_CODE.UNSUPPORTED_SCHEMA, "The `pvl.union()` on line 7 can't be compiled yet."],
    ]);
  });

  it('reports COMPILE_ARGUMENT_UNRESOLVABLE for a spread argument of a compiled method', () => {
    expect(plain(readUncompilable('pvl.string().max(...limits)'))).toStrictEqual([
      [
        DIAGNOSTIC_CODE.COMPILE_ARGUMENT_UNRESOLVABLE,
        'An argument of `.max()` on line 7 is spread, so it has no fixed position for the Compiled Schema to pass it at.',
      ],
    ]);
  });
});

describe('Schema.compile', () => {
  // N/A: wrong types, numbers, collections, special keys and odd strings, because its arguments are typed and built by the compiler.

  it('returns the expression of its Compiled Schema, an instance of a class named `className`', () => {
    const compiled = read('pvl.string().max(max)').compile({
      className: 'PvlCompiledSchema0',
      indentation: '',
      hoistedNameByExpression: new Map(),
    });

    expect(compiled).toMatch(
      /^\(new \(class PvlCompiledSchema0 implements PvlSchema<string, string>/u,
    );
    expect(compiled).toMatch(/\}\)\(max\) as PvlSchema<string, string>\)$/u);
  });

  it('throws for a Schema with no Emitter yet', () => {
    expect(() =>
      readUncompilable('pvl.union([pvl.string()])').compile({
        className: 'PvlCompiledSchema0',
        indentation: '',
        hoistedNameByExpression: new Map(),
      }),
    ).toThrow('A pvl.union() has no emitter.');
  });
});

describe('Schema.findChildren', () => {
  // N/A: every checklist item, because it takes no argument.

  it('returns none for a Schema nesting none', () => {
    expect(read('pvl.string().min(3)').findChildren()).toStrictEqual([]);
  });
});

/** Each Runtime Argument chained in `schema` as its text, number, owner's factory, call and position. */
const describeChained = (schema: Schema): unknown[] =>
  schema
    .findChainedRuntimeArguments()
    .map(({ argument, owner, call, position }) => [
      argument.expression.getText(),
      argument.index,
      owner.factory,
      call?.name,
      position,
    ]);

describe('Schema.findChainedRuntimeArguments', () => {
  // N/A: numbers, collections, special keys and odd strings, because it takes no argument; the arguments it reads are walked in `readSchema.test.ts`.

  it('lists its factory’s `{ message }` first, then its calls’, then each nested Schema’s', () => {
    expect(
      describeChained(
        read('pvl.object({ name: pvl.string().max(max) }, options).strict(options).refine(isOk)'),
      ),
    ).toStrictEqual([
      ['options', 1, 'object', undefined, 1],
      ['options', 2, 'object', 'strict', 0],
      ['isOk', 3, 'object', 'refine', 0],
      ['max', 0, 'string', 'max', 0],
    ]);
  });

  it('lists each Runtime Argument of a call at its own position', () => {
    expect(describeChained(read('pvl.string().min(max, options)'))).toStrictEqual([
      ['max', 0, 'string', 'min', 0],
      ['options', 1, 'string', 'min', 1],
    ]);
  });

  it('lists none for literal arguments only', () => {
    expect(
      read("pvl.string({ message: 'no' }).max(3)").findChainedRuntimeArguments(),
    ).toStrictEqual([]);
  });

  it('lists none for a spread argument, which has no position', () => {
    expect(
      readUncompilable('pvl.string().max(...limits)').findChainedRuntimeArguments(),
    ).toStrictEqual([]);
  });
});
