// The `pvl.instance()` cases of the case corpus: the `instanceof` check, a
// subclass, an abstract class, built-in classes and `Symbol.hasInstance`,
// every Modifier, and the wrong-values checklist. A Schema here captures its
// class, so each class is a built-in or comes from `src/testing/`, which the
// mirror shares. Only `defaultMessageWording` spells a default message out.
import * as vm from 'node:vm';
import { DEFAULT_MESSAGES, pvl } from '@pcvl/schema';
import fc from 'fast-check';
import { Even } from '../testing/even.js';
import { Shape } from '../testing/shape.js';
import {
  ABSENT_INPUTS,
  ANY_INPUT,
  INSTANCE_TYPE_FAILURE,
  NUMBER_INPUTS,
  OBJECT_INPUTS,
  OTHER_PRIMITIVE_INPUTS,
  STRING_INPUTS,
} from './consts.js';
import type { Case, Row } from './types.js';

const FAILURE = new Error('ada');

/** A concrete `Shape`. */
class Square extends Shape {
  area(): number {
    return 1;
  }
}

/** An ArrayBuffer already transferred away, still an ArrayBuffer instance. */
const DETACHED_BUFFER = ((): ArrayBuffer => {
  const buffer = new ArrayBuffer(2);
  structuredClone(buffer, { transfer: [buffer] });
  // Vitest names a row by printing its input, which reads a detached buffer's bytes and throws, unless it has a `toJSON`.
  return Object.defineProperty(buffer, 'toJSON', { value: (): string => 'detached ArrayBuffer' });
})();

/** Errors, look-alikes, other instances, and any other value. */
const INSTANCE_ARBITRARY = fc.oneof(
  fc.string().map((message) => new Error(message)),
  fc.string().map((message) => new TypeError(message)),
  fc.string().map((message) => ({ message, name: 'Error' })),
  fc.constantFrom(Object.create(Error.prototype) as object, new Square(), new Uint8Array(2)),
  fc.integer(),
  ANY_INPUT,
);

// The same instance comes back, a subclass's and one whose prototype chain holds the class included.
export const plain = {
  schema: pvl.compile(pvl.instance(Error)),
  valid: [FAILURE, new TypeError('x'), new RangeError(''), Object.create(Error.prototype)].map(
    (input): Row => ({ input, expected: { value: input } }),
  ),
  invalid: [
    ...ABSENT_INPUTS,
    ...NUMBER_INPUTS,
    ...STRING_INPUTS,
    ...OTHER_PRIMITIVE_INPUTS,
    ...OBJECT_INPUTS,
    { message: 'ada', name: 'Error' },
    Error,
    Object.create(null, { message: { value: 'ada' } }) as object,
  ].map((input): Row => ({ input, expected: INSTANCE_TYPE_FAILURE })),
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

// A superclass's instance, the class itself and an instance from another realm, as `instanceof` is realm-specific, are no instance of a subclass.
export const subclass = {
  schema: pvl.compile(pvl.instance(TypeError)),
  valid: [{ input: new TypeError('x'), expected: { value: new TypeError('x') } }],
  invalid: [new Error('x'), TypeError, vm.runInNewContext('new TypeError()')].map((input): Row => ({
    input,
    expected: INSTANCE_TYPE_FAILURE,
  })),
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

export const abstractClass = {
  schema: pvl.compile(pvl.instance(Shape)),
  valid: [{ input: new Square(), expected: { value: new Square() } }],
  invalid: [{ input: { area: (): number => 1 }, expected: INSTANCE_TYPE_FAILURE }],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

export const typedArray = {
  schema: pvl.compile(pvl.instance(Uint8Array)),
  valid: [new Uint8Array(0), new Uint8Array(2)].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [new Uint16Array(2), new ArrayBuffer(2), [0, 0]].map((input): Row => ({
    input,
    expected: INSTANCE_TYPE_FAILURE,
  })),
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

export const url = {
  schema: pvl.compile(pvl.instance(URL)),
  valid: [
    { input: new URL('https://example.com'), expected: { value: new URL('https://example.com') } },
  ],
  invalid: ['https://example.com', { href: 'https://example.com' }].map((input): Row => ({
    input,
    expected: INSTANCE_TYPE_FAILURE,
  })),
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

// A detached ArrayBuffer is still an instance; a `.refine()` can reject it.
export const detachedArrayBuffer = {
  schema: pvl.compile(pvl.instance(ArrayBuffer)),
  valid: [DETACHED_BUFFER, new ArrayBuffer(0)].map((input): Row => ({
    input,
    expected: { value: input },
  })),
  invalid: [{ input: new Uint8Array(2), expected: INSTANCE_TYPE_FAILURE }],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

export const refineDetached = {
  schema: pvl.compile(
    pvl
      .instance(ArrayBuffer)
      .refine((value) => Reflect.get(value, 'detached') !== true, { message: 'detached' }),
  ),
  valid: [{ input: new ArrayBuffer(2), expected: { value: new ArrayBuffer(2) } }],
  invalid: [
    {
      input: DETACHED_BUFFER,
      expected: { issues: [{ code: 'CUSTOM', message: 'detached', path: undefined }] },
    },
  ],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

// `instanceof` follows the class's `Symbol.hasInstance`, so a primitive can pass.
export const hasInstance = {
  schema: pvl.compile(pvl.instance(Even)),
  valid: [2, 0, -0, -4].map((input): Row => ({ input, expected: { value: input } })),
  invalid: [3, Number.NaN, '2', new Even()].map((input): Row => ({
    input,
    expected: INSTANCE_TYPE_FAILURE,
  })),
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

export const defaultMessageWording = {
  schema: pvl.compile(pvl.instance(Error)),
  valid: [{ input: FAILURE, expected: { value: FAILURE } }],
  invalid: [
    {
      input: { message: 'ada' },
      expected: {
        issues: [
          {
            code: 'INVALID_TYPE',
            message: 'Expected an instance of the expected class',
            path: undefined,
          },
        ],
      },
    },
  ],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

export const factoryMessage = {
  schema: pvl.compile(pvl.instance(Error, { message: 'not an error' })),
  valid: [{ input: FAILURE, expected: { value: FAILURE } }],
  invalid: [
    {
      input: {},
      expected: { issues: [{ code: 'INVALID_TYPE', message: 'not an error', path: undefined }] },
    },
  ],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

// An empty custom message falls back to the `common.empty` default.
export const emptyMessages = {
  schema: pvl.compile(
    pvl.instance(Error, { message: '' }).refine((value) => value.message !== '', { message: '' }),
  ),
  valid: [{ input: FAILURE, expected: { value: FAILURE } }],
  invalid: [
    {
      input: {},
      expected: {
        issues: [{ code: 'INVALID_TYPE', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
    {
      input: new Error(''),
      expected: {
        issues: [{ code: 'CUSTOM', message: DEFAULT_MESSAGES.common.empty, path: undefined }],
      },
    },
  ],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

// The predicate runs only on an instance.
export const refine = {
  schema: pvl.compile(
    pvl.instance(Error).refine((value) => value.message === 'ada', { message: 'must be ada' }),
  ),
  valid: [{ input: FAILURE, expected: { value: FAILURE } }],
  invalid: [
    {
      input: new Error('bob'),
      expected: { issues: [{ code: 'CUSTOM', message: 'must be ada', path: undefined }] },
    },
    { input: { message: 'ada' }, expected: INSTANCE_TYPE_FAILURE },
  ],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

export const transform = {
  schema: pvl.compile(pvl.instance(Error).transform((value) => value.message)),
  valid: [{ input: FAILURE, expected: { value: 'ada' } }],
  invalid: [{ input: 'ada', expected: INSTANCE_TYPE_FAILURE }],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

export const optional = {
  schema: pvl.compile(pvl.instance(Error).optional()),
  valid: [
    { input: undefined, expected: { value: undefined } },
    { input: FAILURE, expected: { value: FAILURE } },
  ],
  invalid: [{ input: null, expected: INSTANCE_TYPE_FAILURE }],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

export const nullable = {
  schema: pvl.compile(pvl.instance(Error).nullable()),
  valid: [
    { input: null, expected: { value: null } },
    { input: FAILURE, expected: { value: FAILURE } },
  ],
  invalid: [{ input: undefined, expected: INSTANCE_TYPE_FAILURE }],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;

// `.default()` replaces `undefined` and leaves a given instance alone.
export const withDefault = {
  schema: pvl.compile(pvl.instance(Error).default(new Error('guest'))),
  valid: [
    { input: undefined, expected: { value: new Error('guest') } },
    { input: FAILURE, expected: { value: FAILURE } },
  ],
  invalid: [{ input: null, expected: INSTANCE_TYPE_FAILURE }],
  arbitrary: INSTANCE_ARBITRARY,
} satisfies Case;
