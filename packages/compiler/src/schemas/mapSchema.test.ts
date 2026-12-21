import { describe, expect, it } from 'vitest';
import { MapSchemaEmitter } from '../emitters/mapSchemaEmitter.js';
import { UnresolvedNodeException } from '../exceptions/index.js';
import {
  createReadFactoryArgs,
  optionsOf,
  readCallChainOf,
  readSchema,
} from '../testing/schema.js';
import { MapSchema } from './mapSchema.js';

describe('MapSchema.readFactoryArgument', () => {
  // N/A: wrong types, numbers, special keys, cyclic or frozen objects and odd strings, because its arguments are AST nodes read through `readNested`, which `readSchema.test.ts` walks.

  it('builds a MapSchema whose key and value are its first two arguments read through `readNested`', () => {
    const { chain } = readCallChainOf("pvl.map(pvl.string(), pvl.number(), { message: 'no' })");
    const options = optionsOf(readSchema('pvl.map(pvl.string(), pvl.number()).optional()'));
    const schema = MapSchema.readFactoryArgument(chain.factory, createReadFactoryArgs())(options);

    expect(schema).toBeInstanceOf(MapSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(schema.key.factory).toBe('string');
    expect(schema.value.factory).toBe('number');
    expect(schema.factory).toBe('map');
    expect(schema.emitter).toBe(MapSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(2);
  });

  it.each(['pvl.map()', 'pvl.map(pvl.string())'])(
    'throws an UnresolvedNodeException at %s, missing an argument (`undefined`)',
    (expression) => {
      const { chain } = readCallChainOf(expression);

      expect(() => MapSchema.readFactoryArgument(chain.factory, createReadFactoryArgs())).toThrow(
        UnresolvedNodeException,
      );
    },
  );

  it('throws what `readNested` throws at a key or value it can’t read', () => {
    const { chain } = readCallChainOf('pvl.map(pvl.string(), makeValue())');

    expect(() =>
      MapSchema.readFactoryArgument(
        chain.factory,
        createReadFactoryArgs({
          readNested: (expression) => {
            if (expression.getText() === 'makeValue()') {
              throw new UnresolvedNodeException(expression);
            }
            return readSchema(expression.getText());
          },
        }),
      ),
    ).toThrow('`makeValue()`');
  });
});

describe('MapSchema.findChildren', () => {
  // N/A: every checklist item, because it takes no argument and returns the key and value it was built with.

  it('returns its key’s and value’s Schemas, in that order', () => {
    const schema = readSchema('pvl.map(pvl.string(), pvl.array(pvl.number()))');

    expect(schema.findChildren()).toStrictEqual([
      (schema as MapSchema).key,
      (schema as MapSchema).value,
    ]);
    expect(schema.findChildren().map(({ factory }) => factory)).toStrictEqual(['string', 'array']);
  });
});
