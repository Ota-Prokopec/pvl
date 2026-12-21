import { describe, expect, it } from 'vitest';
import { pvl } from './pvl.js';
import { AnyInterpretedSchema } from './schemas/anyInterpretedSchema.js';
import { ArrayInterpretedSchema } from './schemas/arrayInterpretedSchema.js';
import { BigintInterpretedSchema } from './schemas/bigintInterpretedSchema.js';
import { BooleanInterpretedSchema } from './schemas/booleanInterpretedSchema.js';
import { DateInterpretedSchema } from './schemas/dateInterpretedSchema.js';
import { EnumInterpretedSchema } from './schemas/enumInterpretedSchema.js';
import { FunctionInterpretedSchema } from './schemas/functionInterpretedSchema.js';
import { InstanceInterpretedSchema } from './schemas/instanceInterpretedSchema.js';
import { LiteralInterpretedSchema } from './schemas/literalInterpretedSchema.js';
import { MapInterpretedSchema } from './schemas/mapInterpretedSchema.js';
import { NeverInterpretedSchema } from './schemas/neverInterpretedSchema.js';
import { NumberInterpretedSchema } from './schemas/numberInterpretedSchema.js';
import { RegexpInterpretedSchema } from './schemas/regexpInterpretedSchema.js';
import { SetInterpretedSchema } from './schemas/setInterpretedSchema.js';
import { ShapeableInterpretedObjectSchema } from './schemas/shapeableInterpretedObjectSchema.js';
import { StringInterpretedSchema } from './schemas/stringInterpretedSchema.js';
import { SymbolInterpretedSchema } from './schemas/symbolInterpretedSchema.js';
import { UnionInterpretedSchema } from './schemas/unionInterpretedSchema.js';

// Each factory only builds its Schema class from its arguments, so its tests
// check the class it builds and that the arguments and `{ message }` reach
// it. How each Schema validates belongs to that class's own tests.

const MESSAGE = 'custom message' as const;

const noop = (): void => undefined;

// The first Issue's message when `schema` rejects `input`.
const firstMessage = (
  schema: { validate: (input: unknown) => { issues?: ReadonlyArray<{ message: string }> } },
  input: unknown,
): string | undefined => schema.validate(input).issues?.[0]?.message;

describe('pvl', () => {
  describe('pvl.string', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a string Schema with no options', () => {
      const schema = pvl.string();
      expect(schema).toBeInstanceOf(StringInterpretedSchema);
      expect(schema.validate('a')).toEqual({ value: 'a' });
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.string({ message: MESSAGE }), 1)).toBe(MESSAGE);
    });

    it('builds a new Schema on every call', () => {
      expect(pvl.string()).not.toBe(pvl.string());
    });
  });

  describe('pvl.number', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a number Schema', () => {
      const schema = pvl.number();
      expect(schema).toBeInstanceOf(NumberInterpretedSchema);
      expect(schema.validate(1)).toEqual({ value: 1 });
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.number({ message: MESSAGE }), '1')).toBe(MESSAGE);
    });
  });

  describe('pvl.boolean', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a boolean Schema', () => {
      const schema = pvl.boolean();
      expect(schema).toBeInstanceOf(BooleanInterpretedSchema);
      expect(schema.validate(false)).toEqual({ value: false });
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.boolean({ message: MESSAGE }), 'false')).toBe(MESSAGE);
    });
  });

  describe('pvl.bigint', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a bigint Schema', () => {
      const schema = pvl.bigint();
      expect(schema).toBeInstanceOf(BigintInterpretedSchema);
      expect(schema.validate(1n)).toEqual({ value: 1n });
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.bigint({ message: MESSAGE }), 1)).toBe(MESSAGE);
    });
  });

  describe('pvl.symbol', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a symbol Schema', () => {
      const symbol = Symbol('id');
      const schema = pvl.symbol();
      expect(schema).toBeInstanceOf(SymbolInterpretedSchema);
      expect(schema.validate(symbol)).toEqual({ value: symbol });
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.symbol({ message: MESSAGE }), 'id')).toBe(MESSAGE);
    });
  });

  describe('pvl.never', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a never Schema', () => {
      const schema = pvl.never();
      expect(schema).toBeInstanceOf(NeverInterpretedSchema);
      expect(schema.validate(undefined).issues).toHaveLength(1);
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.never({ message: MESSAGE }), 'x')).toBe(MESSAGE);
    });
  });

  describe('pvl.any', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds an any Schema', () => {
      const schema = pvl.any();
      expect(schema).toBeInstanceOf(AnyInterpretedSchema);
      expect(schema.validate(undefined)).toEqual({ value: undefined });
    });
  });

  describe('pvl.function', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a function Schema', () => {
      const schema = pvl.function();
      expect(schema).toBeInstanceOf(FunctionInterpretedSchema);
      expect(schema.validate(noop)).toEqual({ value: noop });
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.function({ message: MESSAGE }), 'f')).toBe(MESSAGE);
    });
  });

  describe('pvl.regexp', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a regexp Schema', () => {
      // `RegExp.prototype` passes the check, and needs no regex literal (no-regex).
      const pattern = RegExp.prototype;
      const schema = pvl.regexp();
      expect(schema).toBeInstanceOf(RegexpInterpretedSchema);
      expect(schema.validate(pattern)).toEqual({ value: pattern });
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.regexp({ message: MESSAGE }), 'a')).toBe(MESSAGE);
    });
  });

  describe('pvl.date', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a date Schema', () => {
      const date = new Date(0);
      const schema = pvl.date();
      expect(schema).toBeInstanceOf(DateInterpretedSchema);
      expect(schema.validate(date)).toEqual({ value: date });
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.date({ message: MESSAGE }), 0)).toBe(MESSAGE);
    });
  });

  describe('pvl.instance', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds an instance Schema of the class', () => {
      const error = new TypeError('x');
      const schema = pvl.instance(Error);
      expect(schema).toBeInstanceOf(InstanceInterpretedSchema);
      expect(schema.validate(error)).toEqual({ value: error });
      expect(schema.validate(new Date(0)).issues).toHaveLength(1);
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.instance(Error, { message: MESSAGE }), 'x')).toBe(MESSAGE);
    });
  });

  describe('pvl.literal', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a literal Schema of the value', () => {
      const schema = pvl.literal('OWNER');
      expect(schema).toBeInstanceOf(LiteralInterpretedSchema);
      expect(schema.validate('OWNER')).toEqual({ value: 'OWNER' });
      expect(schema.validate('MEMBER').issues).toHaveLength(1);
    });

    it("passes the options' message to the value check", () => {
      expect(firstMessage(pvl.literal('OWNER', { message: MESSAGE }), 'MEMBER')).toBe(MESSAGE);
    });
  });

  describe('pvl.object', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds an object Schema of the shape', () => {
      const schema = pvl.object({ name: pvl.string() });
      expect(schema).toBeInstanceOf(ShapeableInterpretedObjectSchema);
      expect(schema.validate({ name: 'Ada' })).toEqual({ value: { name: 'Ada' } });
      expect(schema.validate({ name: 1 }).issues?.[0]?.path).toEqual(['name']);
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.object({}, { message: MESSAGE }), 'Ada')).toBe(MESSAGE);
    });
  });

  describe('pvl.array', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds an array Schema of the item', () => {
      const schema = pvl.array(pvl.string());
      expect(schema).toBeInstanceOf(ArrayInterpretedSchema);
      expect(schema.validate(['a'])).toEqual({ value: ['a'] });
      expect(schema.validate([1]).issues?.[0]?.path).toEqual([0]);
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.array(pvl.string(), { message: MESSAGE }), 'a')).toBe(MESSAGE);
    });
  });

  describe('pvl.set', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a Set Schema of the item', () => {
      const schema = pvl.set(pvl.string());
      expect(schema).toBeInstanceOf(SetInterpretedSchema);
      expect(schema.validate(new Set(['a']))).toEqual({ value: new Set(['a']) });
      expect(schema.validate(new Set([1])).issues?.[0]?.path).toEqual([0]);
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.set(pvl.string(), { message: MESSAGE }), ['a'])).toBe(MESSAGE);
    });
  });

  describe('pvl.map', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a Map Schema of the key and the value', () => {
      const schema = pvl.map(pvl.string(), pvl.number());
      expect(schema).toBeInstanceOf(MapInterpretedSchema);
      expect(schema.validate(new Map([['a', 1]]))).toEqual({ value: new Map([['a', 1]]) });
      expect(schema.validate(new Map([[1, 1]])).issues?.[0]?.path).toEqual([0, 'key']);
      expect(schema.validate(new Map([['a', 'x']])).issues?.[0]?.path).toEqual([0, 'value']);
    });

    it("passes the options' message to the type check", () => {
      expect(firstMessage(pvl.map(pvl.string(), pvl.number(), { message: MESSAGE }), {})).toBe(
        MESSAGE,
      );
    });
  });

  describe('pvl.enum', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds an enum Schema of an array source', () => {
      const schema = pvl.enum(['small', 'large']);
      expect(schema).toBeInstanceOf(EnumInterpretedSchema);
      expect(schema.validate('large')).toEqual({ value: 'large' });
      expect(schema.validate('medium').issues).toHaveLength(1);
    });

    it('builds an enum Schema of an object source', () => {
      expect(pvl.enum({ OWNER: 'OWNER' }).validate('OWNER')).toEqual({ value: 'OWNER' });
    });

    it("passes the options' message to the value check", () => {
      expect(firstMessage(pvl.enum(['small'], { message: MESSAGE }), 'medium')).toBe(MESSAGE);
    });
  });

  describe('pvl.union', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('builds a union Schema of the members', () => {
      const schema = pvl.union([pvl.string(), pvl.number()]);
      expect(schema).toBeInstanceOf(UnionInterpretedSchema);
      expect(schema.validate(1)).toEqual({ value: 1 });
      expect(schema.validate('a')).toEqual({ value: 'a' });
      expect(schema.validate(true).issues?.[0]?.code).toBe('INVALID_UNION');
    });

    it("passes the options' message to the union's own Issue", () => {
      expect(firstMessage(pvl.union([pvl.string()], { message: MESSAGE }), 1)).toBe(MESSAGE);
    });
  });

  describe('pvl.compile', () => {
    // N/A: wrong types, `null`, numbers, empty strings and collections, special keys, cyclic, frozen and class-instance objects and long strings, because it passes its typed arguments to its class unread, and that class's own tests walk them.
    it('returns the Schema it is given', () => {
      const schema = pvl.object({ name: pvl.string().standalone() });
      expect(pvl.compile(schema)).toBe(schema);
    });

    it('returns a primitive, a transformed and a compiled Schema unchanged', () => {
      const primitive = pvl.string();
      const transformed = pvl.string().transform((value) => value.length);
      const compiled = pvl.compile(pvl.number());
      expect(pvl.compile(primitive)).toBe(primitive);
      expect(pvl.compile(transformed)).toBe(transformed);
      expect(pvl.compile(compiled)).toBe(compiled);
    });

    // N/A: the wrong-values checklist, because it hands back its typed argument unread.
  });
});
