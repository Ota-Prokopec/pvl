import { describe, expect, it } from 'vitest';
import { Frame } from '../../frame/frame.js';
import type { SchemaModifierCall } from '../../schemas/types/modifierCall.js';
import { readRuntimeArguments, readSchema } from '../../testing/schema.js';
import { ObjectSchemaEmitter } from '../objectSchemaEmitter.js';
import { StringSchemaEmitter } from '../stringSchemaEmitter.js';
import { emitMethodCall, readCallArguments } from './methodCall.js';

const TARGET = Frame.createNestedCheckingTarget({ value: 'field0', path: '[...path1, "name"]' });

/** A call written on line 1, as a Schema's own calls are read. */
const call = (name: string, args: SchemaModifierCall['args'] = []): SchemaModifierCall => ({
  name,
  args,
  location: 'line 1',
});

describe('readCallArguments', () => {
  // N/A: wrong types and `null`, because a call's arguments are read from the AST into a typed list, or `undefined` for a spread one.
  // N/A: numbers, strings, special keys and objects as arguments, because they are handed on untouched; the emitter methods reading them are tested on their own.

  it('is the call’s arguments, in order', () => {
    expect(readCallArguments(call('min', [3, { message: 'short' }]))).toStrictEqual([
      3,
      { message: 'short' },
    ]);
  });

  it('is an empty list for a call with none', () => {
    expect(readCallArguments(call('optional'))).toStrictEqual([]);
  });

  it('is an empty list for a spread call, which has no fixed positions', () => {
    expect(readCallArguments(call('min', undefined))).toStrictEqual([]);
  });

  it('keeps a Runtime Argument as it is', () => {
    const [first] = readRuntimeArguments();
    expect(readCallArguments(call('max', [first]))[0]).toBe(first);
  });
});

describe('emitMethodCall', () => {
  // N/A: wrong types, `undefined` and `null`, numbers, collections and objects, because the table, the target and the call are typed and built by the compiler; the call's name is covered below.

  const schema = readSchema('pvl.string().optional().min(3)');
  const input = {
    schema,
    target: TARGET,
    schemaTarget: TARGET,
    compositeLocals: undefined,
    emitterName: 'StringSchemaEmitter',
  };

  it('writes a pre-modifier’s step with the method of its name in the table', () => {
    expect(
      emitMethodCall({
        ...input,
        table: StringSchemaEmitter.preModifierSteps,
        call: call('optional'),
      }),
    ).toStrictEqual({ shortCircuitCondition: 'field0 === undefined' });
  });

  it('hands the method the call’s arguments, as a post-modifier’s check reads them', () => {
    expect(
      emitMethodCall({
        ...input,
        table: StringSchemaEmitter.postModifierSteps,
        call: call('min', [3]),
      }),
    ).toStrictEqual({
      check:
        'if (field0.length < 3) {\n  issues.push({ code: "TOO_SMALL", message: "String is too short", path: [...path1, "name"] });\n}',
    });
  });

  it('is undefined for a method writing nothing', () => {
    expect(
      emitMethodCall({
        ...input,
        schema: readSchema('pvl.object({}).passthrough()'),
        emitterName: 'ObjectSchemaEmitter',
        table: ObjectSchemaEmitter.postModifierSteps,
        call: call('passthrough'),
      }),
    ).toBeUndefined();
  });

  it('throws for a method the table doesn’t hold, a bug in an emitter', () => {
    expect(() =>
      emitMethodCall({
        ...input,
        table: StringSchemaEmitter.preModifierSteps,
        call: call('min', [3]),
      }),
    ).toThrow('StringSchemaEmitter has no method to emit .min() with.');
  });

  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty', '0', '', 'é😀'])(
    'throws for %j, which no table holds as its own',
    (name) => {
      expect(() =>
        emitMethodCall({
          ...input,
          table: StringSchemaEmitter.postModifierSteps,
          call: call(name),
        }),
      ).toThrow(`StringSchemaEmitter has no method to emit .${name}() with.`);
    },
  );
});
