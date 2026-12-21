import { describe, expect, it } from 'vitest';
import { SetSchemaEmitter } from '../emitters/setSchemaEmitter.js';
import { UnresolvedNodeException } from '../exceptions/index.js';
import {
  createReadFactoryArgs,
  optionsOf,
  readCallChainOf,
  readSchema,
} from '../testing/schema.js';
import { SetSchema } from './setSchema.js';

describe('SetSchema.readFactoryArgument', () => {
  // N/A: wrong types, numbers, special keys, cyclic or frozen objects and odd strings, because its argument is an AST node read through `readNested`, which `readSchema.test.ts` walks.

  it('builds a SetSchema whose element is its argument read through `readNested`', () => {
    const { chain } = readCallChainOf("pvl.set(pvl.literal('é'), { message: 'no' }).optional()");
    const options = optionsOf(readSchema('pvl.set(pvl.number()).optional()'));
    const schema = SetSchema.readFactoryArgument(chain.factory, createReadFactoryArgs())(options);

    expect(schema).toBeInstanceOf(SetSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.element.factory).toBe('literal');
    expect(schema.factory).toBe('set');
    expect(schema.emitter).toBe(SetSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(1);
  });

  it('throws an UnresolvedNodeException at a call with no element (`undefined`)', () => {
    const { chain } = readCallChainOf('pvl.set()');

    expect(() => SetSchema.readFactoryArgument(chain.factory, createReadFactoryArgs())).toThrow(
      UnresolvedNodeException,
    );
  });

  it('throws what `readNested` throws at an element it can’t read', () => {
    const { chain } = readCallChainOf('pvl.set(makeElement())');

    expect(() =>
      SetSchema.readFactoryArgument(
        chain.factory,
        createReadFactoryArgs({
          readNested: (expression) => {
            throw new UnresolvedNodeException(expression);
          },
        }),
      ),
    ).toThrow(UnresolvedNodeException);
  });
});

describe('SetSchema.findChildren', () => {
  // N/A: every checklist item, because it takes no argument and returns the element it was built with.

  it('returns its element’s Schema alone', () => {
    const schema = readSchema('pvl.set(pvl.string())');

    expect(schema.findChildren()).toStrictEqual([(schema as SetSchema).element]);
    expect(schema.findChildren().map(({ factory }) => factory)).toStrictEqual(['string']);
  });
});
