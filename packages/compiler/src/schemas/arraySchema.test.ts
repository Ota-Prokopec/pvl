import { describe, expect, it } from 'vitest';
import { ArraySchemaEmitter } from '../emitters/arraySchemaEmitter.js';
import { UnresolvedNodeException } from '../exceptions/index.js';
import {
  createReadFactoryArgs,
  optionsOf,
  readCallChainOf,
  readSchema,
} from '../testing/schema.js';
import { ArraySchema } from './arraySchema.js';

describe('ArraySchema.readFactoryArgument', () => {
  // N/A: wrong types, numbers, special keys, cyclic or frozen objects and odd strings, because its argument is an AST node read through `readNested`, which `readSchema.test.ts` walks.

  it('builds an ArraySchema whose element is its argument read through `readNested`', () => {
    const { chain } = readCallChainOf('pvl.array(pvl.string().min(1)).max(3)');
    const options = optionsOf(readSchema('pvl.array(pvl.number()).max(3)'));
    const schema = ArraySchema.readFactoryArgument(chain.factory, createReadFactoryArgs())(options);

    expect(schema).toBeInstanceOf(ArraySchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.element.factory).toBe('string');
    expect(schema.element.calls.map(({ name }) => name)).toStrictEqual(['min']);
    expect(schema.factory).toBe('array');
    expect(schema.emitter).toBe(ArraySchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(1);
  });

  it('reads only its first argument as its element, its second being its `{ message }`', () => {
    const { chain } = readCallChainOf("pvl.array(pvl.boolean(), { message: 'no' })");
    const schema = ArraySchema.readFactoryArgument(
      chain.factory,
      createReadFactoryArgs(),
    )(optionsOf(readSchema('pvl.array(pvl.boolean())')));

    expect(schema.element.factory).toBe('boolean');
  });

  it('throws an UnresolvedNodeException at a call with no element (`undefined`)', () => {
    const { chain } = readCallChainOf('pvl.array()');

    expect(() => ArraySchema.readFactoryArgument(chain.factory, createReadFactoryArgs())).toThrow(
      UnresolvedNodeException,
    );
  });

  it('throws what `readNested` throws at an element it can’t read', () => {
    const { chain } = readCallChainOf('pvl.array(makeElement())');

    expect(() =>
      ArraySchema.readFactoryArgument(
        chain.factory,
        createReadFactoryArgs({
          readNested: (expression) => {
            throw new UnresolvedNodeException(expression);
          },
        }),
      ),
    ).toThrow("`makeElement()` isn't a pvl Schema, a literal or a const holding one");
  });
});

describe('ArraySchema.findChildren', () => {
  // N/A: every checklist item, because it takes no argument and returns the element it was built with.

  it('returns its element’s Schema alone', () => {
    const schema = readSchema('pvl.array(pvl.array(pvl.string()))');

    expect(schema.findChildren()).toStrictEqual([(schema as ArraySchema).element]);
    expect(
      (schema as ArraySchema).element.findChildren().map(({ factory }) => factory),
    ).toStrictEqual(['string']);
  });
});
