import { describe, expect, it } from 'vitest';
import type { ShapeMethodCall } from '../ast/types.js';
import { ObjectSchemaEmitter } from '../emitters/objectSchemaEmitter.js';
import {
  ConstCycleException,
  ShapeMethodUnknownKeyException,
  UnresolvedNodeException,
} from '../exceptions/index.js';
import {
  createReadFactoryArgs,
  optionsOf,
  readCallChainOf,
  readSchema,
} from '../testing/schema.js';
import { UNKNOWN_KEYS_MODE } from './enums.js';
import { ObjectSchema } from './objectSchema.js';
import type { Schema } from './schema.js';

const DECLARATIONS = [
  'declare const isOk: (value: unknown) => boolean;',
  'declare const toUser: (value: unknown) => string;',
  'declare const options: { message: string };',
].join('\n');

/** The ObjectSchema `expression` holds, whose free names are declared. */
const read = (expression: string): ObjectSchema =>
  readSchema(expression, DECLARATIONS) as ObjectSchema;

/** The ObjectSchema `expression`'s factory call is read into, its Shape Methods folded in. */
const build = (expression: string, declarations = ''): ObjectSchema => {
  const { chain } = readCallChainOf(expression, declarations);
  return ObjectSchema.readFactoryArgument(
    chain.factory,
    createReadFactoryArgs({ shapeMethods: chain.methods as ShapeMethodCall[] }),
  )(optionsOf(readSchema('pvl.object({})')));
};

/** Each field as its key and its Schema's factory. */
const fieldsOf = (schema: ObjectSchema): Array<[string, string]> =>
  schema.shape.map(({ key, schema: field }) => [key, field.factory]);

/** The shape `shapeMethod`, the only method chained in `expression`, folds `fields` into, as each key and its Schema's factory. */
const fold = (
  fields: Record<string, Schema>,
  expression: string,
  declarations = '',
): Array<[string, string]> => {
  const { chain } = readCallChainOf(expression, declarations);
  const [shapeMethod] = chain.methods as ShapeMethodCall[];
  return Object.entries(
    ObjectSchema['foldShapeMethod'](fields, shapeMethod!, createReadFactoryArgs().readNested),
  ).map(([key, schema]) => [key, schema.factory]);
};

describe('ObjectSchema.readFactoryArgument', () => {
  // N/A: wrong types, because its argument is an AST node; numbers, because a key is a string.

  it('builds an ObjectSchema whose shape is its fields read through `readNested`, in order', () => {
    const { chain } = readCallChainOf(
      "pvl.object({ name: pvl.string(), age: pvl.number() }, { message: 'no' })",
    );
    const options = optionsOf(read('pvl.object({}).strict()'));
    const schema = ObjectSchema.readFactoryArgument(
      chain.factory,
      createReadFactoryArgs(),
    )(options);

    expect(schema).toBeInstanceOf(ObjectSchema);
    expect(optionsOf(schema)).toStrictEqual(options);
    expect(fieldsOf(schema)).toStrictEqual([
      ['name', 'string'],
      ['age', 'number'],
    ]);
    expect(schema.factory).toBe('object');
    expect(schema.emitter).toBe(ObjectSchemaEmitter);
    expect(schema.factoryOptionsPosition).toBe(1);
  });

  it('builds an empty shape from `{}`', () => {
    expect(fieldsOf(build('pvl.object({})'))).toStrictEqual([]);
  });

  it('reads `__proto__`, `constructor`, numeric and non-ASCII keys as declared fields', () => {
    expect(
      fieldsOf(
        build(
          "pvl.object({ ['__proto__']: pvl.string(), constructor: pvl.number(), 0: pvl.boolean(), 'é😀': pvl.bigint() })",
        ),
      ),
    ).toStrictEqual([
      ['0', 'boolean'],
      ['__proto__', 'string'],
      ['constructor', 'number'],
      ['é😀', 'bigint'],
    ]);
  });

  it('reads a very long key whole', () => {
    const long = 'k'.repeat(5_000);
    expect(fieldsOf(build(`pvl.object({ ${long}: pvl.string() })`))).toStrictEqual([
      [long, 'string'],
    ]);
  });

  it('folds its Shape Methods into its shape in chain order', () => {
    expect(
      fieldsOf(
        build(
          'pvl.object({ id: pvl.string(), password: pvl.string() }).extend({ id: pvl.number(), age: pvl.number() }).omit({ password: true }).pick({ age: true, id: true })',
        ),
      ),
    ).toStrictEqual([
      ['id', 'number'],
      ['age', 'number'],
    ]);
  });

  it('reads its shape through a `const`, followed', () => {
    expect(
      fieldsOf(build('pvl.object(SHAPE)', 'const SHAPE = { name: pvl.string() };')),
    ).toStrictEqual([['name', 'string']]);
  });

  it('returns what `readFactoryOptions` reads, so the Schema is built from what its caller passes', () => {
    const { chain } = readCallChainOf('pvl.object({}, options)', DECLARATIONS);
    expect(() =>
      ObjectSchema.readFactoryArgument(
        chain.factory,
        createReadFactoryArgs({
          readFactoryOptions: () => {
            throw new UnresolvedNodeException(chain.factory.call);
          },
        }),
      ),
    ).toThrow(UnresolvedNodeException);
  });

  it.each([
    'pvl.object()',
    'pvl.object(makeShape())',
    "pvl.object(['a'])",
    'pvl.object({ ...base })',
  ])(
    'throws an UnresolvedNodeException at %s, whose shape is missing or no object literal',
    (expression) => {
      expect(() => build(expression, 'declare const base: {};')).toThrow(UnresolvedNodeException);
    },
  );

  it('throws a ConstCycleException at a shape `const` that refers back to itself', () => {
    expect(() => build('pvl.object(a)', 'const a = b;\nconst b = a;')).toThrow(ConstCycleException);
  });

  it('throws a ShapeMethodUnknownKeyException at a mask naming an undeclared key', () => {
    expect(() => build('pvl.object({ id: pvl.string() }).omit({ ID: true })')).toThrow(
      ShapeMethodUnknownKeyException,
    );
  });
});

describe('ObjectSchema.foldShapeMethod', () => {
  // N/A: wrong types, because its argument is an AST node; numbers, because a mask's values are never read.

  const id = readSchema('pvl.string()');
  const age = readSchema('pvl.number()');

  it('adds `.extend()`’s fields after the shape’s and replaces a redeclared one in its place', () => {
    expect(
      fold({ id, age }, 'pvl.object({}).extend({ id: pvl.boolean(), name: pvl.string() })'),
    ).toStrictEqual([
      ['id', 'boolean'],
      ['age', 'number'],
      ['name', 'string'],
    ]);
  });

  it('extends with `__proto__` and `constructor` as own fields', () => {
    expect(
      fold(
        { id },
        "pvl.object({}).extend({ ['__proto__']: pvl.number(), constructor: pvl.boolean() })",
      ),
    ).toStrictEqual([
      ['id', 'string'],
      ['__proto__', 'number'],
      ['constructor', 'boolean'],
    ]);
  });

  it('extends with nothing from `{}`, and an empty shape with fields', () => {
    expect(fold({ id }, 'pvl.object({}).extend({})')).toStrictEqual([['id', 'string']]);
    expect(fold({}, 'pvl.object({}).extend({ id: pvl.string() })')).toStrictEqual([
      ['id', 'string'],
    ]);
  });

  it('omits `.omit()`’s keys and keeps only `.pick()`’s, whatever value the mask gives them', () => {
    expect(fold({ id, age }, 'pvl.object({}).omit({ id: true })')).toStrictEqual([
      ['age', 'number'],
    ]);
    expect(fold({ id, age }, 'pvl.object({}).pick({ age: false })')).toStrictEqual([
      ['age', 'number'],
    ]);
  });

  it('keeps the shape for an empty `.omit()` mask, and empties it for an empty `.pick()` mask', () => {
    expect(fold({ id }, 'pvl.object({}).omit({})')).toStrictEqual([['id', 'string']]);
    expect(fold({ id }, 'pvl.object({}).pick({})')).toStrictEqual([]);
  });

  it('reads a mask through a `const`, followed', () => {
    expect(
      fold({ id, age }, 'pvl.object({}).pick(MASK)', 'const MASK = { id: true } as const;'),
    ).toStrictEqual([['id', 'string']]);
  });

  it('throws an UnresolvedNodeException at a Shape Method with no argument (`undefined`)', () => {
    expect(() => fold({ id }, 'pvl.object({}).omit()')).toThrow(UnresolvedNodeException);
  });

  it.each([
    'pvl.object({}).extend(makeShape())',
    'pvl.object({}).pick(mask)',
    "pvl.object({}).omit(['id'])",
  ])(
    'throws an UnresolvedNodeException at %s, whose argument is no object literal',
    (expression) => {
      expect(() => fold({ id }, expression, 'let mask = { id: true };')).toThrow(
        UnresolvedNodeException,
      );
    },
  );

  it.each([
    ['pvl.object({}).omit({ ID: true })', 'ID'],
    ["pvl.object({}).pick({ ['__proto__']: true })", '__proto__'],
    ["pvl.object({}).pick({ ['constructor']: true })", 'constructor'],
    ["pvl.object({}).omit({ '0': true })", '0'],
  ])(
    'throws a ShapeMethodUnknownKeyException at %s, naming the undeclared %s',
    (expression, key) => {
      expect(() => fold({ id }, expression)).toThrow(ShapeMethodUnknownKeyException);
      expect(() => fold({ id }, expression)).toThrow(`got the key "${key}"`);
    },
  );

  it('reads no key from a mask’s `__proto__: true`, which sets no own key, as `Object.keys` of the literal does', () => {
    expect(fold({ id }, 'pvl.object({}).pick({ id: true, __proto__: true })')).toStrictEqual([
      ['id', 'string'],
    ]);
  });
});

describe('ObjectSchema.declaredKeys', () => {
  // N/A: every checklist item, because it is a getter taking no argument; the keys it reads are walked by `readFactoryArgument`.

  it('lists its keys in shape order', () => {
    expect(
      read('pvl.object({ name: pvl.string(), age: pvl.number() })').declaredKeys,
    ).toStrictEqual(['name', 'age']);
  });

  it('lists none for an empty shape', () => {
    expect(read('pvl.object({})').declaredKeys).toStrictEqual([]);
  });
});

describe('ObjectSchema.unknownKeysMode', () => {
  // N/A: every checklist item, because it is a getter taking no argument.

  it.each([
    ['pvl.object({})', UNKNOWN_KEYS_MODE.STRIP],
    ['pvl.object({}).refine(isOk)', UNKNOWN_KEYS_MODE.STRIP],
    ['pvl.object({}).strict()', UNKNOWN_KEYS_MODE.STRICT],
    ['pvl.object({}).passthrough()', UNKNOWN_KEYS_MODE.PASSTHROUGH],
    ['pvl.object({}).strict().passthrough()', UNKNOWN_KEYS_MODE.PASSTHROUGH],
    ['pvl.object({}).passthrough().strict(options)', UNKNOWN_KEYS_MODE.STRICT],
  ])('is set by the last of `.strict()` and `.passthrough()` on %s: %s', (expression, mode) => {
    expect(read(expression).unknownKeysMode).toBe(mode);
  });
});

describe('ObjectSchema.findUnknownKeysCall', () => {
  // N/A: every checklist item, because it takes no argument.

  it('returns the last `.strict()` or `.passthrough()` chained', () => {
    const schema = read('pvl.object({}).strict().refine(isOk).passthrough().optional()');
    expect(schema['findUnknownKeysCall']()).toBe(schema.calls[2]);
  });

  it('returns `undefined` with neither', () => {
    expect(read('pvl.object({}).optional()')['findUnknownKeysCall']()).toBeUndefined();
  });
});

describe('ObjectSchema.postModifierCalls', () => {
  // N/A: every checklist item, because it is a getter taking no argument.

  it('keeps only the winning `.strict()`', () => {
    const schema = read('pvl.object({}).strict().refine(isOk).strict(options)');
    expect(schema.postModifierCalls).toStrictEqual([schema.calls[1], schema.calls[2]]);
  });

  it('drops every `.strict()` before a winning `.passthrough()`', () => {
    const schema = read('pvl.object({}).strict().passthrough()');
    expect(schema.postModifierCalls).toStrictEqual([schema.calls[1]]);
  });

  it('leaves out pre-modifiers, as every Schema does', () => {
    const schema = read('pvl.object({}).optional().strict()');
    expect(schema.postModifierCalls).toStrictEqual([schema.calls[1]]);
  });

  it('is empty with no Modifier', () => {
    expect(read('pvl.object({})').postModifierCalls).toStrictEqual([]);
  });
});

describe('ObjectSchema.readsUnknownKeysAfterStrict', () => {
  // N/A: every checklist item, because it is a getter taking no argument.

  it.each([
    ['pvl.object({}).strict().refine(isOk)', true],
    ['pvl.object({}).refine(isOk)', true],
    ['pvl.object({}).strict()', false],
    ['pvl.object({}).strict().passthrough()', false],
    ['pvl.object({}).strict().transform(toUser)', false],
    ['pvl.object({}).optional()', false],
    ['pvl.object({})', false],
  ])('is %s → %s', (expression, reads) => {
    expect(read(expression).readsUnknownKeysAfterStrict).toBe(reads);
  });
});

describe('ObjectSchema.findChildren', () => {
  // N/A: every checklist item, because it takes no argument and returns the fields it was built with.

  it('returns its fields’ Schemas, in shape order', () => {
    const schema = read('pvl.object({ a: pvl.string(), b: pvl.number() })');
    expect(schema.findChildren()).toStrictEqual(schema.shape.map(({ schema: field }) => field));
    expect(schema.findChildren().map(({ factory }) => factory)).toStrictEqual(['string', 'number']);
  });

  it('returns none for an empty shape', () => {
    expect(read('pvl.object({})').findChildren()).toStrictEqual([]);
  });
});
