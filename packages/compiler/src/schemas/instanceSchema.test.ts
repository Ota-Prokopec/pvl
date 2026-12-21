import { describe, expect, it } from 'vitest';
import { InstanceSchemaEmitter } from '../emitters/instanceSchemaEmitter.js';
import { UnresolvedNodeException } from '../exceptions/index.js';
import { RuntimeArgument } from '../runtimeArgument/runtimeArgument.js';
import {
  createReadFactoryArgs,
  optionsOf,
  readCallChainOf,
  readSchema,
} from '../testing/schema.js';
import { InstanceSchema } from './instanceSchema.js';

const DECLARATIONS = [
  'class User {}',
  'declare const isAdmin: (user: User) => boolean;',
  'declare const options: { message: string };',
].join('\n');

/** The InstanceSchema `expression` holds, whose free names are declared. */
const read = (expression: string): InstanceSchema =>
  readSchema(expression, DECLARATIONS) as InstanceSchema;

describe('InstanceSchema.readFactoryArgument', () => {
  // N/A: wrong types, numbers, empty collections, special keys, cyclic or frozen objects and odd strings, because its class is an AST node always read as a Runtime Argument through `readRuntimeArgument`.

  it('builds an InstanceSchema whose class is its argument read through `readRuntimeArgument`', () => {
    const { chain } = readCallChainOf('pvl.instance(User)', 'class User {}');
    const options = optionsOf(read('pvl.instance(User).optional()'));
    const schema = InstanceSchema.readFactoryArgument(
      chain.factory,
      createReadFactoryArgs({
        readRuntimeArgument: (argument) => new RuntimeArgument(argument, 4),
      }),
    )(options);

    expect(schema).toBeInstanceOf(InstanceSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.classArgument.expression.getText()).toBe('User');
    expect(schema.classArgument.index).toBe(4);
    expect(schema.factory).toBe('instance');
    expect(schema.emitter).toBe(InstanceSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(1);
  });

  it('throws an UnresolvedNodeException at a call with no class (`undefined`)', () => {
    const { chain } = readCallChainOf('pvl.instance()');

    expect(() =>
      InstanceSchema.readFactoryArgument(chain.factory, createReadFactoryArgs()),
    ).toThrow(UnresolvedNodeException);
  });

  it('throws what `readRuntimeArgument` throws at a class it can’t read', () => {
    const { chain } = readCallChainOf('pvl.instance(...classes)', 'declare const classes: [];');

    expect(() =>
      InstanceSchema.readFactoryArgument(
        chain.factory,
        createReadFactoryArgs({
          readRuntimeArgument: (argument) => {
            throw new UnresolvedNodeException(argument);
          },
        }),
      ),
    ).toThrow('`...classes`');
  });
});

describe('InstanceSchema.findChainedRuntimeArguments', () => {
  // N/A: every checklist item, because it takes no argument and reads the Schema it was built as.

  it('lists its class first, at position 0 of its factory call, then every other Runtime Argument as written', () => {
    const schema = read('pvl.instance(User, options).refine(isAdmin)');
    const chained = schema.findChainedRuntimeArguments();

    expect(
      chained.map(({ argument, owner, call, position }) => ({
        argument: argument.expression.getText(),
        index: argument.index,
        isOwner: owner === schema,
        call: call?.name,
        position,
      })),
    ).toStrictEqual([
      { argument: 'User', index: 0, isOwner: true, call: undefined, position: 0 },
      { argument: 'options', index: 1, isOwner: true, call: undefined, position: 1 },
      { argument: 'isAdmin', index: 2, isOwner: true, call: 'refine', position: 0 },
    ]);
  });

  it('lists its class alone when nothing else is a Runtime Argument', () => {
    const schema = read("pvl.instance(User, { message: 'no' })");

    expect(schema.findChainedRuntimeArguments()).toStrictEqual([
      { argument: schema.classArgument, owner: schema, call: undefined, position: 0 },
    ]);
  });
});
